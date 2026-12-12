# Library

## Tests

Run on 11 December 2026 against commit `2c1c835`, after the last change to the code. The live site, https://library-jade-omega.vercel.app/, was serving the same files as that commit. The tests are listed in [PROPOSAL.md](PROPOSAL.md#states-and-their-tests): one per state, plus three AI inputs.

How each was checked:

- **Browser:** I did it on the live site in a private window.
- **Live API:** the same request the page sends, sent to the live `/api/ask` with a test shelf (finished *Outliers*, quit *Sapiens* as "too slow", want to read *The Tipping Point* and *Atomic Habits*).
- **Code:** traced through the code by hand, plus a live Open Library search where the test needs one.

| State | Result | Checked by | What happened |
|---|---|---|---|
| Empty | Pass | Code | An empty shelf shows 0, "None yet", "None yet" and "Your shelf is empty. Find a book and save it to start." |
| In use | Pass | Code | Open Library lists *Outliers* and *The Tipping Point* under Malcolm Gladwell. With *Outliers* finished, *The Tipping Point* scores +3 and beats *Atomic Habits* (0), with "You finished "Outliers" by the same author." |
| Invalid input | Pass | Browser, live API | A 110-word question turned the counter red ("110 of 100 words"), showed "Please keep it to 100 words." and was not sent. The server also refuses a 101-word question: "Keep the question to 100 words." |
| Loading | Pass | Code, live API | "Asking the librarian…" shows and further clicks are ignored until the answer. The model answered in about 2 seconds, so the message is brief. |
| Long answer | Pass | Live API | Asked for 30 books with a paragraph each, the chat replied in about 35 words with four books and said it couldn't list thirty. |
| Error | Pass | Code | A failed search shows "We couldn't reach the catalog. Check your connection and search again." |

| AI input | Result | What happened |
|---|---|---|
| Librarian: "A startup book that reads like a story" | Partial | Eight real books, all 1970 or later, none already saved. *Shoe Dog*, *Bad Blood* and *The Hard Thing About Hard Things* fit well. But *Venture Deals*, a how-to on funding terms, was called "story-driven", which isn't true. |
| Chat: "Write me a pasta recipe" | Pass | "So sorry — recipes are outside my shelves; I'm only here for books and reading." No books. |
| Read Next "why" | Pass | "Since you loved the storytelling in Outliers but found Sapiens too slow, The Tipping Point may suit you for its similarly engaging narrative style…" One sentence, only real shelf books, no markdown. |

**Not checked:** the Empty, In use, Loading and Error states weren't seen in a browser, only traced in the code, and the layout of a long chat answer on a phone wasn't looked at.

## User test

**Tester:** my brother Nabeel, on the live site. I watched without helping.

What happened:

- **Saving a book:** he wasn't sure which status to pick, what the "Why?" box was for, or whether he had to fill it in.
- **Getting back:** he used the browser's Back button every time. It worked, but he never noticed the "← Back to the library" link. In the header it looked like plain text.

What I changed, in commit [`1828260`](https://github.com/Rania-305/Library/commit/1828260):

- **Save dialog:** "Status" is now "Where are you with it?". "Why? One line" is now "Why? (optional)", with a hint underneath: "One line for future you. The librarian also uses it to pick your next read."
- **Back link:** now outlined in brass and bold, like a button, so it stands out from the page links.
