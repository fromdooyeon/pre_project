'use client';
import { useMemo, useRef, useState } from 'react';
import { CategoryChip, MoaBubble, ProductCard, RankList, RankTicker, StoreChip, Button } from './ui';
import { openMoa } from './ChatLauncher';
import { useTaste } from '@/lib/client';
import { CATEGORIES } from '@/lib/categories';
import { STORES } from '@/lib/stores';
import { recommend, typeName } from '@/lib/taste';
import type { CategoryId, SiteData, StoreId } from '@/lib/types';

export default function HomeView({ data }: { data: SiteData }) {
  const [store, setStore] = useState<StoreId | 'all'>('all');
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const [page, setPage] = useState(0);
  const pager = useRef<HTMLDivElement>(null);
  const { answers } = useTaste();

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of data.products) c[p.store] = (c[p.store] ?? 0) + 1;
    return c;
  }, [data.products]);

  const feed = useMemo(
    () => data.products.filter((p) => (store === 'all' || p.store === store) && (cat === 'all' || p.category === cat)),
    [data.products, store, cat],
  );
  const pages = useMemo(() => {
    const out = [];
    for (let i = 0; i < feed.length; i += 4) out.push(feed.slice(i, i + 4));
    return out;
  }, [feed]);
  const picks = useMemo(() => (answers ? recommend(data.products, answers, 4, 2) : []), [answers, data.products]);
  const pickStore = (s: StoreId) => {
    setStore((cur) => (cur === s ? 'all' : s));
    setPage(0);
    pager.current?.scrollTo({ left: 0 });
  };

  return (
    <div className="home-grid">
      <div className="home-main">
        <section className="store-menu-wrap" aria-label="편의점 선택">
          <div className="section-head">
            <h2 style={{ fontSize: 16 }}>어디 신상부터 볼까요?</h2>
            <span className="muted">{store === 'all' ? '누르면 그 편의점만 보여요' : '한 번 더 누르면 전체'}</span>
          </div>
          <nav className="sm-store-menu sm-store-menu-lg" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            {STORES.map((s) => (
              <StoreChip key={s.id} store={s.id} count={`${counts[s.id] ?? 0}개`} selected={store === s.id} onClick={() => pickStore(s.id)} />
            ))}
          </nav>
        </section>

        <div className="section mobile-only">
          <RankTicker ranking={data.ranking} />
        </div>

        <section className="reco-box" aria-label="내 입맛 추천">
          <div className="reco-head">
            <img src={answers ? '/brand/moa-love.png' : '/brand/moa-idea.png'} alt="" />
            <div>
              <small>모아가 고른 내 입맛 신상</small>
              <strong>{answers ? typeName(answers) : '30초면 내 입맛을 찾아줄게'}</strong>
            </div>
          </div>
          {answers ? (
            <>
              <div className="grid-2">
                {picks.map((m) => (
                  <ProductCard key={m.product.id} product={m.product} match={m.similar ? undefined : m.match} />
                ))}
              </div>
              <Button variant="ghost" onClick={openMoa} style={{ alignSelf: 'center' }}>모아랑 다시 찾기</Button>
            </>
          ) : (
            <Button variant="primary" block onClick={openMoa}>모아랑 입맛 찾기</Button>
          )}
        </section>

        <section aria-labelledby="feed-title" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-head section" style={{ marginBottom: 0 }}>
            <h2 id="feed-title">
              이번 주 신상 <span style={{ color: 'var(--pink-strong)', fontSize: 14 }}>{feed.length}개</span>
            </h2>
          </div>
          <div className="scroll-x" role="group" aria-label="카테고리">
            <CategoryChip selected={cat === 'all'} onClick={() => setCat('all')}>전체</CategoryChip>
            {CATEGORIES.map((c) => (
              <CategoryChip key={c.id} selected={cat === c.id} onClick={() => { setCat(c.id); setPage(0); pager.current?.scrollTo({ left: 0 }); }}>
                {c.name}
              </CategoryChip>
            ))}
          </div>

          {feed.length === 0 ? (
            <div className="empty">
              <img src="/brand/moa-search.png" alt="" />
              이 조건의 신상은 아직 없어요.
            </div>
          ) : (
            <>
              <div className="mobile-only">
                <div
                  className="pager"
                  ref={pager}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 16 : el.clientWidth;
                    setPage(Math.round(el.scrollLeft / w));
                  }}
                >
                  {pages.map((pg, k) => (
                    <div key={k} className="pager-page" aria-label={`${k + 1} / ${pages.length}쪽`}>
                      {pg.map((p) => (
                        <ProductCard key={p.id} product={p} />
                      ))}
                    </div>
                  ))}
                </div>
                {pages.length > 1 && (
                  <div className="dots" aria-hidden="true">
                    {pages.map((_, k) => (
                      <i key={k} className={k === Math.min(page, pages.length - 1) ? 'on' : undefined} />
                    ))}
                    <span>
                      {Math.min(page, pages.length - 1) + 1} / {pages.length}
                    </span>
                  </div>
                )}
              </div>
              <div className="feed-grid desktop-only">
                {feed.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </>
          )}
        </section>
        {data.sample && (
          <p className="muted section" style={{ margin: 0 }}>
            지금은 12월 보도자료로 확인한 실제 신상을 보여드려요. 순위는 기사 언급 수 기준이고, 수집 DB를 연결하면 매일 두 번 자동으로 바뀌어요.
          </p>
        )}
      </div>

      <aside className="home-side" aria-label="주간 인기와 입맛 찾기">
        <section style={{ padding: '20px 8px 8px', borderRadius: 24, border: '1.5px solid var(--line)', boxShadow: 'var(--shadow-soft)' }}>
          <div className="section-head" style={{ padding: '0 12px 4px', marginBottom: 0 }}>
            <h2>주간 인기 TOP10</h2>
            <a href="/ranking" style={{ fontSize: 13, fontWeight: 700, textDecoration: 'none', padding: '8px 4px' }}>전체 보기</a>
          </div>
          <RankList ranking={data.ranking} />
        </section>
        <section style={{ padding: 20, borderRadius: 24, background: 'var(--pink-tint)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <MoaBubble pose="idea">내 입맛 알려주면 이번 주 신상 중에 딱 맞는 걸 골라줄게!</MoaBubble>
          <Button variant="primary" block onClick={openMoa}>30초 입맛 찾기</Button>
        </section>
      </aside>
    </div>
  );
}
