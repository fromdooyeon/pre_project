from dataclasses import dataclass, field
from typing import Optional

STORES = ("gs25", "cu", "seven", "emart24")
STORE_NAMES = {"gs25": "GS25", "cu": "CU", "seven": "세븐일레븐", "emart24": "이마트24"}


@dataclass
class RawProduct:
    store: str
    name: str
    price: Optional[int] = None
    image_url: Optional[str] = None
    source_url: Optional[str] = None
    raw_category: Optional[str] = None
    is_new_badge: bool = False  # the store itself marks it NEW


@dataclass
class RawPromo:
    store: str
    name: str
    type: str  # '1+1' | '2+1' | '할인'
    price: Optional[int] = None


@dataclass
class Mention:
    source: str  # instagram | threads | press
    url: str
    text: str
    posted_at: Optional[str] = None
    keywords: list = field(default_factory=list)
