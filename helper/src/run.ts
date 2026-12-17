// NightReview helper: the shop's daily job, and a check anyone can run.
// SPDX-License-Identifier: Apache-2.0
//
//   npm run deploy            once: deploy the shop's contract, print its address
//   npm run record            daily: record each day the shop has finished, oldest first
//   npm run verify            anyone: compare the shop's published days with Midnight
//
// Settings come from helper/.env.<network> (see .env.example), never from the repo.
import { existsSync } from 'node:fs';
import { WebSocket } from 'ws';
import pino from 'pino';
import { type EnvironmentConfiguration } from '@midnightntwrk/testkit-js';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { getConfig } from './config.js';
import { startWallet } from './wallet.js';
import { buildProviders } from './providers.js';
import { deploy, join, record, readLedger, recordedDays, decodeLedger } from './nightreview.js';
import { checkDay, ZERO, hex, type Day } from '../../lib/nightreview.mjs';

// @ts-expect-error WebSocket global for the indexer's GraphQL subscriptions
globalThis.WebSocket = WebSocket;

const network = process.env['MIDNIGHT_NETWORK'] ?? 'preprod';
const envFile = new URL(`../.env.${network}`, import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'info', transport: { target: 'pino-pretty' } });

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Set ${name} in helper/.env.${network} (see .env.example).`);
  return v;
}

/** The shop's NightReview address, e.g. https://nullifier.io/wp-json/nightreview/v1 */
const shopBase = () => need('NIGHTREVIEW_SHOP_URL').replace(/\/+$/, '');

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(shopBase() + path, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

type DayList = { spec: string; shop: string; days: { day: string; number: number; root: string; tx: string | null }[] };

const shopKey = () => {
  const k = need('NIGHTREVIEW_SECRET_KEY');
  if (!/^[0-9a-f]{64}$/.test(k)) throw new Error('NIGHTREVIEW_SECRET_KEY must be 64 hex characters (32 random bytes).');
  return Uint8Array.from(Buffer.from(k, 'hex'));
};

async function wallet() {
  const config = getConfig();
  const env: EnvironmentConfiguration = {
    walletNetworkId: config.networkId,
    networkId: config.networkId,
    indexer: config.indexer,
    indexerWS: config.indexerWS,
    node: config.node,
    nodeWS: config.nodeWS,
    faucet: config.faucet,
    proofServer: config.proofServer,
  };
  const w = await startWallet(logger, env, { network, role: 'SHOP', faucet: config.faucet, syncTimeoutMs: 60 * 60_000 });
  return { w, providers: buildProviders(w, config) };
}

async function cmdDeploy() {
  const { providers } = await wallet();
  const c = await deploy(providers, need('NIGHTREVIEW_SHOP_NAME'), shopKey());
  logger.info(`Deployed. Put this in NIGHTREVIEW_CONTRACT and on the shop: ${c.deployTxData.public.contractAddress}`);
}

async function cmdRecord() {
  const address = need('NIGHTREVIEW_CONTRACT');
  const { providers } = await wallet();
  const contract = await join(providers, address, shopKey());
  const onChain = recordedDays(await readLedger(providers, address));
  let last = onChain.length ? onChain[onChain.length - 1]! : { number: 0, root: hex(ZERO) };

  const list = await getJson<DayList>('/days');
  for (const item of list.days.filter((d) => !d.tx).sort((a, b) => a.number - b.number)) {
    const day = await getJson<Day>(`/day/${item.day}`);

    // Check the shop's own sums before putting anything on Midnight.
    const check = checkDay(day);
    if (!check.ok) throw new Error(`${day.day}: the shop's day doesn't add up: ${check.problems.join('; ')}`);

    const already = onChain.find((d) => d.number === day.number);
    if (already) {
      if (already.root !== day.root) throw new Error(`${day.day} is on Midnight with a different root. Stop and look.`);
      logger.info(`${day.day} is already on Midnight.`);
      continue;
    }
    if (day.prev !== last.root || day.number <= last.number) {
      throw new Error(`${day.day} doesn't follow the last day on Midnight (day ${last.number}). Stop and look.`);
    }

    const { txId, blockHeight } = await record(contract, day.number, day.root);
    logger.info(`${day.day} recorded: ${txId}`);
    last = { number: day.number, root: day.root };

    const back = await fetch(shopBase() + '/recorded', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${need('NIGHTREVIEW_SHOP_TOKEN')}` },
      body: JSON.stringify({ day: day.day, root: day.root, tx: txId, block: blockHeight ?? null, network, contract: address }),
    });
    if (!back.ok) logger.warn(`${day.day}: recorded on Midnight, but the shop didn't take the receipt (HTTP ${back.status}). It will be offered again next run.`);
  }
}

async function cmdVerify() {
  const config = getConfig();
  const address = need('NIGHTREVIEW_CONTRACT');
  const pd = indexerPublicDataProvider(config.indexer, config.indexerWS);
  const read = await pd.queryContractState(address);
  if (!read) throw new Error(`No contract at ${address}`);
  const onChain = new Map(recordedDays(decodeLedger(read)).map((d) => [d.number, d.root]));

  const list = await getJson<DayList>('/days');
  const lastOnChain = Math.max(0, ...onChain.keys());
  let bad = 0;
  let prev = hex(ZERO);
  for (const item of list.days.sort((a, b) => a.number - b.number)) {
    const day = await getJson<Day>(`/day/${item.day}`);
    const check = checkDay(day);
    const chained = day.prev === prev;
    const there = onChain.get(day.number);
    // (A day after the last one on Midnight is waiting for the next run: fine. One before it that isn't there is not.)
    const waiting = !there && day.number > lastOnChain;
    const ok = check.ok && chained && (there === day.root || waiting);
    if (!ok) bad++;
    console.log(`${day.day}  ${ok ? 'OK ' : 'BAD'}  ${day.entries.length} entries  ${there ? (there === day.root ? 'matches Midnight' : 'DIFFERS from Midnight') : waiting ? 'waiting to be recorded' : 'MISSING from Midnight'}${chained ? '' : '  (breaks the chain)'}${check.ok ? '' : '  ' + check.problems.join('; ')}`);
    prev = day.root;
  }
  console.log(bad ? `${bad} day(s) didn't check out.` : 'Every day checks out.');
  process.exitCode = bad ? 1 : 0;
}

const commands: Record<string, () => Promise<void>> = { deploy: cmdDeploy, record: cmdRecord, verify: cmdVerify };
const which = process.argv[2] ?? '';
if (!commands[which]) {
  console.error('Use: deploy | record | verify');
  process.exit(2);
}
commands[which]!().then(
  () => process.exit(process.exitCode ?? 0),
  (e: unknown) => {
    logger.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
