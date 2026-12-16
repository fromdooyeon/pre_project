"""Settings from environment variables. Everything optional: missing keys switch features off, never crash."""
import os


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


SUPABASE_URL = env("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = env("SUPABASE_SERVICE_ROLE_KEY")

SITE_URL = env("SITE_URL")  # e.g. https://shinsangmoa.vercel.app
REVALIDATE_SECRET = env("REVALIDATE_SECRET")

ANTHROPIC_API_KEY = env("ANTHROPIC_API_KEY")
LLM_MODEL = env("LLM_MODEL", "claude-haiku-5-5")

NAVER_CLIENT_ID = env("NAVER_CLIENT_ID")
NAVER_CLIENT_SECRET = env("NAVER_CLIENT_SECRET")

IG_USER_ID = env("IG_USER_ID")
IG_ACCESS_TOKEN = env("IG_ACCESS_TOKEN")
# the stores' own Instagram accounts read for new products (store=username, comma separated)
OFFICIAL_ACCOUNTS = dict(
    pair.split("=", 1) for pair in env("OFFICIAL_ACCOUNTS", "gs25=gs25_official").split(",") if "=" in pair
)
THREADS_ACCESS_TOKEN = env("THREADS_ACCESS_TOKEN")

SLACK_WEBHOOK_URL = env("SLACK_WEBHOOK_URL")

USER_AGENT = env(
    "CRAWLER_USER_AGENT",
    "ShinsangMoaBot/0.1 (+https://github.com/fromdooyeon/pre_project; contact via site footer)",
)
REQUEST_DELAY_SECONDS = float(env("REQUEST_DELAY_SECONDS", "2"))
MAX_REQUESTS_PER_STORE = int(env("MAX_REQUESTS_PER_STORE", "60"))

# fixed hashtags: Instagram allows 30 unique hashtags per account per rolling 7 days
INSTAGRAM_HASHTAGS = [h for h in env(
    "INSTAGRAM_HASHTAGS",
    "편의점신상,편의점신상품,GS25신상,CU신상,세븐일레븐신상,이마트24신상,편의점디저트,편의점빵,편의점간식,편의점추천",
).split(",") if h]
THREADS_KEYWORDS = [k for k in env("THREADS_KEYWORDS", "편의점 신상,GS25 신상,CU 신상,세븐일레븐 신상,이마트24 신상").split(",") if k]
PRESS_QUERIES = [q for q in env("PRESS_QUERIES", "GS25 신상품,CU 신상품,세븐일레븐 신상품,이마트24 신상품,편의점 신상").split(",") if q]

NEW_WINDOW_DAYS = 30  # a product counts as "신상" for 30 days after it was first collected
RANK_WINDOW_DAYS = 7
MATCH_AUTO = 0.85
MATCH_REVIEW = 0.60
