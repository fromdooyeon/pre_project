// Taste survey + matching, as specified in the development spec ("입맛 추천").
// 5 questions -> one of 135 profiles (flavor 3 x texture 3 x spicy 5 x purpose 3);
// question 1 (kinds) filters the products instead of being part of the profile.
import type { Product, Purpose, TasteKind } from './types';

export type Flavor = 'sweet' | 'sweetsalty' | 'salty';
export type Texture = 'crispy' | 'any' | 'soft';

export interface TasteAnswers {
  kinds: TasteKind[];
  flavor: Flavor;
  texture: Texture;
  /** 0..4, the level the user can handle */
  spicy: number;
  purpose: Purpose;
}

export interface Option<T> {
  value: T;
  label: string;
  sub?: string;
}

export const KIND_OPTIONS: Option<TasteKind>[] = [
  { value: 'bread', label: '빵 · 디저트' },
  { value: 'snack', label: '과자' },
  { value: 'sandwich', label: '샌드위치 · 버거' },
  { value: 'noodle', label: '라면 · 면' },
  { value: 'rice', label: '밥', sub: '도시락 · 김밥' },
  { value: 'etc', label: '음료 · 아이스크림' },
];
export const FLAVOR_OPTIONS: Option<Flavor>[] = [
  { value: 'sweet', label: '달달' },
  { value: 'sweetsalty', label: '단짠' },
  { value: 'salty', label: '짭짤' },
];
export const TEXTURE_OPTIONS: Option<Texture>[] = [
  { value: 'crispy', label: '바삭' },
  { value: 'any', label: '상관없음' },
  { value: 'soft', label: '부드럽 · 쫀득' },
];
export const SPICY_OPTIONS: Option<number>[] = [
  { value: 0, label: '0단계', sub: '안 매운 것만' },
  { value: 1, label: '1단계', sub: '살짝' },
  { value: 2, label: '2단계', sub: '일반 매운 라면' },
  { value: 3, label: '3단계', sub: '맵게' },
  { value: 4, label: '4단계', sub: '아주 맵게' },
];
export const PURPOSE_OPTIONS: Option<Purpose>[] = [
  { value: 'meal', label: '한 끼' },
  { value: 'snack', label: '간식' },
  { value: 'both', label: '둘 다' },
];

export const MAX_KINDS = 3;

const FLAVOR_TARGET: Record<Flavor, number> = { sweet: 80, sweetsalty: 50, salty: 20 };
const TEXTURE_TARGET: Record<Texture, number | null> = { crispy: 20, any: null, soft: 80 };
const SPICY_TARGET = [0, 1, 2, 3, 4.5];

const BASE_TYPE: Record<Flavor, Record<Texture, string>> = {
  sweet: { crispy: '바삭달콤파', any: '달콤 올라운더', soft: '촉촉달콤파' },
  sweetsalty: { crispy: '바삭단짠파', any: '단짠 탐험가', soft: '쫀득단짠파' },
  salty: { crispy: '바삭짭짤파', any: '짭짤 미식가', soft: '든든짭짤파' },
};
const SPICY_PREFIX = ['순한맛 ', '', '', '맵부심 ', '불맛 끝판왕 '];
const PURPOSE_SUFFIX: Record<Purpose, string> = { meal: '식사러', snack: '간식러', both: '올데이' };

/** e.g. "sweetsalty.crispy.s3.snack" — the key of one of the 135 profiles */
export function profileKey(a: TasteAnswers): string {
  return `${a.flavor}.${a.texture}.s${a.spicy}.${a.purpose}`;
}

/** e.g. "맵부심 바삭단짠파 · 간식러" */
export function typeName(a: TasteAnswers): string {
  return `${SPICY_PREFIX[a.spicy]}${BASE_TYPE[a.flavor][a.texture]} · ${PURPOSE_SUFFIX[a.purpose]}`;
}

/** every profile, for analytics and for checking the full matrix */
export function allProfiles(): Omit<TasteAnswers, 'kinds'>[] {
  const out: Omit<TasteAnswers, 'kinds'>[] = [];
  for (const flavor of ['sweet', 'sweetsalty', 'salty'] as Flavor[])
    for (const texture of ['crispy', 'any', 'soft'] as Texture[])
      for (const spicy of [0, 1, 2, 3, 4])
        for (const purpose of ['meal', 'snack', 'both'] as Purpose[]) out.push({ flavor, texture, spicy, purpose });
  return out;
}

export interface Match {
  product: Product;
  /** 0..100, taste + purpose only (shown to the user) */
  match: number;
  /** ranking score: taste 60% + purpose 20% + popularity 20% */
  score: number;
  /** filled in because too few products matched closely */
  similar: boolean;
}

export function tasteSimilarity(p: Product, a: TasteAnswers): number {
  if (!p.taste) return 0;
  const ws = 0.45;
  const tx = TEXTURE_TARGET[a.texture];
  const wx = tx === null ? 0 : 0.3;
  const wp = 0.25;
  const sum = ws + wx + wp;
  const dist =
    ws * (Math.abs(p.taste.sweet - FLAVOR_TARGET[a.flavor]) / 100) +
    (tx === null ? 0 : wx * (Math.abs(p.taste.texture - tx) / 100)) +
    wp * (Math.abs(p.taste.spicy - SPICY_TARGET[a.spicy]) / 5);
  return 1 - dist / sum;
}

export function purposeFit(p: Product, a: TasteAnswers): number {
  if (!p.taste) return 0;
  if (p.taste.purpose === a.purpose) return 1;
  if (a.purpose === 'both' || p.taste.purpose === 'both') return 0.8;
  return 0.3;
}

/** too spicy: two or more levels above what the user can handle */
export const tooSpicy = (p: Product, a: TasteAnswers) => !!p.taste && p.taste.spicy >= a.spicy + 2;

export function recommend(products: Product[], a: TasteAnswers, limit = 20, minimum = 6): Match[] {
  const eligible = products.filter((p) => p.taste && a.kinds.includes(p.taste.kind) && !tooSpicy(p, a));
  const withPhoto = eligible.filter((p) => p.imageUrl);
  const pool = withPhoto.length >= minimum ? withPhoto : eligible;
  const scored = pool
    .map((p) => {
      const taste = tasteSimilarity(p, a);
      const purpose = purposeFit(p, a);
      return {
        product: p,
        match: Math.round(100 * (0.75 * taste + 0.25 * purpose)),
        // products with the store's official photo and price come first; ones missing them sink
        score: 0.6 * taste + 0.2 * purpose + 0.2 * p.popularity - (p.imageUrl ? 0 : 0.3) - (p.price ? 0 : 0.1),
        similar: false,
      };
    })
    .sort((x, y) => y.score - x.score);

  // keep one store from taking more than 40% of the list
  const cap = Math.max(1, Math.floor(limit * 0.4));
  const perStore: Record<string, number> = {};
  const picked: Match[] = [];
  const overflow: Match[] = [];
  for (const m of scored) {
    const n = perStore[m.product.store] ?? 0;
    if (picked.length < limit && n < cap) {
      picked.push(m);
      perStore[m.product.store] = n + 1;
    } else overflow.push(m);
  }
  for (const m of overflow) if (picked.length < Math.min(limit, scored.length)) picked.push(m);

  if (picked.length < minimum) {
    const have = new Set(picked.map((m) => m.product.id));
    const fill = products
      .filter((p) => !have.has(p.id) && !tooSpicy(p, a) && p.taste && a.kinds.includes(p.taste.kind))
      .sort((x, y) => y.popularity - x.popularity)
      .slice(0, minimum - picked.length)
      .map((p) => ({ product: p, match: 0, score: 0, similar: true }));
    picked.push(...fill);
  }
  return picked;
}

export const STORAGE_KEY = 'moa_taste_v1';

export function isAnswers(v: unknown): v is TasteAnswers {
  const a = v as TasteAnswers;
  return (
    !!a &&
    Array.isArray(a.kinds) &&
    a.kinds.length > 0 &&
    ['sweet', 'sweetsalty', 'salty'].includes(a.flavor) &&
    ['crispy', 'any', 'soft'].includes(a.texture) &&
    Number.isInteger(a.spicy) &&
    a.spicy >= 0 &&
    a.spicy <= 4 &&
    ['meal', 'snack', 'both'].includes(a.purpose)
  );
}
