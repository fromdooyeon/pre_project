"""Link a post or article to the product it talks about.

score 1.0  the cleaned product name (or an alias) appears in the text
score ~    otherwise the best fuzzy match of the name against same-length windows of the text,
           boosted when the store is named too. ≥0.85 auto, 0.60–0.85 review queue, below: ignored."""
from __future__ import annotations

import re
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Iterable, Optional

from . import config
from .models import STORE_NAMES
from .normalize import name_norm

_STORE_WORDS = {
    "gs25": ("gs25", "지에스25", "gs편의점"),
    "cu": ("cu", "씨유"),
    "seven": ("세븐일레븐", "7eleven", "세븐"),
    "emart24": ("이마트24", "emart24"),
}


@dataclass
class Candidate:
    id: str
    store: str
    name: str
    aliases: tuple = ()


@dataclass
class Match:
    product_id: str
    confidence: float
    status: str  # auto | review


def _norm_text(t: str) -> str:
    return re.sub(r"[^0-9a-z가-힣+]", "", (t or "").lower())


def score(text_norm: str, cand: Candidate) -> float:
    keys = [name_norm(cand.name)] + [name_norm(a) for a in cand.aliases]
    keys = [k for k in keys if len(k) >= 3]
    if not keys:
        return 0.0
    if any(k in text_norm for k in keys):
        return 1.0
    best = 0.0
    for k in keys:
        L = len(k)
        if L > len(text_norm):
            continue
        step = max(1, L // 4)
        for i in range(0, len(text_norm) - L + 1, step):
            r = SequenceMatcher(None, k, text_norm[i : i + L]).ratio()
            if r > best:
                best = r
    if any(w in text_norm for w in _STORE_WORDS.get(cand.store, ())):
        best = min(1.0, best + 0.08)
    return best


def match(text: str, candidates: Iterable[Candidate]) -> Optional[Match]:
    t = _norm_text(text)
    best: tuple[float, Optional[Candidate]] = (0.0, None)
    for c in candidates:
        s = score(t, c)
        if s > best[0]:
            best = (s, c)
    s, c = best
    if c is None or s < config.MATCH_REVIEW:
        return None
    return Match(c.id, round(s, 3), "auto" if s >= config.MATCH_AUTO else "review")


def store_of(text: str) -> Optional[str]:
    t = _norm_text(text)
    for store, words in _STORE_WORDS.items():
        if any(w in t for w in words):
            return store
    return None


__all__ = ["Candidate", "Match", "match", "score", "store_of", "STORE_NAMES"]
