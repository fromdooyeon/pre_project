import re

SOLDOUT = re.compile(r"품절|매진|못\s?구|못\s?샀|재고\s?(?:가\s?)?없|구하기\s?(?:가\s?)?(?:힘들|어렵)|없어서\s?못")
HASHTAG = re.compile(r"#([0-9A-Za-z가-힣_+]{2,20})")
TAG_STOP = {
    "편의점", "편의점신상", "편의점신상품", "신상", "신상품", "편스타그램", "먹스타그램", "맛스타그램", "일상", "데일리",
    "gs25", "GS25", "cu", "CU", "세븐일레븐", "이마트24", "GS25신상", "CU신상", "세븐일레븐신상", "이마트24신상",
    "편의점디저트", "편의점빵", "편의점간식", "편의점추천", "맛집", "추천", "먹방", "광고", "협찬",
}
# flavor and trend words people search for, counted even without a #
FLAVOR_WORDS = ("두바이", "말차", "불닭", "흑임자", "단짠", "딸기", "초코", "마라", "크림치즈", "피스타치오", "카다이프", "1+1", "2+1", "품절대란", "로제", "고구마", "밤", "약과", "흑당", "치즈")


def is_soldout(text: str) -> bool:
    return bool(SOLDOUT.search(text or ""))


def keywords(text: str) -> list[str]:
    t = text or ""
    words = {h for h in HASHTAG.findall(t) if h not in TAG_STOP and not h.isdigit()}
    words |= {w for w in FLAVOR_WORDS if w in t}
    if is_soldout(t):
        words.add("품절대란")
    return sorted(words)
