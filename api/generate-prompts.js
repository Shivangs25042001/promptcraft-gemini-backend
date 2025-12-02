// api/generate-prompts.js
// Vercel serverless function using Gemini

const GEMINI_MODEL = "gemini-1.5-flash";

export default {
  async fetch(request) {
    try {
      if (request.method !== "POST") {
        return new Response("Method not allowed", { status: 405 });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: "Missing GEMINI_API_KEY on server" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }

      const goal = (body.goal || "").trim();
      const llm = body.llm || "unspecified";

      if (!goal) {
        return new Response(
          JSON.stringify({ error: "Goal is required." }),
          {
            status: 400,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      const instruction = `
You are an expert prompt engineer.
Given a user goal, you create multiple high-quality prompt variations
for use with any large language model.

Return ONLY valid JSON (no extra text).
JSON must look like this:

[
  {
    "id": "cot",
    "title": "Chain of thought",
    "subtitle": "Step-by-step reasoning",
    "prompt": "..."
  },
  {
    "id": "expert",
    "title": "Expert persona",
    "subtitle": "Role-based guidance",
    "prompt": "..."
  },
  {
    "id": \"structured\",
    "title": "Structured output",
    "subtitle": "Sectioned response",
    "prompt": "..."
  },
  {
    "id": "constraints",
    "title": "Constraint-driven",
    "subtitle": "Rules & limitations",
    "prompt": "..."
  }
]

Make sure the JSON is valid so that JSON.parse() works.
`;

      const userPart = `
User goal:
"${goal}"

Target LLM: ${llm}
`;

      const promptText = instruction + "\n\n" + userPart;

      // Call Gemini API
      const geminiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
          }),
        }
      );

      if (!geminiResponse.ok) {
        const errText = await geminiResponse.text();
        console.error("Gemini API error:", errText);
        return new Response(
          JSON.stringify({ error: "Gemini API error" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      const data = await geminiResponse.json();

      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("\n") || "[]";

      let prompts;
      try {
        prompts = JSON.parse(text);
      } catch (e) {
        console.error("JSON parse error. Gemini text was:", text);
        return new Response(
          JSON.stringify({
            error: "Could not parse Gemini response as JSON.",
          }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      return new Response(JSON.stringify({ prompts }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err) {
      console.error("Server error:", err);
      return new Response(
        JSON.stringify({ error: "Server error" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  },
};
