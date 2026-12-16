"""한 줄 요약: ≤40 characters, written fresh (never 5+ words copied from a post), one sentence, no ad words.
reaction type with ≥3 matched mentions, intro type otherwise."""
from __future__ import annotations

import re
from typing import Optional

from . import llm
from .models import STORE_NAMES

MAX_LEN = 40
BANNED = ("최고", "대박", "역대급", "강력 추천", "무조건", "꼭 사", "1위 보장", "광고")

SYSTEM_REACTION = (
    "너는 편의점 신상 사이트의 한 줄 요약 작가야. 사람들의 반응을 읽고 핵심을 한국어 한 문장, 공백 포함 40자 이내로 새로 써. "
    "원문 문장을 옮기지 말고, 과장·광고 표현(최고, 대박, 역대급 등)과 근거 없는 숫자는 쓰지 마. 반응이 엇갈리면 '호불호'를 밝혀. "
    "맛·식감·양·가격·품절 같은 구체적인 반응을 담아. 문장만 답해."
)
SYSTEM_INTRO = (
    "너는 편의점 신상 사이트의 한 줄 소개 작가야. 상품명과 분류만 보고 어떤 상품인지 한국어 한 문장, 공백 포함 40자 이내로 써. "
    "먹어본 척하거나 맛을 단정하지 말고, 과장·광고 표현은 쓰지 마. 문장만 답해."
)


def word_ngrams(text: str, n: int = 5) -> set:
    w = re.findall(r"[0-9A-Za-z가-힣]+", text)
    return {tuple(w[i : i + n]) for i in range(len(w) - n + 1)}


def valid(summary: str, sources: list[str]) -> bool:
    s = (summary or "").strip().strip('"\'')
    if not s or len(s) > MAX_LEN or "\n" in s:
        return False
    if any(b in s for b in BANNED):
        return False
    grams = word_ngrams(s)
    return not any(grams & word_ngrams(src) for src in sources)


def intro_fallback(name: str, store: str, category_name: str) -> str:
    s = f"{STORE_NAMES.get(store, store)}에서 새로 나온 {category_name} 신상"
    return s if len(s) <= MAX_LEN else s[:MAX_LEN]


def summarize(name: str, store: str, category_name: str, mentions: list[str]) -> tuple[str, str]:
    """returns (text, type)"""
    reaction = len(mentions) >= 3
    if llm.enabled():
        for _ in range(2):  # one retry when the check fails
            try:
                if reaction:
                    user = f"상품: {name} ({STORE_NAMES.get(store, store)})\n반응 {len(mentions)}건:\n" + "\n".join(f"- {m[:300]}" for m in mentions[:30])
                    out = llm.complete(SYSTEM_REACTION, user, 120)
                else:
                    out = llm.complete(SYSTEM_INTRO, f"상품: {name}\n편의점: {STORE_NAMES.get(store, store)}\n분류: {category_name}", 120)
                out = out.strip().strip('"\'').splitlines()[0] if out else ""
                if valid(out, mentions):
                    return out, "reaction" if reaction else "intro"
            except Exception as e:
                print(f"[summarize] {name}: {e}")
                break
    return intro_fallback(name, store, category_name), "intro"


def maybe(text: Optional[str]) -> Optional[str]:
    return text if text and len(text) <= MAX_LEN else None
