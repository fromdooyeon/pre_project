'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import MoaChat from './MoaChat';
import { MOA } from './ui';
import { flag } from '@/lib/client';
import type { Product } from '@/lib/types';

/** the floating Moa button on every page; on a first visit the chat opens by itself after 3 seconds */
/** open the chat from anywhere: window.dispatchEvent(new Event('moa:open')) */
export const openMoa = () => window.dispatchEvent(new Event('moa:open'));

export default function ChatLauncher({ products }: { products: Product[] }) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(false);
  const path = usePathname();
  const hidden = path.startsWith('/admin') || path.startsWith('/chat');

  useEffect(() => {
    if (hidden || flag.get('chat_auto')) return;
    const t = setTimeout(() => {
      flag.set('chat_auto');
      setOpen(true);
    }, 3000);
    return () => clearTimeout(t);
  }, [hidden]);

  // Moa's speech bubble next to the button: shows a moment after the page settles, until closed once
  useEffect(() => {
    if (hidden || open || flag.get('moa_tip_closed')) return setTip(false);
    const t = setTimeout(() => setTip(true), 1200);
    return () => clearTimeout(t);
  }, [hidden, open, path]);
  const closeTip = () => {
    flag.set('moa_tip_closed');
    setTip(false);
  };

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('moa:open', onOpen);
    return () => window.removeEventListener('moa:open', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (hidden) return null;
  return (
    <>
      {!open && tip && (
        <div className={path === '/' ? 'moa-tip on-home' : 'moa-tip'} role="status">
          <button type="button" className="moa-tip-close" aria-label="말풍선 닫기" onClick={closeTip}>×</button>
          <span className="moa-tip-name">모아</span>
          <p>
            내 입맛 알려주면
            <br />
            이번 주 신상 중에 딱 맞는 걸 골라줄게!
          </p>
          <button type="button" className="moa-tip-cta" onClick={() => setOpen(true)}>
            30초 입맛 찾기 →
          </button>
        </div>
      )}
      {!open && (
        <button type="button" className="moa-fab sm-press" aria-label="모아에게 입맛 추천받기" onClick={() => setOpen(true)}>
          <img src={MOA.cheer} alt="" />
        </button>
      )}
      {open && (
        <>
          <div className="sheet-backdrop" onClick={() => setOpen(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="모아의 입맛 찾기">
            <MoaChat products={products} onClose={() => setOpen(false)} />
          </div>
        </>
      )}
    </>
  );
}
