"""GS25 (GS리테일) · https://gs25.gsretail.com

The old product pages under /gscvs/ko/products now redirect to the GS리테일 brand page, and new products
may only be listed in the 우리동네GS app. This crawler tries the web endpoints; when they give nothing it
raises StoreUnavailable and the pipeline falls back to press releases and the official SNS (review queue).
VERIFY in week 1 and set settings.source_mode.gs25 = 'press_sns' if the web lists are gone."""
from __future__ import annotations

import re

from .. import net
from ..models import RawProduct, RawPromo
from ..normalize import parse_price
from .base import StoreCrawler, StoreUnavailable, dedupe
from .dom import extract_cards, has_class

SITE = "https://gs25.gsretail.com"
ENDPOINTS = {
    "page": SITE + "/gscvs/ko/products/youus-freshfood",
    "products": SITE + "/gscvs/ko/products/youus-freshfood-search",
    "promo_page": SITE + "/gscvs/ko/products/event-goods",
    "promos": SITE + "/gscvs/ko/products/event-goods-search",
}
IS_CARD = has_class("prod_box", "prod_list", "goods")
PROMO_TYPES = {"ONE_TO_ONE": "1+1", "TWO_TO_ONE": "2+1", "GIFT": "할인"}


def _csrf(html: str) -> str:
    m = re.search(r'name="CSRFToken"\s+value="([^"]+)"', html) or re.search(r"CSRFToken\s*=\s*'([^']+)'", html)
    if not m:
        raise StoreUnavailable("GS25: no CSRF token (page moved?)")
    return m.group(1)


class GS25(StoreCrawler):
    store = "gs25"
    site = SITE

    def new_products(self) -> list[RawProduct]:
        try:
            token = _csrf(net.get_text(ENDPOINTS["page"]))
            data = net.get_json(ENDPOINTS["products"] + f"?CSRFToken={token}&pageNum=1&pageSize=60&searchType=&searchWord=&searchSort=searchALLSort")
        except StoreUnavailable:
            raise
        except Exception as e:
            raise StoreUnavailable(f"GS25: {e}") from e
        results = data.get("SubPageListData") or data.get("results") or []
        out = [
            RawProduct("gs25", r.get("goodsNm") or r.get("goodsName") or "", parse_price(str(r.get("price") or "")),
                       r.get("attFileNm") or r.get("imageUrl"), ENDPOINTS["page"], r.get("goodsStatNm"), bool(r.get("isNew")))
            for r in results
        ]
        out = [p for p in out if p.name]
        if not out:
            # some weeks the endpoint answers HTML; try the generic card parser before giving up
            html = net.get_text(ENDPOINTS["page"])
            out = [RawProduct("gs25", c.name, parse_price(c.price_text), c.image, c.link or ENDPOINTS["page"]) for c in extract_cards(html, SITE, IS_CARD)]
        if not out:
            raise StoreUnavailable("GS25: no products on the web lists")
        return dedupe(out)

    def promos(self) -> list[RawPromo]:
        out: list[RawPromo] = []
        try:
            token = _csrf(net.get_text(ENDPOINTS["promo_page"]))
        except Exception:
            return out
        for param, kind in PROMO_TYPES.items():
            try:
                data = net.get_json(ENDPOINTS["promos"] + f"?CSRFToken={token}&pageNum=1&pageSize=200&parameterList={param}")
            except Exception:
                continue
            for r in data.get("results") or []:
                if r.get("goodsNm"):
                    out.append(RawPromo("gs25", r["goodsNm"], kind, parse_price(str(r.get("price") or ""))))
        return out
