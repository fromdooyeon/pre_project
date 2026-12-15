import datetime as dt
import unittest
from unittest import mock

from crawler import official_sns as sns


def post(caption, images=(), days_ago=1):
    ts = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days_ago)).strftime("%Y-%m-%dT%H:%M:%S+0000")
    return sns.Post("gs25", "1", caption, "https://www.instagram.com/p/x/", ts, list(images))


class OfficialSnsTest(unittest.TestCase):
    def test_launch_posts_only(self):
        self.assertTrue(sns.is_launch_post(post("GS25 ‘복심이 딸기샌드위치’ 신상 출시!")))
        self.assertFalse(sns.is_launch_post(post("이벤트 당첨자 발표 안내")))
        self.assertFalse(sns.is_launch_post(post("오늘도 좋은 하루")))
        self.assertFalse(sns.is_launch_post(post("‘딸기꾸덕바’ 출시", days_ago=40)))

    def test_quoted_names(self):
        cap = "겨울엔 딸기🍓 GS25 ‘복심이 딸기샌드위치’와 '로로멜로 딸기꾸덕바' 출시! ‘우리동네GS 앱’에서 예약"
        self.assertEqual(sns.heuristic_names(cap), ["복심이 딸기샌드위치", "로로멜로 딸기꾸덕바"])

    def test_photo_per_product(self):
        p = post("x", ["cover", "a", "b"])
        self.assertEqual([sns.image_for(p, i, 2) for i in range(2)], ["a", "b"])
        self.assertEqual(sns.image_for(post("x", ["a", "b"]), 1, 2), "b")
        self.assertEqual(sns.image_for(post("x", ["only"]), 1, 3), "only")
        self.assertIsNone(sns.image_for(post("x"), 0, 1))

    def test_collect_without_llm_or_db(self):
        media = {"business_discovery": {"media": {"data": [
            {"id": "9", "media_type": "CAROUSEL_ALBUM", "caption": "GS25 신상 ‘로로멜로 레어치즈타르트’ 출시",
             "permalink": "https://www.instagram.com/p/abc/", "timestamp": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+0000"),
             "children": {"data": [{"media_type": "IMAGE", "media_url": "https://cdn/x.jpg"}]}},
        ]}}}
        with mock.patch.object(sns.config, "IG_USER_ID", "1"), mock.patch.object(sns.config, "IG_ACCESS_TOKEN", "t"), \
             mock.patch.object(sns.config, "OFFICIAL_ACCOUNTS", {"gs25": "gs25_official"}), \
             mock.patch.object(sns.llm, "enabled", return_value=False), mock.patch.object(sns.net, "get_json", return_value=media):
            products, mentions = sns.collect(None)
        self.assertEqual([p.name for p in products], ["로로멜로 레어치즈타르트"])
        self.assertTrue(products[0].is_new_badge)
        self.assertEqual(products[0].source_url, "https://www.instagram.com/p/abc/")
        self.assertEqual(len(mentions), 1)
