# Library: Design

## 1. The landing page

**You open the site and you're standing in an old university library, in 3D, and you can walk around it.** You walk through a door to reach each page. **Success means testers love it and remember walking in.**

### The walk

1. **The passage.** You start in a dim, low passage of wooden arches lined with books. "Library" hangs over the view and fades once you move.
2. **The reading room.** The passage opens into a tall, sunlit hall: balconies, arched windows, chandeliers, a painted ceiling, tables with green lamps, a polished floor.
3. **The doors.** Three signed doors stand at the far end. Each swings open as you get near. Walking through fades to cream, then the page opens.

| In the hall | Goes to | Live state |
|---|---|---|
| **Search** door | `#search` | None |
| **My Shelf** door, with your bookcase beside it | `#shelf` | One titled spine per saved book, newest first, up to 12, colored by the book's `key`. The sign shows the count. |
| **Read Next** door, with a book stand beside it | `#next` | The top pick's cover once a book is saved; otherwise blank |
| **Front desk**, near the arch | Front desk dialog | None |

- **Moving:** WASD or arrow keys, Shift to go faster, drag to look. Click or tap the floor to walk there, or a door or the desk to go to it. E rings the bell at the desk.
- **Never trap anyone:** a bar at the bottom always links straight to every page and the front desk.
- **Coming back** puts you in the hall, facing all three doors.
- **Look:** the photos under Design Inspiration are the guide. Brown wood (not red), soft sunbeams, brass and green lamps. Paint textures in code; no photos or sound.

### When the drawn room shows instead

The drawn room is the backup. It shows when 3D can't run, when the device asks for reduced motion, or when someone picks "Show drawing instead". That choice is remembered, and "Walk around in 3D" switches back. **The rest of section 1 describes the drawn room**, where you click objects instead of walking.

### The first seconds

| Time | What happens |
|---|---|
| 0s | The room is dim. The sign and all four labels are already readable and clickable. |
| 0.2–1.2s | The lamps light one by one: front desk, reading desk, then the wall lamps. |
| 1.2s on | The room is still. Nothing else moves until you point at something. |

Play this once per browser session (`sessionStorage`), and never make anyone wait for it. The dimming sits *behind* the objects and labels.

In the drawn room, the sign reads **Library** (the page's `h1`), with "Where would you like to go?" below it.

### Desktop layout

```
+------------------------------------------------------------------+
| shelves to ceiling      ~  L I B R A R Y  ~      shelves         |
|  (lamp)             Where would you like to go?          (lamp)  |
|                    +----------------------+                      |
|                    | BOOKCASE  |=|        |                      |
|  +-------------+   | ||||| ||| |=| ladder |                      |
|  |CARD CATALOG |   | || |||||| |=|        |   +-------------+    |
|  | [=] [=] [=] |   |     [My Shelf]       |   |READING DESK |    |
|  | [=] [=] [=] |   +----------------------+   | lamp + book |    |
|  |  [Search]   |                              | [Read Next] |    |
|  +-------------+     +------------------+     +-------------+    |
|                      | FRONT DESK  bell |                        |
|                      |     [Log in]     |                        |
+----------------------+------------------+------------------------+
```

The room is a 16:9 "stage" that covers the screen; its edges may be cropped. Keep the sign and objects between 13% and 87% both ways so they are never cut off:

| Position (% of stage) | Left | Top | Width | Height |
|---|---|---|---|---|
| Sign | 35 | 13 | 30 | 11 |
| Card catalog | 14 | 46 | 20 | 32 |
| Bookcase | 38 | 26 | 24 | 36 |
| Reading desk | 66 | 50 | 20 | 30 |
| Front desk | 38 | 68 | 24 | 18 |

### Phone layout

```
+--------------------------+
|     L I B R A R Y        |  100px
|  Where would you like... |
+--------------------------+
| CARD CATALOG  [=][=][=]  |  132px, full width
|         [Search]         |
+--------------------------+
| BOOKCASE  |||| ||| |=|   |  180px, full width
|        [My Shelf]        |
+------------+-------------+
|READING DESK| FRONT DESK  |  160px, two columns
|[Read Next] |  [Log in]   |
+------------+-------------+
```

Don't shrink the desktop picture. The same four objects become a CSS grid, the detailed room drawing is hidden, and a plain wood wall and floor gradient replaces it. The page may scroll. Each whole object is the tap target (well over 44px). Use this layout for narrow, squarish or very short screens:

`@media (max-width: 52rem), (max-aspect-ratio: 4/3), (max-height: 32rem)`

### How to build it

Use **inline SVG and CSS, with real links and buttons**, not one big image with invisible click areas. It stays sharp, lets objects move and show real books, and works with keyboards and screen readers.

```html
<section id="view-home" class="view scene">
  <div class="stage">
    <svg class="room" aria-hidden="true">…wall, shelves, floor, lamps…</svg>
    <header class="sign"><h1 tabindex="-1">Library</h1><p>Where would you like to go?</p></header>
    <a class="object catalog" href="#search"><svg aria-hidden="true">…</svg><span class="plate">Search</span></a>
    <a class="object bookcase" href="#shelf">…My Shelf…</a>
    <a class="object desk" href="#next">…Read Next…</a>
    <button class="object front-desk" type="button">…Log in…</button>
  </div>
</section>
```

```css
.scene { position: fixed; inset: 0; overflow: hidden; background: var(--wood-deep); }
.stage { position: absolute; left: 50%; top: 50%; translate: -50% -50%;
         width: min(max(100vw, 177.78svh), 233.33svh); aspect-ratio: 16 / 9; }
/* In the phone media query: .scene { position: static; } and .stage becomes a static, full-width grid. */
```

- Draw flat shapes with two or three tones and soft lamp glows. No photos.
- `.scene` must sit outside `main`, which becomes a narrow cream sheet (section 4). Hide the site header, `main` and footer on `#home`.
- In `app.js`, `showView()` needs `home` as a view and as the default. It looks up a nav link for every view and will crash on `home`, which has none.

### The objects

Hover and keyboard focus do the same thing: the object moves (0.2s) and its brass label brightens. Focus also shows the ring from section 5. Phones show the resting state.

| Object | Looks like | Hover / focus | Click goes to | Live state |
|---|---|---|---|---|
| **Card catalog** | Cabinet of small drawers with brass pulls | One drawer slides out, cards peek up | `#search` | None |
| **Bookcase** | Tall case with a rolling ladder | Ladder rolls a little | `#shelf` | One spine per saved book, newest first, up to 12 (8 on phones). Spine color comes from the book's `key`, so it never changes. Label adds the count: "My Shelf · 14 books". Guest or empty: bare case, "My Shelf". |
| **Reading desk** | Desk, green lamp, open book | Lamp glows brighter | `#next` | Logged in with a saved book: the top pick's cover lies on the desk, same book as `#next`. Otherwise: a blank open book. |
| **Front desk** | Counter with bell and sign-in book | Bell tilts | Log-in or log-out dialog (no route) | "Log in", or "Log out" with the user's name |

**Until login is built** (it comes last; see PRD.md), treat everyone as logged in, with books saved in their browser. The front desk label reads "Front desk" and opens a note: "Your books are saved in this browser." Hide the header's Log in / Log out button.

The bare case has decorative books only on the *background* shelves, so it's clear which books are yours.

### Going in and coming back

- **In:** the room zooms toward the clicked object (scale 1 to 1.4) and fades for 0.35s, then the route changes. Ctrl/Cmd-click still opens a new tab.
- **Back:** every inner page has **"← Back to the library"** (`#home`) at top left, in place of the logo. The browser Back button works too. The room fades in over 0.2s.

## 2. Colors

These replace the cobalt, turquoise and white in `style.css`.

```css
:root {
  --wood-deep: #24150c;  /* behind everything, header, shadows */
  --wood: #4a2c1a;       /* shelves, furniture, ledges */
  --wood-light: #7a4a2a; /* desk tops, highlights (no text) */
  --brass: #d9b45b;      /* labels, "Reading", focus ring on wood */
  --glow: #f6dd94;       /* lamplight (decoration only) */
  --paper: #faf4e4;      /* inner pages; text on dark colors */
  --paper-dark: #f0e5cc; /* panels on paper */
  --ink: #2a1c12;        /* main text */
  --muted: #665240;      /* secondary text */
  --edge: #8a7150;       /* input, pill and button edges */
  --lamp: #1f5a3f;       /* main buttons, links, "Finished" */
  --lamp-dark: #174631;  /* button hover */
  --oxblood: #8c2a22;    /* "Quit", errors, Remove */
}
```

Contrast, calculated (text needs 4.5:1; edges and focus rings need 3:1):

| Pairing | On `--paper` | On `--paper-dark` |
|---|---|---|
| `--ink` text | 15.0 | 13.2 |
| `--muted` text | 6.7 | 5.9 |
| `--lamp` text, link, focus ring | 7.4 | 6.5 |
| `--oxblood` text | 7.8 | 6.8 |
| `--edge` border | 4.2 | 3.7 |

| Other pairing | Ratio |
|---|---|
| `--paper` text on `--lamp` / `--lamp-dark` (buttons) | 7.4 / 9.8 |
| `--paper` text on `--wood-deep` / `--wood` (header, sign) | 16.1 / 11.5 |
| `--wood-deep` text on `--brass` (labels, Reading) | 9.0 |
| `--brass` line or ring on `--wood-deep` / `--wood` | 9.0 / 6.4 |

## 3. Type

Keep the fonts already in `style.css`; there is nothing to download.

- **Titles, sign, labels:** `Constantia, "Palatino Linotype", Palatino, Georgia, serif`
- **Everything else:** `"Segoe UI", system-ui, -apple-system, sans-serif`
- Sign `clamp(2.25rem, 5vw, 4rem)`; `h1` 2.25rem; labels 1.125rem; body 1rem; nothing under 0.875rem, except the title on a coverless thumbnail, which the row repeats.

## 4. Inner pages

Every page is a **cream sheet on a dark wood desk**: `body` is `--wood-deep`; `main` is `--paper`, up to 72.5rem wide (full width on phones). The header is dark wood with cream text, and brass underlines the current page. It holds the back link, the three page links, and the Log in / Log out button, which stays visible on phones.

**Covers are the star.** They are the most colorful thing on the page: shown whole, with a soft shadow, and bigger than the text beside them. With no cover image, show a `--lamp` "cloth" cover with the title in cream.

- **Search:** large cream search box (`--paper`, `--edge` border), green Search button. Topic pills look like catalog drawer labels: cream with an `--edge` border and 4px corners; the selected one is solid green. In the results grid, covers line up at the bottom on a 6px `--wood` ledge, so each row looks like a shelf.
- **My Shelf:** the three stats sit on a `--paper-dark` panel. Below are the status pills and book rows. Covers grow from 4rem to 5.5rem, and the reason appears as a quote in `--ink` italics, like a margin note.
- **Read Next:** the top pick is a large `--paper-dark` panel with a 14rem cover (9rem on phones; use the `-L.jpg` image) and a soft lamp glow behind it. "Why this one" sits beside it. Other picks are rows, as on My Shelf.
- **Dialogs:** a `--paper` card with a 4px `--brass` top edge; the room behind darkens. Save/edit keeps its current fields, and Remove is oxblood. The log-in dialog is titled "Front desk"; log out asks "Log out of the library?"

**Buttons:** main is cream text on `--lamp`; quiet is `--lamp` text on paper with a `--lamp` border. All are at least 44px tall.

**Book statuses** always show icon + word, never color alone:

| Status | Icon | Style |
|---|---|---|
| Want to read | ○ | Green text and border on paper |
| Reading | ◐ | `--wood-deep` on solid brass, `--edge` border |
| Finished | ✓ | Cream on solid green |
| Quit | ⊘ | Oxblood text and border on paper |

Hide the icons from screen readers (`aria-hidden`); the word says it all.

### Messages

A little library voice, but always say what happened and what to do. Never use `alert()`.

| When | Text |
|---|---|
| Searching | Looking through the catalog… |
| Nothing found | No books found for "startups". Try fewer words. |
| Open Library fails | We couldn't reach the catalog. Check your connection and search again. |
| Shelf loading | Getting your books… |
| Shelf empty | Your shelf is empty. Find a book and save it to start. **[Find a book]** |
| Shelf won't load | We couldn't get your books. **[Try again]** |
| Read Next empty | Save a few books and we'll pick your next read. **[Find a book]** |
| Pick explanation loading | Show the normal scoring reasons, with "Asking the librarian…" below them until the explanation replaces both. |
| Pick explanation fails | Show the normal scoring reasons, with no error. |
| Guest saves a book | Log in to save this book. *(After logging in, the save dialog opens for that book.)* |
| Guest opens My Shelf | Log in to see your shelf. **[Log in]** |
| Guest opens Read Next | Log in to get your next read. **[Log in]** |
| Log-in fails | That didn't work. Check your details and try again. |
| Save fails | That didn't save. Please try again. *(Inside the dialog; keep what they typed.)* |

## 5. Accessibility and speed

- **Keyboard order:** card catalog, bookcase, reading desk, front desk. HTML order and phone order match. Enter opens. In 3D, the bottom bar uses the same order as the doors: Search, My Shelf, Read Next, front desk.
- **Focus ring:** on paper, 3px `--lamp`. On wood, 3px `--brass` with a 3px `--wood-deep` ring outside it, so it shows against any part of the room.
- **Moving focus:** entering a page focuses its `h1` (`tabindex="-1"`). Coming back focuses the object you used. Closing a dialog returns to the button that opened it.
- **Reduced motion:** under `prefers-reduced-motion: reduce`, the lamps start lit and nothing slides, zooms or drifts. Pages switch instantly. The drawn room replaces the 3D one unless someone chooses to walk; then the view doesn't bob.
- **Screen readers:** all drawings are `aria-hidden`; visible labels are the names. Announce loading and error messages with `role="status"`.
- **Zoom:** at 200%, nothing is cut off.
- **Speed:** all SVG together under 60 KB; no web fonts or background photos. Animate only `transform` and `opacity`. The room must not wait for Open Library or the shelf; spines and the pick appear when ready, in space already set aside. **3D:** Three.js (`vendor/three.min.js`) is the only library, and loads only when the 3D room is shown. Stop drawing when you leave `#home`; phones and slow computers skip the floor's reflection.

## 6. Do and don't

| Do | Don't |
|---|---|
| Put reading text on cream paper | Put book results on wood texture |
| Label every object in plain words | Make people hunt for hidden hotspots |
| Let covers bring the color | Frame covers in heavy ornament |
| Keep movement short, as a response | Loop big animations or autoplay sound |
| Use the palette variables | Leave old cobalt or turquoise behind |

## 7. Done when

- [ ] Every page can be reached by walking through its door, using keys, mouse or touch.
- [ ] The 3D room runs smoothly on a real phone and on a tester's laptop.
- [ ] A bare URL or `#home` opens the room; all four objects go to the right place.
- [ ] A first-time tester can find a book without help and describes the room afterward.
- [ ] At 1920×1080, 1366×768 and 2560×1080, no object or label is cropped.
- [ ] At 390×844 and 360×640, everything is readable and tappable with no sideways scroll.
- [ ] Saving a book adds a spine to the bookcase; the desk and Read Next show the same pick.
- [ ] *(Once login is built)* Guests can look around and search; saving asks them to log in, then continues.
- [ ] Every inner page has the back link, and browser Back works.
- [ ] The whole site works by keyboard alone and with reduced motion on.
- [ ] All pages and dialogs use the new palette; statuses show icon and word.
- [ ] Every message in section 4 appears when it should.

## 8. Assumptions (proposals to confirm)

- Guests opening My Shelf or Read Next see a log-in prompt.
- The lamps-on opening plays once per session, with no sound anywhere.
- The bookcase shows up to 12 of your newest books.
- On phones, the drawn room becomes stacked objects instead of a wide picture you pan across.
- Inner pages keep a small header with page links, so you don't have to return to the room each time.
- The exact colors, icons, object positions, timings and message wording, and keeping the current fonts.


## Design Inspiration
![alt text](image.png)
![alt text](image-1.png)
![alt text](image-2.png)
![alt text](image-3.png)