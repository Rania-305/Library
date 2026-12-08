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
- [ ] They work out that objects are clickable and open one.
- [ ] They find a book and save it with a reason.
- [ ] They open Read Next and can say why the top book was picked.
- [ ] They find their way back to the library.
- [ ] Asked later what they remember, they mention the library itself.

## Features in v1

### 1. Library landing page: new

A full-screen illustrated library at `#home`, the default page. Clicking an object opens a feature:

| Object | Opens |
|---|---|
| Card catalog | `#search` |
| Bookcase | `#shelf` |
| Reading desk | `#next` |
| Front desk | Log in / log out dialog (no route) |

- Opening the site with no route, or an unknown one, shows `#home`. (Today it shows `#search`.)
- All four objects work by mouse, touch and keyboard.
- Every other page has a way back to `#home`, and the browser Back button works.

### 2. Log in and own shelf: new, built last

**Not required for the first tester version.** Until login exists, anyone can save books and use every page. Their shelf stays in their own browser, and no page asks them to log in. The front desk opens a short note saying so. **(Assumption)**

Once login is built:

- People sign up and log in with an email and password.
- Guests can look around and search. Pressing Save asks them to log in.
- After login, the book they were saving opens again. **(Assumption)**
- Guests who open My Shelf or Read Next see a log-in prompt. **(Assumption)**
- Logging in on a second device shows the same shelf.
- Logging out removes that person's books from the screen.

### 3. Search: built, needs restyling

- Typing at least 3 letters searches after a half-second pause; Enter searches right away.
- Results show cover, title, author, year, edition count and the total found (up to 30 books shown).
- Five topic buttons each run a new search. They don't filter the current results. They search Open Library's subject tags, so results stay on topic; "Startups" uses the "entrepreneurship" tag.
- Textbooks and study guides are hidden by default, using Open Library's tags plus giveaway words like "SparkNotes". A "Show textbooks" checkbox brings them back by searching again. Untagged textbooks can still appear.
- Sort by best match, newest, oldest or most editions. Sorting only reorders the books already loaded.

### 4. Save a book: built, needs restyling (database comes with login)

- Choose *Want to read*, *Reading*, *Finished* or *Quit*, an optional folder (existing or new), and an optional one-line reason (140 characters).
- A saved book shows its status in search results. It can be edited or removed.
- Changes are still there after a reload and, once login is built, after logging in again.

### 5. My Shelf and stats: built, needs restyling

- Filter books by status, with a count for each, and by folder. Folders and reasons appear under books.
- Stats show books finished this month, most-read topic, and quit vs. finished percentages.

### 6. Read Next: ranking built, needs restyling; DeepSeek text is new

- Shows one top pick and up to nine more, ranked as described below.
- The top pick shows the rule-based reason immediately, then swaps in DeepSeek's explanation when it arrives.
- DeepSeek explains the pick; it never changes the ranking.
- DeepSeek is called only when someone is on `#next` with at least one saved book, and the pick or their shelf has changed. **(Assumption)** Today `renderNext()` runs after every search, so don't simply put the call there.

## How Read Next scoring works

The rules are in `recommend.js`. Candidates are *Want to read* books plus unsaved books from the latest search the person made. The "Business" search that runs when the site loads doesn't count. Each starts at 0:

| For each saved book that is... | Points |
|---|---|
| Finished, with a shared author | +3 |
| Quit, with a shared author | -3 |

The highest score wins. Ties go to *Want to read* books first, then to the book with more editions. Topics don't affect the ranking or the explanation. Reasons people type don't affect the score; only DeepSeek will use them.

**Known limit:** a book only has a topic if it was found by a search that matched a topic button, such as "Startups". The book keeps that topic when saved. Other books don't count toward the "most-read topic" stat.

## Data and privacy

Each saved book has:

- **From Open Library:** `key`, `title`, `authors`, `year`, `coverId`, `editions`
- **From the user:** `status` (`want`, `reading`, `finished` or `quit`), `folder` (one per book, or none), `reason`
- **Set by the app:** `topic`, from the topic search that found the book, if any; `finishedAt`, the date it was first marked Finished; cleared if the status changes
- **New for the database:** `user_id`, the owner. One row per user per book.

**Rule: each user can read and write only their own rows.** Enforce this with Supabase row level security, not just by hiding things on the page. Test it with two accounts.

**Technical setup:** plain HTML, CSS and JavaScript, hosted on Vercel. The Vercel function `api/ask.js` calls DeepSeek through OpenRouter. Its key lives only in Vercel's environment variables, never in browser code or Git. Supabase handles login and the database when that step is built.

**Known risk:** anyone who finds `/api/ask` can use up the key. Before sharing the site, limit how often it can be called. Once login exists, also require it.

**Save one book at a time.** The comment in `storage.js` says only its two functions need to change, but `saveShelf` replaces the whole shelf. In a database, that could erase books after a failed load or when two devices are open. Add, update or remove single rows instead, which also means changing `updateShelf` in `app.js`.

## When things fail

| Problem | What the user sees | Today |
|---|---|---|
| Open Library is down | A message asking them to search again; the rest of the site works | Built |
| DeepSeek is down or slow | The rule-based reason stays; no error | Rule-based reasons built |
| A save fails | "That didn't save"; the dialog stays open with their text | Built as a browser alert; restyle |
| The shelf won't load | An error with a retry, never an "empty shelf" message | New |
| Login fails | A clear message and another try; guest browsing still works | New |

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

1. **Books already in localStorage:** copy them to the account at first login, or start fresh? Until decided, don't delete them. **(Assumption)** *Needed before step 5.*
2. **What goes to DeepSeek:** people's reasons would go to another company. Is that okay, and should testers be told? Suggested: send only book titles, authors, statuses and reasons, never names or emails. **(Assumption)** *Needed before step 3.*
3. **Deadline:** due soon; exact date not given.
4. **Old books:** marking any book Finished dates it today, so logging past reads inflates "finished this month". Leave it, or ask for a date?
