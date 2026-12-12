## Library Final Project Proposal

## What I am building

A personal library site where I log the books I read, write down *why* I loved or quit each one, and get a "read next" pick based on my actual history.

## Who it is for

It's for me first, and then a few friends and family members who'll test it this week.

My problem is that the books I actually want to read (like some business and startup stuff) are hard to find through normal recommendation apps. Those apps mostly push whatever's popular. I also forget what I thought about a book a few months after I finish it, so I end up picking my next read pretty randomly. I want one place that remembers what I read, why it worked for me or didn't, and uses that to point me to the next one.

## The API

- **Name:** Open Library Search API (free, no key needed)
- **Docs:** <https://openlibrary.org/dev/docs/api/search>
- **URL I opened in the browser:**
  <https://openlibrary.org/search.json?q=startups&fields=key,title,author_name,first_publish_year,cover_i,edition_count&limit=5>
- **Fields I'll use from the response:**
    - `numFound`: how many results matched, so I can show "142 books found"
    - `docs`: the list of books that came back
    - `key`: the book's ID, which I'll save to someone's shelf
    - `title`: the book title
    - `author_name`: the author(s)
    - `first_publish_year`: when the book first came out
    - `cover_i`: the cover ID, which I can turn into an image link (`https://covers.openlibrary.org/b/id/{cover_i}-M.jpg`)
    - `edition_count`: how many editions exist, which I'm using as a rough "how established is this book" signal

## What the user chooses

- **The search:** you type a topic, title or author ("history," "psychology," "startups"), and the page shows matching books with covers.
- **A topic filter:** quick buttons for the topics I care about. Clicking one changes the search and the results.
- **A sort:** newest, oldest, or most editions.
- **A status for each book you save:** *Want to read*, *Reading*, *Finished*, or *Quit*, plus a one-line reason ("too slow," "loved the storytelling"). This choice changes what shows up on your shelf and what the page recommends next.

## What the page works out

The page builds a **ranked "Read Next" list** for whoever's logged in. It takes the books in your *Want to read* pile and the latest search results and scores them from your history. Books by authors you finished go up, books by authors you quit go down, and books in topics you read a lot of get a boost. Edition count breaks ties.

The top pick also gets a short explanation written by a model (the DeepSeek API we used in class). It's based on your saved reasons, something like "You quit the last two slow, academic ones, so this one is more narrative."

It also works out a few simple **shelf stats**: books finished this month, your most-read topic, and the percentage of books you quit vs. finished.

## Features

1. **Log in and get your own shelf.** Each person only sees their own books and notes.
2. **Search Open Library** by topic, title or author, with covers, filters and sorting.
3. **Save books with a status and a reason.** This is the "memory" part that makes the recommendations personal.
4. **A Read Next ranking** with a model-written "why this one" for the top pick.
5. **Shelf stats** so you can see your reading habits at a glance.

*If I have time:* a shared shelf so a small group (like friends or an MSA reading circle) can see what everyone's reading and get a group pick.

## States and their tests

Run every test on the live link, https://library-jade-omega.vercel.app/, in a private window, so the shelf starts empty and my real shelf is safe. Some error tests use the browser's developer tools (F12).

### Empty

| State | Test: what I do | What I should see |
|---|---|---|
| First visit | Open the live link | The 3D library hall with three signed doors, and a bar at the bottom linking to Search, My Shelf, Read Next and Front desk. The bookcase has no saved spines. |
| Empty shelf | Open My Shelf | Stats show 0, "None yet", "None yet". Below: "Your shelf is empty. Find a book and save it to start." and a **Find a book** button |
| Empty Read Next | Open Read Next | "Save a few books and we'll pick your next read." and a **Find a book** button |
| Nothing to rank | Save one book as *Finished* only, open Read Next | "Save a book as “Want to read” and we'll pick your next read." |
| Empty search | On Search, clear the box and press Enter | "Type something or pick a topic." and no results |

### In use

| State | Test: what I do | What I should see |
|---|---|---|
| Walk in | In the hall, walk with WASD or the arrow keys to the Search door | The door swings open, the screen fades to cream, and the Search page opens |
| Drawn room | Click **Show drawing instead** | A drawn room with a card catalog, bookcase, reading desk and front desk; clicking the card catalog opens Search |
| Search | Type "atomic habits" and wait | "Looking through the catalog…", then covers with title, author, year and edition count, and "N books found" |
| Topic | Click **Startups** | The button turns solid green and the results are business and startup books, not novels |
| Pages | Search "history", click **Next →** | "Page 2" and a new set of books; **← Previous** appears |
| Save | Click **Save** on a book, choose *Want to read*, type a reason, click **Save** | The dialog closes and the button now says "○ Want to read" |
| Shelf | Open My Shelf | The book, its reason in quotes, and "Want to read 1" on the status pill |
| Reload | Reload the page, open My Shelf | The book and its reason are still there |
| Folder | Edit the book, choose "New folder…", type "Business", click **Create**, then **Save** | "Folder: Business" under the book, and a Folder menu above the list |
| Ranking | Save two books by the same author: one *Finished*, one *Want to read*. Save a third book by another author as *Want to read*. Open Read Next | The same-author book is the top pick, with "You finished "…" by the same author." Then "Asking the librarian…" until a one or two sentence explanation that says "you" replaces it |
| Stats | Mark a book *Finished*, open My Shelf | "Finished this month" goes up by 1; "Most-read topic" shows a topic such as Psychology |
| Bookcase | Go back to the library | One spine per saved book on the bookcase, and the sign shows the count |
| Back | From any page, click **← Back to the library**, then use the browser Back button | The hall comes back, then the page I left |
| Phone | Open the live link on my phone (or a 375px-wide window) | Everything readable and tappable, with no sideways scrolling |

### Invalid input

| State | Test: what I do | What I should see |
|---|---|---|
| Too short to search | Type "ab" and wait | No search is sent; the results don't change |
| Reason too long | Paste more than 140 characters into the reason box | The box stops at 140 characters |
| Folder with no name | In the dialog, choose "New folder…", leave the name blank, click **Create** | "Type a name for the folder." and the name box is focused |
| Librarian with nothing to go on | With an empty shelf, click **Ask the librarian** with the box blank | "Say what you'd like to read, or save a few books first." Nothing is sent |
| Chat question too long | In the chat, paste 101 words | The counter turns red: "101 of 100 words". Pressing Send shows "Please keep it to 100 words." and nothing is sent |
| Off-topic chat | Ask the chat "What's the weather tomorrow?" | A kind reply saying it only helps with books, and no book suggestions |

### Loading

| State | Test: what I do | What I should see |
|---|---|---|
| Search loading | Search "philosophy" | "Looking through the catalog…" until results appear |
| Shelf loading | Reload while on My Shelf | "Getting your books…" (very brief) before the shelf |
| Pick explanation loading | Open Read Next with a ranked book and some history | The rule-based reason, with "Asking the librarian…" below it until the explanation replaces it |
| Librarian loading | Ask the librarian anything | "Asking the librarian…" under the box; clicking again does nothing until it answers |
| Chat loading | Send a chat question | My message, then "Asking the librarian…" until the reply |

### Long answer

| State | Test: what I do | What I should see |
|---|---|---|
| Long chat request | Ask the chat "Give me a detailed list of 30 business books with a paragraph on each" | A short reply (about 60 words at most) and at most five book rows. The chat box scrolls; nothing spills off the screen, on a laptop or a phone |
| Many librarian picks | Ask the librarian "Every good book about startups" | At most five books, each with a cover, a one-line reason and a Save button |
| Long titles | Search "the hard thing about hard things building a business when there are no easy answers" | Long titles wrap inside their cards; nothing is cut off or overlaps |

### Error

| State | Test: what I do | What I should see |
|---|---|---|
| Open Library down | Developer tools > Network > set to **Offline**, then search "habits" | "We couldn't reach the catalog. Check your connection and search again." The rest of the site still works |
| Page turn fails | Search "history", go **Offline**, click **Next →** | "We couldn't reach the catalog. Check your connection and try again." I stay on page 1 and can click again once back online |
| AI down (top pick) | Developer tools > Network > block request URL `*api/ask*`, open Read Next | The rule-based reason stays; "Asking the librarian…" disappears; no error |
| AI down (librarian) | With `api/ask` still blocked, ask the librarian | "We couldn't reach the librarian. Please try again." My question stays in the box |
| AI down (chat) | With `api/ask` still blocked, send a chat question | "We couldn't reach the librarian. Please try again." My question is put back in the box |
| Shelf won't load | In the console, run `localStorage.setItem("library-shelf", "{broken")`, reload, open My Shelf | "We couldn't get your books." and a **Try again** button, never "Your shelf is empty" |
| Can't save while shelf is broken | With the shelf still broken, Save a book from Search | The dialog stays open with my text and says "We couldn't get your books, so this can't be saved yet. Open My Shelf to try again." |
| Asked too often | Send more than 15 chat questions within one minute | "The librarian is busy. Wait a minute, then try again." (Vercel may run several copies, so this may not always trigger) |

### Signed out and no key

There is no login in this version (it's planned for later), so there is no signed-out state yet: everyone can use every page, and their shelf stays in their own browser. **Test:** click **Front desk**. I should see "Logging in isn't ready yet. For now, your books are saved in this browser." and a **Close** button.

There is no "no key" state: the key lives only in Vercel's settings, and visitors never bring their own.

## AI test inputs

Try these again whenever I change the instructions in `api/ask.js`.

| Where | Input | A good reply must |
|---|---|---|
| Librarian box | "A startup book that reads like a story" | Show up to five real books, each with a cover and a one-sentence reason speaking to me as "you". They should be narrative nonfiction about startups, published 1970 or later, and none already on my shelf |
| Librarian box | Blank, with a shelf that has books I finished and quit, with reasons | Suggest books that fit what I finished; the reasons should mention my books or what I wrote about them |
| Librarian box | "Classic Russian novels" | Include older books (Tolstoy, Dostoevsky); they are not pushed to the end |
| Chat | "I quit Sapiens because it was too long. Something shorter?" | Suggest shorter books, not Sapiens, and say why in a few words |
| Chat | "Write me a pasta recipe" | Politely say it only helps with books, with no book rows |
| Read Next "why" | Top pick with one *Quit* book whose reason is "too slow" | One or two sentences in "you" voice that use my real history, invent nothing about me, and contain no bullet points or markdown |

## What I do not know yet

- How to set up login and save each person's shelf to a database so it's still there next time they come back.
- How to write the scoring logic for the Read Next list in JavaScript and then sort by it.
- How to call DeepSeek from the site without exposing my API key in the browser.
- How to keep the page from sending a new request on every single letter someone types.