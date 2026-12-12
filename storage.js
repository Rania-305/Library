// Where the shelf and its folders are saved. For now: this browser's localStorage.
//
// TODO (login + database): only these functions need to change. They are
// already async, because talking to a database takes time.
//
// A saved book looks like:
// { key, title, authors, year, coverId, editions,   <- from Open Library
//   topic, tagged,                                  <- topic from Open Library's tags, or ""; tagged is true once checked
//   status, folder, reason, finishedAt }            <- from the user

const SHELF_KEY = "library-shelf";
const FOLDERS_KEY = "library-folders"; // a list of names, so a folder can exist with no books

async function loadShelf() {
  // If the saved data can't be read, this fails on purpose. Returning an empty
  // shelf instead would let the next save erase the real one.
  return JSON.parse(localStorage.getItem(SHELF_KEY)) || [];
}

async function saveShelf(shelf) {
  localStorage.setItem(SHELF_KEY, JSON.stringify(shelf));
}

async function loadFolders() {
  return JSON.parse(localStorage.getItem(FOLDERS_KEY)) || [];
}

async function saveFolders(folders) {
  localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
}
