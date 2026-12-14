"""Threads keyword search API (public posts after the threads_keyword_search permission is approved)."""
from __future__ import annotations

import urllib.parse

from .. import config, net
from ..models import Mention
from .common import keywords

API = "https://graph.threads.net/v1.0/keyword_search"


def enabled() -> bool:
    return bool(config.THREADS_ACCESS_TOKEN)


def collect() -> list[Mention]:
    if not enabled():
        return []
    out: list[Mention] = []
    for kw in config.THREADS_KEYWORDS:
        url = API + "?" + urllib.parse.urlencode({"q": kw, "search_type": "RECENT", "fields": "id,text,permalink,timestamp", "access_token": config.THREADS_ACCESS_TOKEN})
        try:
            data = net.get_json(url, polite=False)
        except Exception as e:
            print(f"[threads] {kw}: {e}")
            continue
        for p in data.get("data", []):
            text = p.get("text") or ""
            if p.get("permalink") and text:
                out.append(Mention("threads", p["permalink"], text, p.get("timestamp"), keywords(text)))
    return out
