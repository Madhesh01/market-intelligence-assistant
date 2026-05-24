import asyncio
import logging
from typing import Optional

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

_TIMEOUT = httpx.Timeout(10.0)
_STRIP_TAGS = {"script", "style", "nav", "footer", "header", "aside", "figure", "figcaption", "form", "iframe"}
_GARBAGE_PATTERNS = (
    "prepared by", "written by", "review date", "reviewed by",
    "published by", "posted by", "all rights reserved",
)
_MAX_CHARS = 20_000  # ~5k tokens — enough for long articles


def _clean_html(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")

    # Remove unwanted tags
    for tag in soup.find_all(_STRIP_TAGS):
        tag.decompose()

    text = soup.get_text(separator="\n", strip=True)

    # Filter garbage lines
    lines = []
    for ln in text.splitlines():
        stripped = ln.strip()
        if not stripped:
            continue
        low = stripped.lower()
        if any(p in low for p in _GARBAGE_PATTERNS):
            continue
        lines.append(stripped)

    return "\n".join(lines)[:_MAX_CHARS]


async def _fetch_one(client: httpx.AsyncClient, url: str) -> tuple[str, Optional[str]]:
    """Return (url, cleaned_text) or (url, None) on failure."""
    try:
        resp = await client.get(url, follow_redirects=True)
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "")
        if "text/html" not in content_type and "text/plain" not in content_type:
            logger.warning("Skipping %s — unsupported content type: %s", url, content_type)
            return url, None
        cleaned = _clean_html(resp.text)
        if not cleaned.strip():
            logger.warning("Skipping %s — empty content after cleaning", url)
            return url, None
        return url, cleaned
    except (httpx.TimeoutException, httpx.HTTPStatusError, httpx.RequestError) as exc:
        logger.warning("Failed to fetch %s: %s", url, exc)
        return url, None


async def fetch_all(urls: list[str]) -> tuple[dict[str, str], list[str]]:
    """
    Fetch all URLs concurrently.

    Returns:
        content_map: {url: cleaned_text} for successful fetches
        failed_urls: list of URLs that could not be fetched
    """
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (compatible; MarketIntelBot/1.0; +https://market-intel.app)"
        )
    }
    async with httpx.AsyncClient(timeout=_TIMEOUT, headers=headers) as client:
        results = await asyncio.gather(*[_fetch_one(client, url) for url in urls])

    content_map: dict[str, str] = {}
    failed_urls: list[str] = []

    for url, text in results:
        if text is not None:
            content_map[url] = text
        else:
            failed_urls.append(url)

    return content_map, failed_urls
