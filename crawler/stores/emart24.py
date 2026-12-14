"""이마트24 · https://www.emart24.co.kr

The renewed site renders product lists as HTML with paging in the query string.
VERIFY in week 1: list URLs and the card classes."""
from __future__ import annotations

from .. import net
from ..models import RawProduct, RawPromo
from ..normalize import parse_price
from .base import StoreCrawler, StoreUnavailable, dedupe
from .dom import extract_cards, has_class

SITE = "https://www.emart24.co.kr"
ENDPOINTS = {
    "new": SITE + "/goods/ff?page={page}",
    "promos": SITE + "/goods/event?page={page}&category_seq={seq}",
}
PROMO_SEQ = {"1": "1+1", "2": "2+1", "4": "할인"}
IS_CARD = has_class("itemWrap", "item_wrap", "goods-item")


class Emart24(StoreCrawler):
    store = "emart24"
    site = SITE

    def new_products(self) -> list[RawProduct]:
        out: list[RawProduct] = []
        for page in range(1, 4):
            try:
                html = net.get_text(ENDPOINTS["new"].format(page=page))
            except Exception as e:
                if page == 1:
                    raise StoreUnavailable(f"이마트24: {e}") from e
                break
            cards = extract_cards(html, SITE, IS_CARD)
            if not cards:
                break
            out += [RawProduct("emart24", c.name, parse_price(c.price_text), c.image, c.link or ENDPOINTS["new"].format(page=1), None, True) for c in cards]
        if not out:
            raise StoreUnavailable("이마트24: no product cards found")
        return dedupe(out)

    def promos(self) -> list[RawPromo]:
        out: list[RawPromo] = []
        for seq, kind in PROMO_SEQ.items():
            for page in range(1, 4):
                try:
                    html = net.get_text(ENDPOINTS["promos"].format(page=page, seq=seq))
                except Exception:
                    break
                cards = extract_cards(html, SITE, IS_CARD)
                if not cards:
                    break
                out += [RawPromo("emart24", c.name, kind, parse_price(c.price_text)) for c in cards]
        return out
