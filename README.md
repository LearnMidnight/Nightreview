# NightReview

**Tamper-evident shop reviews, recorded on [Midnight](https://midnight.network) one day at a time.**

A shop's reviews live on the shop's own website, so the shop can quietly edit them, delete the bad ones or backdate fake ones. NightReview makes that visible.

Every day, the shop turns that day's reviews into fingerprints, rolls them into one 32-byte root, and records the root on Midnight. Each day's root also takes in the day before, so the days form an unbroken chain. After that:

- **Change one letter** of a recorded review and its fingerprint no longer matches.
- **Delete a review** and the day it was in no longer adds up. A shop can still take a review down (a buyer may ask, for example), but the removal goes on the record too.
- **Drop or slip in a whole day** and every day after it stops matching what's on Midnight.

Only fingerprints go on Midnight: no names, no emails, no words. Buyers don't do anything different, and anyone can check.

First built for [Nullifier](https://nullifier.io), a clothing label, as a generic tool any shop can use.

## Status: early, test networks only

| Part | Where | State |
|---|---|---|
| The format: fingerprints, trees, day roots, the chain | `lib/`, `SPEC.md` | **Done and tested**: `npm test` (9 tests, pinned vectors) |
| The checker anyone can run | `check/check.mjs` | Done; needs only Node 22 |
| The contract | `contract/nightreview.compact` | Written to the patterns of Midnight's verified examples (Compact 0.29); **not yet compiled or run** |
| The daily helper: deploy, record, verify | `helper/` | Written on Midnight.js 6 like the examples; **not yet run on Preprod** |

**Please don't use it on Midnight's main network yet.** The next steps are to compile the contract, run `helper/src/nightreview.sim.test.ts`, and then record some days on Preprod. Help is welcome, especially from anyone who knows Compact.

## How it works

```
 the shop's reviews today          ┌───────────────┐
 ┌─────────────────────┐  SHA-256  │ leaf leaf leaf│   Merkle tree   ┌───────────┐
 │ #101 ★★★★★ Sam R.   │ ────────▶ │   \  /    /   │ ──────────────▶ │ day root  │──▶ Midnight
 │ #102 ★★★★  Kim      │           │   node   /    │  + yesterday's  │ 32 bytes  │   (one transaction
 │ #103 removed        │           │      root     │    root + date  └───────────┘    a day)
 └─────────────────────┘           └───────────────┘
```

1. **The shop** builds each finished day and publishes it: `GET /days`, `/day/{date}` and `/review/{id}` (see [SPEC.md](SPEC.md)).
2. **The helper** (`helper/`, run by the shop once a day) re-checks the shop's numbers, records each new day's root on Midnight, and gives the transaction back to the shop.
3. **Anyone** can check: `node check/check.mjs <shop address>` checks every review, every day and the chain. `npm run verify` (in `helper/`) also compares every day with Midnight.

### The contract

It stores the shop's name, a hash of the shop's secret key, and day number → root. It has three rules: only the shop can record, each day once, and days only go forward. There's no way to change or delete a recorded day.

## Try it

```bash
npm test                                   # the format and its test vectors
node check/check.mjs https://nullifier.io/wp-json/nightreview/v1    # check a shop
```

With the Compact toolchain (compiler 0.37.0) and Docker installed:

```bash
npm install
npm run compile:fast && npm run test:sim -w helper      # the contract, in memory
cp .env.example helper/.env.preprod                     # fill it in; never commit it
docker run -p 6300:6300 midnightntwrk/proof-server:9.0.2
npm run deploy -w helper                                 # once
npm run record -w helper                                 # daily
npm run verify -w helper                                 # anyone, any time
```

## For a shop

Your shop needs to publish the four addresses in [SPEC.md](SPEC.md). For WordPress and WooCommerce, see how Nullifier does it in its theme.

- Keep `NIGHTREVIEW_SECRET_KEY` and the wallet seed out of every repository.
- Run your own proof server; don't use someone else's.
- Put only what you already show in public into an entry: the reviewer's shown name ("Sam R."), never their email.

## Licence

Apache 2.0: see [LICENSE](LICENSE). Some files are adapted from Midnight Foundation's [midnight-examples](https://github.com/midnightntwrk/midnight-examples), also Apache 2.0; see [NOTICE](NOTICE).
