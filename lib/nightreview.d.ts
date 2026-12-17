// Types for lib/nightreview.mjs.
// SPDX-License-Identifier: Apache-2.0
export const SPEC: string;
export const FIELDS: string[];
export const TYPES: string[];
export const ZERO: Buffer;
export type Entry = Record<string, string>;
export type Step = { side: 'L' | 'R'; hash: string };
export type Day = { spec: string; shop: string; day: string; number: number; prev: string; entries: (Entry & { leaf: string })[]; merkle: string; root: string; tx?: string | null };
export function hex(b: Uint8Array): string;
export function unhex(s: string): Buffer;
export function leaf(e: Entry): Buffer;
export function merkleRoot(leaves: Buffer[]): Buffer;
export function proof(leaves: Buffer[], index: number): Step[];
export function rootFromProof(leaf: Buffer, path: Step[]): Buffer;
export function dayRoot(prev: Buffer, day: string, merkle: Buffer): Buffer;
export function dayNumber(day: string): number;
export function buildDay(d: { shop: string; day: string; prev: string; entries: Entry[] }): Day;
export function checkDay(d: Day): { ok: boolean; problems: string[] };
export function checkChain(days: Day[]): { ok: boolean; problems: string[] };
