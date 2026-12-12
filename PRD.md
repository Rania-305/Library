# Library: product requirements

This file says what to build. [DESIGN.md](DESIGN.md) says how it looks. If this file and [PROPOSAL.md](PROPOSAL.md) disagree, follow this one. **(Assumption)** marks anything the owner hasn't confirmed.

## What it is

A personal library website you enter by walking into a classic university library. You find books, record why you loved or quit them, and get a pick for what to read next.

**The problem:** popular recommendation apps push what's popular, so more specific books, such as some on business and startups, are hard to find. It's also easy to forget what you thought of a book, so the next pick ends up random.

**Who it's for:** the owner first, then friends and family who will test it.

## What success means

Testers love the experience, and walking into the library feels memorable. **When two goals conflict, the experience wins.**

Watch a tester use the site without helping them:

- [ ] They react to the library, or explore it, before being told what to do.
- [ ] They work out how to walk, and go through a door.
- [ ] They find a book and save it with a reason.
- [ ] They open Read Next and can say why the top book was picked.
- [ ] They find their way back to the library.
- [ ] Asked later what they remember, they mention the library itself.

## Features in v1

### 1. Library landing page: built

A full-screen 3D library at `#home`, the default page. You walk around it and go through a door to open a feature. If 3D can't run, the device asks for reduced motion, or the person prefers it, a drawn room with clickable objects shows instead.

| Opens | In the 3D library | In the drawn room |
|---|---|---|
| `#search` | Search door | Card catalog |
| `#shelf` | My Shelf door | Bookcase |
| `#next` | Read Next door | Reading desk |
| Log in / log out dialog (no route) | Front desk | Front desk |

- Links to all four are always on screen in 3D, so walking is never required.
- Opening the site with no route, or an unknown one, shows `#home`.
- All four work, in both rooms, by mouse, touch and keyboard.
- Every other page has a way back to `#home`, and the browser Back button works.

### 2. Log in and own shelf: built

The front desk (in both rooms, the 3D bar and the header) opens the log-in dialog.

- People sign up and log in with an email and password. Supabase sends a link to confirm the email first.
- Guests can look around and search. Pressing Save asks them to log in.
- After login, the book they were saving opens again.
- Guests who open My Shelf or Read Next see a log-in prompt.
- Guests can't use the librarian box or the chat corner; both ask them to log in.
- Logging in on a second device shows the same shelf.
- Logging out (on this device only) removes that person's books, the librarian's answers and the chat from the screen.
- The first account to log in on a browser gets a copy of any books saved there before login existed, if that account has none yet. The browser keeps its copy.
- Opened from a file, with no Supabase settings, the site works as before login: no login, and the shelf stays in that browser. The front desk says so.

### 3. Search: built

- Typing at least 3 letters searches after a half-second pause; Enter searches right away.
- Results show cover, title, author, year, edition count and the total found.
- Results come 30 to a page, with Previous and Next buttons when there is more than one page.
- Five topic buttons each run a new search. They don't filter the current results. They search Open Library's subject tags, so results stay on topic; "Startups" uses the "entrepreneurship" tag. They leave out books tagged as fiction, and alternate popular books from the last 10 years with popular older ones. "Popular" means saved by many Open Library readers.
- Typed searches start from Open Library's best matches, then favor books with more readers, newer books, books with many editions, and exact title matches.
- Textbooks and study guides are hidden by default, using Open Library's tags plus giveaway words like "SparkNotes". A "Show textbooks" checkbox brings them back by searching again. Untagged textbooks can still appear.
- Books first published before 1970 are hidden by default, the same cutoff Read Next uses. A "Show books before 1970" checkbox brings them back by searching again. Books with no known year always appear.
- Sort by best match, newest, oldest or most editions. Sorting only reorders the page on screen.

### 4. Save a book: built

- Choose *Want to read*, *Reading*, *Finished* or *Quit*, an optional folder (existing or new), and an optional one-line reason (140 characters).
- A saved book shows its status in search results. It can be edited or removed.
- Changes are still there after a reload and, once login is built, after logging in again.

### 5. My Shelf and stats: built

- Filter books by status, with a count for each, and by folder. Folders and reasons appear under books.
- Stats show books finished this month, most-read topic, and quit vs. finished percentages.

### 6. Read Next: built

- Shows one top pick and up to nine more, ranked as described below.
- The top pick shows the rule-based reason immediately, then swaps in DeepSeek's explanation when it arrives.
- DeepSeek explains the top pick; it never changes this ranking. It can suggest other books through the librarian (features 7 and 8).
- The explanation is requested only when someone is on `#next`, has at least one book that isn't *Want to read* (otherwise there's no history to explain from, and the rule-based reason stays), and the pick or their shelf has changed. `renderNext()` also runs after every save, on any page, so it checks the route before asking.

### 7. Ask the librarian: built

A box at the top of Read Next, for finding books the ranking can't.

- People type what they're in the mood for, or leave it blank to go by their shelf. With no question and no saved books, it asks for one or the other.
- DeepSeek suggests eight books from the question, the shelf and people's reasons.
- The site looks them up in Open Library and drops any it can't find (models sometimes invent books) and any already saved. Up to five are shown, each with a reason and a Save button.
- Books first published before 1970 go last, so they may miss the five, unless the person asks for literature, classics, poetry, plays, or older books or authors. DeepSeek decides whether they did.
- The ranked list stays below, and still works if DeepSeek is down.

### 8. Chat corner: built

An "Ask a librarian" button in the corner of every page opens a small chat about books.

- Each question can be up to 100 words, with a live word count. Longer ones aren't sent.
- The librarian only talks about books. Its suggestions are checked, ordered and can be saved, as in feature 7.
- The chat remembers recent messages until the page is reloaded. It isn't stored.

## How Read Next scoring works

The rules are in `recommend.js`. Candidates are the books saved as *Want to read*; search results never appear unless saved. Each starts at 0:

| For each saved book that is... | Points |
|---|---|
| Finished, with a shared author | +3 |
| Quit, with a shared author | -3 |

Books first published before 1970 rank below all others, whatever their score; books with no known year don't count as old. Within each group, the highest score wins. Ties go to the book with more editions. Topics don't affect the ranking or the explanation. Reasons people type don't affect the score; only DeepSeek uses them.

**Most-read topic:** the most common topic among *Reading* and *Finished* books. Each saved book gets one topic from its Open Library subject tags, however it was found; the rules are in `recommend.js`. **Known limit:** books with missing or unusual tags get no topic and don't count.

## Data and privacy

Each saved book has:

- **From Open Library:** `key`, `title`, `authors`, `year`, `coverId`, `editions`
- **From the user:** `status` (`want`, `reading`, `finished` or `quit`), `folder` (one per book, or none), `reason`
- **Set by the app:** `topic`, from the book's Open Library subject tags, if any fit; `tagged`, whether those tags have been checked; `finishedAt`, the date it was first marked Finished; cleared if the status changes
- **In the database:** `user_id`, the owner, and `saved_at`, so the shelf shows the newest first. One row per user per book, in the `books` table. Folder names are in a `folders` table, so a folder can exist with no books.

**Rule: each user can read and write only their own rows.** Enforced with Supabase row level security, not just by hiding things on the page. The rules are in `supabase/schema.sql`. Test it with two accounts.

**Technical setup:** plain HTML, CSS and JavaScript, hosted on Vercel. The Vercel function `api/ask.js` calls DeepSeek through OpenRouter. Its key lives only in Vercel's environment variables, never in browser code or Git. Supabase handles login and the database. `api/config.js` gives the page the Supabase project URL and public (anon) key from Vercel's settings; it refuses to send a key that skips row level security.

**Known risk:** anyone who finds `/api/ask` could use up the key. It now answers only logged-in users, and allows each visitor 15 calls a minute, but anyone can make an account, and Vercel may run several copies that count separately. Before sharing the site, also add a rate limit in Vercel's Firewall settings.

**Save one book at a time.** `storage.js` adds, changes or removes single rows, never the whole shelf, so a failed load or a second open device can't erase books.

## When things fail

| Problem | What the user sees | Today |
|---|---|---|
| Open Library is down | A message asking them to search again (turning pages keeps the current page, so they can retry); the rest of the site works | Built |
| DeepSeek is down or slow (top pick) | The rule-based reason stays; no error | Built |
| DeepSeek is down or slow (librarian, chat) | A message to try again; their question is kept | Built |
| Someone asks too often | "The librarian is busy. Wait a minute, then try again." | Built |
| A save fails | "That didn't save"; the dialog stays open with their text | Built |
| The shelf won't load | An error with a retry, never an "empty shelf" message | Built |
| Login fails | A clear message and another try; guest browsing still works | Built |
| A guest asks the librarian | "Log in at the front desk to ask the librarian."; their question is kept | Built |

## Not in v1

- Shared group shelf (a later idea)
- Anything else not listed under Features

## Build order

**(Assumption)** The landing page comes first because the experience matters most. Finish and test each step before the next.

1. Landing page and routes.
2. Restyle Search, My Shelf and Read Next.
3. DeepSeek explanation through `api/ask.js`.
4. Put the site on Vercel. Run the failure checks, then the tester checklist. **This is the first tester version.**
5. If time allows: Supabase login (email and password), database and row level security.
6. Guest rules and log-in prompts.

## Open questions for the owner

1. ~~**Books already in localStorage:** copy them to the account at first login, or start fresh?~~ **Decided:** copy them to the first account that logs in on that browser, and keep the browser's copy.
2. **What goes to DeepSeek:** people's reasons would go to another company. The librarian box and chat now tell people this. Is that okay? The site sends only their questions, book titles, authors, statuses and reasons, never names or emails. **(Assumption)** *Needed before step 3.*
3. **Deadline:** due soon; exact date not given.
4. **Old books:** marking any book Finished dates it today, so logging past reads inflates "finished this month". Leave it, or ask for a date?
