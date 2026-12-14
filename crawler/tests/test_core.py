import unittest

from crawler import scoring, summarize, tagging
from crawler.matching import Candidate, match
from crawler.mentions.common import is_soldout, keywords
from crawler.normalize import category_for, clean_name, name_norm, parse_price
from crawler.stores.dom import extract_cards, has_class

CU_LIKE = """
<ul>
 <li class="prod_list"><div class="prod_img"><img src="//cu.bgfretail.com/img/a.jpg" alt="꾸덕초코생크림빵"></div>
   <div class="prod_text"><div class="name"><p>꾸덕초코생크림빵</p></div><div class="price"><strong>2,900</strong>원</div></div>
   <div class="tag"><span class="new">NEW</span></div></li>
 <li class="prod_list"><div class="prod_img"><img data-src="/img/b.jpg"></div>
   <div class="name"><p>도)딸기우유푸딩 120g</p></div><div class="price"><strong>2,500</strong>원</div></li>
 <li class="other">광고</li>
</ul>"""


class Normalize(unittest.TestCase):
    def test_names(self):
        self.assertEqual(clean_name("도)딸기우유푸딩 120g"), "딸기우유푸딩")
        self.assertEqual(name_norm("꾸덕 초코 생크림빵"), name_norm("꾸덕초코생크림빵"))

    def test_price(self):
        self.assertEqual(parse_price("2,900원"), 2900)
        self.assertIsNone(parse_price("가격 미정"))
        self.assertIsNone(parse_price("99원"))

    def test_categories(self):
        cases = {"매운 치킨 버거": "sandwich", "불닭 크림 삼각김밥": "lunchbox", "흑당 밀크티": "drink", "크림 까르보 불닭면": "noodle",
                 "딸기우유푸딩": "bakery", "바삭 버터갈릭 감자칩": "snack", "레몬 하이볼": "etc", "바닐라 아이스크림": "icecream"}
        for name, cat in cases.items():
            self.assertEqual(category_for(name), cat, name)
        self.assertEqual(category_for("무언가", "간편식사"), "lunchbox")


class Dom(unittest.TestCase):
    def test_cards(self):
        cards = extract_cards(CU_LIKE, "https://cu.bgfretail.com", has_class("prod_list"))
        self.assertEqual(len(cards), 2)
        self.assertEqual(cards[0].name, "꾸덕초코생크림빵")
        self.assertEqual(parse_price(cards[0].price_text), 2900)
        self.assertEqual(cards[0].image, "https://cu.bgfretail.com/img/a.jpg")
        self.assertEqual(cards[1].image, "https://cu.bgfretail.com/img/b.jpg")


class Matching(unittest.TestCase):
    cands = [Candidate("1", "cu", "꾸덕 초코 생크림빵"), Candidate("2", "gs25", "두바이 쫀득쿠키", ("두쫀쿠",)), Candidate("3", "emart24", "불닭 크림 삼각김밥")]

    def test_exact_and_alias(self):
        self.assertEqual(match("CU 꾸덕초코생크림빵 먹어봄 진짜 꾸덕", self.cands).product_id, "1")
        m = match("두쫀쿠 오늘도 품절ㅠ", self.cands)
        self.assertEqual((m.product_id, m.status), ("2", "auto"))

    def test_fuzzy_goes_to_review_or_nothing(self):
        m = match("이마트24 불닭크림 삼각 김밥 맵다", self.cands)
        self.assertIsNotNone(m)
        self.assertEqual(m.product_id, "3")
        self.assertIsNone(match("오늘 날씨 좋다", self.cands))


class Mentions(unittest.TestCase):
    def test_soldout_and_keywords(self):
        self.assertTrue(is_soldout("세 군데 갔는데 다 품절"))
        self.assertTrue(is_soldout("재고 없어서 못 샀어요"))
        self.assertFalse(is_soldout("맛있어요"))
        k = keywords("#두바이쿠키 #편의점신상 말차도 맛있음 품절")
        self.assertIn("두바이쿠키", k)
        self.assertIn("말차", k)
        self.assertIn("품절대란", k)
        self.assertNotIn("편의점신상", k)


class Scoring(unittest.TestCase):
    def test_scores_and_ranks(self):
        ids = ["a", "b", "c"]
        ments = [{"product_id": "a", "source": "instagram", "soldout_mention": True}, {"product_id": "b", "source": "instagram", "soldout_mention": False},
                 {"product_id": "b", "source": "press"}, {"product_id": "c", "source": "instagram", "status": "review"}]
        events = [{"product_id": "c", "type": "like", "session_hash": "x", "created_at": "2026-12-14T01:00:00Z"},
                  {"product_id": "c", "type": "like", "session_hash": "x", "created_at": "2026-12-14T02:00:00Z"}]
        sc = scoring.scores(ids, ments, events, {"sns": 0.4, "press": 0.2, "site": 0.4})
        self.assertAlmostEqual(sc["a"], 0.4, places=5)
        self.assertAlmostEqual(sc["b"], 0.4 / 1.5 + 0.2, places=5)
        self.assertAlmostEqual(sc["c"], 0.4)  # duplicate like in one session counts once
        top = scoring.top10(sc, {"a": "2026-12-01", "b": "2026-12-02", "c": "2026-12-03"}, {"a": 1, "b": 5})
        self.assertEqual([t["product_id"] for t in top], ["b", "c", "a"])  # b highest; c newer than a on the tie
        self.assertEqual([t["delta"] for t in top], ["+4", "new", "-2"])

    def test_no_sns_redistributes(self):
        sc = scoring.scores(["a"], [{"product_id": "a", "source": "press"}], [], {"sns": 0.4, "press": 0.2, "site": 0.4})
        self.assertAlmostEqual(sc["a"], 0.2 / 0.6, places=5)


class Summaries(unittest.TestCase):
    def test_rules(self):
        src = ["진짜 꾸덕하고 달아요 근데 너무 달아서 한 개면 충분해요"]
        self.assertTrue(summarize.valid("꾸덕한 초코에 단맛 강함, 한 개로 충분", src))
        self.assertFalse(summarize.valid("진짜 꾸덕하고 달아요 근데 너무", src))  # 5 words copied
        self.assertFalse(summarize.valid("역대급 초코빵 무조건 사세요", src))
        self.assertFalse(summarize.valid("가" * 41, src))
        fb, kind = summarize.summarize("꾸덕 초코 생크림빵", "cu", "빵·디저트", [])  # no LLM key in tests
        self.assertEqual(kind, "intro")
        self.assertLessEqual(len(fb), 40)


class Tagging(unittest.TestCase):
    def test_heuristic(self):
        t = tagging.heuristic("불닭 크림 삼각김밥", "lunchbox")
        self.assertEqual((t["kind"], t["spicy"], t["purpose"]), ("rice", 4, "meal"))
        t = tagging.heuristic("바삭 버터갈릭 감자칩", "snack")
        self.assertLess(t["texture"], 50)
        self.assertLess(t["sweet"], 50)
        self.assertIsNone(tagging.validate({"kind": "pizza", "purpose": "meal"}))
        v = tagging.validate({"kind": "snack", "purpose": "snack", "sweet": 140, "texture": -3, "spicy": 9})
        self.assertEqual((v["sweet"], v["texture"], v["spicy"]), (100, 0, 5))


if __name__ == "__main__":
    unittest.main()


class OgImageTest(unittest.TestCase):
    def test_picks_og_image_and_skips_logos(self):
        from crawler.images import og_image_from_html
        html = '<head><meta property="og:image" content="https://cdn.x.kr/news/photo/202612/1_2.jpg"><meta name="twitter:image" content="https://cdn.x.kr/logo.png"></head>'
        self.assertEqual(og_image_from_html(html), "https://cdn.x.kr/news/photo/202612/1_2.jpg")
        self.assertIsNone(og_image_from_html('<meta property="og:image" content="https://x.kr/img/logo.png">'))
        self.assertEqual(og_image_from_html("<meta content='//i.x.kr/a.jpg' property='og:image'/>"), "https://i.x.kr/a.jpg")
