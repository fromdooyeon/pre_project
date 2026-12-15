"""New products from the stores' own Instagram accounts (Instagram Graph API, Business Discovery).

GS25 has no product list on the web, so its official account is the best official source of new
products and photos. The same reader works for the other stores' accounts (OFFICIAL_ACCOUNTS).

Business Discovery reads another professional account's public posts with *our* account's token:
GET /{IG_USER_ID}?fields=business_discovery.username(gs25_official){media{...}}
Needs IG_USER_ID + IG_ACCESS_TOKEN (a professional Instagram account linked to a Facebook Page and
a Meta app; reading accounts we don't own may need Meta app review). No scraping of instagram.com.

Post photos are copied into our 'product-images' bucket because Instagram media URLs expire."""
from __future__ import annotations

import datetime as dt
import hashlib
import re
import urllib.parse
from dataclasses import dataclass, field
from typing import Optional

from . import config, llm, net
from .models import Mention, RawProduct
from .mentions.common import keywords

GRAPH = "https://graph.facebook.com/v21.0"
FIELDS = "id,caption,media_type,media_url,permalink,timestamp,children{media_type,media_url}"
NEW_WORDS = re.compile(r"(신상|신제품|출시|NEW|new|런칭|새로\s*나온|등장|첫\s*선)")
SKIP_WORDS = re.compile(r"(당첨자|발표|채용|공지|이벤트\s*종료)")
QUOTED = re.compile(r"[‘'\"“「『<\[]\s*([^’'\"”」』>\]\n]{2,30}?)\s*[’'\"”」』>\]]")


@dataclass
class Post:
    store: str
    id: str
    caption: str
    permalink: str
    timestamp: Optional[str]
    images: list[str] = field(default_factory=list)


def enabled() -> bool:
    return bool(config.IG_USER_ID and config.IG_ACCESS_TOKEN)


def fetch_posts(store: str, username: str, limit: int = 30) -> list[Post]:
    q = urllib.parse.urlencode({
        "fields": f"business_discovery.username({username}){{media.limit({limit}){{{FIELDS}}}}}",
        "access_token": config.IG_ACCESS_TOKEN,
    })
    data = net.get_json(f"{GRAPH}/{config.IG_USER_ID}?{q}", polite=False)
    out = []
    for m in (data.get("business_discovery", {}).get("media", {}) or {}).get("data", []):
        imgs = []
        if m.get("media_type") == "CAROUSEL_ALBUM":
            imgs = [c["media_url"] for c in (m.get("children") or {}).get("data", []) if c.get("media_type") == "IMAGE" and c.get("media_url")]
        elif m.get("media_type") == "IMAGE" and m.get("media_url"):
            imgs = [m["media_url"]]
        out.append(Post(store, m["id"], m.get("caption") or "", m.get("permalink") or "", m.get("timestamp"), imgs))
    return out


def is_launch_post(p: Post, days: int = 14) -> bool:
    if not p.caption or SKIP_WORDS.search(p.caption) or not NEW_WORDS.search(p.caption):
        return False
    if p.timestamp:
        try:
            t = dt.datetime.fromisoformat(p.timestamp.replace("+0000", "+00:00"))
            if t < dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days):
                return False
        except ValueError:
            pass
    return True


def heuristic_names(caption: str) -> list[str]:
    """names written in quotes, e.g. GS25 ‘복심이 딸기샌드위치’ 출시"""
    names = []
    for m in QUOTED.finditer(caption):
        n = m.group(1).strip()
        if not re.search(r"(이벤트|증정|할인|구매|앱|우리동네|참여|댓글|팔로우)", n) and n not in names:
            names.append(n)
    return names[:6]


def extract_products(p: Post) -> list[dict]:
    """[{name, price}] for the products this post launches"""
    if llm.enabled():
        js = llm.complete_json(
            "You read a Korean convenience-store Instagram post and list the NEW products it launches. "
            "Return [{\"name\": exact product name as written, \"price\": won or null}]. "
            "Only products sold in the store; no events, gifts or apps. Empty list if none.",
            p.caption[:1500], 400)
        if isinstance(js, list):
            return [{"name": str(x.get("name", "")).strip(), "price": x.get("price")} for x in js if isinstance(x, dict) and x.get("name")][:6]
    return [{"name": n, "price": None} for n in heuristic_names(p.caption)]


def image_for(p: Post, index: int, total: int) -> Optional[str]:
    """one photo per product when the carousel has one per product, else the post's first photo"""
    if not p.images:
        return None
    if total > 1 and len(p.images) >= total + 1:   # cover + one per product
        return p.images[index + 1]
    if total > 1 and len(p.images) == total:
        return p.images[index]
    return p.images[0]


def keep_photo(db, store: str, url: str, key: str) -> Optional[str]:
    try:
        body, ctype = net.get_bytes(url)
    except Exception as e:
        print(f"[official_sns] photo {url[:60]}: {e}")
        return None
    if not ctype.startswith("image/") or not 200 < len(body) < 2_000_000:
        return None
    ext = {"image/png": "png", "image/webp": "webp"}.get(ctype, "jpg")
    return db.upload_public("product-images", f"{store}/ig_{key}.{ext}", body, ctype)


def collect(db=None) -> tuple[list[RawProduct], list[Mention]]:
    """new products (with photos kept in our bucket when a db is given) and the posts as SNS mentions"""
    if not enabled():
        return [], []
    products: list[RawProduct] = []
    mentions: list[Mention] = []
    for store, username in config.OFFICIAL_ACCOUNTS.items():
        try:
            posts = fetch_posts(store, username)
        except Exception as e:
            print(f"[official_sns] {store} @{username}: {e}")
            continue
        for p in posts:
            if p.permalink and p.caption:
                mentions.append(Mention("instagram", p.permalink, p.caption, p.timestamp, keywords(p.caption)))
            if not is_launch_post(p):
                continue
            found = extract_products(p)
            for i, item in enumerate(found):
                src = image_for(p, i, len(found))
                photo = None
                if src and db is not None:
                    key = hashlib.sha1(f"{p.id}:{i}".encode()).hexdigest()[:16]
                    photo = keep_photo(db, store, src, key)
                price = item["price"] if isinstance(item["price"], int) and 100 <= item["price"] <= 500_000 else None
                products.append(RawProduct(store, item["name"], price, photo, p.permalink, None, True))
    return products, mentions
