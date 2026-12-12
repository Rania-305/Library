# Library

A personal library website you enter by walking into a 3D university library. You search for books, save them with a status and a one-line reason (why you loved or quit it), and get a pick for what to read next based on what you've finished and quit.

**Live site:** https://library-jade-omega.vercel.app/

I built it because the books I want to read, like some on business and startups, are hard to find through recommendation apps that push whatever's popular, and because I forget what I thought of a book a few months later. [PROPOSAL.md](PROPOSAL.md) has the full story.

## What it does

- **The library:** a 3D room you walk around with WASD, the arrow keys or touch. Doors lead to Search, My Shelf and Read Next. A bar at the bottom links to everything, so walking is never required. If 3D can't run, or you prefer less motion, a drawn room with clickable furniture shows instead.
- **Search:** books from the [Open Library Search API](https://openlibrary.org/dev/docs/api/search), with topic buttons, sorting, pages of 30, and textbooks and pre-1970 books hidden unless you ask for them.
- **Save a book:** as *Want to read*, *Reading*, *Finished* or *Quit*, with an optional folder and reason.
- **My Shelf:** your books, filtered by status or folder, and stats: books finished this month, most-read topic, and quit vs. finished.
- **Read Next:** ranks your *Want to read* books. Books by authors you finished go up; books by authors you quit go down. An AI librarian (DeepSeek) explains the top pick and can suggest new books, which the site checks against Open Library first.
- **Log in:** an email and password account at the front desk, so your shelf follows you to any device. Guests can walk around and search; saving a book asks them to log in.

## How it's built

Plain HTML, CSS and JavaScript, with no build step. [AGENTS.md](AGENTS.md) maps every file.

- **Vercel** hosts the site and runs two small server functions: `api/ask.js` sends questions to DeepSeek (through OpenRouter) so the key stays out of the browser, and `api/config.js` tells the page where the Supabase project is.
- **Supabase** handles login and stores each person's books. Row level security (rules inside the database) lets each person read and change only their own rows. The rules are in [supabase/schema.sql](supabase/schema.sql).

## Run it on your computer

Open `index.html` in a browser. Login and the AI librarian only work on the live site, so here the site saves your books in that browser instead, with no login.

## Set it up on Vercel and Supabase

1. **Vercel settings** (Project > Settings > Environment Variables):
   - `Open_router`: the OpenRouter key for DeepSeek.
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY`: added by Vercel's Supabase integration. The site also accepts the `NEXT_PUBLIC_` and `PUBLISHABLE_KEY` versions of these names. Never use the `service_role` or secret key here: it skips row level security, so `api/config.js` refuses it.
2. **Database:** in Supabase, open SQL Editor > New query, paste in [supabase/schema.sql](supabase/schema.sql), and run it. It creates the `books` and `folders` tables and their row level security rules.
3. **Email links:** in Supabase, under Authentication > URL Configuration, set the Site URL to the live site and add it under Redirect URLs. The link in the "confirm your email" message goes there.
4. **Rate limit:** add a rate limit for `/api/ask` in Vercel's Firewall settings. Only logged-in people can use it, but anyone can make an account.

The first account to log in on a browser gets a copy of any books saved there before login existed. The browser keeps its own copy too.

## Tests

Run on 11 December 2026 against commit `2c1c835`, after the last change to the code. Login was added later, so these tests don't cover it. The live site, https://library-jade-omega.vercel.app/, was serving the same files as that commit. The tests are listed in [PROPOSAL.md](PROPOSAL.md#states-and-their-tests): one per state, plus three AI inputs.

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

**Tester:** my brother Nabeel, on the live site on 12/11. I watched without helping.

What happened:

- **Saving a book:** he wasn't sure which status to pick, what the "Why?" box was for, or whether he had to fill it in.
- **Getting back:** he used the browser's Back button every time. It worked, but he never noticed the "← Back to the library" link. In the header it looked like plain text.

What I changed, in commit [`1828260`](https://github.com/Rania-305/Library/commit/1828260):

- **Save dialog:** "Status" is now "Where are you with it?". "Why? One line" is now "Why? (optional)", with a hint underneath: "One line for future you. The librarian also uses it to pick your next read."
- **Back link:** now outlined in brass and bold, like a button, so it stands out from the page links.

## AI output I didn't accept as-is

### The save dialog's wording: commit [`1828260`](https://github.com/Rania-305/Library/commit/1828260)

The AI wrote the save dialog with a heading that just said "Status" and a box labeled "Why? One line". I didn't question it at first, because it made sense to me. But I'd written the PRD, so of course I knew what "Why?" meant.

I found out it wasn't clear when I watched my brother use the live site without helping him. He got stuck right at the save dialog: he didn't know which status to pick, what the "Why?" box was for, or whether he had to fill it in. He also never noticed the "← Back to the library" link and used the browser's Back button every time.

So I changed "Status" to "Where are you with it?", relabeled the box "Why? (optional)", and added a line under it saying what it's for: "One line for future you. The librarian also uses it to pick your next read." I also made the back link look like a button. Claude made the edits, but the changes came from watching him.

### The API key's name: commit [`d547436`](https://github.com/Rania-305/Library/commit/d547436)

The AI wrote `api/ask.js` to read the DeepSeek key from a Vercel setting called `OPENROUTER_API_KEY` (in commit `1458d18`). But in Vercel, I'd saved my key under the name `Open_router`. The code looks a setting up by its exact name, so it would have found nothing, and every question to the librarian would have failed.

I changed that one line myself to `process.env.Open_router`, and later updated AGENTS.md to match. To check it worked, I sent the live `/api/ask` the test questions in the Tests section above. The chat and the "why this one" explanation both answered.
