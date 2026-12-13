// Model adapters. The app only needs "prompt in, text out", so any model can be plugged in here.
const e = process.env;
const TIMEOUT = +e.LLM_TIMEOUT_MS || 60000;

async function post(url, headers, body) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: c.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    return j;
  } finally { clearTimeout(t); }
}

const adapters = {
  // Any OpenAI-compatible API: OpenAI, Groq, Together, OpenRouter, Mistral, DeepSeek, vLLM, LM Studio, Ollama...
  async openai(prompt) {
    const base = (e.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const body = { model: e.OPENAI_MODEL, messages: [{ role: "user", content: prompt }], temperature: 0.7 };
    if (e.JSON_MODE === "true") body.response_format = { type: "json_object" };
    const j = await post(base + "/chat/completions", e.OPENAI_API_KEY ? { authorization: "Bearer " + e.OPENAI_API_KEY } : {}, body);
    return j.choices[0].message.content;
  },
  async anthropic(prompt) {
    const j = await post("https://api.anthropic.com/v1/messages",
      { "x-api-key": e.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      { model: e.ANTHROPIC_MODEL, max_tokens: 4000, messages: [{ role: "user", content: prompt }] });
    return j.content.map(b => b.text || "").join("");
  },
  async gemini(prompt) {
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${e.GEMINI_MODEL}:generateContent`,
      { "x-goog-api-key": e.GEMINI_API_KEY }, { contents: [{ parts: [{ text: prompt }] }] });
    return j.candidates[0].content.parts.map(p => p.text || "").join("");
  },
};

function parse(text) {
  const t = String(text).replace(/```json|```/g, "");
  const i = t.indexOf("{"), j = t.lastIndexOf("}");
  if (i < 0 || j < i) throw new Error("no JSON in reply");
  return JSON.parse(t.slice(i, j + 1));
}

// Tries each provider in LLM_PROVIDERS order; each gets two attempts to return valid JSON.
async function askJSON(prompt) {
  const names = (e.LLM_PROVIDERS || "openai").split(",").map(x => x.trim()).filter(Boolean);
  let last;
  for (const n of names) {
    if (!adapters[n]) { last = new Error("unknown provider: " + n); continue; }
    for (let k = 0; k < 2; k++) {
      try { return parse(await adapters[n](k ? prompt + "\n\nReturn ONLY valid JSON, nothing else." : prompt)); }
      catch (err) { last = err; }
    }
  }
  throw last || new Error("no provider configured");
}

module.exports = { askJSON, adapters };
