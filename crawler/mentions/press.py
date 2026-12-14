"""News and press releases: the Naver Search API when keys are set, Google News RSS otherwise."""
from __future__ import annotations

import html
import re
import urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from .. import config, net
from ..models import Mention
from .common import keywords

_TAG = re.compile(r"<[^>]+>")


def _clean(s: str) -> str:
    return html.unescape(_TAG.sub("", s or "")).strip()


def naver(query: str, display: int = 50) -> list[Mention]:
    url = "https://openapi.naver.com/v1/search/news.json?" + urllib.parse.urlencode({"query": query, "display": display, "sort": "date"})
    data = net.get_json(url, polite=False, headers={"X-Naver-Client-Id": config.NAVER_CLIENT_ID, "X-Naver-Client-Secret": config.NAVER_CLIENT_SECRET})
    out = []
    for it in data.get("items", []):
        text = f"{_clean(it.get('title'))} {_clean(it.get('description'))}"
        try:
            posted = parsedate_to_datetime(it.get("pubDate")).isoformat()
        except Exception:
            posted = None
        out.append(Mention("press", it.get("originallink") or it.get("link"), text, posted, keywords(text)))
    return out


def google_news(query: str) -> list[Mention]:
    url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": f"{query} when:7d", "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
    root = ET.fromstring(net.request(url, polite=False))
    out = []
    for item in root.iter("item"):
        title = _clean(item.findtext("title") or "")
        desc = _clean(item.findtext("description") or "")
        link = item.findtext("link") or ""
        try:
            posted = parsedate_to_datetime(item.findtext("pubDate")).isoformat()
        except Exception:
            posted = None
        text = f"{title} {desc}"
        out.append(Mention("press", link, text, posted, keywords(text)))
    return out


def collect() -> list[Mention]:
    out: list[Mention] = []
    for q in config.PRESS_QUERIES:
        try:
            out += naver(q) if config.NAVER_CLIENT_ID else google_news(q)
        except Exception as e:
            print(f"[press] {q}: {e}")
    return out
