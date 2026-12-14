"""Name cleaning, de-duplication keys, prices and the 8 site categories."""
from __future__ import annotations

import hashlib
import html
import re
from typing import Optional

# brand prefixes like "도)" or "CU)" and size/volume suffixes are not part of the product name people use
_PREFIX = re.compile(r"^\s*(?:[가-힣A-Za-z0-9]{1,6}\)\s*)+")
_BRACKETS = re.compile(r"[\(\[\{](?:[^)\]\}]*)[\)\]\}]")
_SIZE = re.compile(r"\s*\d+(?:\.\d+)?\s*(?:ml|mL|ML|l|L|g|G|kg|KG|입|개입|매|p|P|구)\b")
_SPACES = re.compile(r"\s+")


def clean_name(name: str) -> str:
    n = html.unescape(name or "")
    n = _PREFIX.sub("", n)
    n = _SIZE.sub("", n)
    n = _SPACES.sub(" ", n).strip(" -_/")
    return n


def name_norm(name: str) -> str:
    """the de-duplication key: lowercase, no spaces, brackets or punctuation"""
    n = clean_name(name).lower()
    n = _BRACKETS.sub("", n)
    n = re.sub(r"[^0-9a-z가-힣+]", "", n)
    return n


def product_key(store: str, name: str) -> str:
    return hashlib.sha1(f"{store}|{name_norm(name)}".encode()).hexdigest()


def parse_price(text: Optional[str]) -> Optional[int]:
    if not text:
        return None
    m = re.search(r"(\d{1,3}(?:,\d{3})+|\d{3,6})\s*원?", text)
    if not m:
        return None
    v = int(m.group(1).replace(",", ""))
    return v if 100 <= v <= 500_000 else None


# keyword -> category, checked in order; the first hit wins
_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("icecream", ("아이스크림", "아이스바", "빙수", "젤라또", "파르페", "콘아이스")),
    ("etc", ("맥주", "하이볼", "소주", "와인", "막걸리", "위스키", "칵테일", "샴페인", "사케")),
    ("noodle", ("라면", "우동", "짬뽕", "짜장", "파스타", "국수", "냉면", "쫄면", "볶음면", "컵면", "누들", "불닭면")),
    ("sandwich", ("샌드위치", "버거", "샌드", "핫도그", "토스트", "브리또", "또띠아")),
    ("lunchbox", ("도시락", "김밥", "삼각", "주먹밥", "덮밥", "볶음밥", "비빔밥", "떡볶이", "죽", "만두", "치킨", "밥")),
    ("bakery", ("빵", "케이크", "케익", "롤케", "모찌", "떡", "쿠키", "도넛", "마카롱", "푸딩", "베이글", "디저트", "타르트", "파이", "카스테라", "브라우니", "슈크림", "티라미수")),
    ("snack", ("과자", "칩", "스낵", "팝콘", "젤리", "초콜릿", "초코바", "사탕", "껌", "크래커", "프레첼", "견과")),
    ("drink", ("음료", "커피", "라떼", "우유", "주스", "에이드", "아이스티", "밀크티", "콜라", "사이다", "탄산", "스무디", "요구르트", "두유", "생수", "아메리카노")),
]

# words the stores themselves use for their sections
_RAW = {
    "간편식사": "lunchbox", "도시락": "lunchbox", "김밥": "lunchbox", "주먹밥": "lunchbox", "즉석요리": "lunchbox",
    "샌드위치": "sandwich", "햄버거": "sandwich", "빵": "bakery", "베이커리": "bakery", "디저트": "bakery",
    "과자": "snack", "스낵": "snack", "라면": "noodle", "음료": "drink", "아이스크림": "icecream",
    "주류": "etc", "생활용품": "etc",
}


def category_for(name: str, raw_category: Optional[str] = None) -> str:
    """specific words in the name win; the store's own section is the fallback"""
    n = clean_name(name)
    for cat, words in _RULES:
        if any(w in n for w in words):
            return cat
    if raw_category:
        for k, v in _RAW.items():
            if k in raw_category:
                return v
    return "etc"


TASTE_KIND_FOR_CATEGORY = {
    "lunchbox": "rice", "sandwich": "sandwich", "bakery": "bread", "snack": "snack",
    "noodle": "noodle", "drink": "etc", "icecream": "etc", "etc": "etc",
}
