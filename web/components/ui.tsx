'use client';
import { GS25_APP_NOTE, photoSrc, sourceLabel } from '@/lib/photo';
// React ports of the 편의점 신상모아 design system components (window.ShinsangMoa in the design system).
import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { sendEvent, useDeviceUrl, useLikes, useReducedMotion } from '@/lib/client';
import { deltaView, isNew, won } from '@/lib/format';
import { storeById } from '@/lib/stores';
import type { Product, RankEntry, StoreId } from '@/lib/types';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Button({ variant = 'quiet', block, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' | 'ghost'; block?: boolean }) {
  return <button type="button" {...rest} className={cx('sm-btn', 'sm-press', `sm-btn-${variant}`, block && 'sm-btn-block', className)} />;
}

export function Badge({ tone = 'neutral', children }: { tone?: 'new' | 'promo' | 'neutral'; children: ReactNode }) {
  return <span className={cx('sm-badge', `sm-badge-${tone}`)}>{children}</span>;
}

export function StoreChip({ store, selected, count, onClick }: { store: StoreId | 'all'; selected: boolean; count?: string | number; onClick: () => void }) {
  const meta = store === 'all' ? null : storeById(store);
  return (
    <button type="button" className="sm-chip sm-press" aria-pressed={selected} onClick={onClick}>
      {meta ? <img src={meta.logo} alt={meta.name} className={meta.tallLogo ? 'sm-tall' : undefined} /> : '전체'}
      {count !== undefined && <span className="sm-chip-count">{count}</span>}
    </button>
  );
}

export function CategoryChip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sm-chip sm-chip-sm sm-press" aria-pressed={selected} onClick={onClick}>
      {children}
    </button>
  );
}

export function TasteOption({ selected, sub, onClick, children }: { selected: boolean; sub?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sm-opt sm-press" aria-pressed={selected} onClick={onClick}>
      <span>
        {children}
        {sub && <span className="sm-opt-sub">{sub}</span>}
      </span>
    </button>
  );
}

export const MOA = {
  cheer: '/brand/moa-cheer.png',
  search: '/brand/moa-search.png',
  love: '/brand/moa-love.png',
  idea: '/brand/moa-idea.png',
};

export function MoaBubble({ pose = 'cheer', children }: { pose?: keyof typeof MOA; children: ReactNode }) {
  return (
    <div className="sm-moa">
      <img src={MOA[pose]} alt="모아" />
      <div className="sm-bubble">
        <span className="sm-bubble-name">모아</span>
        {children}
      </div>
    </div>
  );
}

/** an official product photo, with a calm placeholder if the store's server refuses or the photo is missing */
export function ProductPhoto({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="ph">상품 이미지</span>;
  return <img src={src} alt={alt} className={className} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function Heart() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" strokeLinejoin="round" />
    </svg>
  );
}

export function LikeButton({ id, className = 'sm-like sm-press' }: { id: string; className?: string }) {
  const { has, toggle } = useLikes();
  const liked = has(id);
  return (
    <button type="button" className={className} aria-pressed={liked} aria-label={liked ? '찜 해제' : '찜하기'} onClick={(e) => { e.preventDefault(); toggle(id); }}>
      <Heart />
    </button>
  );
}

/** regular price struck through + sale price + rate, when the store lists both; else the one price */
export function PriceLine({ p, big = false }: { p: Product; big?: boolean }) {
  const sale = p.promo === '할인' && p.salePrice && p.price && p.salePrice < p.price ? p.salePrice : null;
  if (!sale) return <div className={big ? 'price-big' : 'sm-card-price'}>{won(p.price)}</div>;
  const rate = Math.round((1 - sale / p.price!) * 100);
  return (
    <div className={`price-sale${big ? ' big' : ''}`}>
      <del aria-label={`정가 ${won(p.price)}`}>{won(p.price)}</del>
      <span className="price-rate">{rate}%</span>
      <strong aria-label={`할인가 ${won(sale)}`}>{won(sale)}</strong>
    </div>
  );
}

export function ProductCard({ product: p, match }: { product: Product; match?: number }) {
  const outHref = useDeviceUrl(p.sourceUrl);
  const store = storeById(p.store);
  return (
    <article className="sm-card">
      <div style={{ position: 'relative' }}>
        <Link href={`/p/${p.id}`} className="sm-card-img" aria-label={p.name}>
          <ProductPhoto src={photoSrc(p)} alt={p.name} />
          <span className="sm-card-tags">
            {isNew(p.firstSeenAt) && <Badge tone="new">NEW</Badge>}
            {p.promo && <Badge tone="promo">{p.promo}</Badge>}
          </span>
        </Link>
        <LikeButton id={p.id} />
      </div>
      <img className="sm-card-store" src={store.logo} alt={store.name} />
      <h3 className="sm-card-name">
        <Link href={`/p/${p.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
          {p.name}
        </Link>
      </h3>
      <PriceLine p={p} />
      {p.summary && <p className="sm-card-sum">{p.summary}</p>}
      {p.sourceUrl && (
        <a className="sm-card-link" href={outHref || p.sourceUrl} target="_blank" rel="noopener noreferrer" onClick={() => sendEvent(p.id, 'outlink')}>
          {sourceLabel(p.sourceUrl, store.name)}에서 보기 ↗
        </a>
      )}
      {p.store === 'gs25' && <p className="sm-card-note">{GS25_APP_NOTE}</p>}
      {match !== undefined && match >= 70 && <span className="sm-card-match">내 입맛 {match}% 일치</span>}
    </article>
  );
}

export function Delta({ delta }: { delta: RankEntry['delta'] }) {
  const d = deltaView(delta);
  return <span className={cx('pill', d.tone)}>{d.text}</span>;
}

/** the rolling TOP10 strip: one line rolls up every 2.5s */
export function RankTicker({ ranking, href = '/ranking' }: { ranking: RankEntry[]; href?: string }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || ranking.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % ranking.length), 2500);
    return () => clearInterval(t);
  }, [reduce, ranking.length]);
  return (
    <Link href={href} className="sm-ticker sm-press" aria-label="주간 인기 TOP10 전체 보기" style={{ textDecoration: 'none', color: 'inherit' }}>
      <span className="sm-ticker-label">
        <span className="sm-live" aria-hidden="true" />
        TOP10
      </span>
      <span className="sm-ticker-win">
        {ranking.map((r, k) => {
          const off = k === i ? 0 : k === (i - 1 + ranking.length) % ranking.length ? -100 : 100;
          return (
            <span key={r.product.id} className="sm-ticker-line" style={{ transform: `translateY(${off}%)`, opacity: k === i ? 1 : 0 }} aria-hidden={k !== i}>
              <span className={cx('sm-rank-no', k === 0 && 'sm-first')}>{r.rank}</span>
              <span className="sm-name">{r.product.name}</span>
              <Delta delta={r.delta} />
            </span>
          );
        })}
      </span>
    </Link>
  );
}

/** expanded TOP10 list with the travelling highlight, for the desktop sidebar */
export function RankList({ ranking }: { ranking: RankEntry[] }) {
  const [hi, setHi] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || ranking.length < 2) return;
    const t = setInterval(() => setHi((x) => (x + 1) % ranking.length), 1800);
    return () => clearInterval(t);
  }, [reduce, ranking.length]);
  return (
    <>
      <div className="sm-live-row">
        <span className="sm-live" aria-hidden="true" />
        오늘 반응 집계 중
      </div>
      <ol className="sm-ranklist">
        {ranking.map((r, k) => (
          <li key={r.product.id} className={k === hi ? 'sm-hot' : undefined} style={{ '--i': k } as CSSProperties}>
            <span className={cx('sm-rank-no', k === 0 && 'sm-first')}>{r.rank}</span>
            <img src={storeById(r.product.store).logo} alt={storeById(r.product.store).name} />
            <Link href={`/p/${r.product.id}`} className="sm-name" style={{ color: 'inherit', textDecoration: 'none' }}>
              {r.product.name}
            </Link>
            <Delta delta={r.delta} />
          </li>
        ))}
      </ol>
    </>
  );
}
