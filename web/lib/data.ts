import 'server-only';
import sample from '@/data/sample.json';
import type { CategoryId, Keyword, Product, Promo, RankDelta, RankEntry, SiteData, StoreId, TasteKind, Purpose } from './types';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

/** the site re-reads the database at most this often; the crawler also calls /api/revalidate after each run */
export const REVALIDATE_SECONDS = 1800;

async function rest<T>(path: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY!, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    next: { revalidate: REVALIDATE_SECONDS, tags: ['site'] },
  });
  if (!res.ok) throw new Error(`Supabase ${path}: ${res.status}`);
  return (await res.json()) as T;
}

interface ProductRow {
  id: string;
  store: StoreId;
  name: string;
  price: number | null;
  sale_price?: number | null;
  image_url: string | null;
  source_url: string | null;
  category: CategoryId;
  first_seen_at: string;
  promo: Promo | null;
  kind: TasteKind | null;
  sweet: number | null;
  texture: number | null;
  spicy: number | null;
  purpose: Purpose | null;
  summary: string | null;
  summary_type: 'reaction' | 'intro' | null;
  mention_count: number | null;
  summary_at: string | null;
}

interface RankRow {
  store: string;
  rank: number;
  score: number;
  delta: string | null;
  product_id: string;
}

const parseDelta = (d: string | null): RankDelta => (d === 'new' ? 'new' : Number(d ?? 0) || 0);

async function fromSupabase(): Promise<SiteData> {
  const [rows, ranks, keywords, meta] = await Promise.all([
    rest<ProductRow[]>('web_products?select=*&order=first_seen_at.desc,id.desc&limit=1000'),
    rest<RankRow[]>('web_rankings?select=*&store=eq.all&order=rank.asc'),
    rest<Keyword[]>('web_keywords?select=word,count'),
    rest<{ last_updated_at: string }[]>('web_meta?select=last_updated_at'),
  ]);
  const maxScore = Math.max(0.0001, ...ranks.map((r) => r.score));
  const maxMentions = Math.max(1, ...rows.map((r) => r.mention_count ?? 0));
  const scoreById = new Map(ranks.map((r) => [r.product_id, r.score]));
  const products: Product[] = rows.map((r) => ({
    id: r.id,
    store: r.store,
    name: r.name,
    price: r.price,
    salePrice: r.sale_price ?? null,
    imageUrl: r.image_url,
    sourceUrl: r.source_url,
    category: r.category,
    firstSeenAt: r.first_seen_at,
    promo: r.promo,
    taste:
      r.kind && r.sweet !== null && r.texture !== null && r.spicy !== null && r.purpose
        ? { kind: r.kind, sweet: r.sweet, texture: r.texture, spicy: r.spicy, purpose: r.purpose }
        : null,
    summary: r.summary,
    summaryType: r.summary_type,
    mentionCount: r.mention_count ?? 0,
    summaryAt: r.summary_at,
    popularity: scoreById.has(r.id) ? scoreById.get(r.id)! / maxScore : 0.5 * ((r.mention_count ?? 0) / maxMentions),
  }));
  // products with an official photo first (newest first within each group); ones the store
  // hasn't put a photo up for yet go to the end so they don't fill the top of the list
  products.sort((a, b) => Number(!a.imageUrl) - Number(!b.imageUrl));
  const byId = new Map(products.map((p) => [p.id, p]));
  const ranking: RankEntry[] = ranks
    .filter((r) => byId.has(r.product_id))
    .map((r) => ({ rank: r.rank, product: byId.get(r.product_id)!, delta: parseDelta(r.delta) }));
  return { products, ranking, keywords, lastUpdatedAt: meta[0]?.last_updated_at ?? new Date().toISOString(), sample: false };
}

function fromSample(): SiteData {
  const products = sample.products as unknown as Product[];
  const byId = new Map(products.map((p) => [p.id, p]));
  const ranking: RankEntry[] = sample.ranking.map((r) => ({ rank: r.rank, product: byId.get(r.productId)!, delta: r.delta as RankDelta }));
  return { products, ranking, keywords: sample.keywords, lastUpdatedAt: sample.lastUpdatedAt, sample: true };
}

export async function getSiteData(): Promise<SiteData> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return fromSample();
  try {
    return await fromSupabase();
  } catch (e) {
    console.error('[data] Supabase read failed, showing sample data', e);
    return fromSample();
  }
}

/** Fresh lookup of one product's image (and store) for /api/img — skips the page data cache so a photo
 *  added by the crawler or an admin shows up at once. Falls back to the bundled data without a DB. */
export async function getImageSource(id: string): Promise<{ url: string; store: StoreId } | null> {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/web_products?select=image_url,store&id=eq.${id}&limit=1`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const [row] = (await res.json()) as { image_url: string | null; store: StoreId }[];
    return row?.image_url ? { url: row.image_url, store: row.store } : null;
  }
  const p = (sample.products as unknown as Product[]).find((x) => x.id === id);
  return p?.imageUrl ? { url: p.imageUrl, store: p.store } : null;
}

export async function getProduct(id: string): Promise<{ product: Product | null; data: SiteData }> {
  const data = await getSiteData();
  return { product: data.products.find((p) => p.id === id) ?? null, data };
}
