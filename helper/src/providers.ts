// Adapted for NightReview from midnight-examples (examples/leaderboard/src/providers.ts), Apache-2.0.
// SPDX-License-Identifier: Apache-2.0
//
// The Midnight.js providers for one wallet.
import { createLedger9MidnightProvider, createLedger9WalletProvider } from '@midnightntwrk/midnight-js-types';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { fileURLToPath } from 'node:url';
import { type MidnightWalletProvider } from './wallet.js';
import { type NetworkConfig } from './config.js';
import { type NightReviewCircuitKeys, type NightReviewProviders } from './nightreview.js';

/** The compiler output directory, which holds the circuits' keys and ZKIR. */
export const zkConfigPath = fileURLToPath(new URL('../../contract/managed/nightreview', import.meta.url));

const TX_TTL_SECONDS = Number(process.env['MIDNIGHT_TX_TTL_SECONDS'] ?? 3600);

export function buildProviders(wallet: MidnightWalletProvider, config: NetworkConfig): NightReviewProviders {
  const zkConfigProvider = new NodeZkConfigProvider<NightReviewCircuitKeys>(zkConfigPath);
  const password = process.env['NIGHTREVIEW_STORE_PASSWORD'];
  if (!password) throw new Error('Set NIGHTREVIEW_STORE_PASSWORD (it encrypts the shop key on disk; at least 3 capitals/symbols).');
  return {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: 'nightreview-shop',
      privateStoragePasswordProvider: () => password,
      accountId: wallet.getCoinPublicKey(),
    }),
    publicDataProvider: indexerPublicDataProvider(config.indexer, config.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(config.proofServer, zkConfigProvider),
    walletProvider: createLedger9WalletProvider(wallet),
    midnightProvider: createLedger9MidnightProvider((tx) => wallet.submitTx(tx)),
    config: { networkId: config.networkId, ttlSeconds: TX_TTL_SECONDS },
  };
}
