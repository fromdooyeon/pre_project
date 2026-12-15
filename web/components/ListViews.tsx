'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CategoryChip, ProductCard, StoreChip } from './ui';
import { PageSizePicker, Pagination, usePaged } from './Pagination';
import { useLikes } from '@/lib/client';
import { CATEGORIES, categoryName } from '@/lib/categories';
import { STORES, storeById } from '@/lib/stores';
import type { CategoryId, Product, StoreId } from '@/lib/types';

const RECENT_KEY = 'moa_recent_search_v1';
const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
  } catch {
    return [];
  }
};

/** loose Korean search: spaces and middle dots ignored, matches name, store, category and summary */
const norm = (s: string) => s.toLowerCase().replace(/[\s·・,.()]/g, '');

export function SearchView({ products }: { products: Product[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [store, setStore] = useState<StoreId | 'all'>('all');
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(readRecent()), []);

  const results = useMemo(() => {
    const n = norm(q);
    return products.filter((p) => {
      if (store !== 'all' && p.store !== store) return false;
      if (cat !== 'all' && p.category !== cat) return false;
      if (!n) return true;
      return [p.name, storeById(p.store).name, categoryName(p.category), p.summary ?? ''].some((t) => norm(t).includes(n));
    });
  }, [products, q, store, cat]);
  const paged = usePaged(results, `${q}|${store}|${cat}`);

  const commit = (v: string) => {
    const t = v.trim();
    router.replace(t ? `/search?q=${encodeURIComponent(t)}` : '/search', { scroll: false });
    if (!t) return;
    const next = [t, ...readRecent().filter((x) => x !== t)].slice(0, 8);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {}
    setRecent(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 12 }}>
      <form className="section" role="search" onSubmit={(e) => { e.preventDefault(); commit(q); }}>
        <label className="search-box">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="sr-only">검색어</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="신상 이름, 맛, 편의점으로 검색" autoFocus enterKeyHint="search" />
        </label>
      </form>
      {!q && recent.length > 0 && (
        <div className="section" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span className="muted">최근 검색</span>
          {recent.map((r) => (
            <button key={r} type="button" className="kw" onClick={() => { setQ(r); commit(r); }}>{r}</button>
          ))}
        </div>
      )}
      <div className="section">
        <nav className="sm-store-menu" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="편의점 선택">
          {STORES.map((s) => (
            <StoreChip key={s.id} store={s.id} selected={store === s.id} onClick={() => setStore((c) => (c === s.id ? 'all' : s.id))} />
          ))}
        </nav>
      </div>
      <div className="scroll-x" role="group" aria-label="카테고리">
        <CategoryChip selected={cat === 'all'} onClick={() => setCat('all')}>전체</CategoryChip>
        {CATEGORIES.map((c) => (
          <CategoryChip key={c.id} selected={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</CategoryChip>
        ))}
      </div>
      <div className="section section-head" style={{ margin: 0, alignItems: 'center' }} ref={paged.top}>
        <p className="muted" style={{ margin: 0 }} aria-live="polite">{results.length}개</p>
        {results.length > 10 && <PageSizePicker size={paged.size} setSize={paged.setSize} />}
      </div>
      {results.length === 0 ? (
        <div className="empty">
          <img src="/brand/moa-search.png" alt="" />
          찾는 신상이 아직 없어요. 다른 이름으로 검색해 볼래요?
        </div>
      ) : (
        <>
          <div className="feed-grid paged-grid section">
            {paged.visible.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
          <Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} size={paged.size} goTo={paged.goTo} />
        </>
      )}
    </div>
  );
}

export function LikesView({ products }: { products: Product[] }) {
  const { ids } = useLikes();
  const byId = new Map(products.map((p) => [p.id, p]));
  const liked = ids.map((id) => byId.get(id)).filter(Boolean) as Product[];
  const gone = ids.length - liked.length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 18 }}>
      <div className="section section-head">
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>찜한 신상</h1>
        <span className="muted">이 브라우저에만 저장돼요</span>
      </div>
      {liked.length === 0 ? (
        <div className="empty">
          <img src="/brand/moa-idea.png" alt="" />
          아직 찜한 신상이 없어요. 마음에 드는 신상의 하트를 눌러 보세요.
        </div>
      ) : (
        <div className="feed-grid section" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '24px 12px' }}>
          {liked.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
      {gone > 0 && <p className="muted section">찜한 신상 중 {gone}개는 판매가 끝났거나 목록에서 내려갔어요.</p>}
    </div>
  );
}
