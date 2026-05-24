import asyncio
import json
import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from database import delete_run_by_id, get_run_by_id, init_db, list_runs, save_run
from fetcher import fetch_all
from judge import judge_stream
from models import AnalyzeRequest, AnalyzeResponse, Insight, RunSummary
from summarizer import call_summarizer, extract_insights

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="Market Intelligence API", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://your-app.vercel.app", "http://localhost:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _analyze_generator(body: AnalyzeRequest, content_map: dict, failed_urls: list[str]):
    extraction_task = asyncio.create_task(extract_insights(content_map))
    narrative = ""

    try:
        stream = await call_summarizer(body.topics, body.role, content_map)
        async for chunk in stream:
            delta = chunk.choices[0].delta.content or ""
            if delta:
                narrative += delta
                yield f"data: {json.dumps({'type': 'token', 'content': delta})}\n\n"
    except Exception as exc:
        logger.error("Summarizer failed: %s", exc)
        extraction_task.cancel()
        yield f"data: {json.dumps({'type': 'error', 'message': 'Analysis failed, please retry'})}\n\n"
        return

    try:
        insight_dicts = await extraction_task
    except Exception as exc:
        logger.error("Extraction failed: %s", exc)
        insight_dicts = []

    # Send placeholder insights immediately so the frontend can render cards
    placeholders = [
        Insight(theme=d["theme"], claim=d["claim"], source_url=d["source_url"])
        for d in insight_dicts
    ]
    yield f"data: {json.dumps({'type': 'insights', 'insights': [i.model_dump() for i in placeholders], 'topics': body.topics, 'role': body.role, 'urls': body.urls, 'failed_urls': failed_urls})}\n\n"

    # Stream verdicts one-by-one as each judge call resolves
    final_insights: list[Insight] = list(placeholders)
    async for idx, insight in judge_stream(insight_dicts, content_map):
        final_insights[idx] = insight
        yield f"data: {json.dumps({'type': 'verdict', 'index': idx, 'insight': insight.model_dump()})}\n\n"

    try:
        run = await save_run(body, failed_urls, final_insights, summary=narrative)
    except Exception as exc:
        logger.error("DB save failed: %s", exc)
        yield f"data: {json.dumps({'type': 'error', 'message': 'Failed to save run'})}\n\n"
        return

    yield f"data: {json.dumps({'type': 'done', 'run_id': str(run.id), 'created_at': run.created_at.isoformat()})}\n\n"


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/")
async def root():
    return "Server is running"

@app.post("/analyze")
@limiter.limit("10/minute")
async def analyze(request: Request, body: AnalyzeRequest):
    content_map, failed_urls = await fetch_all(body.urls)

    if not content_map:
        raise HTTPException(
            status_code=400,
            detail="No content could be fetched from provided URLs",
        )

    return StreamingResponse(
        _analyze_generator(body, content_map, failed_urls),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/runs", response_model=list[RunSummary])
async def get_runs():
    runs = await list_runs()
    return [
        RunSummary(
            run_id=r.id,
            created_at=r.created_at,
            topics=r.topics,
            role=r.role,
            url_count=len(r.urls),
        )
        for r in runs
    ]


@app.delete("/runs/{run_id}", status_code=204)
async def delete_run(run_id: uuid.UUID):
    deleted = await delete_run_by_id(run_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Run not found")


@app.get("/runs/{run_id}", response_model=AnalyzeResponse)
async def get_run(run_id: uuid.UUID):
    run = await get_run_by_id(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Run not found")

    return AnalyzeResponse(
        run_id=run.id,
        created_at=run.created_at,
        topics=run.topics,
        role=run.role,  # type: ignore[arg-type]
        urls=run.urls or [],
        failed_urls=run.failed_urls or [],
        summary=run.summary or "",
        insights=[Insight(**i) for i in run.insights],
    )
