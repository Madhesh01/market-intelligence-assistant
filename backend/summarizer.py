import asyncio
import json
import re
import logging

from langsmith import traceable

from config import llm_client, SUMMARIZER_MODEL

logger = logging.getLogger(__name__)

# --- Call 1: streaming narrative prose the user reads ---

_SHARED_RULES = """\

Rules:
- Do NOT include any document headers, titles, or metadata (no "Prepared by", "Date", "Report", "Author", "Executive Summary" headings).
- Do NOT add closing remarks, sign-offs, or placeholder text like [Your Name].
- Start writing the content immediately. No preamble."""

_NARRATIVE_PM = """\
You are a senior product intelligence analyst writing a briefing for a product manager who needs technical depth and competitive signal — not a summary of what exists, but what is notable, changed, or worth acting on.

Use ## section headers to separate major topic areas (e.g. Pricing, Product Features, Competitive Positioning, Technical Architecture). Use bullet points within each section.

For every point:
- Be specific: cite exact feature names, pricing tiers, model names, version numbers, dates where available
- State what changed or what is competitively interesting — not just what exists
- Attribute the source inline (e.g. "per github.blog", "per openai.com")

Cover what is present in the sources: feature launches, pricing moves and tier changes, competitive positioning and messaging, technical architecture shifts, go-to-market changes.""" + _SHARED_RULES

_NARRATIVE_EXEC = """\
You are a strategic intelligence analyst. Distil the provided sources into 3 to 5 executive takeaways — the insights a VP or C-suite executive needs to update their mental model or make a call.

Each takeaway must be:
- A bold, specific strategic claim as the ## title (not a topic label — write the actual insight)
- Two sentences in the body: one on what is happening, one on why it matters or what it signals

FORMAT (follow exactly):
## [The strategic insight as a declarative statement]
[What is happening — one sentence.] [Why it matters or what it signals — one sentence.]

RULES:
- 3 takeaways minimum, 5 maximum. Stop after 5.
- No introduction, no conclusion, no recommendations, no contact info, no action items.
- Do not copy section structure from source documents.
- Ignore any "Prepared by", "Author", "Contact" sections in the source.
- Start immediately with the first ##."""


# --- Call 2: silent structured extraction directly from source content ---

_EXTRACT_SYSTEM = """\
You are a data extraction assistant. Extract 12 to 15 of the most significant, unique factual claims from the provided source content.

Return a JSON object with a single key "insights" containing an array. Each item must have:
- "theme": short category label (e.g. "Pricing", "Product Features", "Market Position")
- "claim": one specific factual sentence from the source
- "source_url": the exact URL this claim came from

Prioritise claims that are specific, concrete, and competitively interesting. Skip generic marketing copy, repeated points, and obvious filler. Return no more than 12 items."""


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


def _assign_url(claim: str, content_map: dict[str, str]) -> str:
    """Best-effort: find which source URL contains the most words from the claim."""
    if not content_map:
        return ""
    if len(content_map) == 1:
        return next(iter(content_map))
    words = set(claim.lower().split())
    best_url, best_score = "", 0
    for url, text in content_map.items():
        score = sum(1 for w in words if w in text.lower())
        if score > best_score:
            best_score, best_url = score, url
    return best_url


@traceable(name="extract-insights", run_type="chain")
async def extract_insights(content_map: dict[str, str]) -> list[dict]:
    """Non-streaming structured extraction directly from source content."""
    resp = await llm_client.chat.completions.create(
        model=SUMMARIZER_MODEL,
        messages=[
            {"role": "system", "content": _EXTRACT_SYSTEM},
            {
                "role": "user",
                "content": (
                    f"Source content:\n\n{_source_block(content_map)}\n\n"
                    "Extract every factual claim you can find as JSON. Do not filter or skip any claim."
                ),
            },
        ],
        stream=False,
        response_format={
            "type": "json_schema",
            "json_schema": {
                "name": "insights_extraction",
                "strict": True,
                "schema": {
                    "type": "object",
                    "properties": {
                        "insights": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "theme":      {"type": "string"},
                                    "claim":      {"type": "string"},
                                    "source_url": {"type": "string"},
                                },
                                "required": ["theme", "claim", "source_url"],
                                "additionalProperties": False,
                            },
                        }
                    },
                    "required": ["insights"],
                    "additionalProperties": False,
                },
            },
        },
    )
    raw = resp.choices[0].message.content or ""
    logger.info("EXTRACTION RAW OUTPUT:\n%s", raw)
    result = _parse_json(raw, content_map)
    result = result[:10]  # always exactly 10 for PM; exec view curates to top 5
    logger.info("EXTRACTION PARSED: %d insights", len(result))
    return result


def _parse_json(text: str, content_map: dict[str, str]) -> list[dict]:
    cleaned = re.sub(r"```(?:json)?\s*", "", text).strip()

    start = cleaned.find("[")
    end = cleaned.rfind("]")

    # Model may have wrapped in {"claims": [...]} or similar
    if start == -1 or end == -1 or start > cleaned.find("{"):
        obj_start = cleaned.find("{")
        obj_end = cleaned.rfind("}")
        if obj_start != -1 and obj_end != -1:
            try:
                obj = json.loads(cleaned[obj_start : obj_end + 1])
                for v in obj.values():
                    if isinstance(v, list):
                        return _normalize_items(v, content_map)
            except json.JSONDecodeError:
                pass
        logger.warning("No JSON array found in extraction output")
        return []

    try:
        data = json.loads(cleaned[start : end + 1])
        return _normalize_items(data, content_map)
    except json.JSONDecodeError as exc:
        logger.warning("Failed to parse extraction JSON: %s", exc)
        return []


def _normalize_items(data: list, content_map: dict[str, str]) -> list[dict]:
    """Normalise items — strict schema means fields are guaranteed, but validate anyway."""
    result = []
    for item in data:
        if not isinstance(item, dict) or "claim" not in item:
            continue
        source_url = item.get("source_url") or ""
        if not source_url or source_url not in content_map:
            source_url = _assign_url(item["claim"], content_map)
        result.append({
            "theme":      item.get("theme", "General"),
            "claim":      item["claim"],
            "source_url": source_url,
        })
    return result
