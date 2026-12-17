#!/usr/bin/env node
// NightReview check: does a shop's published review history add up?
// SPDX-License-Identifier: Apache-2.0
//
// Needs nothing but Node 22. It fetches every day the shop has published and
// checks each review's fingerprint, each day's tree, and that every day builds
// on the one before. Then it prints each day's root and, where the shop has
// recorded it, the Midnight transaction: compare those with Midnight itself
// (`npm run verify` in helper/ does that for you, or look the transaction up
// on a Midnight explorer).
//
//   node check/check.mjs https://example.shop/wp-json/nightreview/v1
//   node check/check.mjs https://example.shop/wp-json/nightreview/v1 --review 123
import { checkChain, leaf, rootFromProof, dayRoot, hex, unhex } from '../lib/nightreview.mjs';

const [base, flag, id] = process.argv.slice(2);
if (!base) {
  console.error('Use: node check/check.mjs <shop NightReview address> [--review <id>]');
  process.exit(2);
}
const url = base.replace(/\/+$/, '');
const get = async (p) => {
  const r = await fetch(url + p, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
  return r.json();
};

const list = await get('/days');
console.log(`${list.shop}: ${list.days.length} day(s) published${list.contract ? `, contract ${list.contract} on ${list.network}` : ''}`);

if (flag === '--review' && id) {
  // One review: its fingerprint, its path up its day's tree, and that day's root.
  const r = await get(`/review/${encodeURIComponent(id)}`);
  let bad = 0;
  for (const h of r.history) {
    const mine = leaf(h.entry);
    const merkle = rootFromProof(mine, h.proof);
    const root = dayRoot(unhex(h.prev), h.day, merkle);
    const ok = hex(mine) === h.leaf && hex(merkle) === h.merkle && hex(root) === h.root;
    if (!ok) bad++;
    console.log(`${h.day}  ${h.entry.type.padEnd(7)}  ${ok ? 'adds up' : 'DOES NOT ADD UP'}  root ${h.root}${h.tx ? `  recorded in ${h.tx}` : '  not recorded yet'}`);
  }
  process.exit(bad ? 1 : 0);
}

const days = [];
for (const d of list.days.sort((a, b) => a.number - b.number)) days.push({ ...(await get(`/day/${d.day}`)), tx: d.tx });
const result = checkChain(days);
for (const d of days) console.log(`${d.day}  ${String(d.entries.length).padStart(3)} entries  root ${d.root}${d.tx ? `  recorded in ${d.tx}` : '  not recorded yet'}`);
if (result.ok) console.log('Every review, every day and the chain of days add up.');
else {
  console.log('Problems:');
  for (const p of result.problems) console.log(`  ${p}`);
}
process.exit(result.ok ? 0 : 1);
