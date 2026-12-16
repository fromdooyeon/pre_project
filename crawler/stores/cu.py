"""CU (BGF리테일) · https://cu.bgfretail.com

The product and promotion lists load as HTML fragments from Ajax endpoints (see the 2023 paper on CU's
`event/plusAjax.do`). VERIFY in week 1: parameter names and card classes; adjust ENDPOINTS / IS_CARD only."""
from __future__ import annotations

from .. import net
from ..models import RawProduct, RawPromo
from ..normalize import parse_price
from .base import StoreCrawler, StoreUnavailable, dedupe
from .dom import extract_cards, has_class

SITE = "https://cu.bgfretail.com"
ENDPOINTS = {
    "products": SITE + "/product/productAjax.do",
    "promos": SITE + "/event/plusAjax.do",
}
# main categories on the CU site: 10 간편식사, 20 즉석요리, 30 과자류, 40 아이스크림, 50 식품, 60 음료
CATEGORIES = {"10": "간편식사", "20": "즉석요리", "30": "과자류", "40": "아이스크림", "50": "식품", "60": "음료"}
PROMO_CODES = {"23": "1+1", "24": "2+1"}
IS_CARD = has_class("prod_list", "prod_wrap", "prodListWrap")
PAGES_PER_CATEGORY = 2


class CU(StoreCrawler):
    store = "cu"
    site = SITE

    def new_products(self) -> list[RawProduct]:
        out: list[RawProduct] = []
        errors = []
        for code, label in CATEGORIES.items():
            for page in range(1, PAGES_PER_CATEGORY + 1):
                try:
                    html = net.get_text(
                        ENDPOINTS["products"],
                        method="POST",
                        data={"pageIndex": page, "searchMainCategory": code, "searchSubCategory": "", "listType": 0,
                              "searchCondition": "setA", "searchUseYn": "N", "gdIdx": 0, "codeParent": code},
                    )
                except Exception as e:  # one category failing should not lose the rest
                    errors.append(f"{label}: {e}")
                    break
                cards = extract_cards(html, SITE, IS_CARD)
                if not cards:
                    break
                for c in cards:
                    badge = " ".join(n.text() for n in c.node.find_all(has_class("tag", "badge", "new")))
                    out.append(RawProduct("cu", c.name, parse_price(c.price_text), c.image, c.link or SITE + "/product/product.do", label, "NEW" in badge.upper() or "신상" in badge))
        if not out:
            raise StoreUnavailable("; ".join(errors) or "no product cards found")
        return dedupe(out)

    def promos(self) -> list[RawPromo]:
        out: list[RawPromo] = []
        for code, kind in PROMO_CODES.items():
            for page in range(1, 4):
                try:
                    html = net.get_text(ENDPOINTS["promos"], method="POST", data={"pageIndex": page, "listType": 1, "searchCondition": code, "user_id": ""})
                except Exception:
                    break
                cards = extract_cards(html, SITE, IS_CARD)
                if not cards:
                    break
                out += [RawPromo("cu", c.name, kind, parse_price(c.price_text)) for c in cards]
        return out
