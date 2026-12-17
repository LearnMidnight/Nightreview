// Writes test/vectors.json: fixed inputs and the fingerprints and roots they
// must give. Run once; the tests (and any other implementation, such as a
// shop's) check against the file. Never regenerate it for nightreview/1.
import { writeFileSync } from 'node:fs';
import { buildDay, leaf, hex, ZERO } from '../lib/nightreview.mjs';

const shop = 'example.shop';
const day1 = buildDay({
  shop, day: '2026-12-17', prev: hex(ZERO),
  entries: [
    { type: 'review', shop, id: '101', piece: '42 · Proof of Work Tee', stars: '5', name: 'Sam R.', words: 'Fits true to size. Heavy cotton, print still sharp.', date: '2026-12-17T03:04:05Z' },
    { type: 'review', shop, id: '102', piece: '7 · Night Hoodie', stars: '4', name: 'Kim', words: 'Runs a little big — go one size down.\nLovely colour.', date: '2026-12-17T09:10:11Z' },
    { type: 'review', shop, id: '103', piece: '7 · Night Hoodie', stars: '3', name: 'Zoë W.', words: 'Bueno 👍', date: '2026-12-17T23:59:59Z' },
  ],
});
const day2 = buildDay({
  shop, day: '2026-12-19', prev: day1.root,
  entries: [
    { type: 'changed', shop, id: '102', piece: '7 · Night Hoodie', stars: '5', name: 'Kim', words: 'Washed it: still lovely. Five stars.', date: '2026-12-19T01:00:00Z' },
    { type: 'removed', shop, id: '103', piece: '7 · Night Hoodie', stars: '', name: '', words: '', date: '2026-12-19T02:00:00Z' },
  ],
});
const single = leaf({ type: 'review', shop, id: '1', piece: '', stars: '', name: '', words: '', date: '' });
writeFileSync(new URL('./vectors.json', import.meta.url), JSON.stringify({ note: 'nightreview/1 test vectors. Do not change.', single: { entry: { type: 'review', shop, id: '1', piece: '', stars: '', name: '', words: '', date: '' }, leaf: hex(single) }, days: [day1, day2] }, null, 2) + '\n');
console.log('wrote', day1.root, day2.root);
