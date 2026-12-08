// The page: search, shelf and Read Next screens.

// name = what you see, query = what gets sent to Open Library.
// "subject:" finds books tagged with that subject, not just any book using the word.
// Few books are tagged "startups", so that button uses "entrepreneurship".
const TOPICS = [
  { name: "Business", query: "subject:business" },
  { name: "Startups", query: "subject:entrepreneurship" },
  { name: "History", query: "subject:history" },
  { name: "Biography", query: "subject:biography" },
  { name: "Psychology", query: "subject:psychology" },
];

// Added to a search to leave out books with these exact tags (the minus means "not").
const NO_TEXTBOOKS = " -subject_key:textbooks -subject_key:study_guides";

// Many study guides and summaries have no tag, so we also look for these in the title or authors.
const STUDY_GUIDE = /spark ?notes|cliffs? ?notes|study guide|macat|instaread|^summary (and analysis )?of\b|^summary:|^workbook for\b/i;

const STATUSES = { want: "Want to read", reading: "Reading", finished: "Finished", quit: "Quit" };
const ICONS = { want: "○", reading: "◐", finished: "✓", quit: "⊘" };

let shelf = [];          // books the user saved
let shelfState = "loading"; // then "ready" or "failed"
let results = [];        // latest search results, in best-match order
let ownResults = [];     // the same, but only from searches the reader made (for Read Next)
let shelfFilter = "all";
let folderFilter = "";   // a folder name, or "" for all folders
let editingBook = null;  // the book open in the dialog

const $ = (id) => document.getElementById(id);

// Makes an element. Using textContent (not innerHTML) keeps book data from
// Open Library from ever running as code.
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// ---------- Search ----------

let searchTimer;
let currentRequest;
let startingSearch = false; // is the latest search the one the site runs by itself on load?

async function search(query, isStarting = false) {
  startingSearch = isStarting;
  clearTimeout(searchTimer);
  if (currentRequest) currentRequest.abort(); // drop the older search
  const request = (currentRequest = new AbortController());

  query = query.trim();
  if (!query) {
    results = ownResults = [];
    renderSearch("Type something or pick a topic.");
    return;
  }

  const topic = TOPICS.find((t) => t.name.toLowerCase() === query.toLowerCase());
  renderTopicButtons(topic);
  $("search-status").textContent = "Looking through the catalog…";

  const hideTextbooks = !$("show-textbooks").checked;
  // A half-typed quote or bracket would stop the hiding from working, so drop those.
  let words = query.replace(/[()[\]{}]/g, " ");
  if (words.split('"').length % 2 === 0) words = words.replaceAll('"', " ");
  const params = new URLSearchParams({
    q: (topic ? topic.query : words) + (hideTextbooks ? NO_TEXTBOOKS : ""),
    fields: "key,title,author_name,first_publish_year,cover_i,edition_count",
    limit: 50, // more than the 30 we show, because some may be hidden below
  });

  try {
    const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: request.signal });
    if (!response.ok) throw new Error(`Open Library answered ${response.status}`);
    const data = await response.json();

    const docs = data.docs.filter(
      (doc) => !hideTextbooks || ![doc.title, ...(doc.author_name || [])].some((text) => STUDY_GUIDE.test(text))
    );
    results = docs.slice(0, 30).map((doc) => ({
      key: doc.key,
      title: doc.title,
      authors: doc.author_name || [],
      year: doc.first_publish_year || null,
      coverId: doc.cover_i || null,
      editions: doc.edition_count || 0,
      topic: topic ? topic.name : "",
    }));

    if (!isStarting) ownResults = results;

    const count = data.numFound.toLocaleString();
    renderSearch(
      results.length === 0 ? `No books found for "${query}". Try fewer words.`
      : data.numFound > results.length ? `${count} books found, showing the top ${results.length}`
      : `${count} ${data.numFound === 1 ? "book" : "books"} found`
    );
    renderNext();
  } catch (error) {
    if (error.name === "AbortError") return; // a newer search took over
    console.error(error);
    results = ownResults = [];
    renderSearch("We couldn't reach the catalog. Check your connection and search again.");
  }
}

// Wait until typing pauses, so we don't send a request for every letter.
$("search-input").addEventListener("input", () => {
  clearTimeout(searchTimer);
  const query = $("search-input").value;
  if (query.trim().length < 3) return;
  searchTimer = setTimeout(() => search(query), 500);
});

$("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  search($("search-input").value);
});

// Open Library does most of the hiding, so ticking the box means searching again.
$("show-textbooks").addEventListener("change", () => search($("search-input").value, startingSearch));

$("sort-select").addEventListener("change", () => renderSearch());

function sortResults() {
  const sorted = [...results];
  const by = $("sort-select").value;
  // Books with no year go last either way.
  if (by === "newest") sorted.sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity) || 0);
  if (by === "oldest") sorted.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || 0);
  if (by === "editions") sorted.sort((a, b) => b.editions - a.editions);
  return sorted;
}

function renderTopicButtons(activeTopic) {
  $("topic-buttons").replaceChildren(
    ...TOPICS.map((topic) =>
      pill(topic.name, topic === activeTopic, () => {
        $("search-input").value = topic.name;
        search(topic.name);
      })
    )
  );
}

function renderSearch(message) {
  if (message) $("search-status").textContent = message;
  $("results").replaceChildren(
    ...sortResults().map((book) => {
      const card = make("article", "book-card");
      card.append(cover(book), bookInfo(book), saveButton(book));
      return card;
    })
  );
}

// ---------- Shared pieces ----------

// A status icon. Screen readers skip it, because the word beside it says it all.
function statusIcon(status) {
  const icon = make("span", "", ICONS[status]);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

function pill(label, active, onClick) {
  const button = make("button", "pill", label);
  button.type = "button";
  button.setAttribute("aria-pressed", active);
  button.addEventListener("click", () => {
    // Clicking redraws the pills, so put keyboard focus back on the same one.
    const group = button.parentElement;
    const position = [...group.children].indexOf(button);
    onClick();
    group.children[position].focus();
  });
  return button;
}

// size is Open Library's: M (medium) or L (large)
function cover(book, size = "M") {
  const box = make("div", "cover");
  const fallback = () => box.replaceChildren(make("span", "", book.title));
  if (!book.coverId) {
    fallback();
    return box;
  }
  const img = make("img");
  img.alt = "";
  img.loading = "lazy";
  img.addEventListener("error", fallback);
  img.src = `https://covers.openlibrary.org/b/id/${book.coverId}-${size}.jpg`;
  box.append(img);
  return box;
}

function bookInfo(book) {
  const info = make("div", "book-info");
  info.append(make("h3", "", book.title));
  info.append(make("p", "", book.authors.slice(0, 2).join(", ") || "Unknown author"));
  const details = [book.year, `${book.editions} ${book.editions === 1 ? "edition" : "editions"}`];
  info.append(make("p", "muted", details.filter(Boolean).join(", ")));
  return info;
}

// Shows "Save", or the current status if the book is already on the shelf.
function saveButton(book) {
  const saved = shelf.find((b) => b.key === book.key);
  const button = make("button", saved ? `button status ${saved.status}` : "button quiet", saved ? STATUSES[saved.status] : "Save");
  if (saved) button.prepend(statusIcon(saved.status));
  button.dataset.key = book.key; // so updateShelf can find this button again
  button.type = "button";
  button.setAttribute("aria-label", `${saved ? STATUSES[saved.status] + ", edit" : "Save"}: ${book.title}`);
  button.addEventListener("click", () => openDialog(saved || book));
  return button;
}

function emptyMessage(text) {
  const box = make("div", "empty");
  const link = make("a", "button", "Find a book");
  link.href = "#search";
  box.append(make("p", "", text), link);
  return box;
}

// Shown in place of the books until the shelf has loaded.
function shelfNotReady() {
  if (shelfState === "loading") return make("p", "empty", "Getting your books…");
  const box = make("div", "empty");
  const retry = make("button", "button", "Try again");
  retry.type = "button";
  retry.addEventListener("click", openShelf);
  box.append(make("p", "error", "We couldn't get your books."), retry);
  return box;
}

// ---------- My shelf ----------

// Every folder name in use, A to Z. A folder exists as long as a book is in it.
function folderNames() {
  const names = shelf.map((b) => b.folder).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

$("folder-filter-select").addEventListener("change", () => {
  folderFilter = $("folder-filter-select").value;
  renderShelf();
});

function renderShelf() {
  const ready = shelfState === "ready";
  document.querySelector(".stats").hidden = !ready;
  $("shelf-filters").hidden = !ready;
  $("folder-filter").hidden = !ready;
  if (!ready) {
    $("shelf-list").replaceChildren(shelfNotReady());
    return;
  }

  const stats = getStats(shelf);
  $("stat-month").textContent = stats.finishedThisMonth;
  $("stat-topic").textContent = stats.topTopic || "None yet";
  $("stat-quit").textContent =
    stats.quitPercent === null ? "None yet" : `${stats.quitPercent}% quit, ${100 - stats.quitPercent}% finished`;

  const folders = folderNames();
  if (!folders.includes(folderFilter)) folderFilter = ""; // its last book left
  $("folder-filter").hidden = !folders.length;
  $("folder-filter-select").replaceChildren(new Option("All folders", ""), ...folders.map((name) => new Option(name, name)));
  $("folder-filter-select").value = folderFilter;
  const inFolder = shelf.filter((b) => !folderFilter || b.folder === folderFilter);

  const filters = { all: "All", ...STATUSES };
  $("shelf-filters").replaceChildren(
    ...Object.entries(filters).map(([status, label]) => {
      const count = status === "all" ? inFolder.length : inFolder.filter((b) => b.status === status).length;
      const button = pill(`${label} ${count}`, status === shelfFilter, () => {
        shelfFilter = status;
        renderShelf();
      });
      if (ICONS[status]) button.prepend(statusIcon(status));
      return button;
    })
  );

  const books = inFolder.filter((b) => shelfFilter === "all" || b.status === shelfFilter);
  if (!books.length) {
    $("shelf-list").replaceChildren(
      emptyMessage(shelf.length ? `No books under "${filters[shelfFilter]}"${folderFilter ? " in this folder" : ""} yet.` : "Your shelf is empty. Find a book and save it to start.")
    );
    return;
  }
  $("shelf-list").replaceChildren(
    ...books.map((book) => {
      const row = bookRow(book);
      if (book.folder) row.querySelector(".book-info").append(make("p", "muted", `Folder: ${book.folder}`));
      if (book.reason) row.querySelector(".book-info").append(make("p", "reason", `“${book.reason}”`));
      return row;
    })
  );
}

function bookRow(book) {
  const row = make("article", "book-row");
  row.append(cover(book), bookInfo(book), saveButton(book));
  return row;
}

// ---------- Read next ----------

function renderNext() {
  if (shelfState !== "ready") {
    $("next-top").replaceChildren(shelfNotReady());
    $("next-list").replaceChildren();
    return;
  }
  const ranked = rankBooks(shelf, ownResults);
  renderDesk(ranked[0]?.book);
  if (!ranked.length) {
    $("next-top").replaceChildren(emptyMessage("Save a few books and we'll pick your next read."));
    $("next-list").replaceChildren();
    return;
  }

  const [top, ...rest] = ranked;
  const pick = make("article", "top-pick");
  const info = bookInfo(top.book);
  const why = make("p", "why", explainPick(top));
  const asking = make("p", "muted"); // "Asking the librarian…" while the model writes
  asking.setAttribute("role", "status");
  info.append(make("h4", "", "Why this one"), why, asking, saveButton(top.book));
  pick.append(cover(top.book, "L"), info);
  $("next-top").replaceChildren(pick);

  // Only ask the model when this screen is open, so searching costs nothing.
  if (location.hash === "#next") {
    asking.textContent = "Asking the librarian…";
    askWhy(top, shelf)
      .then((answer) => { if (answer) why.textContent = answer; })
      .catch((error) => console.error(error)) // the instant explanation stays
      .finally(() => { asking.textContent = ""; });
  }

  $("next-list").replaceChildren(
    ...rest.slice(0, 9).map((item) => {
      const row = bookRow(item.book);
      if (item.reasons.length) row.querySelector(".book-info").append(make("p", "reason", item.reasons.join(" ")));
      return row;
    })
  );
}

// ---------- Save / edit dialog ----------

function openDialog(book) {
  editingBook = book;
  const isSaved = shelf.some((b) => b.key === book.key);

  $("dialog-title").textContent = book.title;
  $("dialog-author").textContent = book.authors.slice(0, 2).join(", ") || "Unknown author";

  $("status-options").replaceChildren(
    ...Object.entries(STATUSES).map(([value, text]) => {
      const label = make("label");
      const radio = make("input");
      radio.type = "radio";
      radio.name = "status";
      radio.value = value;
      radio.checked = value === (book.status || "want");
      label.append(radio, statusIcon(value), make("span", "", text));
      return label;
    })
  );

  $("folder-select").replaceChildren(
    new Option("No folder", ""),
    ...folderNames().map((name) => new Option(name, name)),
    new Option("New folder…", "") // always last, see choosingNewFolder()
  );
  $("folder-select").value = book.folder || "";
  $("new-folder-input").value = "";
  showNewFolderInput();
  $("reason-input").value = book.reason || "";
  $("remove-button").hidden = !isSaved;
  $("dialog-error").textContent = "";
  $("book-dialog").showModal();
}

function choosingNewFolder() {
  return $("folder-select").selectedIndex === $("folder-select").options.length - 1;
}

// Shows the name box only for "New folder…", and makes it required then.
function showNewFolderInput() {
  $("new-folder-input").hidden = !choosingNewFolder();
  $("new-folder-input").required = choosingNewFolder();
}

$("folder-select").addEventListener("change", showNewFolderInput);

function chosenFolder() {
  if (!choosingNewFolder()) return $("folder-select").value;
  const name = $("new-folder-input").value.trim();
  // Typing "history" when "History" exists uses the one that exists.
  return folderNames().find((f) => f.toLowerCase() === name.toLowerCase()) || name;
}

$("book-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = new FormData($("book-form")).get("status");
  const book = {
    ...editingBook,
    status,
    folder: chosenFolder(),
    reason: $("reason-input").value.trim(),
    // Keep the original finish date if it was already finished.
    finishedAt: status === "finished" ? editingBook.finishedAt || new Date().toISOString() : null,
  };
  await updateShelf([book, ...shelf.filter((b) => b.key !== book.key)]);
});

$("remove-button").addEventListener("click", () => updateShelf(shelf.filter((b) => b.key !== editingBook.key)));
$("cancel-button").addEventListener("click", () => $("book-dialog").close());

async function updateShelf(newShelf) {
  $("dialog-error").textContent = "";
  // Saving before the shelf has loaded would replace the real one.
  if (shelfState !== "ready") {
    $("dialog-error").textContent = "We couldn't get your books, so this can't be saved yet. Open My Shelf to try again.";
    return;
  }
  try {
    await saveShelf(newShelf);
  } catch (error) {
    console.error(error);
    $("dialog-error").textContent = "That didn't save. Please try again.";
    return;
  }
  shelf = newShelf;
  $("book-dialog").close();
  renderSearch();
  renderShelf();
  renderBookcase();
  renderNext();

  // The redraw replaced the button that opened the dialog, so focus its new copy.
  const view = $(`view-${currentView}`);
  const button = [...view.querySelectorAll("[data-key]")].find((b) => b.dataset.key === editingBook.key);
  (button || view.querySelector("h1")).focus();
}

// ---------- The library (landing page) ----------

// Muted leather colors for the spines of saved books.
const SPINE_COLORS = ["#a8443a", "#2f7d58", "#c08a3e", "#4a6a8a", "#8a5a7a", "#d8c39a", "#5f7f3f", "#b5673a"];

// Turns the book's key into a number, so it always gets the same color and height.
function bookNumber(book) {
  let number = 0;
  for (const letter of book.key) number = (number * 31 + letter.charCodeAt(0)) % 100003;
  return number;
}

// Draws one spine per saved book on the bookcase (at most 12), and the count on its label.
function renderBookcase() {
  const draw = (tag, attributes) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };

  $("spines").replaceChildren(
    ...shelf.slice(0, 12).map((book, i) => {
      const number = bookNumber(book);
      const height = 92 + (Math.floor(number / 8) % 4) * 8;
      const x = 70 + (i % 6) * 42;
      const y = (i < 6 ? 155 : 295) - height;
      const spine = draw("g", { fill: SPINE_COLORS[number % SPINE_COLORS.length] });
      spine.append(
        draw("rect", { x, y, width: 36, height, rx: 2 }),
        draw("path", { d: `M${x} ${y + 14}h36M${x} ${y + height - 16}h36`, stroke: "#f6dd94", "stroke-width": 3 })
      );
      return spine;
    })
  );

  const count = `${shelf.length} ${shelf.length === 1 ? "book" : "books"}`;
  $("shelf-plate").textContent = shelf.length ? `My Shelf · ${count}` : "My Shelf";

  // The same books in the 3D library
  Walk.showBooks(
    shelf.slice(0, 12).map((book) => ({ title: book.title, color: SPINE_COLORS[bookNumber(book) % SPINE_COLORS.length] })),
    shelf.length ? `${count} saved` : "The books you saved"
  );
}

// Puts the top pick's cover on the reading desk once there is a saved book.
function renderDesk(topBook) {
  if (shelf.length && topBook) $("desk-pick").replaceChildren(cover(topBook));
  else $("desk-pick").replaceChildren();
  Walk.showPick(shelf.length && topBook ? topBook : null);
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Clicking an object zooms toward it, then changes the route.
for (const object of document.querySelectorAll("a.object")) {
  object.addEventListener("click", (event) => {
    // Let Ctrl/Cmd/Shift-click open a new tab or window as usual.
    if (event.ctrlKey || event.metaKey || event.shiftKey || reducedMotion.matches) return;
    event.preventDefault();
    const scene = $("view-home");
    if (scene.classList.contains("entering")) return; // already on the way in
    const middleX = object.offsetLeft + object.offsetWidth / 2;
    const middleY = object.offsetTop + object.offsetHeight / 2;
    object.parentElement.style.transformOrigin = `${middleX}px ${middleY}px`;
    scene.classList.add("entering");
    setTimeout(() => { location.hash = object.hash; }, 350);
  });
}

// The lamps come on one by one, once per browser session.
function playLampsOnce() {
  try {
    if (sessionStorage.getItem("lamps-lit")) return;
    sessionStorage.setItem("lamps-lit", "yes");
  } catch {
    return; // storage is blocked: start with the lamps lit
  }
  $("view-home").classList.add("lights-on");
  setTimeout(() => $("view-home").classList.remove("lights-on"), 1400);
}

for (const button of document.querySelectorAll(".login-button")) {
  button.addEventListener("click", () => $("login-dialog").showModal());
}

// ---------- Switching screens ----------

let currentView = null; // null until the first screen is shown

function showView() {
  const names = ["home", "search", "shelf", "next"];
  const previous = currentView;
  const wanted = location.hash.slice(1);
  currentView = names.includes(wanted) ? wanted : "home";

  for (const name of names) {
    $(`view-${name}`).hidden = name !== currentView;
    const link = document.querySelector(`nav a[href="#${name}"]`);
    if (!link) continue; // the library has no nav link
    if (name === currentView) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  const atHome = currentView === "home";
  document.body.classList.toggle("at-home", atHome);
  $("view-home").classList.remove("entering");
  $("view-home").classList.toggle("returning", atHome && previous !== null);
  if (atHome) Walk.show(previous);
  else Walk.hide();
  if (atHome && !Walk.isWalking()) playLampsOnce();

  if (previous === null || previous === currentView) return;
  window.scrollTo(0, 0);
  // Move keyboard focus: to the page's heading, or back to the object you used.
  if (atHome) document.querySelector(`${Walk.isWalking() ? ".walk-links" : ".stage"} [href="#${previous}"]`).focus();
  else document.querySelector(`#view-${currentView} h1`).focus({ preventScroll: true });
}

window.addEventListener("hashchange", () => {
  showView();
  renderNext(); // opening Read next asks the model about the top pick
});

// ---------- Start ----------

// Loads the saved books. Also runs when someone presses "Try again".
async function openShelf() {
  shelfState = "loading";
  renderShelf();
  renderNext();
  try {
    shelf = await loadShelf();
    shelfState = "ready";
  } catch (error) {
    console.error(error);
    shelfState = "failed";
  }
  renderSearch();
  renderShelf();
  renderBookcase();
  renderNext();
}

async function start() {
  showView(); // the room appears right away, without waiting for the shelf
  renderTopicButtons();
  await openShelf();
  $("search-input").value = TOPICS[0].name;
  search(TOPICS[0].name, true); // fills the Search page, but stays out of Read Next
}

start();
