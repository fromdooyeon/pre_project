'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Delta, ProductPhoto, StoreChip } from './ui';
import { photoSrc } from '@/lib/photo';
import { useReducedMotion } from '@/lib/client';
import { won } from '@/lib/format';
import { STORES, storeById } from '@/lib/stores';
import type { Keyword, RankEntry, StoreId } from '@/lib/types';

/** fades and springs its children in the first time they scroll into view */
function Reveal({ delay = 0, children, as: Tag = 'div', style, className }: { delay?: number; children: ReactNode; as?: 'div' | 'li' | 'span'; style?: CSSProperties; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) return setShown(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -40px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref as never} className={`rv${shown ? ' in' : ''}${className ? ` ${className}` : ''}`} style={{ transitionDelay: `${delay}ms`, ...style }}>
      {children}
    </Tag>
  );
}

const MEDALS: [string, string][] = [
  ['var(--lime)', 'var(--ink)'],
  ['var(--ink)', '#fff'],
  ['var(--pink-strong)', '#fff'],
];

export default function RankingView({ ranking, byStore, keywords }: { ranking: RankEntry[]; byStore: Record<string, RankEntry[]>; keywords: Keyword[] }) {
  const [store, setStore] = useState<StoreId | 'all'>('all');
  const [hi, setHi] = useState(0);
  const reduce = useReducedMotion();
  const list = store === 'all' ? ranking : byStore[store] ?? [];

  useEffect(() => {
    if (reduce || list.length < 2) return;
    const t = setInterval(() => setHi((x) => (x + 1) % list.length), 1600);
    return () => clearInterval(t);
  }, [reduce, list.length]);

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <Reveal as="div" style={{ padding: '18px 16px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 style={{ margin: 0, fontSize: 24, lineHeight: '32px', fontWeight: 800, letterSpacing: '-0.02em' }}>이번 주 인기 신상 TOP10</h1>
        <span className="muted" style={{ lineHeight: '17px' }}>최근 30일 출시 신상 · 최근 7일 SNS·기사·사이트 반응 기준 · 매일 07:00 갱신</span>
      </Reveal>

      <Reveal delay={80} style={{ padding: '4px 16px' }}>
        <nav aria-label="편의점 선택" className="sm-store-menu" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {STORES.map((s) => (
            <StoreChip key={s.id} store={s.id} selected={store === s.id} onClick={() => { setStore((c) => (c === s.id ? 'all' : s.id)); setHi(0); }} />
          ))}
        </nav>
      </Reveal>

      <Reveal delay={140} className="sm-live-row" style={{ padding: '14px 16px 10px' }}>
        <span className="sm-live" aria-hidden="true" />
        오늘 반응 집계 중
      </Reveal>

      {list.length === 0 && (
        <div className="empty">
          <img src="/brand/moa-search.png" alt="" />
          이 편의점의 순위는 아직 집계 중이에요.
        </div>
      )}

      <ol key={store} style={{ listStyle: 'none', margin: 0, padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.slice(0, 3).map((r, k) => {
          const st = storeById(r.product.store);
          return (
            <Reveal as="li" key={r.product.id} delay={160 + k * 110}>
              <div className="wob" style={{ animationDelay: `${k * 0.5}s` }}>
                <Link href={`/p/${r.product.id}`} className={`rank-top${hi === k ? ' hot' : ''}`}>
                  <span className="rank-thumb">
                    <ProductPhoto src={photoSrc(r.product)} alt={r.product.name} className="photo" />
                    <span className="medal wig" style={{ animationDelay: `${k * 0.9}s`, background: MEDALS[k][0], color: MEDALS[k][1] }}>{r.rank}</span>
                  </span>
                  <span className="rank-body">
                    <img className="store" src={st.logo} alt={st.name} />
                    <span className="name">{r.product.name}</span>
                    <span className="sum">{r.product.summary}</span>
                    <span className="foot">
                      {won(r.product.price)}
                      <Delta delta={r.delta} />
                    </span>
                  </span>
                </Link>
              </div>
            </Reveal>
          );
        })}
      </ol>

      <ol key={`${store}-rest`} start={4} style={{ listStyle: 'none', margin: 0, padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {list.slice(3, 10).map((r, k) => {
          const st = storeById(r.product.store);
          return (
            <Reveal as="li" key={r.product.id} delay={(k % 3) * 70}>
              <Link href={`/p/${r.product.id}`} className={`rank-row${hi === k + 3 ? ' hot' : ''}`}>
                <span className="no">{r.rank}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flexGrow: 1 }}>
                  <span style={{ fontSize: 14, lineHeight: '20px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.product.name}</span>
                  <img src={st.logo} alt={st.name} style={{ height: 11, width: 'auto', alignSelf: 'flex-start' }} />
                </span>
                <Delta delta={r.delta} />
              </Link>
            </Reveal>
          );
        })}
      </ol>

      {keywords.length > 0 && (
        <section aria-label="이번 주 많이 언급된 키워드" style={{ padding: '28px 16px 8px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Reveal className="section-head" style={{ marginBottom: 0 }}>
            <h2 style={{ fontSize: 16 }}>이번 주 많이 언급된 키워드</h2>
            <span className="muted">SNS·기사 기준</span>
          </Reveal>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {keywords.map((k, i) => (
              <Reveal as="span" key={k.word} delay={i * 60}>
                <Link href={`/search?q=${encodeURIComponent(k.word)}`} className={`kw${i < 3 ? ' top' : ''}`}>
                  #{k.word}
                  <span>{k.count}</span>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
