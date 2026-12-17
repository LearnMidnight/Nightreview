// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { leaf, merkleRoot, proof, rootFromProof, dayRoot, dayNumber, buildDay, checkDay, checkChain, hex, unhex, ZERO } from '../lib/nightreview.mjs';

const vectors = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8'));
const base = { type: 'review', shop: 's', id: '1', piece: 'p', stars: '5', name: 'n', words: 'w', date: 'd' };

test('the pinned vectors still come out the same', () => {
  assert.equal(hex(leaf(vectors.single.entry)), vectors.single.leaf);
  for (const d of vectors.days) {
    const again = buildDay({ shop: d.shop, day: d.day, prev: d.prev, entries: d.entries.map(({ leaf: _, ...e }) => e) });
    assert.deepEqual(again, d);
  }
  assert.ok(checkChain(vectors.days).ok);
});

test('a fingerprint changes when any field changes', () => {
  const one = hex(leaf(base));
  for (const f of Object.keys(base)) {
    if (f === 'type') continue;
    assert.notEqual(hex(leaf({ ...base, [f]: base[f] + 'x' })), one, f);
  }
  assert.notEqual(hex(leaf({ ...base, type: 'changed' })), one);
});

test('fields can\'t be shifted into each other', () => {
  assert.notEqual(hex(leaf({ ...base, name: 'ab', words: 'c' })), hex(leaf({ ...base, name: 'a', words: 'bc' })));
});

test('every leaf proves back to the root, for trees of 1 to 13', () => {
  for (let n = 1; n <= 13; n++) {
    const leaves = Array.from({ length: n }, (_, i) => leaf({ ...base, id: String(i) }));
    const root = merkleRoot(leaves);
    for (let i = 0; i < n; i++) assert.equal(hex(rootFromProof(leaves[i], proof(leaves, i))), hex(root), `n=${n} i=${i}`);
  }
});

test('an odd last node is not paired with itself', () => {
  const a = leaf({ ...base, id: 'a' });
  const b = leaf({ ...base, id: 'b' });
  const c = leaf({ ...base, id: 'c' });
  assert.notEqual(hex(merkleRoot([a, b, c])), hex(merkleRoot([a, b, c, c])));
});

test('a day\'s root takes in the day before and the date', () => {
  const m = merkleRoot([leaf(base)]);
  assert.notEqual(hex(dayRoot(ZERO, '2026-12-17', m)), hex(dayRoot(ZERO, '2026-12-18', m)));
  assert.notEqual(hex(dayRoot(ZERO, '2026-12-17', m)), hex(dayRoot(unhex('11'.repeat(32)), '2026-12-17', m)));
  assert.equal(dayNumber('1970-01-01'), 0);
  assert.equal(dayNumber('2026-12-17'), 20804);
});

test('an edited review is caught', () => {
  const d = structuredClone(vectors.days[0]);
  d.entries[1].words = 'Perfect fit!';
  const r = checkDay(d);
  assert.equal(r.ok, false);
  assert.match(r.problems.join(' '), /review 102/);
});

test('a dropped review is caught', () => {
  const d = structuredClone(vectors.days[0]);
  d.entries.splice(2, 1);
  assert.equal(checkDay(d).ok, false);
});

test('a dropped day is caught', () => {
  assert.equal(checkChain([vectors.days[1]]).ok, false);
});
