"""For stores whose website lists cannot be read (e.g. GS25 if new products are app-only):
pull new-product candidates out of press releases and official SNS posts. Candidates go to the
admin review queue (status 'review') and only appear on the site after approval."""
from __future__ import annotations

from typing import Iterable

from . import llm
from .matching import store_of
from .models import Mention, RawProduct, STORE_NAMES
from .normalize import parse_price

SYSTEM = (
    "From Korean convenience-store news or posts, list the NEW products that are being launched. "
    "Return [{\"store\": gs25|cu|seven|emart24, \"name\": exact product name, \"price\": number or null, \"source\": the [number] of the text it came from}]. "
    "Only products clearly launched by that store; no promotions-only items, no restaurants. Empty list if none."
)


def candidates(mentions: Iterable[Mention], stores: set[str]) -> list[RawProduct]:
    texts = [m for m in mentions if store_of(m.text) in stores]
    if not texts or not llm.enabled():
        return []
    out: list[RawProduct] = []
    for i in range(0, len(texts), 15):
        chunk = texts[i : i + 15]
        try:
            items = llm.complete_json(SYSTEM, "\n\n".join(f"[{k}] {m.text[:500]}" for k, m in enumerate(chunk)), 800) or []
        except Exception as e:
            print(f"[fallback] {e}")
            continue
        for it in items if isinstance(items, list) else []:
            store, name = it.get("store"), (it.get("name") or "").strip()
            if store in stores and 2 <= len(name) <= 60:
                price = it.get("price")
                src = it.get("source")
                url = chunk[src].url if isinstance(src, int) and 0 <= src < len(chunk) else None
                out.append(RawProduct(store, name, int(price) if isinstance(price, (int, float)) else parse_price(str(price or "")), None, url))
    return out


__all__ = ["candidates", "STORE_NAMES"]
