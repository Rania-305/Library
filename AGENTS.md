# Rules for AI agents

A personal library site in plain HTML, CSS and JavaScript. The owner is a student learning web development.

## Hard rules

1. **Never commit without the owner's explicit approval.** Approval covers that one commit only.
2. **Build what PRD.md says. Follow DESIGN.md for anything visual.**
3. **Ask first before:**
   - pushing or deploying
   - deleting or renaming files, or rewriting large parts of existing ones
   - adding a feature that isn't in PRD.md
   - changing PRD.md or DESIGN.md
4. **Never put secret keys in browser code or git.** This means the DeepSeek key and Supabase's `service_role` key. Supabase's public (anon) key may be in the browser only with row level security on, so each user can access only their own rows.

## Which document to read

- Adding or changing behavior: PRD.md
- Changing anything visible (layout, color, type, motion, wording): DESIGN.md
- Why the project exists: PROPOSAL.md

If they conflict, follow the owner's latest message, then AGENTS.md, then PRD.md (what) and DESIGN.md (look), then PROPOSAL.md. If the conflict matters, ask.

## Stack and routes

- No build step. Scripts are plain `<script>` tags that share globals, in this order: `storage.js`, `recommend.js`, `app.js`.
- Book data: Open Library Search API, no key.
- Hosting: Vercel. It also runs `api/ask.js`, which calls DeepSeek so the key stays out of the browser.
- Build last, not a priority: Supabase email and password login, and the database.

| Route | Screen | Opened from the landing page by |
|---|---|---|
| `#home` | Landing page, the default | |
| `#search` | Search | Card catalog |
| `#shelf` | My shelf | Bookcase |
| `#next` | Read next | Reading desk |
| no route | Log in / log out dialog (not built) | Front desk |

## File map

- `index.html`: the page's fixed structure. Each screen is a `<section id="view-NAME">`; also holds the save/edit dialog.
- `app.js`: everything on the page: search requests, drawing screens, the dialog, switching routes (`showView`).
- `recommend.js`: Read Next scores (tune in `POINTS`), shelf stats, the "why this one" text.
- `storage.js`: loads and saves the shelf (now in localStorage). Its top comment defines a saved book's fields.
- `style.css`: all styling. Colors and fonts are variables in `:root`.
- `api/ask.js`: the Vercel function that sends a prompt to DeepSeek. Its key comes from Vercel's `OPENROUTER_API_KEY` setting.

## Keep these patterns

- Show API and user text with `textContent` or `make()`, never `innerHTML`, so it can't run as code.
- Only `storage.js` reads or writes the shelf. Keep its functions async. When adding the database, save one book at a time (see PRD.md); don't just swap the insides of `saveShelf`.
- `recommend.js` never touches the page. It takes data in and returns data.
- Change the shelf only through `updateShelf()`: it saves first, then redraws every screen. The database work will change its insides.
- Search waits 500 ms after typing stops and cancels the older request. Never send one per letter.
- Keep the loading, empty and error messages, and the fallbacks for missing covers, authors and years.

## Check every change by hand

There are no automated tests. Open `index.html` in a browser (`api/ask.js` only runs on Vercel, so the DeepSeek text won't work this way). Each address has its own saved shelf. Then:

1. Try what you changed, then the basics: search, save a book, edit it, remove it, reload. The shelf should survive the reload. Use a test book; don't remove the owner's.
2. Look for red errors in the browser console.
3. Use only the keyboard: Tab reaches everything, focus is visible, Enter works, Escape closes dialogs.
4. Set the window to 375px wide: no sideways scrolling, nothing cut off.

## When you finish

Tell the owner, in plain language that explains any new term: what changed and why, what you checked, and what you didn't check. Then ask whether to commit.
