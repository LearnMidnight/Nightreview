// NightReview: the compiled contract. `npm run compile` writes the compiler
// output to contract/managed/nightreview (gitignored).
// SPDX-License-Identifier: Apache-2.0
//
// Pattern from midnight-examples (examples/leaderboard/contract/index.ts, Apache-2.0).
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { Contract } from './managed/nightreview/contract/index.js';
import { witnesses } from './witnesses.js';

export {
  Contract,
  ledger,
  pureCircuits,
  type Witnesses,
  type Ledger,
  type ImpureCircuits,
  type PureCircuits,
} from './managed/nightreview/contract/index.js';
export { witnesses, createNightReviewPrivateState, type NightReviewPrivateState } from './witnesses.js';

export const CompiledNightReviewContract = CompiledContract.make('nightreview', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets('./managed/nightreview'),
);
