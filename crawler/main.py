"""편의점 신상모아 collection pipeline. Runs twice a day from GitHub Actions (10:00 and 16:00 KST).

    python -m crawler.main --run morning   # everything: products, promos, mentions, tags, summaries, ranking
    python -m crawler.main --run evening   # products, mentions, tags for new products, revalidate
    python -m crawler.main --run morning --dry-run   # no database: crawl and print what would be written

Each step is independent: one store or one source failing never stops the others."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import traceback
import urllib.parse
from typing import Optional

from . import images, alerts, config, fallback, net, official_sns, scoring, summarize, tagging
from .matching import Candidate, match
from .mentions import instagram, press, threads
from .mentions.common import is_soldout
from .models import STORES, Mention, RawProduct
from .normalize import category_for, clean_name, name_norm
from .stores import CRAWLERS
from .stores.base import StoreUnavailable

CATEGORY_NAMES = {"lunchbox": "도시락·김밥", "sandwich": "샌드위치·버거", "bakery": "빵·디저트", "snack": "과자·스낵",
                  "noodle": "라면·면", "drink": "음료", "icecream": "아이스크림", "etc": "주류·기타"}


def now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def iso(d: dt.datetime) -> str:
    return d.isoformat().replace("+00:00", "Z")


class Pipeline:
    def __init__(self, db, run: str, dry: bool):
        self.db = db
        self.run = run
        self.dry = dry
        self.problems: list[str] = []

    # ------------------------------------------------------------------ products
    def store_products(self, store: str, items: list[RawProduct], status: str = "published") -> int:
        if self.dry:
            for p in items[:5]:
                print(f"  {store}: {clean_name(p.name)} {p.price} {category_for(p.name, p.raw_category)}")
            return len(items)
        existing = {r["name_norm"]: r for r in self.db.select("products", f"select=id,name_norm,locked_fields,image_url,price&store=eq.{store}")}
        bootstrap = not existing  # first run for this store: the site's whole list is not "new this week"
        stamp = iso(now())
        new_rows, seen_rows, touch = [], [], []
        for p in items:
            key = name_norm(p.name)
            if not key:
                continue
            if key in existing:
                row = existing[key]
                seen_rows.append({"store": store, "name_norm": key, "last_seen_at": stamp, "is_active": True})
                # only fill in what we lack; the local collector's official photos and names win
                patch = {}
                if p.image_url and not row.get("image_url") and "image_url" not in (row.get("locked_fields") or []):
                    patch["image_url"] = p.image_url
                if p.price and not row.get("price"):
                    patch["price"] = p.price
                if patch:
                    touch.append((row["id"], patch))
            else:
                first_seen = stamp if (not bootstrap or p.is_new_badge) else iso(now() - dt.timedelta(days=config.NEW_WINDOW_DAYS + 1))
                new_rows.append({"store": store, "name": clean_name(p.name), "name_norm": key, "price": p.price,
                                 "image_url": p.image_url, "source_url": p.source_url, "raw_category": p.raw_category,
                                 "category": category_for(p.name, p.raw_category), "first_seen_at": first_seen,
                                 "last_seen_at": stamp, "status": status})
                existing[key] = {"id": None, "image_url": p.image_url, "price": p.price}
        for pid, patch in touch:
            self.db.patch("products", f"id=eq.{pid}", patch)
        self.db.insert("products", new_rows, returning=False)
        self.db.upsert("products", seen_rows, "store,name_norm")
        return len(new_rows)

    def crawl_store(self, store: str, mode: str) -> Optional[list[RawProduct]]:
        run_id = None
        if not self.dry:
            run_id = self.db.insert("crawl_runs", [{"store": store}])[0]["id"]
        items: list[RawProduct] = []
        error = None
        try:
            if mode == "web":
                items = CRAWLERS[store]().new_products()
        except (StoreUnavailable, net.Blocked) as e:
            error = str(e)
        except Exception as e:
            error = f"{type(e).__name__}: {e}"
            traceback.print_exc()
        ok = error is None
        if not self.dry and run_id is not None:
            self.db.patch("crawl_runs", f"id=eq.{run_id}", {"finished_at": iso(now()), "ok": ok, "item_count": len(items), "error": error})
            self.check_anomaly(store, len(items), ok)
        if error:
            self.problems.append(f"{store}: {error}")
            return None
        print(f"[{store}] {len(items)} products on the site")
        return items

    def check_anomaly(self, store: str, count: int, ok: bool) -> None:
        recent = self.db.select("crawl_runs", f"select=item_count&store=eq.{store}&ok=is.true&order=started_at.desc&offset=1&limit=7")
        counts = [r["item_count"] or 0 for r in recent]
        if not ok:
            alerts.notify(f"{store} 수집 실패 — 직전 데이터를 유지해요. 관리자 화면에서 오류를 확인하세요.")
        elif counts and count < 0.3 * (sum(counts) / len(counts)):
            alerts.notify(f"{store} 수집 건수 급감 ({count}건, 최근 평균 {sum(counts) / len(counts):.0f}건) — 사이트 구조 변경 의심")

    def promos(self) -> None:
        for store in STORES:
            try:
                promos = CRAWLERS[store]().promos()
            except Exception as e:
                self.problems.append(f"{store} 행사: {e}")
                continue
            print(f"[{store}] {len(promos)} promos")
            if self.dry or not promos:
                continue
            ids = {r["name_norm"]: r["id"] for r in self.db.select("products", f"select=id,name_norm&store=eq.{store}&is_active=is.true")}
            rows = {}
            for pr in promos:
                pid = ids.get(name_norm(pr.name))
                if pid:
                    rows[(pid, pr.type)] = {"product_id": pid, "store": store, "type": pr.type, "price_after": pr.price}
            # today's list replaces the store's old one, so ended promotions disappear
            self.db.delete("promos", f"store=eq.{store}")
            self.db.insert("promos", rows.values(), returning=False)

    # ------------------------------------------------------------------ mentions
    def mentions(self) -> list[Mention]:
        out: list[Mention] = []
        for name, mod in (("press", press), ("instagram", instagram), ("threads", threads)):
            try:
                got = mod.collect()
                print(f"[{name}] {len(got)} posts")
                out += got
            except Exception as e:
                self.problems.append(f"{name}: {e}")
        return out

    def store_mentions(self, items: list[Mention]) -> None:
        if self.dry or not items:
            return
        since = iso(now() - dt.timedelta(days=config.NEW_WINDOW_DAYS))
        prods = self.db.select("products", f"select=id,store,name,product_aliases(alias)&first_seen_at=gte.{urllib.parse.quote(since)}&status=eq.published")
        cands = [Candidate(p["id"], p["store"], p["name"], tuple(a["alias"] for a in p.get("product_aliases") or [])) for p in prods]
        known = {r["url"] for r in self.db.select("mentions", f"select=url&created_at=gte.{urllib.parse.quote(since)}")}
        rows = []
        for m in items:
            if not m.url or m.url in known:
                continue
            known.add(m.url)
            hit = match(m.text, cands)
            rows.append({"product_id": hit.product_id if hit else None, "source": m.source, "url": m.url, "posted_at": m.posted_at,
                         "soldout_mention": is_soldout(m.text), "keywords": m.keywords, "match_confidence": hit.confidence if hit else None,
                         "status": hit.status if hit else "auto", "body": m.text[:2000]})
        self.db.insert("mentions", rows, returning=False)
        print(f"[mentions] stored {len(rows)} new, {sum(1 for r in rows if r['product_id'])} matched")

    # ------------------------------------------------------------------ photos
    def fill_images(self, limit: int = 40) -> None:
        """Products without a photo get the store's press photo (og:image of a matched press article).
        Not run by default: the site shows only the stores' own product thumbnails (collected in Korea
        by collector/store_collector.js). Kept for manual use."""
        if self.dry:
            return
        since = iso(now() - dt.timedelta(days=config.NEW_WINDOW_DAYS))
        prods = self.db.select("products", f"select=id,name,source_url,locked_fields&image_url=is.null&first_seen_at=gte.{urllib.parse.quote(since)}&status=neq.hidden&limit={limit}")
        filled = 0
        for p in prods:
            if "image_url" in (p.get("locked_fields") or []):
                continue
            urls = [m["url"] for m in self.db.select("mentions", f"select=url&product_id=eq.{p['id']}&source=eq.press&status=eq.auto&order=posted_at.desc.nullslast&limit=3")]
            src = p.get("source_url") or ""
            if src and not any(h in src for h in ("bgfretail.com", "gsretail.com", "7-eleven.co.kr", "emart24.co.kr")):
                urls.append(src)  # press/SNS-sourced product: its source is the article itself
            for u in urls:
                img = images.og_image(u)
                if img:
                    self.db.patch("products", f"id=eq.{p['id']}", {"image_url": img})
                    filled += 1
                    break
        print(f"[images] {filled} of {len(prods)} products got a press photo")

    # ------------------------------------------------------------------ AI: tags and summaries
    def tag_and_summarize(self, summaries_too: bool) -> None:
        if self.dry:
            return
        since = iso(now() - dt.timedelta(days=config.NEW_WINDOW_DAYS))
        prods = self.db.select("products", f"select=id,store,name,category,locked_fields,taste_tags(product_id),summaries(generated_at,mention_count,edited_by_admin)&first_seen_at=gte.{urllib.parse.quote(since)}")
        for p in prods:
            locked = set(p.get("locked_fields") or [])
            mentions = self.db.select("mentions", f"select=body&product_id=eq.{p['id']}&status=eq.auto&body=not.is.null&order=posted_at.desc&limit=30")
            texts = [m["body"] for m in mentions]
            if not p.get("taste_tags") and "taste" not in locked:
                t = tagging.tag(p["name"], p["category"], texts)
                self.db.upsert("taste_tags", [{"product_id": p["id"], **t, "tagged_by": "llm"}], "product_id")
            if not summaries_too or "summary" in locked:
                continue
            s = p.get("summaries")
            if s and (s.get("edited_by_admin") or s.get("mention_count", 0) == len(texts)):
                continue  # nothing new to say
            text, kind = summarize.summarize(p["name"], p["store"], CATEGORY_NAMES.get(p["category"], "신상"), texts)
            self.db.upsert("summaries", [{"product_id": p["id"], "text": text, "type": kind, "mention_count": len(texts), "generated_at": iso(now())}], "product_id")

    # ------------------------------------------------------------------ ranking + keywords
    def rank(self) -> None:
        if self.dry:
            return
        since = now() - dt.timedelta(days=config.NEW_WINDOW_DAYS)
        week = iso(now() - dt.timedelta(days=config.RANK_WINDOW_DAYS))
        prods = self.db.select("products", f"select=id,first_seen_at&status=eq.published&is_active=is.true&first_seen_at=gte.{urllib.parse.quote(iso(since))}")
        ids = [p["id"] for p in prods]
        if not ids:
            return
        ments = self.db.select("mentions", f"select=product_id,source,soldout_mention,status,keywords&posted_at=gte.{urllib.parse.quote(week)}")
        events = self.db.select("events", f"select=product_id,type,session_hash,created_at&created_at=gte.{urllib.parse.quote(week)}")
        weights = self.db.setting("rank_weights", {"sns": 0.4, "press": 0.2, "site": 0.4})
        sc = scoring.scores(ids, ments, events, weights)
        today = now().astimezone(dt.timezone(dt.timedelta(hours=9))).date().isoformat()
        prev_rows = self.db.select("rankings", f"select=product_id,rank&store=eq.all&day=lt.{today}&order=day.desc&limit=10")
        previous = {r["product_id"]: r["rank"] for r in prev_rows}
        top = scoring.top10(sc, {p["id"]: p["first_seen_at"] for p in prods}, previous)
        self.db.delete("rankings", f"day=eq.{today}")
        self.db.insert("rankings", [{"day": today, "store": "all", **t} for t in top], returning=False)
        kw = scoring.keyword_counts(ments)
        self.db.delete("keywords", f"day=eq.{today}")
        self.db.insert("keywords", [{"day": today, "word": w, "count": c} for w, c in kw], returning=False)
        print(f"[rank] top10 written, {len(kw)} keywords")

    # ------------------------------------------------------------------ run
    def go(self) -> int:
        modes = {s: "web" for s in STORES}
        if not self.dry:
            modes.update(self.db.setting("source_mode", {}) or {})
        fallback_stores = set()
        # the stores' own Instagram accounts (GS25 has no product list on the web)
        sns_products, sns_mentions = official_sns.collect(None if self.dry else self.db)
        by_store: dict[str, list] = {}
        for rp in sns_products:
            by_store.setdefault(rp.store, []).append(rp)
        for store, mine in by_store.items():
            try:
                n = self.store_products(store, mine)
                print(f"[{store}] {n} new from the official Instagram account")
            except Exception as e:
                self.problems.append(f"{store} 인스타 저장: {e}")
        for store in STORES:
            mode = modes.get(store, "web")
            if mode == "local":  # read in Korea by collector/store_collector.js; nothing to do here
                continue
            items = self.crawl_store(store, mode) if mode == "web" else None
            if items is None:
                fallback_stores.add(store)
                continue
            try:
                n = self.store_products(store, items)
                print(f"[{store}] {n} new")
            except Exception as e:
                self.problems.append(f"{store} 저장: {e}")
                traceback.print_exc()
        if self.run == "morning":
            self.promos()
        ments = self.mentions() + sns_mentions
        if fallback_stores:
            cands = fallback.candidates(ments, fallback_stores)
            print(f"[fallback] {len(cands)} candidates from press/SNS for {sorted(fallback_stores)}")
            for store in fallback_stores:
                mine = [c for c in cands if c.store == store]
                if mine:
                    try:
                        self.store_products(store, mine, status="review")
                    except Exception as e:
                        self.problems.append(f"{store} 후보 저장: {e}")
        for step, fn in (("mentions", lambda: self.store_mentions(ments)),
                         ("ai", lambda: self.tag_and_summarize(self.run == "morning")),
                         ("rank", self.rank if self.run == "morning" else (lambda: None))):
            try:
                fn()
            except Exception as e:
                self.problems.append(f"{step}: {e}")
                traceback.print_exc()
        if not self.dry:
            try:
                self.db.set_setting("last_updated_at", iso(now()))
                self.db.rpc("purge_old_mention_bodies")
            except Exception as e:
                self.problems.append(f"settings: {e}")
            revalidate()
        if self.problems:
            alerts.notify("이번 수집에서 문제가 있었어요:\n- " + "\n- ".join(self.problems))
        return 0 if len(self.problems) < len(STORES) else 1


def revalidate() -> None:
    if not (config.SITE_URL and config.REVALIDATE_SECRET):
        return
    try:
        net.request(config.SITE_URL.rstrip("/") + "/api/revalidate", method="POST", json_body={}, headers={"x-revalidate-secret": config.REVALIDATE_SECRET}, polite=False)
        print("[revalidate] ok")
    except Exception as e:
        print(f"[revalidate] {e}")


def main(argv: Optional[list[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", choices=["morning", "evening"], default=None, help="default: morning before noon KST, else evening")
    ap.add_argument("--dry-run", action="store_true", help="crawl only, write nothing")
    args = ap.parse_args(argv)
    hour = now().astimezone(dt.timezone(dt.timedelta(hours=9))).hour
    run = args.run or ("morning" if hour < 12 else "evening")
    db = None
    if not args.dry_run:
        from .db import Db

        db = Db()
    print(json.dumps({"run": run, "dry": args.dry_run, "llm": bool(config.ANTHROPIC_API_KEY), "instagram": instagram.enabled(), "threads": threads.enabled()}))
    return Pipeline(db, run, args.dry_run).go()


if __name__ == "__main__":
    sys.exit(main())
