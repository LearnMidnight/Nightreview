// NightReview: tamper-evident reviews, recorded on Midnight.
// SPDX-License-Identifier: Apache-2.0
//
// The format, in code. SPEC.md says the same in words; the two must agree,
// and test/vectors.json pins them (the shop's own implementation is checked
// against the same vectors).
//
// No dependencies: Node's built-in crypto only, so anyone can read it and run
// it to check a shop's reviews.

import { createHash } from 'node:crypto';

/** The format's name and version, inside every fingerprint. */
export const SPEC = 'nightreview/1';

/** The fields of an entry, in the order they are hashed. */
export const FIELDS = ['type', 'shop', 'id', 'piece', 'stars', 'name', 'words', 'date'];

/** The kinds of entry: a new review, a review changed, a review taken down. */
export const TYPES = ['review', 'changed', 'removed'];

const sha256 = (...parts) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest();
};

const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};

/** Hex of 32 bytes. */
export const hex = (bytes) => Buffer.from(bytes).toString('hex');

/** 32 bytes from hex. */
export const unhex = (s) => {
  if (!/^[0-9a-f]{64}$/.test(String(s))) throw new Error(`not 32 bytes of hex: ${s}`);
  return Buffer.from(s, 'hex');
};

/** 32 zero bytes: the "day before" of a shop's first recorded day. */
export const ZERO = Buffer.alloc(32);

/**
 * An entry's fingerprint (a leaf of the day's tree).
 *
 *   SHA-256( 0x00 || "nightreview/1" || for each field: len (4 bytes, big-endian) || UTF-8 bytes )
 *
 * Every field is a string ("" when it does not apply, as for a removal).
 *
 * @param {Record<string,string>} entry
 * @returns {Buffer} 32 bytes
 */
export function leaf(entry) {
  if (!TYPES.includes(entry.type)) throw new Error(`unknown entry type: ${entry.type}`);
  const parts = [Buffer.from([0x00]), Buffer.from(SPEC, 'utf8')];
  for (const f of FIELDS) {
    const v = entry[f] ?? '';
    if (typeof v !== 'string') throw new Error(`field ${f} must be a string`);
    const bytes = Buffer.from(v, 'utf8');
    parts.push(u32(bytes.length), bytes);
  }
  return sha256(...parts);
}

/** Two nodes into one. */
const node = (l, r) => sha256(Buffer.from([0x01]), l, r);

/**
 * The root of a day's leaves, in the order given. Pairs are hashed left to
 * right; an odd node at the end of a level moves up unchanged (it is never
 * paired with itself).
 *
 * @param {Buffer[]} leaves
 * @returns {Buffer}
 */
export function merkleRoot(leaves) {
  if (!leaves.length) throw new Error('a day needs at least one entry');
  let level = leaves.map((l) => Buffer.from(l));
  while (level.length > 1) {
    const up = [];
    for (let i = 0; i < level.length; i += 2) up.push(i + 1 < level.length ? node(level[i], level[i + 1]) : level[i]);
    level = up;
  }
  return level[0];
}

/**
 * The path from one leaf to the root: the sibling at each level, and which
 * side it is on. A level where the node had no sibling is skipped.
 *
 * @param {Buffer[]} leaves
 * @param {number} index
 * @returns {{ side: 'L'|'R', hash: string }[]}
 */
export function proof(leaves, index) {
  if (index < 0 || index >= leaves.length) throw new Error('no such leaf');
  const path = [];
  let level = leaves.map((l) => Buffer.from(l));
  let i = index;
  while (level.length > 1) {
    const sib = i % 2 ? i - 1 : i + 1;
    if (sib < level.length) path.push({ side: i % 2 ? 'L' : 'R', hash: hex(level[sib]) });
    const up = [];
    for (let k = 0; k < level.length; k += 2) up.push(k + 1 < level.length ? node(level[k], level[k + 1]) : level[k]);
    level = up;
    i = Math.floor(i / 2);
  }
  return path;
}

/**
 * Walk a proof back up to the root.
 *
 * @param {Buffer} leafHash
 * @param {{ side: 'L'|'R', hash: string }[]} path
 * @returns {Buffer}
 */
export function rootFromProof(leafHash, path) {
  let h = Buffer.from(leafHash);
  for (const step of path) h = step.side === 'L' ? node(unhex(step.hash), h) : node(h, unhex(step.hash));
  return h;
}

/**
 * A day's root: what is recorded on Midnight. It takes in the previous
 * recorded day's root, so the days form a chain: a whole day can't be dropped
 * or swapped without breaking every day after it.
 *
 *   SHA-256( 0x02 || previous day root (32 bytes; zeros for the first) || "YYYY-MM-DD" || merkle root )
 *
 * @param {Buffer} prev
 * @param {string} day  YYYY-MM-DD (UTC)
 * @param {Buffer} merkle
 * @returns {Buffer}
 */
export function dayRoot(prev, day, merkle) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`not a day: ${day}`);
  return sha256(Buffer.from([0x02]), Buffer.from(prev), Buffer.from(day, 'ascii'), Buffer.from(merkle));
}

/** A day as the number the contract keys it by: days since 1 January 1970 (UTC). */
export function dayNumber(day) {
  const t = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`not a day: ${day}`);
  return Math.floor(t / 86400000);
}

/**
 * Build a day from its entries: each entry's fingerprint, the tree, the root.
 *
 * @param {{ shop: string, day: string, prev: string, entries: Record<string,string>[] }} d
 * @returns {{ spec: string, shop: string, day: string, number: number, prev: string, entries: object[], merkle: string, root: string }}
 */
export function buildDay({ shop, day, prev, entries }) {
  const leaves = entries.map(leaf);
  const merkle = merkleRoot(leaves);
  return {
    spec: SPEC,
    shop,
    day,
    number: dayNumber(day),
    prev,
    entries: entries.map((e, i) => ({ ...e, leaf: hex(leaves[i]) })),
    merkle: hex(merkle),
    root: hex(dayRoot(unhex(prev), day, merkle)),
  };
}

/**
 * Check a published day: every entry's fingerprint, the tree and the root.
 *
 * @param {object} d A day, as published by a shop.
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function checkDay(d) {
  const problems = [];
  if (d.spec !== SPEC) problems.push(`unknown spec ${d.spec}`);
  const leaves = [];
  d.entries.forEach((e, i) => {
    const mine = leaf(e);
    leaves.push(mine);
    if (e.leaf && e.leaf !== hex(mine)) problems.push(`entry ${i} (review ${e.id}): its fingerprint doesn't match its words`);
  });
  const merkle = merkleRoot(leaves);
  if (d.merkle !== hex(merkle)) problems.push('the day\'s tree doesn\'t match its entries');
  if (d.root !== hex(dayRoot(unhex(d.prev), d.day, merkle))) problems.push('the day\'s root doesn\'t match');
  return { ok: !problems.length, problems };
}

/**
 * Check a chain of published days, oldest first: each day must build on the
 * one before it.
 *
 * @param {object[]} days
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function checkChain(days) {
  const problems = [];
  let prev = hex(ZERO);
  for (const d of days) {
    const one = checkDay(d);
    problems.push(...one.problems.map((p) => `${d.day}: ${p}`));
    if (d.prev !== prev) problems.push(`${d.day}: doesn't follow the day before it`);
    prev = d.root;
  }
  return { ok: !problems.length, problems };
}
