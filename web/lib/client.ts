'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { isAnswers, STORAGE_KEY, type TasteAnswers } from './taste';
import { deviceUrl, isMobileUA } from './photo';

const LIKES_KEY = 'moa_likes_v1';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* private mode or storage full: the feature simply does not persist */
  }
}

// a tiny store so every component sees the same likes / taste without a provider
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = () => l();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
};

export function useLikes() {
  const raw = useSyncExternalStore(subscribe, () => safeGet(LIKES_KEY) ?? '[]', () => '[]');
  let ids: string[] = [];
  try {
    ids = JSON.parse(raw);
  } catch {
    ids = [];
  }
  const toggle = useCallback((id: string) => {
    let cur: string[] = [];
    try {
      cur = JSON.parse(safeGet(LIKES_KEY) ?? '[]');
    } catch {
      cur = [];
    }
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur];
    safeSet(LIKES_KEY, JSON.stringify(next));
    emit();
    if (!cur.includes(id)) sendEvent(id, 'like');
    return next.includes(id);
  }, []);
  return { ids, has: (id: string) => ids.includes(id), toggle };
}

export function useTaste() {
  const raw = useSyncExternalStore(subscribe, () => safeGet(STORAGE_KEY) ?? '', () => '');
  let answers: TasteAnswers | null = null;
  try {
    const v = raw ? JSON.parse(raw) : null;
    answers = isAnswers(v) ? v : null;
  } catch {
    answers = null;
  }
  const save = useCallback((a: TasteAnswers | null) => {
    safeSet(STORAGE_KEY, a ? JSON.stringify(a) : null);
    emit();
  }, []);
  return { answers, save };
}

export function sendEvent(productId: string | null, type: 'view' | 'like' | 'outlink' | 'taste_profile', meta?: string) {
  try {
    const body = JSON.stringify({ productId, type, meta });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' }));
    else void fetch('/api/events', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true });
  } catch {
    /* analytics must never break the page */
  }
}

export function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduce(mq.matches);
    const on = () => setReduce(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduce;
}

/** once-per-browser flags, e.g. "the chatbot already opened by itself" */
export const flag = {
  get: (k: string) => safeGet(`moa_flag_${k}`) === '1',
  set: (k: string) => safeSet(`moa_flag_${k}`, '1'),
};

/** an outbound link's address for this device (see deviceUrl): PC address first, swapped after mount on a phone */
export function useDeviceUrl(url: string | null | undefined) {
  const [href, setHref] = useState(url ?? '');
  useEffect(() => {
    setHref(url ? deviceUrl(url, isMobileUA(navigator.userAgent)) : '');
  }, [url]);
  return href;
}
