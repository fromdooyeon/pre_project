'use client';
import { useEffect } from 'react';
import { sendEvent, useDeviceUrl, useTaste } from '@/lib/client';
import { purposeFit, tasteSimilarity, tooSpicy, typeName } from '@/lib/taste';
import type { Product } from '@/lib/types';
import { MOA } from './ui';

export function ViewTracker({ id }: { id: string }) {
  useEffect(() => {
    sendEvent(id, 'view');
  }, [id]);
  return null;
}

export function OutLink({ id, href, className, children }: { id: string; href: string; className?: string; children: React.ReactNode }) {
  const deviceHref = useDeviceUrl(href);
  return (
    <a href={deviceHref || href} className={className} target="_blank" rel="noopener noreferrer" onClick={() => sendEvent(id, 'outlink')}>
      {children}
    </a>
  );
}

export function TasteMatch({ product }: { product: Product }) {
  const { answers } = useTaste();
  if (!answers || !product.taste) return null;
  const match = Math.round(100 * (0.75 * tasteSimilarity(product, answers) + 0.25 * purposeFit(product, answers)));
  const spicy = tooSpicy(product, answers);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', borderRadius: 14, border: '1.5px solid var(--line)' }}>
      <img src={MOA.love} alt="" style={{ width: 40, height: 40 }} />
      <span style={{ fontSize: 14, lineHeight: '20px' }}>
        {spicy ? (
          <>네 입맛엔 <b style={{ color: 'var(--pink-strong)' }}>너무 매울 수 있어</b> · {typeName(answers)}</>
        ) : (
          <><b style={{ color: 'var(--pink-strong)' }}>내 입맛 {match}% 일치</b> · {typeName(answers)}</>
        )}
      </span>
    </div>
  );
}
