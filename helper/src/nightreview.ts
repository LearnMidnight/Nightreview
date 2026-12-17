// NightReview on Midnight: deploy the contract, record a day, read the days.
// SPDX-License-Identifier: Apache-2.0
//
// Follows midnight-examples (examples/leaderboard/api/index.ts, Apache-2.0).
import { ContractState, type ContractAddress } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { type ContractStateRead, type MidnightProviders } from '@midnightntwrk/midnight-js-types';
import { deployContract, findDeployedContract, type FoundContract } from '@midnightntwrk/midnight-js-contracts';
import {
  CompiledNightReviewContract,
  createNightReviewPrivateState,
  ledger,
  type Contract,
  type ImpureCircuits,
  type Ledger,
  type NightReviewPrivateState,
} from '../../contract/index.js';

export const nightReviewPrivateStateKey = 'nightReviewShop';
export type NightReviewCircuitKeys = keyof ImpureCircuits<NightReviewPrivateState>;
export type NightReviewProviders = MidnightProviders<NightReviewCircuitKeys, typeof nightReviewPrivateStateKey, NightReviewPrivateState>;
export type DeployedNightReview = FoundContract<Contract<NightReviewPrivateState>>;

/** The contract's public state, decoded. */
export const decodeLedger = (read: ContractStateRead): Ledger => {
  if (read.contractState.era !== 'v9') throw new Error('expected a Ledger 9 contract state');
  return ledger(read.contractState.deserialize({ v9: ContractState }).data);
};

const toHex = (b: Uint8Array) => Buffer.from(b).toString('hex');

/** Every recorded day, oldest first: { number, root (hex) }. */
export function recordedDays(l: Ledger): { number: number; root: string }[] {
  return [...l.roots].map(([n, r]) => ({ number: Number(n), root: toHex(r) })).sort((a, b) => a.number - b.number);
}

export async function deploy(providers: NightReviewProviders, shopName: string, secretKey: Uint8Array): Promise<DeployedNightReview> {
  return deployContract(providers, {
    compiledContract: CompiledNightReviewContract,
    privateStateId: nightReviewPrivateStateKey,
    initialPrivateState: createNightReviewPrivateState(secretKey),
    args: [shopName],
  });
}

export async function join(providers: NightReviewProviders, address: ContractAddress, secretKey: Uint8Array): Promise<DeployedNightReview> {
  return findDeployedContract(providers, {
    contractAddress: address,
    compiledContract: CompiledNightReviewContract,
    privateStateId: nightReviewPrivateStateKey,
    initialPrivateState: createNightReviewPrivateState(secretKey),
  });
}

/** Record one day. Returns the transaction's id and block height. */
export async function record(contract: DeployedNightReview, dayNumber: number, rootHex: string): Promise<{ txId: string; blockHeight?: number }> {
  const result = await contract.callTx.record(BigInt(dayNumber), Uint8Array.from(Buffer.from(rootHex, 'hex')));
  // (FinalizedCallTxData: the public part carries the transaction's id and where it landed.)
  const pub = (result as unknown as { public: { txId: string; blockHeight?: number } }).public;
  return { txId: String(pub.txId), blockHeight: pub.blockHeight };
}

export async function readLedger(providers: NightReviewProviders, address: ContractAddress): Promise<Ledger> {
  const read = await providers.publicDataProvider.queryContractState(address);
  if (!read) throw new Error(`No contract at ${address}`);
  return decodeLedger(read);
}
