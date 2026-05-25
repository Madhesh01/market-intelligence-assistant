import asyncio
import json
import logging
import re

from langsmith import traceable

from models import Insight
from config import llm_client, JUDGE_MODEL

logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = """\
You are a fact-checking assistant.
Given a CLAIM and the SOURCE TEXT it was derived from, determine if the claim is:

- SUPPORTED: directly and clearly evidenced in the source
- PARTIAL: loosely related but overstated or missing nuance
- UNSUPPORTED: not present in the source text (hallucination)

Return JSON only, no markdown, no preamble:
{
  "verdict": "SUPPORTED" | "PARTIAL" | "UNSUPPORTED",
  "confidence_score": <float between 0.0 and 1.0>,
  "verdict_reason": "<one sentence explanation>"
}"""


def _build_messages(claim: str, source_text: str) -> list[dict]:
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": f"CLAIM: {claim}\n\nSOURCE TEXT:\n{source_text}"},
    ]


def _parse_verdict(text: str) -> dict:
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON object in judge response")
    return json.loads(cleaned[start : end + 1])


@traceable(name="judge-claim", run_type="chain")
async def _judge_one(insight_dict: dict, source_text: str) -> Insight:
    base = Insight(
        theme=insight_dict["theme"],
        claim=insight_dict["claim"],
        source_url=insight_dict["source_url"],
    )
    try:
        messages = _build_messages(insight_dict["claim"], source_text)
        resp = await llm_client.chat.completions.create(
            model=JUDGE_MODEL,
            messages=messages,
            stream=False,
            response_format={
                "type": "json_schema",
                "json_schema": {
                    "name": "verdict",
                    "strict": True,
                    "schema": {
                        "type": "object",
                        "properties": {
                            "verdict":          {"type": "string", "enum": ["SUPPORTED", "PARTIAL", "UNSUPPORTED"]},
                            "confidence_score": {"type": "number"},
                            "verdict_reason":   {"type": "string"},
                        },
                        "required": ["verdict", "confidence_score", "verdict_reason"],
                        "additionalProperties": False,
                    },
                },
            },
        )
        raw = resp.choices[0].message.content or ""
        verdict_data = _parse_verdict(raw)
        raw_score = float(verdict_data.get("confidence_score", 0.0))
        # Normalise: model sometimes returns 0–100 instead of 0.0–1.0
        confidence = raw_score / 100.0 if raw_score > 1.0 else raw_score
        return base.model_copy(update={
            "verdict": verdict_data.get("verdict", "UNKNOWN"),
            "confidence_score": round(confidence, 2),
            "verdict_reason": verdict_data.get("verdict_reason", ""),
        })
    except Exception as exc:
        logger.warning("Judge failed for claim '%s': %s", insight_dict["claim"][:60], exc)
        return base.model_copy(update={"verdict": "UNKNOWN"})


async def judge_all(insight_dicts: list[dict], content_map: dict[str, str]) -> list[Insight]:
    """Run all judge calls concurrently. Failed calls fall back to UNKNOWN verdict."""
    tasks = [
        _judge_one(item, content_map.get(item.get("source_url", ""), ""))
        for item in insight_dicts
    ]
    return list(await asyncio.gather(*tasks))


async def judge_stream(insight_dicts: list[dict], content_map: dict[str, str]):
    """Yield (index, Insight) as each judge call completes — first-done first-out."""
    if not insight_dicts:
        return

    queue: asyncio.Queue = asyncio.Queue()

    async def _run(i: int, item: dict) -> None:
        source = content_map.get(item.get("source_url", ""), "")
        if not source:
            # fallback: give judge all scraped content
            source = "\n\n".join(content_map.values())
        logger.info("JUDGE url=%s text_len=%d claim=%s", item.get("source_url", ""), len(source), item.get("claim", "")[:60])
        result = await _judge_one(item, source)
        await queue.put((i, result))

    tasks = [asyncio.create_task(_run(i, item)) for i, item in enumerate(insight_dicts)]

    for _ in tasks:
        yield await queue.get()
