from __future__ import annotations

from . import config, net


def notify(text: str) -> None:
    print(f"[alert] {text}")
    if not config.SLACK_WEBHOOK_URL:
        return
    try:
        net.request(config.SLACK_WEBHOOK_URL, method="POST", json_body={"text": f"[편의점 신상모아] {text}"}, polite=False)
    except Exception as e:
        print(f"[alert] slack failed: {e}")
