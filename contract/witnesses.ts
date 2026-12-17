// NightReview: the contract's one witness, and the shop's private state.
// SPDX-License-Identifier: Apache-2.0
//
// Pattern from midnight-examples (examples/leaderboard/contract/witnesses.ts,
// Apache-2.0). This file must not import any `node:*` module.
import { type Ledger } from './managed/nightreview/contract/index.js';
import { type WitnessContext } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';

/** What the shop keeps privately: the secret key that proves it is the shop. */
export type NightReviewPrivateState = {
  readonly secretKey: Uint8Array;
};

export const createNightReviewPrivateState = (secretKey: Uint8Array): NightReviewPrivateState => ({ secretKey });

export const witnesses = {
  shopSecretKey: ({
    privateState,
  }: WitnessContext<Ledger, NightReviewPrivateState>): [NightReviewPrivateState, Uint8Array] => [
    privateState,
    privateState.secretKey,
  ],
};
