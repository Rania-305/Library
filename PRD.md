# Library: product requirements

This file says what to build. [DESIGN.md](DESIGN.md) says how it looks. If this file and [PROPOSAL.md](PROPOSAL.md) disagree, follow this one. **(Assumption)** marks anything the owner hasn't confirmed.

## What it is

A personal library website you enter by walking into a classic university library. You find books, record why you loved or quit them, and get a pick for what to read next.

**The problem:** popular recommendation apps push what's popular, so Islamic history, Seerah and some business books are hard to find. It's also easy to forget what you thought of a book, so the next pick ends up random.

**Who it's for:** the owner first, then friends and family who will test it.

## What success means

Testers love the experience, and walking into the library feels memorable. **When two goals conflict, the experience wins.**

Watch a tester use the site without helping them:

- [ ] They react to the library, or explore it, before being told what to do.
- [ ] They work out that objects are clickable and open one.
- [ ] They find a book, log in and save it with a reason.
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

### 2. Log in and own shelf: new

Today there is no login; the shelf is saved in one browser.

- Guests can look around and search. Pressing Save asks them to log in.
- After login, the book they were saving opens again. **(Assumption)**
- Guests who open My Shelf or Read Next see a log-in prompt. **(Assumption)**
- Logging in on a second device shows the same shelf.
- Logging out removes that person's books from the screen.

### 3. Search: built, needs restyling

- Typing at least 3 letters searches after a half-second pause; Enter searches right away.
- Results show cover, title, author, year, edition count and the total found (up to 30 books shown).
- Five topic buttons each run a new search. They don't filter the current results.
- Sort by best match, newest, oldest or most editions. Sorting only reorders the books already loaded.

### 4. Save a book: built, needs the database and restyling

- Choose *Want to read*, *Reading*, *Finished* or *Quit*, a topic, and an optional one-line reason (140 characters).
- A saved book shows its status in search results. It can be edited or removed.
- Changes are still there after a reload and a new login. (Reload works today, on one device.)

### 5. My Shelf and stats: built, needs login and restyling

- Filter books by status, with a count for each. Reasons appear under books.
- Stats show books finished this month, most-read topic, and quit vs. finished percentages.

### 6. Read Next: ranking built, needs login and restyling; DeepSeek text is new

- Shows one top pick and up to nine more, ranked as described below.
- The top pick shows the rule-based reason immediately, then swaps in DeepSeek's explanation when it arrives.
- DeepSeek explains the pick; it never changes the ranking.
- DeepSeek is called only when a logged-in user is on `#next` and the pick or their shelf has changed. **(Assumption)** Today `renderNext()` runs after every search, so don't simply put the call there.

## How Read Next scoring works

The rules are in `recommend.js`. Candidates are *Want to read* books plus unsaved books from the latest search. Each starts at 0:

| For each saved book that is... | Points |
|---|---|
| Finished, with a shared author | +3 |
| Quit, with a shared author | -3 |
| Finished or Reading, in the same topic | +1, up to +3 total |

The highest score wins, and more editions breaks ties. Reasons people type don't affect the score; only DeepSeek will use them.

**Known limit:** a search result only has a topic if the search matched a topic button, such as "Seerah". Other results can't earn topic points until saved with a topic.

## Data and privacy

Each saved book has:

- **From Open Library:** `key`, `title`, `authors`, `year`, `coverId`, `editions`
- **From the user:** `status` (`want`, `reading`, `finished` or `quit`), `topic`, `reason`
- **Set by the app:** `finishedAt`, the date it was first marked Finished; cleared if the status changes
- **New for the database:** `user_id`, the owner. One row per user per book.

**Rule: each user can read and write only their own rows.** Enforce this with Supabase row level security, not just by hiding things on the page. Test it with two accounts.

**Technical setup:** plain HTML, CSS and JavaScript, with Supabase for login, the database and one Edge Function. The function checks that the caller is logged in, then calls DeepSeek. The DeepSeek key lives only in Supabase secrets, never in browser code or Git.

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
3. Supabase login, database and row level security.
4. Guest rules and log-in prompts.
5. Edge Function and DeepSeek explanation.
6. Failure checks, then the tester checklist.

## Open questions for the owner

1. **Login method:** email link, password or Google? *Needed before step 3.*
2. **Books already in localStorage:** copy them to the account at first login, or start fresh? Until decided, don't delete them. **(Assumption)** *Needed before step 3.*
3. **What goes to DeepSeek:** people's reasons would go to another company. Is that okay, and should testers be told? Suggested: send only book titles, authors, topics, statuses and reasons, never names or emails. **(Assumption)** *Needed before step 5.*
4. **Hosting:** where will the site live? *Needed before testers can use it, and for login links to work.*
5. **Deadline:** when is it due, and when do testers start?
6. **Old books:** marking any book Finished dates it today, so logging past reads inflates "finished this month". Leave it, or ask for a date?
