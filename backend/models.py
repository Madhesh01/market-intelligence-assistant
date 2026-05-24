from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, HttpUrl


class AnalyzeRequest(BaseModel):
    topics: list[str] = Field(..., min_length=1)
    urls: list[str] = Field(..., min_length=1)
    role: Literal["pm", "exec"]


class Insight(BaseModel):
    theme: str
    claim: str
    source_url: str
    verdict: Optional[Literal["SUPPORTED", "PARTIAL", "UNSUPPORTED", "UNKNOWN"]] = None
    confidence_score: Optional[float] = Field(None, ge=0.0, le=1.0)
    verdict_reason: Optional[str] = None


class AnalyzeResponse(BaseModel):
    run_id: uuid.UUID
    created_at: datetime
    topics: list[str]
    role: Literal["pm", "exec"]
    urls: list[str] = []
    failed_urls: list[str]
    summary: Optional[str] = None
    insights: list[Insight]


class RunSummary(BaseModel):
    run_id: uuid.UUID
    created_at: datetime
    topics: list[str]
    role: Literal["pm", "exec"]
    url_count: int
