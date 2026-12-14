"""세븐일레븐 · https://www.7-eleven.co.kr

Product and promotion lists load in chunks from `listMoreAjax.asp`-style endpoints.
VERIFY in week 1: endpoint names, the pTab codes and card classes."""
from __future__ import annotations

from .. import net
from ..models import RawProduct, RawPromo
from ..normalize import parse_price
from .base import StoreCrawler, StoreUnavailable, dedupe
from .dom import extract_cards, has_class

SITE = "https://www.7-eleven.co.kr"
ENDPOINTS = {
    "new": SITE + "/product/listMoreAjax.asp",
    "promos": SITE + "/product/listMoreAjax.asp",
}
NEW_TAB = "5"  # 신상품 tab; VERIFY
PROMO_TABS = {"1": "1+1", "2": "2+1"}
IS_CARD = lambda n: n.tag == "li" and (n.find(has_class("name", "tit_product")) is not None)  # noqa: E731


class Seven(StoreCrawler):
    store = "seven"
    site = SITE

    def _list(self, tab: str, pages: int) -> list:
        cards = []
        for page in range(1, pages + 1):
            try:
                html = net.get_text(ENDPOINTS["new"], method="POST", data={"intPageSize": 20, "intCurrPage": page, "pTab": tab})
            except Exception as e:
                if page == 1:
                    raise StoreUnavailable(f"세븐일레븐: {e}") from e
                break
            got = extract_cards(html, SITE, IS_CARD)
            if not got:
                break
            cards += got
        return cards

    def new_products(self) -> list[RawProduct]:
        cards = self._list(NEW_TAB, 4)
        if not cards:
            raise StoreUnavailable("세븐일레븐: no product cards found")
        return dedupe(RawProduct("seven", c.name, parse_price(c.price_text), c.image, c.link or SITE + "/product/presentList.asp", None, True) for c in cards)

    def promos(self) -> list[RawPromo]:
        out: list[RawPromo] = []
        for tab, kind in PROMO_TABS.items():
            try:
                out += [RawPromo("seven", c.name, kind, parse_price(c.price_text)) for c in self._list(tab, 5)]
            except StoreUnavailable:
                continue
        return out
