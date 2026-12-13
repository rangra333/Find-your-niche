# Find your niche

A career-direction app: adaptive levels of questions, then a career direction and a checklist roadmap.
It is **model-agnostic**. The browser never talks to an AI provider. It talks to your server, and your server talks to whichever model you configure.

## Run it
1. Install Node 20.6 or newer.
2. `npm install`
3. Copy `.env.example` to `.env` and fill in one provider.
4. `npm start` and open http://localhost:3000

## Choose your model
Set `LLM_PROVIDERS` in `.env`. It is a comma-separated fallback order, for example `openai,gemini`.

| Provider | Use it for | Settings |
|---|---|---|
| `openai` | Any OpenAI-compatible API: OpenAI, Groq, Together, OpenRouter, Mistral, DeepSeek, vLLM, LM Studio, Ollama | `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL` |
| `anthropic` | Anthropic models | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` |
| `gemini` | Google Gemini models | `GEMINI_API_KEY`, `GEMINI_MODEL` |

To add another provider, add one function to `providers.js` that takes a prompt and returns text.

Model names change often. Copy the exact name from your provider's documentation.

## How it works
- `public/index.html`: the whole interface. It calls `/api/level`, `/api/plan` and `/api/guide`.
- `prompts.js`: every prompt, including the guardrails and the per-category advice. Edit this to change tone or rules. Clients cannot change prompts.
- `providers.js`: model adapters, JSON repair, one retry, and fallback to the next provider.
- `server.js`: input cleaning, daily limits per IP, and routes.

## Before you serve real clients
- **Limits:** they live in memory and reset when the server restarts. For several servers, move them to Redis. Set `TRUST_PROXY=1` behind a proxy so limits use the real IP.
- **Weaker models:** small models sometimes return broken JSON. The server retries once and then tries the next provider. Test your chosen model on all six categories.
- **Privacy:** people share personal details. Add a privacy notice, serve over HTTPS, and keep the logging off. The server does not log answers.
- **Safety:** the quiz shows helplines for self-harm wording (India: Tele-MANAS 14416, otherwise findahelpline.com). Localise these for your users, and do not promise confidentiality.
- **Quality:** a model can name a course or exam that does not exist. Spot-check advice before launch.
- **Deploy:** the included `Dockerfile` works on Render, Railway, Fly.io or any VPS.
