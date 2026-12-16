'use client';
import { useMemo, useState } from 'react';
import { PageSizePicker, Pagination, usePaged } from './Pagination';
import { CategoryChip, ProductCard, RankList, RankTicker, StoreChip, Button } from './ui';
import { openMoa } from './ChatLauncher';
import { useTaste } from '@/lib/client';
import { CATEGORIES } from '@/lib/categories';
import { STORES } from '@/lib/stores';
import { recommend, typeName } from '@/lib/taste';
import type { CategoryId, SiteData, StoreId } from '@/lib/types';

export default function HomeView({ data }: { data: SiteData }) {
  const [store, setStore] = useState<StoreId | 'all'>('all');
  const [cat, setCat] = useState<CategoryId | 'all'>('all');
  const { answers, save } = useTaste();

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of data.products) c[p.store] = (c[p.store] ?? 0) + 1;
    return c;
  }, [data.products]);

  const feed = useMemo(
    () => data.products.filter((p) => (store === 'all' || p.store === store) && (cat === 'all' || p.category === cat)),
    [data.products, store, cat],
  );
  const paged = usePaged(feed, `${store}|${cat}`);
  const picks = useMemo(() => (answers ? recommend(data.products, answers, 4, 2) : []), [answers, data.products]);
  // back to the home screen as it was before the chatbot: drop the picks and go to the top
  const backToStart = () => {
    save(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pickStore = (s: StoreId) => {
    setStore((cur) => (cur === s ? 'all' : s));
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

        <section className="reco-box" id="reco" aria-label="내 입맛 추천">
          {answers && (
            <button type="button" className="reco-close" aria-label="이전 화면으로 돌아가기" onClick={backToStart}>
              ← 이전 화면
            </button>
          )}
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
              <div className="reco-actions">
                <Button variant="quiet" onClick={backToStart}>← 이전 화면으로 돌아가기</Button>
                <Button variant="primary" onClick={openMoa}>다시 테스트하기</Button>
              </div>
            </>
          ) : (
            <Button variant="primary" block onClick={openMoa}>모아랑 입맛 찾기</Button>
          )}
        </section>

        <section aria-labelledby="feed-title" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-head section" style={{ marginBottom: 0, alignItems: 'center' }} ref={paged.top}>
            <h2 id="feed-title">
              이번 주 신상 <span style={{ color: 'var(--pink-strong)', fontSize: 14 }}>{feed.length}개</span>
            </h2>
            <PageSizePicker size={paged.size} setSize={paged.setSize} />
          </div>
          <div className="scroll-x" role="group" aria-label="카테고리">
            <CategoryChip selected={cat === 'all'} onClick={() => setCat('all')}>전체</CategoryChip>
            {CATEGORIES.map((c) => (
              <CategoryChip key={c.id} selected={cat === c.id} onClick={() => setCat(c.id)}>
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
              <div className="feed-grid paged-grid">
                {paged.visible.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <Pagination page={paged.page} pageCount={paged.pageCount} total={paged.total} size={paged.size} goTo={paged.goTo} />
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
      </aside>
    </div>
  );
}
