"""Product photos for products that the store sites could not give us an image for.

Press releases about a new product almost always carry the store's own product photo
(credited e.g. "사진제공=BGF리테일"), published as the article's og:image. For each product
without an image we read the og:image of the newest press article matched to it.
The site never hotlinks these: it loads them through its own /api/img/<id> route."""
from __future__ import annotations

import re
from html import unescape
from typing import Optional

from . import net

_META = re.compile(r"<meta\b[^>]*>", re.I)
_ATTR = re.compile(r'([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')')
_SKIP = re.compile(r"logo|favicon|default|noimage|no_image|blank|placeholder|/member/|profile", re.I)


def og_image_from_html(html: str) -> Optional[str]:
    best: dict[str, str] = {}
    for tag in _META.findall(html[:200_000]):
        attrs = {m.group(1).lower(): unescape(m.group(3) if m.group(3) is not None else m.group(4)) for m in _ATTR.finditer(tag)}
        key = (attrs.get("property") or attrs.get("name") or "").lower()
        if key in ("og:image", "og:image:url", "og:image:secure_url", "twitter:image") and attrs.get("content"):
            best.setdefault(key, attrs["content"].strip())
    for key in ("og:image:secure_url", "og:image", "og:image:url", "twitter:image"):
        url = best.get(key)
        if url and url.startswith("//"):
            url = "https:" + url
        if url and re.match(r"https?://", url) and not _SKIP.search(url) and not url.lower().endswith((".svg", ".gif", ".ico")):
            return url
    return None


def og_image(article_url: str) -> Optional[str]:
    try:
        return og_image_from_html(net.get_text(article_url))
    except Exception as e:  # blocked by robots.txt, timeouts, … — just try the next article
        print(f"[images] {article_url}: {e}")
        return None
