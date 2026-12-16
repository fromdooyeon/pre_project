import { test } from 'node:test';
import assert from 'node:assert/strict';
import sample from '../data/sample.json' with { type: 'json' };
import { allProfiles, profileKey, recommend, typeName, tooSpicy, type TasteAnswers } from './taste.ts';
import type { Product } from './types.ts';

const products = sample.products as unknown as Product[];
const base: TasteAnswers = { kinds: ['bread', 'snack'], flavor: 'sweetsalty', texture: 'crispy', spicy: 3, purpose: 'snack' };

test('135 profiles with unique keys', () => {
  const keys = new Set(allProfiles().map((p) => profileKey({ ...p, kinds: [] })));
  assert.equal(keys.size, 135);
});

test('type names follow the spec', () => {
  assert.equal(typeName(base), '맵부심 바삭단짠파 · 간식러');
  assert.equal(typeName({ ...base, spicy: 0, flavor: 'sweet', texture: 'soft', purpose: 'both' }), '순한맛 촉촉달콤파 · 올데이');
  assert.equal(typeName({ ...base, spicy: 4, flavor: 'salty', texture: 'any', purpose: 'meal' }), '불맛 끝판왕 짭짤 미식가 · 식사러');
});

test('only chosen kinds, never two levels too spicy', () => {
  const a: TasteAnswers = { ...base, kinds: ['noodle', 'rice'], spicy: 0 };
  const r = recommend(products, a);
  for (const m of r) {
    assert.ok(a.kinds.includes(m.product.taste!.kind));
    assert.ok(!tooSpicy(m.product, a), m.product.name);
  }
});

// small fixed catalogue so these tests don't depend on whatever data/sample.json currently holds
const mk = (id: string, store: string, kind: string, sweet: number, texture: number, spicy: number, popularity = 0.5): Product =>
  ({ id, store, name: id, price: 2000, imageUrl: 'https://x/' + id + '.jpg', sourceUrl: null, category: 'snack', firstSeenAt: '2026-12-01',
     promo: null, summary: null, summaryType: null, mentionCount: 0, summaryAt: null, popularity,
     taste: { kind, sweet, texture, spicy, purpose: 'snack' } }) as unknown as Product;
const catalogue: Product[] = ['cu', 'gs25', 'seven', 'emart24'].flatMap((st, i) => [
  mk(st + '-a', st, 'snack', 50 + i, 20, 3), mk(st + '-b', st, 'bread', 60, 70 - i, 1), mk(st + '-c', st, 'snack', 30, 25, 2, 0.9),
]);

test('best match comes first and matches are 0..100', () => {
  const r = recommend(catalogue, base).filter((m) => !m.similar);
  const best = Math.max(...r.map((m) => m.score));
  assert.equal(r[0].score, best);
  for (const m of r) assert.ok(m.match >= 0 && m.match <= 100);
});

test('no store takes more than 40% when there is choice', () => {
  const r = recommend(catalogue, base, 5);
  const counts: Record<string, number> = {};
  for (const m of r) counts[m.product.store] = (counts[m.product.store] ?? 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= 2, JSON.stringify(counts));
});

test('products with an official photo and price are recommended before ones without', () => {
  const base = { store: 'cu', category: 'bakery', firstSeenAt: '2026-12-01', promo: null, summary: null, summaryType: null, mentionCount: 0, summaryAt: null, sourceUrl: null, popularity: 0.5 } as const;
  const taste = { kind: 'bread', sweet: 80, texture: 80, spicy: 0, purpose: 'snack' } as const;
  const bare = { ...base, id: 'bare', name: '사진없는빵', price: null, imageUrl: null, taste };
  const full = { ...base, id: 'full', name: '공식사진빵', price: 2500, imageUrl: 'https://x/y.jpg', taste: { ...taste, sweet: 70 } };
  const out = recommend([bare, full] as never, { kinds: ['bread'], flavor: 'sweet', texture: 'soft', spicy: 0, purpose: 'snack' } as never, 2, 1);
  assert.equal(out[0].product.id, 'full');
});
