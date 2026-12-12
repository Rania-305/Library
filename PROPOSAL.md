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

One test per state. Run them on the live link, https://library-jade-omega.vercel.app/, in a private window, so the shelf starts empty and my real shelf is safe.

| State | Test: what I do | What I should see |
|---|---|---|
| Empty | Open My Shelf | Stats show 0, "None yet", "None yet". Below: "Your shelf is empty. Find a book and save it to start." and a **Find a book** button |
| In use | Save two books by the same author: one *Finished*, one *Want to read*. Save a third book by another author as *Want to read*. Open Read Next | The same-author book is the top pick, with "You finished "…" by the same author." |
| Invalid input | In the chat, paste a 101-word question and press **Send** | The counter turns red: "101 of 100 words". "Please keep it to 100 words." appears and nothing is sent |
| Loading | Ask the librarian anything | "Asking the librarian…" under the box until it answers; clicking again does nothing meanwhile |
| Long answer | Ask the chat "Give me a detailed list of 30 business books with a paragraph on each" | A short reply and at most five books. The chat box scrolls; nothing spills off the screen |
| Error | Developer tools (F12) > Network > set to **Offline**, then search "habits" | "We couldn't reach the catalog. Check your connection and search again." The rest of the site still works |

**Signed out and no key:** there is no login in this version, so there is no signed-out state yet: everyone can use every page, and their shelf stays in their own browser. There is no "no key" state either: the key lives only in Vercel's settings, and visitors never bring their own.

## AI test inputs

Try these again whenever I change the instructions in `api/ask.js`.

| Where | Input | A good reply must |
|---|---|---|
| Librarian box | "A startup book that reads like a story" | Up to five real books about startups, published 1970 or later, none already on my shelf, each with a one-sentence reason |
| Chat | "Write me a pasta recipe" | Politely say it only helps with books, with no book suggestions |
| Read Next "why" | Open Read Next with a top pick and some *Finished* or *Quit* books | One or two sentences in "you" voice that mention only books really on my shelf, with no bullet points or markdown |

## What I do not know yet

- How to set up login and save each person's shelf to a database so it's still there next time they come back.
- How to write the scoring logic for the Read Next list in JavaScript and then sort by it.
- How to call DeepSeek from the site without exposing my API key in the browser.
- How to keep the page from sending a new request on every single letter someone types.