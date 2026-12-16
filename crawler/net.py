"""Polite HTTP: robots.txt respected, a pause between requests, a per-store request budget, small retries.
Standard library only, so the crawler runs anywhere Python 3.11+ runs."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from typing import Any, Optional

from . import config

_robots: dict[str, urllib.robotparser.RobotFileParser] = {}
_robots_unreadable: set[str] = set()
_last_hit: dict[str, float] = {}
_budget: dict[str, int] = {}


class Blocked(Exception):
    """robots.txt forbids the path, or the request budget for the host is spent"""


def _host(url: str) -> str:
    return urllib.parse.urlsplit(url).netloc


def allowed(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"
    rp = _robots.get(base)
    if rp is None:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": config.USER_AGENT})
            with urllib.request.urlopen(req, timeout=15) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except urllib.error.HTTPError as e:
            # 4xx: no robots.txt means everything is allowed; 5xx: be careful and allow nothing
            rp.parse([] if 400 <= e.code < 500 else ["User-agent: *", "Disallow: /"])
        except Exception:
            rp.parse(["User-agent: *", "Disallow: /"])
            _robots_unreadable.add(base)
        _robots[base] = rp
    return rp.can_fetch(config.USER_AGENT, url)


def request(
    url: str,
    *,
    method: str = "GET",
    data: Optional[dict] = None,
    json_body: Any = None,
    headers: Optional[dict] = None,
    polite: bool = True,
    timeout: int = 25,
    retries: int = 2,
) -> bytes:
    """polite=True: robots.txt, delay and budget apply (store websites). polite=False: official APIs."""
    host = _host(url)
    if polite:
        if not allowed(url):
            parts = urllib.parse.urlsplit(url)
            if f"{parts.scheme}://{parts.netloc}" in _robots_unreadable:
                raise Blocked(f"site unreachable (robots.txt could not be read): {parts.netloc}")
            raise Blocked(f"robots.txt disallows {url}")
        used = _budget.get(host, 0)
        if used >= config.MAX_REQUESTS_PER_STORE:
            raise Blocked(f"request budget spent for {host}")
        _budget[host] = used + 1
        wait = config.REQUEST_DELAY_SECONDS - (time.time() - _last_hit.get(host, 0))
        if wait > 0:
            time.sleep(wait)
    body = None
    h = {"User-Agent": config.USER_AGENT, "Accept-Language": "ko-KR,ko;q=0.9"}
    if data is not None:
        body = urllib.parse.urlencode(data).encode()
        h["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8"
    if json_body is not None:
        body = json.dumps(json_body).encode()
        h["Content-Type"] = "application/json"
    h.update(headers or {})
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=body, headers=h, method=method)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                _last_hit[host] = time.time()
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (400, 401, 403, 404, 422):
                break
        except Exception as e:  # timeouts, resets
            last = e
        time.sleep(2 * (attempt + 1))
    raise last  # type: ignore[misc]


def get_text(url: str, **kw) -> str:
    raw = request(url, **kw)
    for enc in ("utf-8", "euc-kr", "cp949"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


def get_json(url: str, **kw) -> Any:
    return json.loads(request(url, **kw).decode("utf-8"))


def get_bytes(url: str, timeout: int = 25) -> tuple[bytes, str]:
    """a file from an official API/CDN (no robots.txt step): (body, content-type)"""
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), (r.headers.get("Content-Type") or "").split(";")[0].strip().lower()
