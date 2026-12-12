// The librarian: the "Ask the librarian" box on Read Next, and the chat corner.
// Both send a question to DeepSeek, then check its books against Open Library.

const MAX_WORDS = 100;    // api/ask.js checks this too
const MAX_BOOKS = 5;      // the most books shown per answer
const NO_LIBRARIAN = "We couldn't reach the librarian. Please try again.";
const TOO_BUSY = "The librarian is busy. Wait a minute, then try again.";
const LOG_IN_FIRST = "Log in at the front desk to ask the librarian.";

// The message for a failed question.
function librarianProblem(error) {
  if (error.loggedOut) return LOG_IN_FIRST;
  return error.busy ? TOO_BUSY : NO_LIBRARIAN;
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// ---------- Checking books against Open Library ----------

// Makes titles and names easy to compare: no subtitle, capitals, accents or punctuation.
function plainText(text) {
  return text.split(/[:(]/)[0].toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/&/g, "and").replace(/[^\p{L}\p{N} ]/gu, "").replace(/^(the|an?) /, "").trim();
}

function lastName(author) {
  return plainText(author).replace(/ (jr|sr|ii|iii)$/, "").split(" ").pop();
}

// Models sometimes invent books, so keep only the ones Open Library has.
// One request looks for all of them. Returns books like the ones from search.
async function findBooks(suggestions) {
  const wanted = suggestions.filter((s) => plainText(s.title) && lastName(s.author));
  if (!wanted.length) return [];

  const quote = (text) => `"${text.replace(/["\\]/g, " ").trim()}"`;
  const params = new URLSearchParams({
    q: wanted.map((s) => `(title:${quote(s.title.split(":")[0])} AND author:${quote(lastName(s.author))})`).join(" OR "),
    fields: "key,title,author_name,first_publish_year,cover_i,edition_count",
    limit: 100,
  });
  const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Open Library answered ${response.status}`);
  const { docs } = await response.json();

  const found = [];
  for (const suggestion of wanted) {
    const [doc] = docs
      .filter((d) => plainText(d.title) === plainText(suggestion.title)
        && (d.author_name || []).some((name) => plainText(name).split(" ").includes(lastName(suggestion.author))))
      .sort((a, b) => (b.edition_count || 0) - (a.edition_count || 0)); // the main entry, not a stray copy
    if (!doc || found.some((f) => f.book.key === doc.key)) continue;
    found.push({
      why: suggestion.why,
      book: {
        key: doc.key,
        title: doc.title,
        authors: doc.author_name || [],
        year: doc.first_publish_year || null,
        coverId: doc.cover_i || null,
        editions: doc.edition_count || 0,
      },
    });
  }
  return found;
}

// Asks the model, then checks its books. Returns { reply, books, suggested }.
async function consultLibrarian(task, question, earlier) {
  const answer = await askLibrarian(task, question, shelf, earlier);
  const books = (await findBooks(answer.books))
    .filter(({ book }) => !shelf.some((b) => b.key === book.key)) // already on the shelf
    .sort((a, b) => answer.literature ? 0 : isOld(a.book) - isOld(b.book)) // old books last, unless they want literature
    .slice(0, MAX_BOOKS);
  return { reply: answer.reply, books, suggested: answer.books.length };
}

// ---------- Drawing ----------

function librarianRow({ book, why }) {
  const row = bookRow(book);
  row.classList.add("librarian-book");
  row.book = book; // for refreshLibrarian
  if (why) row.querySelector(".book-info").append(make("p", "reason", why));
  return row;
}

// Updates the Save buttons after the shelf changes. Called by updateShelf in app.js.
function refreshLibrarian() {
  for (const row of document.querySelectorAll(".librarian-book")) {
    row.querySelector("[data-key]").replaceWith(saveButton(row.book));
  }
}

// Clears the librarian's answers and the chat, on logging out. Called by setUser in app.js.
function forgetLibrarian() {
  $("librarian-picks").replaceChildren();
  $("librarian-status").textContent = "";
  $("librarian-input").value = "";
  chatSoFar.length = 0;
  $("chat-log").replaceChildren(...[...$("chat-log").children].slice(0, 2)); // keep the greeting and the AI note
  $("chat-input").value = "";
  $("chat-error").textContent = "";
  updateWordCount();
}

// ---------- The box on Read Next ----------

$("librarian-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("librarian-button");
  if (button.getAttribute("aria-disabled") === "true") return; // still answering the last one
  const status = $("librarian-status");
  const question = $("librarian-input").value.trim();

  if (shelfState === "loading") { status.textContent = "Getting your books…"; return; }
  if (shelfState === "guest") { status.textContent = LOG_IN_FIRST; return; }
  if (!question && !shelf.length) {
    status.textContent = "Say what you'd like to read, or save a few books first.";
    $("librarian-input").focus();
    return;
  }
  if (countWords(question) > MAX_WORDS) {
    status.textContent = `Please keep it to ${MAX_WORDS} words.`;
    return;
  }

  // Not "disabled", which would drop keyboard focus.
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Asking the librarian…";
  try {
    const { books } = await consultLibrarian("picks", question);
    status.textContent = books.length ? "" : "The librarian didn't find a match. Try asking another way.";
    if (books.length) {
      $("librarian-picks").replaceChildren(make("h2", "more-picks", "The librarian suggests"), ...books.map(librarianRow));
      status.textContent = `${books.length} ${books.length === 1 ? "book" : "books"} for you.`;
    }
  } catch (error) {
    console.error(error);
    status.textContent = librarianProblem(error);
  }
  button.removeAttribute("aria-disabled");
});

// ---------- The chat corner ----------

const chatSoFar = []; // { who: "Reader" or "Librarian", text }. Forgotten on reload.
let chatWaiting = false;

function openChat() {
  $("chat").show(); // not showModal, so the page behind still works
  $("chat-open").hidden = true;
  $("chat-input").focus();
}

function closeChat() {
  $("chat").close();
  $("chat-open").hidden = false;
  $("chat-open").focus();
}

$("chat-open").addEventListener("click", openChat);
$("chat-close").addEventListener("click", closeChat);
$("chat").addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeChat();
});

function addToChat(className, text) {
  const message = make("p", `chat-message ${className}`, text);
  $("chat-log").append(message);
  message.scrollIntoView({ block: "nearest" });
  return message;
}

function updateWordCount() {
  const words = countWords($("chat-input").value);
  $("chat-count").textContent = `${words} of ${MAX_WORDS} words`;
  $("chat-count").classList.toggle("error", words > MAX_WORDS);
  if (words <= MAX_WORDS) $("chat-error").textContent = "";
}

$("chat-input").addEventListener("input", updateWordCount);

// Enter sends; Shift+Enter starts a new line.
$("chat-input").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  $("chat-form").requestSubmit();
});

$("chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = $("chat-input").value.trim();
  if (!question || chatWaiting) return;
  if (shelfState === "guest") {
    $("chat-error").textContent = LOG_IN_FIRST; // their question stays in the box
    return;
  }
  if (countWords(question) > MAX_WORDS) {
    $("chat-error").textContent = `Please keep it to ${MAX_WORDS} words.`;
    return;
  }

  chatWaiting = true;
  $("chat-error").textContent = "";
  $("chat-input").value = "";
  updateWordCount();
  const asked = addToChat("from-reader", question);
  const waiting = addToChat("muted", "Asking the librarian…");
  try {
    const { reply, books, suggested } = await consultLibrarian("chat", question, chatSoFar.slice(-6));
    waiting.remove();
    const missed = suggested && !books.length;
    const text = missed ? "I couldn't find a new book for that in the catalog. Try asking another way." : reply;
    const message = addToChat("from-librarian", text);
    $("chat-log").append(...books.map(librarianRow));
    message.scrollIntoView({ block: "start" }); // start reading at the top of the answer
    const titles = books.map(({ book }) => book.title).join("; ");
    chatSoFar.push(
      { who: "Reader", text: question },
      { who: "Librarian", text: titles ? `${text} (Suggested: ${titles})` : text }
    );
  } catch (error) {
    console.error(error);
    waiting.remove();
    asked.remove();
    // Give the question back, unless they've started another.
    if (!$("chat-input").value) $("chat-input").value = question;
    updateWordCount();
    $("chat-error").textContent = librarianProblem(error);
  }
  chatWaiting = false;
});
