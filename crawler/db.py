"""Supabase REST (PostgREST) with the service role key. Standard library only."""
from __future__ import annotations

import json
import urllib.parse
from typing import Any, Iterable, Optional

from . import config
from .net import request


class Db:
    def __init__(self, url: str = config.SUPABASE_URL, key: str = config.SUPABASE_SERVICE_ROLE_KEY):
        if not url or not key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")
        self.root = url.rstrip("/")
        self.base = self.root + "/rest/v1/"
        self.headers = {"apikey": key, "Authorization": f"Bearer {key}"}

    def _call(self, method: str, path: str, body: Any = None, prefer: Optional[str] = None) -> Any:
        h = dict(self.headers)
        if prefer:
            h["Prefer"] = prefer
        raw = request(self.base + path, method=method, json_body=body, headers=h, polite=False, retries=1)
        return json.loads(raw) if raw else None

    def select(self, table: str, query: str = "select=*") -> list[dict]:
        out: list[dict] = []
        offset = 0
        while True:
            page = self._call("GET", f"{table}?{query}&limit=1000&offset={offset}")
            out.extend(page)
            if len(page) < 1000:
                return out
            offset += 1000

    def insert(self, table: str, rows: Iterable[dict], returning: bool = True) -> list[dict]:
        rows = list(rows)
        if not rows:
            return []
        res = []
        for i in range(0, len(rows), 500):
            r = self._call("POST", table, rows[i : i + 500], "return=representation" if returning else "return=minimal")
            res.extend(r or [])
        return res

    def upsert(self, table: str, rows: Iterable[dict], on_conflict: str, returning: bool = False) -> list[dict]:
        rows = list(rows)
        if not rows:
            return []
        res = []
        prefer = "resolution=merge-duplicates," + ("return=representation" if returning else "return=minimal")
        for i in range(0, len(rows), 500):
            r = self._call("POST", f"{table}?on_conflict={urllib.parse.quote(on_conflict)}", rows[i : i + 500], prefer)
            res.extend(r or [])
        return res

    def patch(self, table: str, filters: str, values: dict) -> None:
        self._call("PATCH", f"{table}?{filters}", values, "return=minimal")

    def delete(self, table: str, filters: str) -> None:
        self._call("DELETE", f"{table}?{filters}", None, "return=minimal")

    def rpc(self, fn: str, args: Optional[dict] = None) -> Any:
        return self._call("POST", f"rpc/{fn}", args or {})

    def setting(self, key: str, default: Any = None) -> Any:
        rows = self.select("settings", f"select=value&key=eq.{urllib.parse.quote(key)}")
        return rows[0]["value"] if rows else default

    def set_setting(self, key: str, value: Any) -> None:
        self.upsert("settings", [{"key": key, "value": value}], "key")


    def upload_public(self, bucket: str, path: str, body: bytes, content_type: str) -> str:
        """put a file in a public Storage bucket (overwriting) and return its public URL"""
        import urllib.request
        req = urllib.request.Request(f"{self.root}/storage/v1/object/{bucket}/{path}", data=body, method="POST",
                                     headers={**self.headers, "Content-Type": content_type, "x-upsert": "true", "Cache-Control": "604800"})
        with urllib.request.urlopen(req, timeout=30) as r:
            r.read()
        return f"{self.root}/storage/v1/object/public/{bucket}/{path}"
