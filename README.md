# Market Intelligence Assistant

A web application that takes competitor URLs and research topics, scrapes the sources, streams a live narrative briefing, and fact-checks every extracted claim against its source using an LLM-as-judge pipeline.

---

## Problem Statement

Competitive research is slow and manual. Analysts open dozens of tabs, read through long articles, and synthesise findings by hand — with no way to verify whether a claim actually appears in the source or was hallucinated in the summary.

This tool automates that workflow: paste URLs and focus topics, choose your role (PM or Exec), and get a grounded briefing where every extracted claim is independently verified against the scraped source content. Verdict badges (Supported / Partial / Unsupported) stream in as they resolve — not all at once at the end.

---

## Architecture

```
Browser (React)
    │
    │  POST /analyze — long-lived SSE connection
    ▼
FastAPI (Python)
    ├── fetch_all()              — concurrent URL scraping (httpx + BeautifulSoup)
    │       └── failed URLs skipped, collected in failed_urls, pipeline continues
    │
    ├── asyncio.create_task()    — extract_insights() scheduled concurrently
    │
    ├── call_summarizer()        — streaming narrative prose (LLM call 1)
    │       └── tokens streamed live to browser via SSE  ← user reads this
    │
    ├── await extract_insights() — structured claim extraction from source content (LLM call 2)
    │       └── runs silently while narrative streams; returns JSON array of {theme, claim, source_url}
    │       └── non-streaming — waits for full JSON response
    │
    └── judge_stream()           — LLM-as-judge (LLM call 3, N concurrent via asyncio.Queue)
            └── each verdict pushed to browser via SSE as it resolves (first-done first-out)
                │
                ▼
        PostgreSQL — run saved with summary + insights + verdicts
```

The summarizer and extractor run concurrently. The extractor works directly on scraped source content — not on the narrative — ensuring every claim has a traceable `source_url` for the judge to verify against. Judge calls all fire simultaneously; each verdict is pushed to the browser the moment it resolves, so cards flip from "Verifying…" to their verdict one by one in real time.

---

## Tech Stack

### Backend

| Library | Purpose |
|---|---|
| FastAPI | API server, `StreamingResponse` for SSE |
| SQLAlchemy (async) + asyncpg | Async PostgreSQL ORM |
| httpx | Async HTTP client for concurrent URL fetching |
| BeautifulSoup4 | HTML parsing and noise removal |
| openai (Python SDK) | OpenAI-compatible client — Ollama locally, OpenRouter in prod |
| slowapi | IP-based rate limiting (10 req/min on `/analyze`) |
| pydantic v2 | Request/response validation, `json_schema` structured output |
| python-dotenv | Environment config |

### Frontend

| Library | Purpose |
|---|---|
| React 18 | UI, state machine (`idle → streaming → judging → done`) |
| Vite | Dev server and bundler |
| CSS custom properties | Full dark/light theme system |

### Infrastructure

| Component | Technology |
|---|---|
| Backend | FastAPI in Docker (Python 3.12-slim) |
| Frontend | React + nginx in Docker (serves static build, proxies API) |
| Database | PostgreSQL 16 (Docker container, named volume for persistence) |
| Orchestration | Docker Compose |
| Local LLM | Ollama (any OpenAI-compatible model) |
| Production LLM | OpenRouter |

---

## Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/analyze` | Main pipeline — fetch, summarize, extract, judge, save. Returns SSE stream. |
| `GET` | `/runs` | List all previous runs (timestamp, topics, role, URL count) |
| `GET` | `/runs/{run_id}` | Fetch full report for a previous run |
| `DELETE` | `/runs/{run_id}` | Delete a run |
| `GET` | `/health` | Health check |

---

## Local Build & Run

### Prerequisites

- Python 3.12+
- Node 18+
- PostgreSQL running locally
- Ollama installed with a model pulled (e.g. `ollama pull qwen2.5:7b`)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env — set DATABASE_URL to your local Postgres connection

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

## Docker Compose (Production)

```bash
cp backend/.env.example backend/.env
# Edit backend/.env — set LLM_BASE_URL, LLM_API_KEY, model names, LangSmith config

echo "POSTGRES_PASSWORD=yourpassword" > .env

docker compose up --build
```

The frontend container serves the React build via nginx on port 80 and proxies all API routes (`/analyze`, `/runs`, `/health`) to the backend container internally. The backend is not exposed directly.

```
nginx (port 80)
    ├── /          → React SPA (static files)
    └── /analyze, /runs, /health → backend:3000
```

PostgreSQL data is persisted in a named Docker volume (`postgres_data`) — survives container restarts and redeploys.

---

## Environment Variables

```bash
# backend/.env
LLM_BASE_URL=http://localhost:11434/v1      # Ollama locally
LLM_API_KEY=ollama
SUMMARIZER_MODEL=qwen2.5:7b
JUDGE_MODEL=qwen2.5:7b
DATABASE_URL=postgresql+asyncpg://localhost/marketintel

# Production (OpenRouter)
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=<your_openrouter_key>
SUMMARIZER_MODEL=meta-llama/llama-3.3-70b-versatile
JUDGE_MODEL=meta-llama/llama-3.1-8b-instruct

# Optional — LangSmith tracing (no-op if unset)
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=<your_key>
LANGSMITH_PROJECT=market-intelligence-assistant
```

---

## AI Tools, Models & Libraries

### LLM Calls

The pipeline makes three distinct LLM calls per analysis run:

| Call | Purpose | Streaming |
|---|---|---|
| Summarizer | Narrative briefing — what the user reads live | Yes (token by token via SSE) |
| Extractor | Structured claim extraction — `{theme, claim, source_url}` per finding | No (waits for full JSON response, runs concurrently with summarizer) |
| Judge (×N) | Fact-checks each claim against its scraped source | No (all fired concurrently, verdicts pushed via `asyncio.Queue` as each resolves) |

All three use the OpenAI Python SDK with an OpenAI-compatible base URL — model-agnostic. Locally they hit Ollama; in production they go through OpenRouter.

Structured outputs use `response_format: json_schema` with `strict: true` to enforce exact field names (`theme`, `claim`, `source_url` for extraction; `verdict`, `confidence_score`, `verdict_reason` for the judge).

### Models

| Environment | Summarizer | Judge |
|---|---|---|
| Local (Ollama) | `qwen2.5:7b` | `qwen2.5:7b` |
| Production (OpenRouter) | `google/gemini-2.5-flash` | `google/gemini-2-flash-lite` |

Any OpenAI-compatible model can be substituted via env vars — no code changes required.

---

## Role-Based Summaries

| Role | Behaviour |
|---|---|
| PM (Product Manager) | Full briefing — feature changes, pricing moves, competitive positioning, technical shifts. All extracted insights shown. |
| Exec (Executive) | 3–5 strategic takeaways only. Unsupported claims filtered out. Remaining insights ranked by confidence score, top 5 shown. |

Role is selected on the input form before submission and stored with each run.

---

## Observability

LangSmith tracing is built in. Every analysis run produces three named spans:

| Span | What it captures |
|---|---|
| `summarizer` | Full prompt, streamed output, token usage |
| `extract-insights` | Source content input, raw JSON output, parsed claim count |
| `judge-claim` (×N) | Claim + source text input, verdict + confidence output |

Tracing is a no-op when `LANGSMITH_TRACING` is unset.

---

## Design Decisions

1. **Pipeline over agent** — The flow is fully deterministic: fetch → summarize → extract → judge. No branching, no dynamic tool selection. An LLM agent would add overhead with no benefit here since there is no reasoning required about what to do next.

2. **No web search for topics** — Topics and competitor names are used as a lens to focus the summarizer prompt, not as search queries. The user provides the sources directly. Adding web search would introduce noise and move away from the core use case of analysing user-selected sources.

3. **Separate extractor call** — Claims are extracted directly from scraped source content, not from the narrative. This ensures every claim has a traceable `source_url` and that the judge is verifying raw facts against raw source — not verifying the narrative's interpretation of the source.

4. **LLM-as-judge on source text** — The judge receives the original scraped text for the claim's source URL, not the narrative summary. This prevents the judge from rubber-stamping what the summarizer said.

5. **Different models for summarizer and judge** — A larger model (`gemini-2.5-flash`) generates the narrative where quality matters. A smaller, faster model (`gemini-2-flash-lite`) handles the judge task which is simpler verification. This also reduces self-grading bias.

6. **`asyncio.Queue` for verdict streaming** — All judge calls fire concurrently. Results are yielded to the browser as each resolves (first-done first-out) via an `asyncio.Queue`. The user sees verdict badges stream in individually rather than waiting for all N to complete.

7. **Concurrent URL fetching** — `asyncio.gather` fetches all URLs in parallel, cutting fetch time from O(n) to O(1). Failed URLs (timeout, 403, 404, empty content) are skipped and collected in `failed_urls` — a partial result is more useful than a full failure.

8. **HTML cleaning over chunking** — BeautifulSoup strips `script`, `style`, `nav`, `footer`, `header`, and other noise tags before passing content to the LLM. This reduces token waste without discarding article content. A 20K character ceiling is applied as a safety limit.

9. **OpenRouter over Groq / Gemini** — Single API key, no rate limits on paid models, access to multiple model families. Gemini's free tier was already exhausted during development of a prior project. OpenRouter's OpenAI-compatible endpoint means zero code change between local (Ollama) and production.

10. **OpenAI-compatible client for all providers** — The same `openai` Python SDK works with Ollama locally and OpenRouter in production. Swapping providers is two env var changes — no code changes required.

11. **Postgres over SQLite** — Deployed via Docker Compose on EC2 with a named volume. SQLite on the same setup would risk data loss on container replacement. Postgres in a separate container with a named volume persists data independently of the application containers.

12. **nginx as reverse proxy** — The frontend container serves the React build and proxies `/analyze`, `/runs`, and `/health` to the backend container internally. The backend is never exposed directly. `proxy_buffering off` is required for SSE to work through nginx — without it, verdict events are buffered and never reach the browser.

13. **Typewriter effect with adaptive pacing** — Incoming LLM tokens are buffered and released at a controlled character-per-interval rate. The release rate adapts based on buffer size — slow and readable normally, fast catch-up when the model is far ahead. Text always breaks on word boundaries, never mid-word.

---

## Out of Scope

- Authentication / login
- Automatic topic clustering
- Change detection between runs
- File upload (PDF, DOCX)
- Multi-user support
