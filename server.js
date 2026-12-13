const express = require("express");
const { cat, GUIDE, LPROMPT, PROMPT, HOWP, CAT } = require("./prompts");
const { askJSON } = require("./providers");
const e = process.env, app = express();

app.set("trust proxy", +e.TRUST_PROXY || 0);
app.use(express.json({ limit: "60kb" }));
app.use((q, s, n) => { s.set({ "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" }); n(); });
app.use(express.static(__dirname + "/public"));

// Real per-IP daily limits (in memory; use Redis if you run more than one server).
const LIMITS = { level: +e.LIMIT_LEVEL || 12, plan: +e.LIMIT_PLAN || 6, guide: +e.LIMIT_GUIDE || 10 };
const hits = new Map();
const day = () => new Date().toISOString().slice(0, 10);
setInterval(() => { for (const k of hits.keys()) if (!k.endsWith(day())) hits.delete(k); }, 3600e3).unref();
const limit = kind => (q, s, n) => {
  const k = `${kind}:${q.ip}:${day()}`, c = (hits.get(k) || 0) + 1;
  if (c > LIMITS[kind]) return s.status(429).json({ message: "You have reached today\u2019s limit. Please come back tomorrow." });
  hits.set(k, c); n();
};

// Input cleaning: cap sizes, whitelist the category, never trust the client.
const cl = (v, n) => String(v ?? "").slice(0, n);
const answers = a => (Array.isArray(a) ? a : []).slice(0, 80).map(x => ({ q: cl(x?.q, 300), a: cl(x?.a, 800) }));
const stage = v => (Object.hasOwn(CAT, String(v)) ? v : "");

function route(kind, build, ok) {
  app.post("/api/" + kind, limit(kind), async (q, s) => {
    try {
      const out = await askJSON(build(q.body || {}));
      if (!ok(out)) throw new Error("unexpected shape");
      s.json(out);
    } catch (err) {
      console.error(kind, err.message); // user answers are never logged
      s.status(502).json({ message: "The assistant is busy right now. Please try again in a moment." + (e.DEBUG === "true" ? " [" + String(err.message).slice(0, 200) + "]" : "") });
    }
  });
}

route("level", b => {
  const lv = Math.min(Math.max(+b.level || 2, 2), 5);
  return LPROMPT.replace("GUIDE", GUIDE[Math.min(lv, 4)]).replace("CATQ", cat(stage(b.stage)).q) + JSON.stringify(answers(b.answers));
}, o => Array.isArray(o.questions));

route("plan", b => PROMPT.replace("CATA", cat(stage(b.stage)).a) + JSON.stringify(answers(b.answers)),
  o => o.direction && Array.isArray(o.roadmap) && Array.isArray(o.niches));

route("guide", b => HOWP + cat(stage(b.stage)).a + "\n" + JSON.stringify({
  step: { do: cl(b.step?.do, 300), time: cl(b.step?.time, 100), done: cl(b.step?.done, 200) },
  direction: cl(b.direction, 200), answers: answers(b.answers),
}), o => Array.isArray(o.how));

// Warn early if no model is configured: this is the most common reason the quiz cannot leave Level 1.
const first = (e.LLM_PROVIDERS || "openai").split(",")[0].trim();
const missing = { openai: !e.OPENAI_MODEL && "OPENAI_MODEL", anthropic: !e.ANTHROPIC_API_KEY && "ANTHROPIC_API_KEY", gemini: !e.GEMINI_API_KEY && "GEMINI_API_KEY" }[first];
if (missing) console.warn("WARNING: " + missing + " is not set in .env. The quiz cannot go past Level 1 until a model is configured.");
if (first === "openai" && !e.OPENAI_API_KEY && !/localhost|127\.0\.0\.1/.test(e.OPENAI_BASE_URL || "")) console.warn("WARNING: OPENAI_API_KEY is empty.");

app.listen(+e.PORT || 3000, () => console.log("Find your niche running on port " + (+e.PORT || 3000)));
