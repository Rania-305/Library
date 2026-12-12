// The thinking: Read Next scores and shelf stats. Nothing here touches the page.

// Change these numbers to tune the recommendations.
const POINTS = {
  finishedAuthor: 3, // for each book you finished by this author
  quitAuthor: -3,    // for each book you quit by this author
};

// Books first published before this year go to the bottom of recommendations.
const OLD_BEFORE = 1970;

function isOld(book) {
  return Boolean(book.year) && book.year < OLD_BEFORE; // a book with no year isn't treated as old
}

// Hate propaganda that must never be listed. Each pattern is tested against
// "Title by Author, Author". They name exact authors and works, because a word
// like "Hitler" alone would also hide histories of the Holocaust.
// To hide another book, add a line.
const BLOCKED = [
  // Anything by these authors
  / by .*(adolf hitler|hitler, adolf|гитлер|هتلر|希特勒)/i,
  / by .*(joseph goebbels|alfred rosenberg|julius streicher|ernst hiemer|heinrich himmler)/i,
  / by .*(george lincoln rockwell|william luther pierce|savitri devi(?! [nv])|yockey|ben klassen|anders behring breivik|osama bin laden)/i,
  / by .*(faurisson|germar rudolf|mattogno|fred a?\.? ?leuchter|ernst zundel)/i, // Holocaust deniers
  // These works, whoever is listed as the author
  /^(adolf hitler'?s )?mein kamp[fh]\b(?! against)/i,
  /^hitler'?s (second book|zweites buch|table talk)/i,
  /^(the )?turner diaries\b/i,
  /^(the )?protocols of (the )?(meetings of )?(the )?(learned )?elders of zion/i,
  /^the jewish peril\b/i,
  /^(the )?international jew\b/i,
  /^on the jews and their lies/i,
  /^did six million really die/i,
  /^(the )?hoax of the (twentieth|20th) century/i,
  /^(the )?((second|third|fourth) )?leuchter reports?\b/i,
  /^((the )?camp of the saints|(le )?camp des saints)\b/i,
  /^(the )?passing of the great race\b.* by .*madison grant/i,
  // These works by authors who share a name with someone else, or wrote other things too
  /rising tide of color.* by .*stoddard/i,
  /^hunter by .*andrew macdonald/i,
  /^protocols by .*marsden/i,
  /^protocols.*zion.* by .*(marsden|nilus)/i,
  /(internationale jude|judio internacional).* by .*ford/i,
  /(clansman|birth of a nation|leopard's spots).* by .*dixon/i,
  /culture of critique.* by .*macdonald/i,
  /(jewish supremacism|supremacismo judio|jew as world parasite|my awakening|secret behind communism).* by .*duke/i,
  /(hitler|goebbels|hess|nuremberg|war|luftwaffe|dresden).* by .*(david irving|david john cawdell irving)/i,
];

function isBlocked(title, authors) {
  // Split letters from their accents and drop the accents, so "Zündel" matches "Zundel".
  const label = `${title} by ${authors.join(", ")}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return BLOCKED.some((pattern) => pattern.test(label));
}

// Scores one book. Returns { book, score, reasons }.
function scoreBook(book, shelf) {
  const sharesAuthor = (other) =>
    other.key !== book.key && other.authors.some((a) => book.authors.includes(a));

  const finished = shelf.filter((b) => b.status === "finished" && sharesAuthor(b));
  const quit = shelf.filter((b) => b.status === "quit" && sharesAuthor(b));

  const score =
    finished.length * POINTS.finishedAuthor +
    quit.length * POINTS.quitAuthor;

  const reasons = [];
  if (finished.length) reasons.push(`You finished "${finished[0].title}" by the same author.`);
  if (quit.length) reasons.push(`You quit "${quit[0].title}" by the same author.`);

  return { book, score, reasons };
}

// Your want-to-read books, best first, with old books after all the others. Ties go to the book with more editions.
function rankBooks(shelf) {
  return shelf
    .filter((b) => b.status === "want" && !isBlocked(b.title, b.authors)) // never recommend blocked books, even if saved
    .map((book) => scoreBook(book, shelf))
    // true counts as 1 and false as 0, so old books sort last
    .sort((a, b) => isOld(a.book) - isOld(b.book) || b.score - a.score || b.book.editions - a.book.editions);
}

// Turns Open Library's subject tags into one topic. Each tag that fits a topic's pattern is
// a vote for it, and the most votes wins. Ties go to the topic listed first.
const TAG_TOPICS = [
  ["Startups", /entrepreneur|\bstart-?ups?\b|new business enterprises|venture capital/i],
  ["Biography", /biograph|\bmemoirs?\b/i],
  ["Psychology", /psycholog|\bcognition\b|thought and thinking|\bhabits?\b|self-actualization|mental health/i],
  ["Business", /\bbusiness|\bmanagement\b|\bmarketing\b|\bleadership\b|\beconomics\b|\bfinance\b|\binvest(ing|ments?)\b|\bcorporations\b/i],
  ["History", /\bhistory\b|\bcivilization\b|world war/i],
  ["Science", /\bscience\b|\bphysics\b|\bbiology\b|\bastronomy\b|\bevolution\b|\bmathematics\b/i],
  ["Technology", /\btechnology\b|\bcomputers?\b|artificial intelligence|\bengineering\b/i],
  ["Philosophy", /philosoph|\bethics\b|\bstoic/i],
  ["Politics", /\bpolitic|\bgovernment\b|international relations/i],
  ["Religion", /\breligio|\bspiritual|christian|\bislam|buddhis|judaism/i],
  ["Poetry", /\bpoe(try|ms?)\b/i],
];
const FICTION_TOPICS = [
  ["Science fiction", /science[- ]fiction|dystopia/i],
  ["Fantasy", /\bfantasy\b/i],
  ["Mystery", /\bmystery\b|detective|thriller|suspense/i],
  ["Romance", /\bromance\b|love stories/i],
];

function topicFromTags(tags) {
  // Skip bestseller-list tags like "nyt:hardcover_business_books=2012-02-25".
  const useful = tags.filter((tag) => !/^(nyt|award):/i.test(tag));
  const fiction = useful.some((tag) => /^fiction\b/i.test(tag)) && !useful.some((tag) => /^non-?fiction/i.test(tag));

  let best = fiction ? "Fiction" : "";
  let bestVotes = 0;
  for (const [topic, pattern] of fiction ? FICTION_TOPICS : TAG_TOPICS) {
    const votes = useful.filter((tag) => pattern.test(tag)).length;
    if (votes > bestVotes) [best, bestVotes] = [topic, votes];
  }
  return best;
}

function getStats(shelf) {
  const now = new Date();
  const finished = shelf.filter((b) => b.status === "finished");
  const quit = shelf.filter((b) => b.status === "quit");

  const finishedThisMonth = finished.filter((b) => {
    const d = new Date(b.finishedAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  // Count finished + reading books per topic, then take the biggest.
  const counts = {};
  for (const b of shelf) {
    if (b.topic && (b.status === "finished" || b.status === "reading")) {
      counts[b.topic] = (counts[b.topic] || 0) + 1;
    }
  }
  const topTopic = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null;

  const total = finished.length + quit.length;
  const quitPercent = total ? Math.round((quit.length / total) * 100) : null;

  return { finishedThisMonth, topTopic, quitPercent };
}

// The instant explanation: shown while the model writes, or if it can't be reached.
function explainPick(pick) {
  if (pick.reasons.length) return pick.reasons.join(" ");
  return "You haven't finished or quit anything by this author yet. It's on your Want to read list.";
}

// Answers we already have, so the same question is never paid for twice.
const answers = new Map();

// Asks DeepSeek (through api/ask.js) why this book is the top pick.
// Returns null if there's no reading history to base an answer on.
async function askWhy(pick, shelf) {
  const history = shelf.filter((b) => b.status !== "want" && b.key !== pick.book.key);
  if (!history.length) return null;

  const describe = (b) => `"${b.title}" by ${b.authors.slice(0, 2).join(", ") || "unknown author"}`;
  const prompt = [
    `Recommended book: ${describe(pick.book)}`,
    pick.book.reason ? `The reader's note on it: ${pick.book.reason}` : "",
    "Reading history, latest first:",
    ...history.slice(0, 20).map((b) =>
      `- ${b.status}: ${describe(b)}${b.reason ? `. Reader's reason: ${b.reason}` : ""}`
    ),
  ].filter(Boolean).join("\n");

  if (!answers.has(prompt)) {
    const answer = sendPrompt(prompt);
    answers.set(prompt, answer);
    answer.catch(() => answers.delete(prompt)); // if it failed, allow another try
  }
  return answers.get(prompt);
}

// Asks DeepSeek for books. task is "picks" (Read Next) or "chat"; earlier is the chat so far.
// Returns { reply, literature, books: [{ title, author, why }] }. The books still need checking.
// literature is true if the reader is after literature, where old books are welcome.
async function askLibrarian(task, question, shelf, earlier = []) {
  const describe = (b) => `- ${b.status === "want" ? "wants to read" : b.status}: "${b.title}" by ${b.authors.slice(0, 2).join(", ") || "unknown author"}`
    + (b.reason ? `. Reader's reason: ${b.reason}` : "");
  // What they've read says more than what they plan to, so it goes first.
  const books = [...shelf.filter((b) => b.status !== "want"), ...shelf.filter((b) => b.status === "want")];
  const prompt = [
    books.length ? "The reader's books, most useful first:" : "The reader hasn't saved any books yet.",
    ...books.slice(0, 30).map((b) => describe(b).slice(0, 300).replace(/\s+/g, " ")),
  ].join("\n").slice(0, 6000) + (earlier.length
    ? "\n\nThe chat so far:\n" + earlier.map((m) => `${m.who}: ${m.text}`).join("\n").slice(-3500)
    : "");

  const text = await sendPrompt(prompt, task, question);
  // Models sometimes put extra words around the JSON, so take only the { ... } part.
  const answer = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  const isText = (value) => typeof value === "string" && value.trim();
  const suggested = (Array.isArray(answer.books) ? answer.books : [])
    .filter((b) => b && isText(b.title) && isText(b.author))
    .map((b) => ({ title: b.title, author: b.author, why: isText(b.why) || "" }))
    .slice(0, 8);
  const reply = isText(answer.reply) || "";
  if (!reply && !suggested.length) throw new Error("The model sent back no answer");
  return { reply: reply || "Here are a few to try.", literature: answer.literature === true, books: suggested };
}

async function sendPrompt(prompt, task = "why", question = "") {
  const token = await accessToken(); // api/ask.js only answers people who are logged in
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ task, prompt, question }),
    signal: AbortSignal.timeout(45000), // give up after 45 seconds
  });
  if (!response.ok) {
    const error = new Error(`/api/ask answered ${response.status}`);
    error.busy = response.status === 429; // asked too often
    error.loggedOut = response.status === 401;
    throw error;
  }
  const data = await response.json();

  // The reply is a list of messages, each made of pieces of text.
  const text = (data.output || [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content)
    .filter((piece) => piece.type === "output_text")
    .map((piece) => piece.text)
    .join("")
    .trim();
  if (!text) throw new Error("The model sent back no text");
  return text;
}
