// Login, and where the shelf and its folders are saved.
//
// On the live site: Supabase. People log in with an email and password, and their books
// are rows in its database. Row level security (supabase/schema.sql) lets each person
// read and write only their own rows.
// Opened from a file or localhost, where there are no Supabase settings: this browser's
// localStorage, with no login, so the site can still be checked by hand.
//
// Every function is async, because talking to a database takes time.
// Books are saved and removed one at a time. Replacing the whole shelf at once could
// erase books after a failed load, or when two devices are open.
//
// A saved book looks like:
// { key, title, authors, year, coverId, editions,   <- from Open Library
//   topic, tagged,                                  <- topic from Open Library's tags, or ""; tagged is true once checked
//   status, folder, reason, finishedAt }            <- from the user

const SHELF_KEY = "library-shelf";
const FOLDERS_KEY = "library-folders"; // a list of names, so a folder can exist with no books

let db = null;          // the Supabase client, once connected
let storageMode = null; // "cloud" (Supabase, with login) or "local" (this browser, no login)
let connecting = null;  // the connection being made, so it's only made once

// ---------- Connecting ----------

// Finds out where to save. Returns "cloud" or "local". If it fails, the next call tries again.
function connectStorage() {
  connecting ||= connect().catch((error) => {
    connecting = null;
    throw error;
  });
  return connecting;
}

async function connect() {
  const onComputer = location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname);
  let settings = null;
  // A page opened from a file can't ask for /api/config, so don't try.
  if (location.protocol !== "file:") {
    try {
      const response = await fetch("/api/config", { signal: AbortSignal.timeout(10000) });
      if (response.ok) settings = await response.json();
    } catch (error) {
      if (!onComputer) throw error; // on the live site, this is a real failure
    }
  }
  if (!settings?.url || !settings?.key) {
    if (!onComputer) throw new Error("No Supabase settings: check Vercel's environment variables");
    storageMode = "local";
  } else {
    db = supabase.createClient(settings.url, settings.key); // supabase comes from vendor/supabase.min.js
    storageMode = "cloud";
  }
  return storageMode;
}

// ---------- Login ----------

// The logged-in user ({ id, email, ... }), or null for a guest or in local mode.
async function currentUser() {
  if (storageMode !== "cloud") return null;
  const { data } = await db.auth.getSession();
  return data.session?.user || null;
}

// Proves who is asking, for api/ask.js. null for a guest.
async function accessToken() {
  if (storageMode !== "cloud") return null;
  const { data } = await db.auth.getSession();
  return data.session?.access_token || null;
}

// Calls back with the user (or null) whenever someone logs in or out, in this tab or another.
function onUserChange(callback) {
  if (storageMode !== "cloud") return;
  // Supabase asks not to call it from inside this listener, so wait a moment first.
  db.auth.onAuthStateChange((event, session) => setTimeout(() => callback(session?.user || null)));
}

async function logIn(email, password) {
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

// Returns true if they're logged in now, or false if they must confirm their email first.
async function signUp(email, password) {
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: location.origin + location.pathname }, // the email's link comes back here
  });
  if (error) throw error;
  return Boolean(data.session);
}

// Logs out on this device only.
async function logOut() {
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
}

// ---------- Changing saved books into database rows and back ----------

function toRow(book, userId, savedAt = new Date()) {
  return {
    user_id: userId,
    key: book.key,
    title: book.title,
    authors: book.authors || [],
    year: book.year || null,
    cover_id: book.coverId || null,
    editions: book.editions || 0,
    topic: book.topic || "",
    tagged: Boolean(book.tagged),
    status: book.status,
    folder: book.folder || "",
    reason: book.reason || "",
    finished_at: book.finishedAt || null,
    saved_at: savedAt.toISOString(),
  };
}

function fromRow(row) {
  return {
    key: row.key,
    title: row.title,
    authors: row.authors,
    year: row.year,
    coverId: row.cover_id,
    editions: row.editions,
    topic: row.topic,
    tagged: row.tagged,
    status: row.status,
    folder: row.folder,
    reason: row.reason,
    finishedAt: row.finished_at,
  };
}

// Supabase reports problems in the answer instead of failing, so turn them into failures.
function check({ data, error }) {
  if (error) throw error;
  return data;
}

async function userId() {
  const user = await currentUser();
  if (!user) throw new Error("Not logged in");
  return user.id;
}

// ---------- localStorage ----------

// If the saved data can't be read, this fails on purpose. Returning an empty
// shelf instead would make the page say the shelf is empty.
function readLocal(name) {
  return JSON.parse(localStorage.getItem(name)) || [];
}

function writeLocal(name, list) {
  localStorage.setItem(name, JSON.stringify(list));
}

// ---------- The shelf ----------

// The user's books, the most recently saved first.
async function loadShelf() {
  if (storageMode === "local") return readLocal(SHELF_KEY);
  const rows = check(await db.from("books").select("*").order("saved_at", { ascending: false }));
  return rows.map(fromRow);
}

// Adds a book, or changes one already saved. It moves to the front of the shelf.
async function saveBook(book) {
  if (book.folder) await addFolder(book.folder);
  if (storageMode === "local") {
    writeLocal(SHELF_KEY, [book, ...readLocal(SHELF_KEY).filter((b) => b.key !== book.key)]);
    return;
  }
  check(await db.from("books").upsert(toRow(book, await userId())));
}

async function removeBook(key) {
  if (storageMode === "local") {
    writeLocal(SHELF_KEY, readLocal(SHELF_KEY).filter((b) => b.key !== key));
    return;
  }
  check(await db.from("books").delete().eq("key", key));
}

// topics: a Map of book key to topic. Changes only the topic, so the shelf's order stays.
async function saveTopics(topics) {
  if (storageMode === "local") {
    writeLocal(SHELF_KEY, readLocal(SHELF_KEY).map((b) => (topics.has(b.key) ? { ...b, topic: topics.get(b.key), tagged: true } : b)));
    return;
  }
  // One request per topic, for all the books with it.
  for (const topic of new Set(topics.values())) {
    const keys = [...topics].filter(([, t]) => t === topic).map(([key]) => key);
    check(await db.from("books").update({ topic, tagged: true }).in("key", keys));
  }
}

// ---------- Folders ----------

// Folder names, A to Z. Folders named on books are added by app.js.
async function loadFolders() {
  if (storageMode === "local") return readLocal(FOLDERS_KEY);
  const rows = check(await db.from("folders").select("name").order("name"));
  return rows.map((row) => row.name);
}

async function addFolder(name) {
  if (storageMode === "local") {
    const names = readLocal(FOLDERS_KEY);
    if (!names.includes(name)) writeLocal(FOLDERS_KEY, [...names, name].sort((a, b) => a.localeCompare(b)));
    return;
  }
  check(await db.from("folders").upsert({ user_id: await userId(), name }, { ignoreDuplicates: true }));
}

// Deletes a folder. Its books stay on the shelf, with no folder.
async function removeFolder(name) {
  if (storageMode === "local") {
    writeLocal(SHELF_KEY, readLocal(SHELF_KEY).map((b) => (b.folder === name ? { ...b, folder: "" } : b)));
    writeLocal(FOLDERS_KEY, readLocal(FOLDERS_KEY).filter((f) => f !== name));
    return;
  }
  check(await db.from("books").update({ folder: "" }).eq("folder", name));
  check(await db.from("folders").delete().eq("name", name));
}

// ---------- First login ----------

// Books saved in this browser before login existed are copied to the first account that
// logs in here, if that account has no books yet. Only once per browser, because they
// belong to one person. The browser's copy is kept.
const COPIED_KEY = "library-copied";

async function copyBrowserShelf() {
  if (storageMode !== "cloud") return;
  if (localStorage.getItem(COPIED_KEY)) return;
  const id = await userId();

  let books, names;
  try {
    books = readLocal(SHELF_KEY);
    names = readLocal(FOLDERS_KEY);
  } catch (error) {
    console.error(error); // the browser's copy can't be read, so there's nothing to copy
    return;
  }

  if (books.length || names.length) {
    const answer = await db.from("books").select("key", { count: "exact", head: true });
    if (answer.error) throw answer.error;
    if (!answer.count) {
      const allNames = [...new Set([...names, ...books.map((b) => b.folder).filter(Boolean)])];
      if (allNames.length) check(await db.from("folders").upsert(allNames.map((name) => ({ user_id: id, name })), { ignoreDuplicates: true }));
      // One second apart, so the shelf keeps its order (the first book is the newest).
      const now = Date.now();
      if (books.length) check(await db.from("books").upsert(books.map((b, i) => toRow(b, id, new Date(now - i * 1000)))));
    }
  }
  localStorage.setItem(COPIED_KEY, "yes");
}
