// The thinking: Read Next scores and shelf stats. Nothing here touches the page.

// Change these numbers to tune the recommendations.
const POINTS = {
  finishedAuthor: 3, // for each book you finished by this author
  quitAuthor: -3,    // for each book you quit by this author
  topic: 1,          // for each book you've finished or are reading in this topic
  topicMax: 3,       // so one favourite topic can't outweigh everything
};

// Scores one book. Returns { book, score, reasons }.
function scoreBook(book, shelf) {
  const sharesAuthor = (other) =>
    other.key !== book.key && other.authors.some((a) => book.authors.includes(a));

  const finished = shelf.filter((b) => b.status === "finished" && sharesAuthor(b));
  const quit = shelf.filter((b) => b.status === "quit" && sharesAuthor(b));
  const sameTopic = shelf.filter(
    (b) => book.topic && b.topic === book.topic && (b.status === "finished" || b.status === "reading")
  );

  const score =
    finished.length * POINTS.finishedAuthor +
    quit.length * POINTS.quitAuthor +
    Math.min(sameTopic.length * POINTS.topic, POINTS.topicMax);

  const reasons = [];
  if (finished.length) reasons.push(`You finished "${finished[0].title}" by the same author.`);
  if (quit.length) reasons.push(`You quit "${quit[0].title}" by the same author.`);
  if (sameTopic.length) reasons.push(`It matches your reading in ${book.topic}.`);

  return { book, score, reasons };
}

// Want-to-read books + latest search results, best first.
function rankBooks(shelf, searchResults) {
  const savedKeys = shelf.map((b) => b.key);
  const candidates = [
    ...shelf.filter((b) => b.status === "want"),
    ...searchResults.filter((b) => !savedKeys.includes(b.key)),
  ];
  return candidates
    .map((book) => scoreBook(book, shelf))
    .sort((a, b) => b.score - a.score || b.book.editions - a.book.editions);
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
  return pick.reasons.join(" ") || "Nothing in your history points either way yet. This is the most widely published option.";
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
    `Recommended book: ${describe(pick.book)}${pick.book.topic ? `, topic: ${pick.book.topic}` : ""}`,
    pick.book.reason ? `The reader's note on it: ${pick.book.reason}` : "",
    "Reading history, latest first:",
    ...history.slice(0, 20).map((b) =>
      `- ${b.status}: ${describe(b)}${b.topic ? `, topic: ${b.topic}` : ""}${b.reason ? `. Reader's reason: ${b.reason}` : ""}`
    ),
  ].filter(Boolean).join("\n");

  if (!answers.has(prompt)) {
    const answer = sendPrompt(prompt);
    answers.set(prompt, answer);
    answer.catch(() => answers.delete(prompt)); // if it failed, allow another try
  }
  return answers.get(prompt);
}

async function sendPrompt(prompt) {
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt }),
  });
  if (!response.ok) throw new Error(`/api/ask answered ${response.status}`);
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
