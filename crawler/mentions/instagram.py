"""Instagram Graph API hashtag search (needs app review for instagram_basic + Instagram Public Content Access).
Limit: 30 unique hashtags per account per rolling 7 days, so the list in config stays fixed."""
from __future__ import annotations

import urllib.parse

from .. import config, net
from ..models import Mention
from .common import keywords

GRAPH = "https://graph.facebook.com/v21.0"


def enabled() -> bool:
    return bool(config.IG_USER_ID and config.IG_ACCESS_TOKEN)


def collect() -> list[Mention]:
    if not enabled():
        return []
    out: list[Mention] = []
    q = lambda **kw: urllib.parse.urlencode({"user_id": config.IG_USER_ID, "access_token": config.IG_ACCESS_TOKEN, **kw})  # noqa: E731
    for tag in config.INSTAGRAM_HASHTAGS[:20]:
        try:
            found = net.get_json(f"{GRAPH}/ig_hashtag_search?{q(q=tag)}", polite=False)
            hid = found["data"][0]["id"]
            media = net.get_json(f"{GRAPH}/{hid}/recent_media?{q(fields='caption,permalink,timestamp', limit=50)}", polite=False)
        except Exception as e:
            print(f"[instagram] #{tag}: {e}")
            continue
        for m in media.get("data", []):
            text = m.get("caption") or ""
            if m.get("permalink") and text:
                out.append(Mention("instagram", m["permalink"], text, m.get("timestamp"), keywords(text)))
    return out
