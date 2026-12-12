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

- No build step. Scripts are plain `<script>` tags that share globals, in this order: `vendor/supabase.min.js`, `storage.js`, `recommend.js`, `hall.js`, `walk.js`, `app.js`, `librarian.js`. `walk.js` loads `vendor/three.min.js` itself, only when the 3D room is shown.
- Book data: Open Library Search API, no key.
- Hosting: Vercel. It also runs `api/ask.js`, which calls DeepSeek so the key stays out of the browser, and `api/config.js`, which gives the page the Supabase URL and public key.
- Login and database: Supabase, email and password. Row level security rules are in `supabase/schema.sql`.

| Route | Screen | Opened from the landing page by |
|---|---|---|
| `#home` | Landing page, the default | |
| `#search` | Search | Search door (drawn room: card catalog) |
| `#shelf` | My shelf | My Shelf door (drawn room: bookcase) |
| `#next` | Read next | Read Next door (drawn room: reading desk) |
| no route | Log in / log out dialog | Front desk |

## File map

- `index.html`: the page's fixed structure. Each screen is a `<section id="view-NAME">`; also holds the save/edit dialog.
- `app.js`: everything on the page: search requests, drawing screens, the dialog, switching routes (`showView`).
- `recommend.js`: Read Next scores (tune in `POINTS`), shelf stats, the "why this one" text.
- `storage.js`: login, and loading and saving the shelf: Supabase on the live site, localStorage when opened from a file. Its top comment defines a saved book's fields.
- `hall.js`: builds the 3D library: room, doors, furniture, light.
- `walk.js`: moves you around it, and falls back to the drawn room in `index.html`.
- `librarian.js`: the "Ask the librarian" box on Read Next and the chat corner. Checks suggested books against Open Library.
- `style.css`: all styling. Colors and fonts are variables in `:root`.
- `api/ask.js`: the Vercel function that sends a prompt to DeepSeek. Its key comes from Vercel's `Open_router` setting.
- `api/config.js`: the Vercel function that tells the page where Supabase is. Refuses to send a `service_role` or secret key.
- `supabase/schema.sql`: the tables and row level security rules. Run it in Supabase's SQL Editor.
- `vendor/supabase.min.js`: the Supabase library (supabase-js 2.120.0).

## Keep these patterns

- Show API and user text with `textContent` or `make()`, never `innerHTML`, so it can't run as code.
- Only `storage.js` reads or writes the shelf. Keep its functions async, and save one book at a time (`saveBook`, `removeBook`), never the whole shelf.
- `recommend.js` never touches the page. It takes data in and returns data.
- Change the shelf only through `updateShelf(save, change)`: it runs the save first, then updates the books on screen and redraws every screen.
- Search waits 500 ms after typing stops and cancels the older request. Never send one per letter.
- Keep the loading, empty and error messages, and the fallbacks for missing covers, authors and years.

## Check every change by hand

There are no automated tests. Open `index.html` in a browser (the `api/` functions only run on Vercel, so login and the DeepSeek text won't work this way: the site saves to localStorage with no login). Each address has its own saved shelf. Then:

1. Try what you changed, then the basics: search, save a book, edit it, remove it, reload. The shelf should survive the reload. Use a test book; don't remove the owner's.
2. Look for red errors in the browser console.
3. Use only the keyboard: Tab reaches everything, focus is visible, Enter works, Escape closes dialogs.
4. Set the window to 375px wide: no sideways scrolling, nothing cut off.

## When you finish

Tell the owner, in plain language that explains any new term: what changed and why, what you checked, and what you didn't check. Then ask whether to commit.
