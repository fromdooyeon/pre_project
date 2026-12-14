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
