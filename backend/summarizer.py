import asyncio
import json
import re
import logging

from config import llm_client, SUMMARIZER_MODEL

logger = logging.getLogger(__name__)

# --- Call 1: streaming narrative prose the user reads ---

_NARRATIVE_PM = """\
You are a market intelligence analyst writing a technical product briefing.
Produce a detailed, structured summary of findings from the provided web content.
Cover: feature changes, pricing moves, product launches, competitive positioning, technical shifts.
Use markdown headers (##) and bullet points for clarity.
Cite which source each point comes from inline (e.g. "per salesforce.com").
Do NOT return JSON. Write for a product manager audience."""

_NARRATIVE_EXEC = """\
You are a market intelligence analyst writing an executive briefing.
Extract exactly 3–5 high-level strategic takeaways from the provided web content.
Focus on business impact, market positioning, and revenue implications only — no technical detail.
Write in short, punchy paragraphs. Each takeaway should be a bold header followed by 2–3 sentences.
Cite which source each point comes from inline.
Do NOT return JSON. Write for a C-suite audience."""


# --- Call 2: silent structured extraction directly from source content ---

_EXTRACT_SYSTEM = """\
You are a data extraction assistant.
Extract every distinct factual claim from the provided source content as structured insights.

Return a JSON array only, no markdown, no preamble:
[
  {
    "theme": "<category, e.g. Pricing Strategy, Product Launch, Competitive Move>",
    "claim": "<one specific factual claim>",
    "source_url": "<exact URL this claim came from>"
  }
]"""


def _source_block(content_map: dict[str, str]) -> str:
    return "\n\n".join(f"[SOURCE: {url}]\n{text}" for url, text in content_map.items())


async def call_summarizer(topics: list[str], role: str, content_map: dict[str, str]):
    """Streaming narrative — what the user reads live."""
    system = _NARRATIVE_PM if role == "pm" else _NARRATIVE_EXEC
    return await llm_client.chat.completions.create(
        model=SUMMARIZER_MODEL,
        messages=[
            {"role": "system", "content": system},
            {
                "role": "user",
                "content": (
                    f"Focus topics / competitors: {', '.join(topics)}\n\n"
                    f"Source content:\n\n{_source_block(content_map)}\n\n"
                    "Write the briefing now."
                ),
            },
        ],
        stream=True,
    )


async def extract_insights(topics: list[str], content_map: dict[str, str]) -> list[dict]:
    """Non-streaming structured extraction directly from source content."""
    resp = await llm_client.chat.completions.create(
        model=SUMMARIZER_MODEL,
        messages=[
            {"role": "system", "content": _EXTRACT_SYSTEM},
            {
                "role": "user",
                "content": (
                    f"Focus topics / competitors: {', '.join(topics)}\n\n"
                    f"Source content:\n\n{_source_block(content_map)}\n\n"
                    "Extract all relevant insights as JSON."
                ),
            },
        ],
        stream=False,
    )
    raw = resp.choices[0].message.content or ""
    return _parse_json(raw)


def _parse_json(text: str) -> list[dict]:
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip()
    start = cleaned.find("[")
    end = cleaned.rfind("]")
    if start == -1 or end == -1:
        logger.warning("No JSON array found in extraction output")
        return []
    try:
        data = json.loads(cleaned[start : end + 1])
        return [
            item for item in data
            if isinstance(item, dict)
            and "theme" in item
            and "claim" in item
            and "source_url" in item
        ]
    except json.JSONDecodeError as exc:
        logger.warning("Failed to parse extraction JSON: %s", exc)
        return []
