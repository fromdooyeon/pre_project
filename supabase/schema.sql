-- 편의점 신상모아 · Supabase(PostgreSQL) schema
-- Run once in the Supabase SQL editor. The web reads with the anon key (read-only views),
-- the crawler and the admin pages write with the service role key.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- products
create table if not exists products (
  id            uuid primary key default gen_random_uuid(),
  store         text not null check (store in ('gs25', 'cu', 'seven', 'emart24')),
  name          text not null,
  name_norm     text not null,                 -- normalized name for de-duplication
  price         integer,
  image_url     text,                          -- official product image (shown with its source link)
  source_url    text,                          -- official product page
  category      text not null default 'etc',   -- one of the 8 site categories (see web/lib/categories.ts)
  raw_category  text,
  source_mode   text not null default 'web' check (source_mode in ('web', 'press_sns')),
  status        text not null default 'published' check (status in ('published', 'review', 'hidden')),
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  is_active     boolean not null default true,
  locked_fields text[] not null default '{}',  -- fields an admin edited; the crawler never overwrites them
  unique (store, name_norm)
);
create index if not exists products_first_seen on products (first_seen_at desc);

create table if not exists product_aliases (
  product_id uuid not null references products (id) on delete cascade,
  alias      text not null,
  primary key (product_id, alias)
);

create table if not exists promos (
  product_id  uuid not null references products (id) on delete cascade,
  store       text not null,
  type        text not null check (type in ('1+1', '2+1', '할인')),
  price_after integer,
  starts_on   date,
  ends_on     date,
  primary key (product_id, type)
);

-- taste tags: sweet 100 = sweet, 0 = salty · texture 0 = crispy, 100 = soft · spicy 0..5
create table if not exists taste_tags (
  product_id uuid primary key references products (id) on delete cascade,
  kind       text not null check (kind in ('bread', 'snack', 'sandwich', 'noodle', 'rice', 'etc')),
  sweet      smallint not null check (sweet between 0 and 100),
  texture    smallint not null check (texture between 0 and 100),
  spicy      smallint not null check (spicy between 0 and 5),
  purpose    text not null check (purpose in ('meal', 'snack', 'both')),
  tagged_by  text not null default 'llm' check (tagged_by in ('llm', 'admin')),
  confidence real not null default 1
);

create table if not exists mentions (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid references products (id) on delete cascade,
  source           text not null check (source in ('instagram', 'threads', 'press')),
  url              text not null unique,
  posted_at        timestamptz,
  soldout_mention  boolean not null default false,
  keywords         text[] not null default '{}',
  match_confidence real,
  status           text not null default 'auto' check (status in ('auto', 'review', 'rejected')),
  body             text,                       -- deleted after 90 days, counts stay
  created_at       timestamptz not null default now()
);
create index if not exists mentions_product on mentions (product_id, posted_at desc);

create table if not exists summaries (
  product_id    uuid primary key references products (id) on delete cascade,
  text          text not null check (char_length(text) <= 40),
  type          text not null check (type in ('reaction', 'intro')),
  mention_count integer not null default 0,
  edited_by_admin boolean not null default false,
  generated_at  timestamptz not null default now()
);

-- anonymous site signals (no personal data: a daily salted session hash)
create table if not exists events (
  id           bigserial primary key,
  product_id   uuid references products (id) on delete cascade,
  type         text not null check (type in ('view', 'like', 'outlink', 'taste_profile')),
  session_hash text not null,
  meta         text,
  created_at   timestamptz not null default now()
);
create index if not exists events_product_day on events (product_id, created_at desc);

create table if not exists rankings (
  day        date not null,
  store      text not null default 'all',
  rank       smallint not null,
  product_id uuid not null references products (id) on delete cascade,
  score      real not null,
  delta      text,                              -- '+2', '-1', '0' or 'new'
  primary key (day, store, rank)
);

create table if not exists keywords (
  day   date not null,
  word  text not null,
  count integer not null,
  primary key (day, word)
);

create table if not exists crawl_runs (
  id          bigserial primary key,
  store       text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  ok          boolean,
  item_count  integer,
  error       text
);

create table if not exists settings (
  key   text primary key,
  value jsonb not null
);
insert into settings (key, value) values
  ('rank_weights', '{"sns": 0.4, "press": 0.2, "site": 0.4}'),
  ('source_mode',  '{"gs25": "web", "cu": "web", "seven": "web", "emart24": "web"}'),
  ('last_updated_at', '"1970-01-01T00:00:00Z"')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- read views for the web (anon)
create or replace view web_products with (security_invoker = on) as
select p.id, p.store, p.name, p.price, p.image_url, p.source_url, p.category, p.first_seen_at,
       (select type from promos pr where pr.product_id = p.id and (pr.ends_on is null or pr.ends_on >= current_date) limit 1) as promo,
       t.kind, t.sweet, t.texture, t.spicy, t.purpose,
       s.text as summary, s.type as summary_type, s.mention_count, s.generated_at as summary_at,
       -- sale price when the promo is a discount ('할인'): price stays the regular price
       (select price_after from promos pr where pr.product_id = p.id and pr.type = '할인' and (pr.ends_on is null or pr.ends_on >= current_date) limit 1) as sale_price
from products p
left join taste_tags t on t.product_id = p.id
left join summaries s on s.product_id = p.id
where p.status = 'published' and p.is_active and p.first_seen_at > now() - interval '30 days';

create or replace view web_rankings with (security_invoker = on) as
select r.day, r.store, r.rank, r.score, r.delta, r.product_id
from rankings r
where r.day = (select max(day) from rankings);

create or replace view web_keywords with (security_invoker = on) as
select word, count from keywords where day = (select max(day) from keywords) order by count desc limit 12;

create or replace view web_meta with (security_invoker = on) as
select value as last_updated_at from settings where key = 'last_updated_at';

-- ---------------------------------------------------------------- row level security
alter table products enable row level security;
alter table product_aliases enable row level security;
alter table promos enable row level security;
alter table taste_tags enable row level security;
alter table mentions enable row level security;
alter table summaries enable row level security;
alter table events enable row level security;
alter table rankings enable row level security;
alter table keywords enable row level security;
alter table crawl_runs enable row level security;
alter table settings enable row level security;

-- the anon key may read what the site shows; every write goes through the service role key
create policy "public read products" on products for select using (status = 'published');
create policy "public read promos" on promos for select using (true);
create policy "public read taste" on taste_tags for select using (true);
create policy "public read summaries" on summaries for select using (true);
create policy "public read rankings" on rankings for select using (true);
create policy "public read keywords" on keywords for select using (true);
create policy "public read settings" on settings for select using (key = 'last_updated_at');

grant select on web_products, web_rankings, web_keywords, web_meta to anon;

-- ---------------------------------------------------------------- housekeeping (call daily from the crawler)
create or replace function purge_old_mention_bodies() returns void language sql set search_path = public as $$
  update mentions set body = null where body is not null and created_at < now() - interval '90 days';
$$;
