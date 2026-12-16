import unittest
from unittest import mock

from crawler import main as pipeline
from crawler.models import RawProduct
from crawler.stores.base import StoreUnavailable


class FakeOk:
    def new_products(self):
        return [RawProduct("cu", "꾸덕 초코 생크림빵", 2900, None, "https://cu.bgfretail.com/", "간편식사", True)]

    def promos(self):
        return []


class FakeDown(FakeOk):
    def new_products(self):
        raise StoreUnavailable("moved")


class DryRun(unittest.TestCase):
    def test_one_store_down_does_not_stop_the_rest(self):
        crawlers = {"gs25": FakeDown, "cu": FakeOk, "seven": FakeOk, "emart24": FakeOk}
        with mock.patch.object(pipeline, "CRAWLERS", crawlers), mock.patch.object(pipeline.Pipeline, "mentions", lambda self: []):
            p = pipeline.Pipeline(None, "morning", dry=True)
            code = p.go()
        self.assertEqual(code, 0)
        self.assertEqual(len(p.problems), 1)
        self.assertIn("gs25", p.problems[0])


if __name__ == "__main__":
    unittest.main()
