// NightReview's contract, in memory: no network, no proofs.
// SPDX-License-Identifier: Apache-2.0
//
//   npm run compile:fast && npm run test:sim
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Sim, assertNotInPublicState, expectRejects } from './sim.js';
import { Contract, ledger, pureCircuits } from '../../contract/managed/nightreview/contract/index.js';
import { createNightReviewPrivateState, witnesses } from '../../contract/witnesses.js';

const bytes32 = () => new Uint8Array(randomBytes(32));
const SHOP_SK = bytes32();
const OTHER_SK = bytes32();
const ROOT_A = bytes32();
const ROOT_B = bytes32();

const deploy = () =>
  Sim.deploy({
    contract: new Contract(witnesses),
    ledger,
    privateState: createNightReviewPrivateState(SHOP_SK),
    args: ['example.shop'],
  });

describe('NightReview contract (in memory)', () => {
  it('starts with the shop, its owner hash and no days', async () => {
    const l = (await deploy()).ledger();
    expect(l.shop).toBe('example.shop');
    expect(l.owner).toEqual(pureCircuits.ownerKey(SHOP_SK));
    expect(l.roots.isEmpty()).toBe(true);
    expect(l.lastDay).toBe(0n);
    assertNotInPublicState(l, { shopSecretKey: SHOP_SK });
  });

  it('records a day', async () => {
    const sim = await deploy();
    const { ledger: l } = await sim.call('record', 20804n, ROOT_A);
    expect(l.roots.lookup(20804n)).toEqual(ROOT_A);
    expect(l.lastDay).toBe(20804n);
  });

  it('only the shop can record', async () => {
    const sim = await deploy();
    sim.privateState = createNightReviewPrivateState(OTHER_SK);
    await expectRejects(() => sim.call('record', 20804n, ROOT_A), 'Only the shop can record');
  });

  it('a day is recorded once and never changed', async () => {
    const sim = await deploy();
    await sim.call('record', 20804n, ROOT_A);
    await expectRejects(() => sim.call('record', 20804n, ROOT_B), 'in order');
    expect(sim.ledger().roots.lookup(20804n)).toEqual(ROOT_A);
  });

  it('days only go forward', async () => {
    const sim = await deploy();
    await sim.call('record', 20806n, ROOT_A);
    await expectRejects(() => sim.call('record', 20805n, ROOT_B), 'in order');
    const { ledger: l } = await sim.call('record', 20807n, ROOT_B);
    expect(l.roots.size()).toBe(2n);
  });
});
