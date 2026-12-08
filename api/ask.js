// Vercel runs every file in api/ on its server, so the page can call this one
// at /api/ask. This keeps the API key out of the browser.

export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Send a POST request." }, { status: 405 });
    }

    // The prompt the page sent in the request body.
    let prompt;
    try {
      ({ prompt } = await request.json());
    } catch {
      return Response.json({ error: "The request body must be JSON." }, { status: 400 });
    }
    // Anyone can call this address, so refuse prompts far bigger than ours.
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 10000) {
      return Response.json({ error: "The prompt is missing or too long." }, { status: 400 });
    }

    try {
      const response = await fetch("https://openrouter.ai/api/v1/responses", {
        method: "POST",
        headers: {
          // The key comes from Vercel's settings (Settings > Environment Variables),
          // never from a file in the repo.
          "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          // The course key works with this model only.
          model: "deepseek/deepseek-v4.1-flash-1017",
          // The longest answer you pay for, in tokens. Ours is two sentences.
          max_output_tokens: 200,
          reasoning: { effort: "none" },
          instructions: "You explain book recommendations for a personal library site. "
            + "In one or two short sentences, tell the reader why the recommended book suits them, "
            + "speaking to them as \"you\". Base it on their reading history and the reasons they wrote. "
            + "Do not invent facts about the reader or the book. "
            + "If the history says little about this book, say so. "
            + "Use plain text only, with no markdown or bullet points.",
          input: prompt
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
