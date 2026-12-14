"""A tiny HTML tree (standard library only) and a forgiving "product card" extractor.

Store websites change their markup often. Instead of one brittle CSS path per site, each crawler says
which elements are product cards, and this module pulls name, price, image and link out of each card
by looking for the usual hints (class names with name/title/price, <img>, <a href>)."""
from __future__ import annotations

import re
import urllib.parse
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Callable, Optional

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


@dataclass
class Node:
    tag: str
    attrs: dict = field(default_factory=dict)
    children: list = field(default_factory=list)  # Node | str
    parent: Optional["Node"] = None

    @property
    def classes(self) -> list[str]:
        return (self.attrs.get("class") or "").split()

    def text(self) -> str:
        out: list[str] = []

        def walk(n: "Node"):
            for c in n.children:
                if isinstance(c, str):
                    out.append(c)
                elif c.tag not in ("script", "style"):
                    walk(c)

        walk(self)
        return re.sub(r"\s+", " ", "".join(out)).strip()

    def iter(self):
        for c in self.children:
            if isinstance(c, Node):
                yield c
                yield from c.iter()

    def find_all(self, pred: Callable[["Node"], bool]) -> list["Node"]:
        return [n for n in self.iter() if pred(n)]

    def find(self, pred: Callable[["Node"], bool]) -> Optional["Node"]:
        return next((n for n in self.iter() if pred(n)), None)


class _Builder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root")
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, {k: (v or "") for k, v in attrs}, [], self.cur)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, {k: (v or "") for k, v in attrs}, [], self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


def parse(html: str) -> Node:
    b = _Builder()
    b.feed(html)
    b.close()
    return b.root


def has_class(*words: str) -> Callable[[Node], bool]:
    """matches nodes whose class list contains any of the words (substring match)"""
    return lambda n: any(w in c for c in n.classes for w in words)


_PRICE = re.compile(r"(\d{1,3}(?:,\d{3})+|\d{3,6})\s*원")
_NAME_HINT = ("name", "title", "tit", "subject", "prod_nm", "goods_nm", "itemtitle", "prodName")
_PRICE_HINT = ("price", "cost", "won")


@dataclass
class Card:
    name: str
    price_text: Optional[str]
    image: Optional[str]
    link: Optional[str]
    text: str
    node: Node


def card_from(node: Node, base_url: str) -> Optional[Card]:
    name_node = node.find(has_class(*_NAME_HINT))
    name = name_node.text() if name_node else ""
    if not name:
        img = node.find(lambda n: n.tag == "img" and n.attrs.get("alt"))
        name = img.attrs["alt"].strip() if img else ""
    if not name:
        return None
    price_node = node.find(has_class(*_PRICE_HINT))
    full = node.text()
    price_text = price_node.text() if price_node else None
    if not price_text:
        m = _PRICE.search(full)
        price_text = m.group(0) if m else None
    img = node.find(lambda n: n.tag == "img" and (n.attrs.get("src") or n.attrs.get("data-src")))
    image = None
    if img:
        src = img.attrs.get("data-src") or img.attrs.get("src")
        if src and not src.startswith("data:"):
            image = urllib.parse.urljoin(base_url, src)
    a = node if node.tag == "a" and node.attrs.get("href") else node.find(lambda n: n.tag == "a" and n.attrs.get("href", "").strip() not in ("", "#"))
    link = None
    if a is not None:
        href = a.attrs.get("href", "")
        if href and not href.lower().startswith("javascript"):
            link = urllib.parse.urljoin(base_url, href)
    return Card(name=name, price_text=price_text, image=image, link=link, text=full, node=node)


def extract_cards(html: str, base_url: str, is_card: Callable[[Node], bool]) -> list[Card]:
    root = parse(html)
    cards = []
    for n in root.find_all(is_card):
        c = card_from(n, base_url)
        if c:
            cards.append(c)
    return cards
