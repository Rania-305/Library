// Vercel runs every file in api/ on its server, so the page can call this one
// at /api/ask. This keeps the API key out of the browser.

const SUGGEST = "Suggest real, published books only, with the exact title and the main author. "
  + "Never suggest a book already in their history or their list. "
  + "Learn from the reasons they wrote: more of what they loved, less of what made them quit. "
  + "Prefer books that fit closely over books that are just famous. "
  + "Do not invent facts about the reader or the books. "
  + "Set literature to true if the reader asks for literature, classics, poetry, plays, "
  + "or older books or authors; otherwise set it to false. "
  + "When it is false, prefer books first published in 1970 or later. "
  + "Answer with JSON only, no markdown, in exactly this shape: "
  + '{"reply": "text", "literature": false, "books": [{"title": "", "author": "", "why": "one short sentence, speaking to the reader as you"}]}. ';

// The jobs the page can ask for. maxTokens is the longest answer you pay for.
const TASKS = {
  // Read Next: explain the top pick
  why: {
    maxTokens: 200,
    instructions: "You explain book recommendations for a personal library site. "
      + "In one or two short sentences, tell the reader why the recommended book suits them, "
      + "speaking to them as \"you\". Base it on their reading history and the reasons they wrote. "
      + "Do not invent facts about the reader or the book. "
      + "If the history says little about this book, say so. "
      + "Use plain text only, with no markdown or bullet points.",
  },
  // Read Next: find books
  picks: {
    maxTokens: 1000,
    instructions: "You are the librarian of a personal library site. Suggest eight books, best first. "
      + "If the reader asks for something, that matters most. Leave reply empty. " + SUGGEST,
  },
  // The chat corner
  chat: {
    maxTokens: 800,
    instructions: "You are the friendly librarian of a personal library site, chatting with a reader. "
      + "Only help with books and reading; if asked anything else, say so kindly and suggest no books. "
      + "Keep reply under 60 words. Suggest up to four books when they want a recommendation; "
      + "otherwise leave books empty. Put suggested titles in books, not in reply. " + SUGGEST,
  },
};

const MAX_WORDS = 100; // in the reader's question; librarian.js checks this too

// Allows each visitor 15 calls a minute. Vercel can run several copies of this file,
// each with its own count, so this slows abuse down but doesn't fully stop it.
const CALLS_PER_MINUTE = 15;
let calls = new Map();
let minute = 0;

function tooManyCalls(visitor) {
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) {
    minute = now;
    calls = new Map();
  }
  calls.set(visitor, (calls.get(visitor) || 0) + 1);
  return calls.get(visitor) > CALLS_PER_MINUTE;
}

// Only logged-in people may ask, so strangers who find this address can't use up the key.
// The page sends the user's login token; Supabase says whether it's real and still valid.
// Same setting names as api/config.js.
const URL_NAMES = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"];
const KEY_NAMES = ["SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
const setting = (names) => names.map((name) => process.env[name]).find(Boolean) || "";

async function isLoggedIn(request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer /i, "");
  const url = setting(URL_NAMES);
  const key = setting(KEY_NAMES);
  if (!token || !url || !key) return false;
  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch (error) {
    console.error(error);
    return false;
  }
}

export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Send a POST request." }, { status: 405 });
    }
    if (!(await isLoggedIn(request))) {
      return Response.json({ error: "Log in to ask the librarian." }, { status: 401 });
    }
    if (tooManyCalls(request.headers.get("x-forwarded-for") || "unknown")) {
      return Response.json({ error: "Too many questions. Wait a minute." }, { status: 429 });
    }

    // What the page sent: the job, background such as the shelf, and the reader's question.
    let task, prompt, question;
    try {
      ({ task = "why", prompt, question = "" } = await request.json());
    } catch {
      return Response.json({ error: "The request body must be JSON." }, { status: 400 });
    }
    if (!Object.hasOwn(TASKS, task)) {
      return Response.json({ error: "Unknown task." }, { status: 400 });
    }
    // Anyone can call this address, so refuse prompts far bigger than ours.
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 10000) {
      return Response.json({ error: "The prompt is missing or too long." }, { status: 400 });
    }
    if (typeof question !== "string" || question.length > 2000 || question.trim().split(/\s+/).length > MAX_WORDS) {
      return Response.json({ error: `Keep the question to ${MAX_WORDS} words.` }, { status: 400 });
    }

    try {
      const response = await fetch("https://openrouter.ai/api/v1/responses", {
        method: "POST",
        headers: {
          // The key comes from Vercel's settings (Settings > Environment Variables),
          // never from a file in the repo.
          "Authorization": `Bearer ${process.env.Open_router}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          // The course key works with this model only.
          model: "deepseek/deepseek-v4.1-flash-1017",
          max_output_tokens: TASKS[task].maxTokens,
          reasoning: { effort: "none" },
          instructions: TASKS[task].instructions,
          input: question.trim() ? `${prompt}\n\nThe reader asks: ${question}` : prompt
        })
      });

      // Send the model's reply back to the page as it arrived.
      const data = await response.json();
      return Response.json(data, { status: response.status });
    } catch (error) {
      console.error(error); // shows up in Vercel's logs
      return Response.json({ error: "Couldn't reach the model." }, { status: 502 });
    }
  },
};
