'use client';
import { useEffect, useMemo, useRef, useState } from 'react';

export const PAGE_SIZES = [10, 30, 50] as const;
type Size = (typeof PAGE_SIZES)[number];
const SIZE_KEY = 'moa_page_size_v1';

/**
 * Splits a list into pages. The page size is remembered in this browser;
 * without a saved choice phones start at 10 and wider screens at 30.
 * `resetKey` (filters, search words) sends the list back to page 1.
 */
export function usePaged<T>(items: T[], resetKey: string) {
  const [size, setSizeState] = useState<Size>(30);
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let saved: number | null = null;
    try {
      saved = Number(localStorage.getItem(SIZE_KEY)) || null;
    } catch {}
    if (saved && (PAGE_SIZES as readonly number[]).includes(saved)) setSizeState(saved as Size);
    else if (window.matchMedia('(max-width: 1023px)').matches) setSizeState(10);
  }, []);

  useEffect(() => setPage(1), [resetKey]);

  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pageCount);
  const visible = useMemo(() => items.slice((current - 1) * size, current * size), [items, current, size]);

  const scrollUp = () => {
    const el = top.current;
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 80;
    if (y < window.scrollY) window.scrollTo({ top: y, behavior: 'smooth' });
  };

  const goTo = (n: number) => {
    setPage(Math.min(Math.max(1, n), pageCount));
    scrollUp();
  };

  const setSize = (s: Size) => {
    // keep the first product on screen in view after changing the size
    const firstIndex = (current - 1) * size;
    setSizeState(s);
    setPage(Math.floor(firstIndex / s) + 1);
    try {
      localStorage.setItem(SIZE_KEY, String(s));
    } catch {}
  };

  return { visible, page: current, pageCount, size, setSize, goTo, top, total: items.length };
}

/** page numbers with gaps: 1 … 4 5 6 … 20 */
function numbers(page: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const set = new Set([1, count, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => set.add(n));
  if (page >= count - 2) [count - 3, count - 2, count - 1].forEach((n) => set.add(n));
  const sorted = [...set].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return out;
}

export function PageSizePicker({ size, setSize }: { size: number; setSize: (s: Size) => void }) {
  return (
    <div className="page-size" role="group" aria-label="한 번에 볼 개수">
      {PAGE_SIZES.map((s) => (
        <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}>
          {s}개씩
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, pageCount, total, size, goTo }: { page: number; pageCount: number; total: number; size: number; goTo: (n: number) => void }) {
  if (pageCount <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return (
    <nav className="pagination" aria-label="페이지">
      <div className="pagination-row">
        <button type="button" className="pg-arrow" onClick={() => goTo(page - 1)} disabled={page === 1} aria-label="이전 페이지">
          ‹ <span>이전</span>
        </button>
        {numbers(page, pageCount).map((n, i) =>
          n === 'gap' ? (
            <span key={`g${i}`} className="pg-gap" aria-hidden="true">…</span>
          ) : (
            <button key={n} type="button" className="pg-num" aria-current={n === page ? 'page' : undefined} aria-label={`${n}페이지`} onClick={() => goTo(n)}>
              {n}
            </button>
          ),
        )}
        <button type="button" className="pg-arrow" onClick={() => goTo(page + 1)} disabled={page === pageCount} aria-label="다음 페이지">
          <span>다음</span> ›
        </button>
      </div>
      <p className="pg-info" aria-live="polite">
        {total}개 중 {from}–{to}
      </p>
    </nav>
  );
}
