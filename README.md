# Market Intelligence Assistant

A full-stack tool that takes competitor URLs and research topics, scrapes the sources, streams a narrative briefing, extracts structured claims, and fact-checks each one against its source using an LLM-as-judge pipeline.

---

## Problem Statement

Competitive research is slow and manual. Analysts open dozens of tabs, read through long articles, and synthesise findings by hand — with no way to verify whether a claim actually appears in the source or was hallucinated in the summary.

This tool automates that workflow: paste URLs, set your focus topics, and get a grounded briefing where every extracted claim is independently verified against the scraped source content. Verdicts (Supported / Partial / Unsupported) are streamed in as they resolve, not delivered all at once at the end.

---

## Architecture

```
Browser (React)
    │
    │  POST /analyze — one long-lived SSE connection
    ▼
FastAPI (Python)
    ├── fetch_all()          — concurrent URL scraping with httpx + BeautifulSoup
    │
    ├── call_summarizer()    — streaming narrative prose (LLM call 1)
    │       └── tokens streamed live to browser via SSE
    │
    ├── extract_insights()   — structured claim extraction (LLM call 2, concurrent)
    │       └── runs while narrative streams; returns JSON array of {theme, claim, source_url}
    │
    └── judge_stream()       — LLM-as-judge (LLM call 3, N concurrent via asyncio.Queue)
            └── each verdict streamed to browser as it resolves (first-done first-out)
                │
                ▼
        PostgreSQL — run saved with summary + insights + verdicts
```

The summarizer and extractor run concurrently. The judge fires all N claim evaluations simultaneously and streams each verdict the moment it completes, so cards in the UI flip from "Verifying…" to their verdict one by one in real time.

---

## Tech Stack

**Backend**
| Library | Purpose |
|---|---|
| FastAPI | API server, `StreamingResponse` for SSE |
| SQLAlchemy (async) + asyncpg | Async PostgreSQL ORM |
| httpx | Async HTTP client for URL fetching |
| BeautifulSoup4 | HTML parsing and content extraction |
| openai (Python SDK) | OpenAI-compatible client — works with Ollama locally and OpenRouter in prod |
| slowapi | Rate limiting |
| pydantic v2 | Request/response validation, `json_schema` structured output schemas |
| python-dotenv | Environment config |

**Frontend**
| Library | Purpose |
|---|---|
| React 18 | UI, state machine (idle → streaming → judging → done) |
| Vite | Dev server and bundler |
| CSS custom properties | Full dark/light theme system |

**Infrastructure**
- Local dev: Ollama (any OpenAI-compatible model)
- Production: OpenRouter (model-agnostic) + Render (backend + PostgreSQL)

---

## Local Build & Run

### Prerequisites
- Python 3.12+
- Node 18+
- PostgreSQL running locally
- [Ollama](https://ollama.com) installed with a model pulled (e.g. `ollama pull qwen2.5:7b`)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp ../.env.example .env
# Edit .env — set DATABASE_URL to your local postgres connection

uvicorn main:app --reload --port 3000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5174
```

### Database

The backend runs `CREATE TABLE IF NOT EXISTS` on startup — no migrations needed for a fresh setup.

---

## AI Tools, Models & Libraries

### LLM Calls

The pipeline makes three distinct LLM calls per analysis:

| Call | Purpose | Streaming |
|---|---|---|
| Summarizer | Narrative briefing — what the user reads live | Yes (token by token via SSE) |
| Extractor | Structured claim extraction — `{theme, claim, source_url}` per finding | No (waits for full JSON response) |
| Judge (×N) | Fact-checks each claim against its scraped source | No (all fired concurrently, verdicts streamed via asyncio.Queue) |

All three use the [OpenAI Python SDK](https://github.com/openai/openai-python) with an OpenAI-compatible base URL, making them model-agnostic. Locally they hit Ollama; in production they go through OpenRouter.

Structured outputs use `response_format: json_schema` with `strict: true` to enforce exact field names (`theme`, `claim`, `source_url` for extraction; `verdict`, `confidence_score`, `verdict_reason` for the judge).

### Models

Default config (`.env.example`):

| Environment | Summarizer | Judge |
|---|---|---|
| Local (Ollama) | `qwen2.5:7b` | `qwen2.5:7b` |
| Production (OpenRouter) | `meta-llama/llama-3.3-70b-versatile` | `meta-llama/llama-3.1-8b-instruct` |

Any OpenAI-compatible model can be substituted via env vars — no code changes required.

### Key AI Design Decisions

- **LLM-as-judge pattern** — a second independent model call evaluates each claim against raw scraped text, not against the narrative summary. This prevents the judge from rubber-stamping what the summariser said.
- **asyncio.Queue for verdict streaming** — all judge calls fire concurrently; results are yielded to the browser as each resolves (first-done first-out), so the user sees verdicts stream in rather than waiting for all N to complete.
- **Separate extraction call** — structured claim data is extracted directly from source content (not from the narrative), ensuring the judge always has a traceable `source_url` to verify against.

---

## Observability

LangSmith tracing is built in. Every analysis run produces three named spans in LangSmith:

| Span | Type | What it captures |
|---|---|---|
| `summarizer` | LLM | Full prompt, streamed output, token usage |
| `extract-insights` | Chain → LLM | Source content input, raw JSON output, parsed claim count |
| `judge-claim` (×N) | Chain → LLM | Claim + source text input, verdict + confidence output |

To enable, add to your `.env`:

```env
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=<your_key>
LANGSMITH_PROJECT=market-intelligence-assistant
```

Tracing is a no-op when `LANGSMITH_TRACING` is unset — no changes needed for local dev without a LangSmith account.
