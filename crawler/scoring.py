"""Popularity score and the weekly TOP10 (spec: 'Popularity score and weekly TOP10').

score = w_sns * S_sns + w_press * S_press + w_site * S_site, each part normalized 0..1 against the best product,
over the last 7 days, for products first seen in the last 30 days. Sold-out mentions count 1.5x.
Site signal: views 1, outlinks 2, likes 3, one per session per type per day.
Without any SNS data the SNS weight is spread over the other two."""
from __future__ import annotations

from collections import Counter, defaultdict
from typing import Iterable


def site_points(events: Iterable[dict]) -> dict[str, float]:
    weights = {"view": 1, "outlink": 2, "like": 3}
    seen = set()
    pts: dict[str, float] = defaultdict(float)
    for e in events:
        if e.get("type") not in weights or not e.get("product_id"):
            continue
        key = (e["product_id"], e["type"], e.get("session_hash"), (e.get("created_at") or "")[:10])
        if key in seen:
            continue
        seen.add(key)
        pts[e["product_id"]] += weights[e["type"]]
    return pts


def mention_points(mentions: Iterable[dict]) -> tuple[dict[str, float], dict[str, float]]:
    sns: dict[str, float] = defaultdict(float)
    press: dict[str, float] = defaultdict(float)
    for m in mentions:
        pid = m.get("product_id")
        if not pid or m.get("status") == "rejected" or m.get("status") == "review":
            continue
        if m.get("source") == "press":
            press[pid] += 1
        else:
            sns[pid] += 1.5 if m.get("soldout_mention") else 1
    return sns, press


def _norm(d: dict[str, float], ids: list[str]) -> dict[str, float]:
    top = max((d.get(i, 0) for i in ids), default=0) or 1
    return {i: d.get(i, 0) / top for i in ids}


def scores(product_ids: list[str], mentions: list[dict], events: list[dict], weights: dict) -> dict[str, float]:
    sns, press = mention_points(mentions)
    site = site_points(events)
    w = {"sns": float(weights.get("sns", 0.4)), "press": float(weights.get("press", 0.2)), "site": float(weights.get("site", 0.4))}
    if not any(sns.values()):
        rest = w["press"] + w["site"] or 1
        w = {"sns": 0.0, "press": w["press"] / rest, "site": w["site"] / rest}
    ns, np_, nsite = _norm(sns, product_ids), _norm(press, product_ids), _norm(site, product_ids)
    return {i: round(w["sns"] * ns[i] + w["press"] * np_[i] + w["site"] * nsite[i], 6) for i in product_ids}


def top10(score_by_id: dict[str, float], first_seen: dict[str, str], previous: dict[str, int]) -> list[dict]:
    """ties: the newer product first. delta compares with yesterday's rank: '+2', '-1', '0', or 'new'"""
    ordered = sorted(score_by_id, key=lambda i: first_seen.get(i, ""), reverse=True)  # newest first...
    ordered.sort(key=lambda i: -score_by_id[i])  # ...then by score (stable sort keeps newest first on ties)
    out = []
    for r, pid in enumerate(ordered[:10], 1):
        if pid in previous:
            d = previous[pid] - r
            delta = f"+{d}" if d > 0 else str(d)
        else:
            delta = "new"
        out.append({"rank": r, "product_id": pid, "score": score_by_id[pid], "delta": delta})
    return out


def keyword_counts(mentions: Iterable[dict], limit: int = 12) -> list[tuple[str, int]]:
    c: Counter = Counter()
    for m in mentions:
        for k in m.get("keywords") or []:
            c[k] += 1
    return c.most_common(limit)
