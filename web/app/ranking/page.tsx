import type { Metadata } from 'next';
import { SiteHeader } from '@/components/Chrome';
import RankingView from '@/components/RankingView';
import { getSiteData } from '@/lib/data';
import type { RankEntry } from '@/lib/types';

export const revalidate = 1800;
export const metadata: Metadata = { title: '주간 인기 TOP10' };

export default async function RankingPage() {
  const data = await getSiteData();
  // per-store lists keep the overall order, renumbered within the store
  const byStore: Record<string, RankEntry[]> = {};
  for (const r of data.ranking) (byStore[r.product.store] ??= []).push(r);
  const sorted = [...data.products].sort((a, b) => b.popularity - a.popularity);
  for (const p of sorted) {
    const l = (byStore[p.store] ??= []);
    if (l.length < 10 && !l.some((r) => r.product.id === p.id)) l.push({ rank: 0, product: p, delta: 0 });
  }
  for (const k of Object.keys(byStore)) byStore[k] = byStore[k].slice(0, 10).map((r, i) => ({ ...r, rank: i + 1 }));
  return (
    <>
      <SiteHeader />
      <main className="page">
        <RankingView ranking={data.ranking} byStore={byStore} keywords={data.keywords} />
      </main>
    </>
  );
}
