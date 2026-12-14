import type { RankDelta } from './types';

export const won = (n: number | null) => (n === null ? '가격 확인 필요' : `${n.toLocaleString('ko-KR')}원`);

/** "오늘 07:00", "어제 18:00", "12월 12일 07:00" in Korea time */
export function updatedLabel(iso: string, now = new Date()): string {
  const fmt = (d: Date) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  const d = new Date(iso);
  if (fmt(d) === fmt(now)) return `오늘 ${time}`;
  if (fmt(d) === fmt(new Date(now.getTime() - 864e5))) return `어제 ${time}`;
  const md = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(d);
  return `${md} ${time}`;
}

/** "12월 3주차" in Korea time */
export function weekLabel(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === 'month')!.value);
  const day = Number(parts.find((p) => p.type === 'day')!.value);
  return `${month}월 ${Math.ceil(day / 7)}주차`;
}

export const isNew = (firstSeenAt: string, now = new Date()) => now.getTime() - new Date(firstSeenAt).getTime() < 3 * 864e5;

export function deltaView(d: RankDelta): { text: string; tone: 'new' | 'up' | 'down' | 'same' } {
  if (d === 'new') return { text: 'NEW', tone: 'new' };
  if (d > 0) return { text: `▲${d}`, tone: 'up' };
  if (d < 0) return { text: `▼${-d}`, tone: 'down' };
  return { text: '-', tone: 'same' };
}
