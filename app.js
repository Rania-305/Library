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

// Leaves out books first published before 1970 (OLD_BEFORE in recommend.js). Books with no year stay.
const NO_OLD_BOOKS = ` -first_publish_year:[* TO ${OLD_BEFORE - 1}]`;

// Many study guides and summaries have no tag, so we also look for these in the title or authors.
const STUDY_GUIDE = /spark ?notes|cliffs? ?notes|study guide|macat|instaread|^summary (and analysis )?of\b|^summary:|^workbook for\b/i;

const STATUSES = { want: "Want to read", reading: "Reading", finished: "Finished", quit: "Quit" };
const ICONS = { want: "○", reading: "◐", finished: "✓", quit: "⊘" };

let shelf = [];          // books the user saved
let folders = [];        // folder names, A to Z, including empty ones
let shelfState = "loading"; // then "ready", "failed", or "guest" (logged out)
let user = null;         // the logged-in user, or null (a guest, or local mode with no login)
let results = [];        // the page of search results on screen, in best-match order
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

const PAGE_SIZE = 30;
let catalog = null; // the search on screen: its books so far, and which page is showing

// One list of books from Open Library. We ask for part of it at a time.
function bookList(q, sort, limit) {
  return { q, sort, limit, offset: 0, found: 0, done: false };
}

function newCatalog(query) {
  const topic = TOPICS.find((t) => t.name.toLowerCase() === query.toLowerCase());
  const hideTextbooks = !$("show-textbooks").checked;
  const hideOld = !$("show-older").checked;
  const hidden = (hideTextbooks ? NO_TEXTBOOKS : "") + (hideOld ? NO_OLD_BOOKS : "");

  let lists;
  if (topic) {
    // Two lists, most-saved books first ("readinglog"): the last 10 years, and everything older.
    // Novels are left out, or famous ones would fill every topic.
    const recent = `first_publish_year:[${new Date().getFullYear() - 10} TO *]`;
    const base = `${topic.query} -subject_key:fiction${hidden}`;
    lists = [bookList(`${base} ${recent}`, "readinglog", 50), bookList(`${base} -${recent}`, "readinglog", 50)];
  } else {
    // A half-typed quote or bracket would stop the hiding from working, so drop those.
    let words = query.replace(/[()[\]{}]/g, " ");
    if (words.split('"').length % 2 === 0) words = words.replaceAll('"', " ");
    lists = [bookList(words + hidden, "", 100)];
  }
  return { query, topic, hideTextbooks, hideOld, lists, books: [], page: 1 };
}

// For typed searches: higher goes first. position is Open Library's own order (0 = best match).
function searchScore(doc, position, query) {
  const plain = (text) => text.toLowerCase().replace(/^(the|an?) /, "").trim();
  const thisYear = new Date().getFullYear();
  const year = doc.first_publish_year || 0;
  return (
    (plain(doc.title) === plain(query) ? 1.5 : 0) +       // you typed its title
    Math.log10(1 + (doc.readinglog_count || 0)) +         // popular: 10 times the readers = 1 more point
    Math.min(Math.log10(doc.edition_count || 1) / 3, 1) + // classic: up to 1 point for many editions
    Math.max(0, 1 - Math.max(0, thisYear - year) / 10) -  // new: 1 point this year, fading over 10 years
    2 * Math.log10(1 + position)                          // further down Open Library's list
  );
}

// Gets the next part of each list and adds it to the catalog's books.
async function loadMore(catalog, signal) {
  const lists = catalog.lists.filter((list) => !list.done);
  const answers = await Promise.all(
    lists.map(async (list) => {
      const params = new URLSearchParams({
        q: list.q,
        fields: "key,title,author_name,first_publish_year,cover_i,edition_count,readinglog_count",
        limit: list.limit,
        offset: list.offset,
      });
      if (list.sort) params.set("sort", list.sort);
      const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
      if (!response.ok) throw new Error(`Open Library answered ${response.status}`);
      return response.json();
    })
  );

  // Only move on once every request has worked, so a failed one can be tried again.
  lists.forEach((list, i) => {
    list.offset += list.limit;
    list.found = answers[i].numFound;
    list.done = !answers[i].docs.length || list.offset >= list.found;
  });

  // Take turns between the lists: one newer book, one older, and so on.
  let docs = [];
  for (let i = 0; i < Math.max(...answers.map((a) => a.docs.length)); i++) {
    for (const answer of answers) if (answer.docs[i]) docs.push(answer.docs[i]);
  }
  if (!catalog.topic) {
    docs = docs
      .map((doc, i) => ({ doc, score: searchScore(doc, i, catalog.query) }))
      .sort((a, b) => b.score - a.score)
      .map((item) => item.doc);
  }

  for (const doc of docs) {
    if (catalog.books.some((b) => b.key === doc.key)) continue; // already on a page
    if (isBlocked(doc.title, doc.author_name || [])) continue; // hate propaganda: see recommend.js
    if (catalog.hideTextbooks && [doc.title, ...(doc.author_name || [])].some((text) => STUDY_GUIDE.test(text))) continue;
    if (catalog.hideOld && isOld({ year: doc.first_publish_year })) continue;
    catalog.books.push({
      key: doc.key,
      title: doc.title,
      authors: doc.author_name || [],
      year: doc.first_publish_year || null,
      coverId: doc.cover_i || null,
      editions: doc.edition_count || 0,
    });
  }
}

// Shows one page of a search, first getting more books if needed.
async function showPage(wanted, page, signal) {
  const end = page * PAGE_SIZE;
  // "<=" gets at least one book past this page, so we know if there is a next one.
  while (wanted.books.length <= end && wanted.lists.some((list) => !list.done)) {
    await loadMore(wanted, signal);
  }
  catalog = wanted;
  catalog.page = page;
  results = catalog.books.slice(end - PAGE_SIZE, end);

  const hasNext = catalog.books.length > end;
  const found = catalog.lists.reduce((sum, list) => sum + list.found, 0);
  const count = `${found.toLocaleString()} ${found === 1 ? "book" : "books"} found`;
  const first = end - PAGE_SIZE + 1;
  renderSearch(
    !results.length ? `No books found for "${catalog.query}". Try fewer words.`
    : page > 1 || hasNext ? `${count}, showing ${first} to ${first + results.length - 1}`
    : count
  );
  $("page-number").textContent = `Page ${page}`;
  $("previous-page").hidden = page === 1;
  $("next-page").hidden = !hasNext;
  $("pages").hidden = page === 1 && !hasNext;
}

async function search(query) {
  clearTimeout(searchTimer);
  if (currentRequest) currentRequest.abort(); // drop the older search
  const request = (currentRequest = new AbortController());
  $("pages").hidden = true; // comes back with the new results

  query = query.trim();
  if (!query) {
    results = [];
    renderSearch("Type something or pick a topic.");
    return;
  }

  const wanted = newCatalog(query);
  renderTopicButtons(wanted.topic);
  $("search-status").textContent = "Looking through the catalog…";
  try {
    await showPage(wanted, 1, request.signal);
  } catch (error) {
    if (error.name === "AbortError") return; // a newer search took over
    console.error(error);
    results = [];
    renderSearch("We couldn't reach the catalog. Check your connection and search again.");
  }
}

// The Previous and Next buttons.
async function turnPage(step, button) {
  if (currentRequest) currentRequest.abort(); // clicking again while it loads still moves one page
  const request = (currentRequest = new AbortController());
  $("search-status").textContent = $("page-number").textContent = "Looking through the catalog…";
  try {
    await showPage(catalog, catalog.page + step, request.signal);
  } catch (error) {
    if (error.name === "AbortError") return;
    console.error(error);
    // Stay on this page, with the buttons still there to try again.
    $("search-status").textContent = $("page-number").textContent = "We couldn't reach the catalog. Check your connection and try again.";
    return;
  }
  // Go up to the new books, unless the reader has moved on to something else.
  if (currentView !== "search" || ![button, document.body].includes(document.activeElement)) return;
  $("search-status").focus({ preventScroll: true });
  document.querySelector(".results-bar").scrollIntoView();
}

$("previous-page").addEventListener("click", (event) => turnPage(-1, event.currentTarget));
$("next-page").addEventListener("click", (event) => turnPage(1, event.currentTarget));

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

// Open Library does most of the hiding, so ticking a box means searching again.
for (const id of ["show-textbooks", "show-older"]) {
  $(id).addEventListener("change", () => search($("search-input").value));
}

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
      const alcove = make("div", "alcove");
      alcove.dataset.tint = bookNumber(book) % 4; // each book keeps its own background color
      alcove.append(cover(book));
      card.append(alcove, bookInfo(book), saveButton(book));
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
  button.addEventListener("click", () => {
    // Guests log in first. Then the save dialog opens for this book.
    if (shelfState === "guest") openFrontDesk("Log in to save this book.", book);
    else openDialog(saved || book);
  });
  return button;
}

function emptyMessage(text) {
  const box = make("div", "empty");
  const link = make("a", "button", "Find a book");
  link.href = "#search";
  box.append(make("p", "", text), link);
  return box;
}

// Shown in place of the books until the shelf has loaded, or to a guest.
// guestText is what a guest is asked to log in for.
function shelfNotReady(guestText) {
  if (shelfState === "loading") return make("p", "empty", "Getting your books…");
  if (shelfState === "guest") {
    const box = make("div", "empty");
    const login = make("button", "button", "Log in");
    login.type = "button";
    login.addEventListener("click", () => openFrontDesk());
    box.append(make("p", "", guestText), login);
    return box;
  }
  const box = make("div", "empty");
  const retry = make("button", "button", "Try again");
  retry.type = "button";
  retry.addEventListener("click", openShelf);
  box.append(make("p", "error", "We couldn't get your books."), retry);
  return box;
}

// ---------- My shelf ----------

// Adds any folder the books use to a list of names. No repeats, A to Z.
function withBookFolders(names, books) {
  const all = [...names, ...books.map((b) => b.folder).filter(Boolean)];
  return [...new Set(all)].sort((a, b) => a.localeCompare(b));
}

$("folder-filter-select").addEventListener("change", () => {
  folderFilter = $("folder-filter-select").value;
  $("folder-error").textContent = "";
  renderShelf();
});

// Deletes the folder being shown. Its books stay on the shelf, with no folder.
$("delete-folder-button").addEventListener("click", async () => {
  const name = folderFilter;
  if (!confirm(`Delete the folder "${name}"? Any books in it stay on your shelf.`)) return;
  const deleted = await updateShelf(
    () => removeFolder(name),
    (books) => books.map((b) => (b.folder === name ? { ...b, folder: "" } : b)),
    folders.filter((f) => f !== name)
  );
  $("folder-error").textContent = deleted ? "" : "That folder wasn't deleted. Please try again.";
  if (!deleted) return;
  // The button is hidden now, and the menu is too if that was the last folder.
  (folders.length ? $("folder-filter-select") : document.querySelector("#view-shelf h1")).focus();
});

function renderStats() {
  const stats = getStats(shelf);
  $("stat-month").textContent = stats.finishedThisMonth;
  $("stat-topic").textContent = stats.topTopic || "None yet";
  $("stat-quit").textContent =
    stats.quitPercent === null ? "None yet" : `${stats.quitPercent}% quit, ${100 - stats.quitPercent}% finished`;
}

function renderShelf() {
  const ready = shelfState === "ready";
  document.querySelector(".stats").hidden = !ready;
  $("shelf-filters").hidden = !ready;
  $("folder-filter").hidden = !ready;
  if (!ready) {
    $("shelf-list").replaceChildren(shelfNotReady("Log in to see your shelf."));
    return;
  }

  renderStats();

  if (!folders.includes(folderFilter)) folderFilter = ""; // it was deleted
  $("folder-filter").hidden = !folders.length;
  $("folder-filter-select").replaceChildren(new Option("All folders", ""), ...folders.map((name) => new Option(name, name)));
  $("folder-filter-select").value = folderFilter;
  $("delete-folder-button").hidden = !folderFilter;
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
    let message = `No books under "${filters[shelfFilter]}"${folderFilter ? " in this folder" : ""} yet.`;
    if (folderFilter && !inFolder.length) message = "No books in this folder yet.";
    if (!shelf.length) message = "Your shelf is empty. Find a book and save it to start.";
    $("shelf-list").replaceChildren(emptyMessage(message));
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
    $("next-top").replaceChildren(shelfNotReady("Log in to get your next read."));
    $("next-list").replaceChildren();
    return;
  }
  const ranked = rankBooks(shelf);
  renderDesk(ranked[0]?.book);
  if (!ranked.length) {
    $("next-top").replaceChildren(emptyMessage(shelf.length ? "Save a book as “Want to read” and we'll pick your next read." : "Save a few books and we'll pick your next read."));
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
  const arch = make("div", "window");
  arch.append(cover(top.book, "L"));
  pick.append(arch, info);
  $("next-top").replaceChildren(pick);

  // Only ask the model when this screen is open, so saving a book elsewhere costs nothing.
  if (location.hash === "#next") {
    asking.textContent = "Asking the librarian…";
    askWhy(top, shelf)
      .then((answer) => { if (answer) why.textContent = answer; })
      .catch((error) => console.error(error)) // the instant explanation stays
      .finally(() => { asking.textContent = ""; });
  }

  $("next-list").replaceChildren(
    ...(rest.length ? [make("h2", "more-picks", "And after that")] : []),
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

  fillFolderSelect(book.folder || "");
  $("reason-input").value = book.reason || "";
  $("remove-button").hidden = !isSaved;
  $("dialog-error").textContent = "";
  $("book-dialog").showModal();
}

// Lists the folders in the dialog, with one of them chosen ("" for none).
function fillFolderSelect(chosen) {
  $("folder-select").replaceChildren(
    new Option("No folder", ""),
    ...folders.map((name) => new Option(name, name)),
    new Option("New folder…", "") // always last, see choosingNewFolder()
  );
  $("folder-select").value = chosen;
  $("new-folder-input").value = "";
  showNewFolderInput();
}

function choosingNewFolder() {
  return $("folder-select").selectedIndex === $("folder-select").options.length - 1;
}

// Shows the name box only for "New folder…", and makes it required then.
function showNewFolderInput() {
  $("new-folder").hidden = !choosingNewFolder();
  $("new-folder-input").required = choosingNewFolder();
}

$("folder-select").addEventListener("change", showNewFolderInput);

function chosenFolder() {
  if (!choosingNewFolder()) return $("folder-select").value;
  const name = $("new-folder-input").value.trim();
  // Typing "history" when "History" exists uses the one that exists.
  return folders.find((f) => f.toLowerCase() === name.toLowerCase()) || name;
}

// Creates the folder right away, so it stays even if the book isn't saved.
async function createFolder() {
  const name = chosenFolder();
  $("dialog-error").textContent = "";
  if (!name) {
    $("dialog-error").textContent = "Type a name for the folder.";
    $("new-folder-input").focus();
    return;
  }
  if (shelfState !== "ready") {
    $("dialog-error").textContent = NOT_LOADED;
    return;
  }
  const newFolders = withBookFolders([...folders, name], shelf);
  try {
    await addFolder(name);
  } catch (error) {
    console.error(error);
    $("dialog-error").textContent = "That didn't save. Please try again.";
    return;
  }
  folders = newFolders;
  fillFolderSelect(name);
  $("folder-select").focus();
  renderShelf();
}

$("create-folder-button").addEventListener("click", createFolder);

// Enter in the name box creates the folder, instead of saving the book.
$("new-folder-input").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  createFolder();
});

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
  await updateShelf(() => saveBook(book), (books) => [book, ...books.filter((b) => b.key !== book.key)]);
});

$("remove-button").addEventListener("click", () => {
  const key = editingBook.key;
  updateShelf(() => removeBook(key), (books) => books.filter((b) => b.key !== key));
});
$("cancel-button").addEventListener("click", () => $("book-dialog").close());

const NOT_LOADED = "We couldn't get your books, so this can't be saved yet. Open My Shelf to try again.";

// Looks up the topic of any saved book that hasn't been checked yet, however it was found.
// If it fails, it tries again after the next save or reload.
async function fillTopics() {
  const unchecked = shelf.filter((b) => !b.tagged);
  try {
    // 50 at a time, so the web address doesn't get too long.
    for (let i = 0; i < unchecked.length; i += 50) {
      const batch = unchecked.slice(i, i + 50);
      const params = new URLSearchParams({
        q: `key:(${batch.map((b) => b.key).join(" OR ")})`,
        fields: "key,subject",
        limit: 50,
      });
      const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`Open Library answered ${response.status}`);
      const { docs } = await response.json();
      // A book Open Library didn't send back gets no topic, so it isn't asked about again.
      const topics = new Map(batch.map((b) => [b.key, ""]));
      for (const doc of docs) if (topics.has(doc.key)) topics.set(doc.key, topicFromTags(doc.subject || []));
      if (shelfState !== "ready") return; // logged out meanwhile
      await updateShelf(
        () => saveTopics(topics),
        (books) => books.map((b) => (topics.has(b.key) ? { ...b, topic: topics.get(b.key), tagged: true } : b)),
        folders,
        true
      );
    }
  } catch (error) {
    console.error(error);
  }
}

// Changes the shelf: saves first, then redraws every screen. Returns whether it worked.
// save: writes the change, one book at a time (see storage.js).
// change: turns the books on screen into the new list. It runs after saving, on the latest shelf.
// newFolders: the folder names afterwards.
// onlyTopics: just topics changed, so redraw only the stats. That leaves any open dialog and the keyboard focus alone.
async function updateShelf(save, change, newFolders = folders, onlyTopics = false) {
  if (onlyTopics) {
    await save();
    if (shelfState !== "ready") return false; // logged out meanwhile
    shelf = change(shelf);
    renderStats();
    return true;
  }
  $("dialog-error").textContent = "";
  // Saving before the shelf has loaded could save over books we haven't seen.
  if (shelfState !== "ready") {
    $("dialog-error").textContent = NOT_LOADED;
    return false;
  }
  try {
    await save();
  } catch (error) {
    console.error(error);
    $("dialog-error").textContent = "That didn't save. Please try again.";
    return false;
  }
  if (shelfState !== "ready") return false; // logged out while it saved: don't show their book to the next person
  shelf = change(shelf);
  folders = withBookFolders(newFolders, shelf);
  $("book-dialog").close(); // puts focus back on the button that opened it
  const inChat = $("chat").contains(document.activeElement);
  renderSearch();
  renderShelf();
  renderBookcase();
  renderNext();
  refreshLibrarian();

  // The redraw replaced the button that opened the dialog, so focus its new copy.
  const view = inChat ? $("chat") : $(`view-${currentView}`);
  const button = [...view.querySelectorAll("[data-key]")].find((b) => b.dataset.key === editingBook?.key);
  (button || view.querySelector("h1, h2")).focus();
  fillTopics(); // no await: the save is done, and the topic can arrive later
  return true;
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

// ---------- The front desk: log in, create an account, log out ----------

let bookAfterLogin = null; // the book a guest tried to save; its dialog opens once they log in

for (const button of document.querySelectorAll(".login-button")) {
  button.addEventListener("click", () => openFrontDesk());
}

// why: what a guest is logging in for, like "Log in to save this book."
function openFrontDesk(why = "", book = null) {
  bookAfterLogin = book;
  $("login-why").textContent = why;
  $("login-why").hidden = !why;
  setLoginMessage("");
  $("logout-message").textContent = "";
  // One of three: a note when there's no login here, the log-in form, or log out.
  $("desk-local").hidden = storageMode !== "local";
  $("login-form").hidden = storageMode === "local" || Boolean(user);
  $("desk-account").hidden = !user;
  if (user) $("account-email").textContent = user.email;
  $("login-dialog").showModal();
}

// The labels on the header button and the front desk in the drawn room.
function renderLoginButtons() {
  const label = storageMode === "local" ? "Front desk" : user ? "Log out" : "Log in";
  $("header-login").textContent = label;
  $("header-login").hidden = storageMode === "local"; // no login here, so nothing to log in to
  document.querySelector(".front-desk .plate").textContent = label;
}

function setLoginMessage(text, isError = false) {
  $("login-message").textContent = text;
  $("login-message").classList.toggle("error", isError);
}

// Turns a failed log-in or sign-up into words for the reader.
function loginProblem(error, how) {
  const known = {
    email_not_confirmed: "Confirm your email first: open the link we sent you, then log in.",
    user_already_exists: "There's already an account with that email. Log in instead.",
    weak_password: "Choose a longer password: at least 6 characters.",
    over_email_send_rate_limit: "We've sent too many emails. Wait a few minutes, then try again.",
    over_request_rate_limit: "Too many tries. Wait a few minutes, then try again.",
  };
  if (known[error.code]) return known[error.code];
  // Supabase sends a status like 400 when it answered; none means it couldn't be reached.
  if (!error.status) return "We couldn't reach the front desk. Check your connection and try again.";
  return how === "login" ? "That didn't work. Check your details and try again." : "We couldn't create your account. Please try again.";
}

let entering = false; // a log-in or sign-up is on its way

async function enter(how) {
  if (entering) return;
  entering = true;
  setLoginMessage(how === "login" ? "Logging in…" : "Creating your account…");
  const email = $("login-email").value.trim();
  const password = $("login-password").value;
  try {
    await connectStorage();
    if (how === "signup" && !(await signUp(email, password))) {
      setLoginMessage("Check your email for a link to confirm your account. Then come back and log in.");
      return;
    }
    if (how === "login") await logIn(email, password);
  } catch (error) {
    console.error(error);
    setLoginMessage(loginProblem(error, how), true);
    return;
  } finally {
    entering = false;
  }

  $("login-password").value = "";
  $("login-dialog").close();
  await setUser(await currentUser());
  // Pick up where they were: save the book they chose, or stay on this page.
  const book = bookAfterLogin;
  bookAfterLogin = null;
  if (book && shelfState === "ready") openDialog(shelf.find((b) => b.key === book.key) || book);
  else if (!document.activeElement || document.activeElement === document.body) {
    // The button that opened the desk was redrawn: focus the front desk, or the page's heading.
    const home = Walk.isWalking() ? ".walk-links .login-button" : ".stage .login-button";
    document.querySelector(currentView === "home" ? home : `#view-${currentView} h1`).focus();
  }
}

$("login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  enter("login");
});

$("signup-button").addEventListener("click", () => {
  if ($("login-form").reportValidity()) enter("signup"); // checks the email and password first
});

$("logout-button").addEventListener("click", async () => {
  try {
    await logOut();
  } catch (error) {
    console.error(error);
    $("logout-message").textContent = "That didn't work. Please try again.";
    return;
  }
  $("login-dialog").close();
  await setUser(null);
});

for (const id of ["login-cancel", "logout-cancel"]) {
  $(id).addEventListener("click", () => $("login-dialog").close());
}

let shelfLoad = null; // the latest openShelf(), so callers can wait for it

// Runs when someone logs in or out, here or in another tab.
function setUser(newUser) {
  // Supabase repeats itself (for example when it renews the login), so skip the same person.
  if ((newUser?.id ?? null) === (user?.id ?? null)) return shelfLoad;
  user = newUser;
  if (!user) {
    // Logging out takes their books, and answers based on them, off the screen.
    $("book-dialog").close();
    forgetLibrarian();
  }
  shelfLoad = openShelf();
  return shelfLoad;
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

let listening = false; // watching for log-ins and log-outs

let loads = 0; // counts openShelf() calls, so an older one that finishes late is ignored

// Loads the saved books, or shows a guest an empty shelf. Also runs when someone presses "Try again".
async function openShelf() {
  const thisLoad = ++loads;
  shelfState = "loading";
  shelf = [];
  folders = [];
  renderShelf();
  renderNext();
  let books = [];
  let names = [];
  let state = "ready";
  try {
    if ((await connectStorage()) === "cloud" && !listening) {
      listening = true;
      user = await currentUser(); // still logged in from last time?
      onUserChange(setUser);
    }
    if (storageMode === "cloud" && !user) {
      state = "guest";
    } else {
      await copyBrowserShelf(); // only the first time this account logs in here
      books = await loadShelf();
      names = withBookFolders(await loadFolders(), books);
    }
  } catch (error) {
    console.error(error);
    state = "failed";
  }
  if (thisLoad !== loads) return; // someone logged in or out meanwhile, and a newer load took over
  shelf = books;
  folders = names;
  shelfState = state;
  renderLoginButtons();
  renderSearch();
  renderShelf();
  renderBookcase();
  renderNext();
  if (shelfState === "ready") fillTopics();
}

async function start() {
  showView(); // the room appears right away, without waiting for the shelf
  renderTopicButtons();
  shelfLoad = openShelf();
  await shelfLoad;
  $("search-input").value = TOPICS[0].name;
  search(TOPICS[0].name);
}

start();
