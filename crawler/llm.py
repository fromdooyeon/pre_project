"""Anthropic Messages API (standard library). Every caller has a non-LLM fallback."""
from __future__ import annotations

import json
import re
from typing import Any, Optional

from . import config, net

API = "https://api.anthropic.com/v1/messages"


def enabled() -> bool:
    return bool(config.ANTHROPIC_API_KEY)


def complete(system: str, user: str, max_tokens: int = 400) -> str:
    raw = net.request(
        API,
        method="POST",
        polite=False,
        json_body={"model": config.LLM_MODEL, "max_tokens": max_tokens, "system": system, "messages": [{"role": "user", "content": user}]},
        headers={"x-api-key": config.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01"},
        timeout=60,
    )
    data = json.loads(raw)
    return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()


def complete_json(system: str, user: str, max_tokens: int = 400) -> Optional[Any]:
    text = complete(system + "\nAnswer with JSON only, no prose.", user, max_tokens)
    m = re.search(r"(\{.*\}|\[.*\])", text, re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        return None
