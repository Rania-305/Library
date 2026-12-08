// Where the shelf is saved. For now: this browser's localStorage.
//
// TODO (login + database): only these two functions need to change. They are
// already async, because talking to a database takes time.
//
// A saved book looks like:
// { key, title, authors, year, coverId, editions,   <- from Open Library
//   status, topic, reason, finishedAt }             <- from the user

const SHELF_KEY = "library-shelf";

async function loadShelf() {
  try {
    return JSON.parse(localStorage.getItem(SHELF_KEY)) || [];
  } catch {
    return []; // saved data was unreadable
  }
}

async function saveShelf(shelf) {
  localStorage.setItem(SHELF_KEY, JSON.stringify(shelf));
}
