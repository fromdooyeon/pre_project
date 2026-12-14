from __future__ import annotations

from typing import Iterable

from ..models import RawProduct, RawPromo


class StoreUnavailable(Exception):
    """the store's site could not be read this run (blocked, changed, down)"""


class StoreCrawler:
    store: str = ""
    site: str = ""

    def new_products(self) -> list[RawProduct]:
        """the newest products on the official site; the pipeline decides what is new to us"""
        raise NotImplementedError

    def promos(self) -> list[RawPromo]:
        """current 1+1 / 2+1 / discount items (runs once a day)"""
        return []


def dedupe(items: Iterable[RawProduct]) -> list[RawProduct]:
    from ..normalize import name_norm

    seen: dict[str, RawProduct] = {}
    for p in items:
        k = name_norm(p.name)
        if k and k not in seen:
            seen[k] = p
    return list(seen.values())
