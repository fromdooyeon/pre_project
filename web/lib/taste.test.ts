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

test('scores are sorted and matches are 0..100', () => {
  const r = recommend(products, base).filter((m) => !m.similar);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score);
  for (const m of r) assert.ok(m.match >= 0 && m.match <= 100);
  assert.equal(r[0].product.name, '매콤 허니버터 팝콘');
});

test('no store takes more than 40% when there is choice', () => {
  const a: TasteAnswers = { ...base, kinds: ['bread', 'snack', 'rice'], spicy: 4 };
  const r = recommend(products, a, 5);
  const counts: Record<string, number> = {};
  for (const m of r) counts[m.product.store] = (counts[m.product.store] ?? 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= 2, JSON.stringify(counts));
});
