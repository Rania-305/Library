// Where the shelf is saved. For now: this browser's localStorage.
//
// TODO (login + database): only these two functions need to change. They are
// already async, because talking to a database takes time.
//
// A saved book looks like:
// { key, title, authors, year, coverId, editions,   <- from Open Library
//   topic,                                          <- from the search that found it, if any
//   status, folder, reason, finishedAt }            <- from the user

const SHELF_KEY = "library-shelf";

async function loadShelf() {
  // If the saved data can't be read, this fails on purpose. Returning an empty
  // shelf instead would let the next save erase the real one.
  return JSON.parse(localStorage.getItem(SHELF_KEY)) || [];
}

async function saveShelf(shelf) {
  localStorage.setItem(SHELF_KEY, JSON.stringify(shelf));
}
