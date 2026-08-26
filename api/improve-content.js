// POST /api/improve-content
//
// Body: { type, input, context }
//   type: "summary" | "project" | "experience"
//   input: the student's own draft text
//   context: extra info (job title, key strengths, tech used, etc.)
//
// CRITICAL RULE: this must only rephrase/structure what the student
// already wrote. It must NEVER invent skills, companies, metrics,
// technologies, or achievements not present in the input/context.
//
// Required Vercel environment variable:
//   GEMINI_API_KEY

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${GEMINI_API_KEY}`;

const SYSTEM_RULES = `You are a professional resume writing assistant for students and fresh graduates.

ABSOLUTE RULES — never break these:
- Only rephrase, restructure, and clarify what the user actually wrote.
- NEVER invent skills, technologies, companies, job titles, metrics, numbers, awards, or achievements not present in the user's input.
- If the input is vague, make it clearer and more professional WITHOUT adding invented specifics.
- Keep the tone professional, concise, and ATS-friendly (plain language, no fancy symbols).
- Output ONLY the improved text — no preamble, no explanation, no quotes around it.`;

function buildPrompt(type, input, context) {
  const contextLine = context ? `\nAdditional context provided by the user: ${context}` : "";

  if (type === "summary") {
    return `${SYSTEM_RULES}

Task: Improve this professional summary for a resume. Keep it to 2-3 sentences.
${contextLine}

User's draft: "${input}"`;
  }

  if (type === "project") {
    return `${SYSTEM_RULES}

Task: Improve this project description for a resume. Turn it into 1-2 clear, professional sentences.
${contextLine}

User's draft: "${input}"`;
  }

  if (type === "experience") {
    return `${SYSTEM_RULES}

Task: Improve this work/internship experience bullet point for a resume. Keep it to one strong sentence.
${contextLine}

User's draft: "${input}"`;
  }

  throw new Error(`Unknown content type: ${type}`);
}

async function callGemini(prompt) {
  const res = await fetch(GEMINI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5 }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error: HTTP ${res.status} - ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned no content.");

  return text.trim();
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { type, input, context } = req.body || {};

  if (!type || !input || !input.trim()) {
    res.status(400).json({ error: "Missing required fields: type and input." });
    return;
  }

  if (input.length > 1000) {
    res.status(400).json({ error: "Input is too long. Please keep it under 1000 characters." });
    return;
  }

  if (!GEMINI_API_KEY) {
    res.status(500).json({ error: "AI assistance is not configured yet. GEMINI_API_KEY is missing." });
    return;
  }

  try {
    const prompt = buildPrompt(type, input, context);
    const improved = await callGemini(prompt);
    res.status(200).json({ success: true, improved });
  } catch (err) {
    console.error("improve-content error:", err);
    res.status(500).json({
      error: "We couldn't improve this section right now. Please try again.",
      detail: err.message
    });
  }
};
