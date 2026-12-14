"""Taste tags for the recommender: kind, sweet (100 = sweet, 0 = salty), texture (0 crispy, 100 soft),
spicy 0..5 and purpose. The LLM tags; a keyword heuristic is the fallback (low confidence -> review queue)."""
from __future__ import annotations

from typing import Optional

from . import llm
from .normalize import TASTE_KIND_FOR_CATEGORY

KINDS = {"bread", "snack", "sandwich", "noodle", "rice", "etc"}
PURPOSES = {"meal", "snack", "both"}

SYSTEM = (
    "You tag Korean convenience-store products for a taste recommender. "
    "Return {\"kind\": one of bread|snack|sandwich|noodle|rice|etc, \"sweet\": 0-100 (100 = very sweet, 0 = salty/savory), "
    "\"texture\": 0-100 (0 = crispy, 100 = soft/chewy), \"spicy\": 0-5 (2 = an ordinary spicy ramen, 4 = buldak level), "
    "\"purpose\": meal|snack|both, \"confidence\": 0-1}. kind: bread = 빵·디저트·떡, snack = 과자·스낵·젤리, sandwich = 샌드위치·버거, "
    "noodle = 라면·면, rice = 도시락·김밥·밥류·떡볶이, etc = 음료·아이스크림·기타. Use the name and the people's reactions; do not guess wildly."
)


def _clamp(v, lo, hi, default):
    try:
        return max(lo, min(hi, int(round(float(v)))))
    except (TypeError, ValueError):
        return default


def validate(t: dict) -> Optional[dict]:
    if not isinstance(t, dict) or t.get("kind") not in KINDS or t.get("purpose") not in PURPOSES:
        return None
    return {
        "kind": t["kind"],
        "sweet": _clamp(t.get("sweet"), 0, 100, 50),
        "texture": _clamp(t.get("texture"), 0, 100, 50),
        "spicy": _clamp(t.get("spicy"), 0, 5, 0),
        "purpose": t["purpose"],
        "confidence": max(0.0, min(1.0, float(t.get("confidence", 0.7) or 0.7))),
    }


SWEET = ("초코", "크림", "딸기", "바닐라", "카라멜", "꿀", "허니", "슈크림", "케이크", "케익", "푸딩", "마카롱", "모찌", "당", "달콤", "흑당", "우유", "말차라떼", "젤리", "아이스크림", "빵")
SALTY = ("감자칩", "치즈", "버터갈릭", "짭짤", "소금", "김", "라면", "김치", "불고기", "치킨", "햄", "참치", "볶음밥", "도시락", "김밥", "어묵", "육포")
SPICY4 = ("불닭", "핵불닭", "극강", "청양")
SPICY3 = ("매운", "매콤", "마라", "짬뽕", "열라면", "떡볶이", "고추")
SPICY1 = ("김치", "제육")
CRISPY = ("칩", "스낵", "바삭", "크런치", "쿠키", "팝콘", "튀김", "과자", "치킨", "프레첼", "크래커", "카다이프")
SOFT = ("모찌", "푸딩", "크림", "케이크", "롤", "떡", "카스테라", "젤리", "우유", "라떼", "죽", "아이스크림", "빵")


def heuristic(name: str, category: str) -> dict:
    n = name
    kind = TASTE_KIND_FOR_CATEGORY.get(category, "etc")
    sweet = 50 + 12 * sum(w in n for w in SWEET) - 12 * sum(w in n for w in SALTY)
    texture = 50 - 15 * sum(w in n for w in CRISPY) + 15 * sum(w in n for w in SOFT)
    spicy = 4 if any(w in n for w in SPICY4) else 3 if any(w in n for w in SPICY3) else 1 if any(w in n for w in SPICY1) else 0
    purpose = "meal" if category in ("lunchbox", "noodle") else "both" if category == "sandwich" else "snack"
    return {"kind": kind, "sweet": max(5, min(95, sweet)), "texture": max(5, min(95, texture)), "spicy": spicy, "purpose": purpose, "confidence": 0.5}


def tag(name: str, category: str, reactions: list[str]) -> dict:
    if llm.enabled():
        try:
            out = llm.complete_json(SYSTEM, f"상품명: {name}\n카테고리: {category}\n반응 일부:\n" + "\n".join(f"- {r[:200]}" for r in reactions[:10]))
            v = validate(out) if out else None
            if v:
                return v
        except Exception as e:
            print(f"[tagging] {name}: {e}")
    return heuristic(name, category)
