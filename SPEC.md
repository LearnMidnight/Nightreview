# NightReview format, version 1 (`nightreview/1`)

This is the whole format: how a shop turns its reviews into fingerprints, how a day's fingerprints become one root, how the days chain together, and what the shop publishes so anyone can check it. `lib/nightreview.mjs` is the reference code and `test/vectors.json` pins it. Any other implementation must give the same results on those vectors.

## 1. Entries

Every change to a shop's public reviews is an **entry**: a new review, a review changed, or a review taken down. An entry has eight fields. Every field is a string, and `""` is used when a field doesn't apply.

| Field | What it holds |
|---|---|
| `type` | `review` (a new review), `changed` (a review edited after it was recorded) or `removed` (a review taken down) |
| `shop` | The shop's name, as it gives it everywhere (for example `nullifier.io`) |
| `id` | The review's id in the shop (for example `123`) |
| `piece` | What was reviewed, as the shop shows it |
| `stars` | `1` to `5`; `""` for `removed` |
| `name` | The reviewer **as shown in public** (for example `Sam R.`). Never an email address, never a full surname. `""` for `removed` |
| `words` | The review's words exactly as shown; `""` for `removed` |
| `date` | When it happened, in UTC: `YYYY-MM-DDTHH:MM:SSZ` |

Nothing private goes in an entry: only what the shop already shows publicly.

## 2. An entry's fingerprint (leaf)

```
leaf = SHA-256( 0x00 || "nightreview/1" || field(type) || field(shop) || field(id) || field(piece)
                     || field(stars) || field(name) || field(words) || field(date) )

field(s) = length of s in UTF-8 bytes, as 4 bytes big-endian || the UTF-8 bytes of s
```

The bytes are hashed exactly as published. There is no Unicode normalisation, so a checker uses the strings exactly as the shop publishes them.

## 3. A day's tree

A **day** is a UTC calendar day. Its entries are ordered by `date`, then by `id`. A day with no entries is neither published nor recorded.

The day's leaves are combined in pairs, left to right:

```
node(l, r) = SHA-256( 0x01 || l || r )
```

At each level, an odd node at the end moves up unchanged; it is never paired with itself. The single node left at the top is the day's **merkle root**.

## 4. A day's root, and the chain

```
day root = SHA-256( 0x02 || previous day root || "YYYY-MM-DD" (10 ASCII bytes) || merkle root )
```

The *previous day root* is the root of the shop's last published day before this one, or 32 zero bytes for its first. So the days form a chain: a whole day can't be dropped, swapped or slipped in without breaking every day after it.

The **day number** is the number of days since 1 January 1970 (UTC). 2026-12-17 is day 20804.

## 5. On Midnight

The contract (`contract/nightreview.compact`) stores, for each recorded day, its number and its day root. Nothing else about reviews goes on chain. Only the shop can record, each day only once, and days only go forward.

## 6. What a shop publishes

The shop publishes these under its **NightReview address** (for example `https://example.shop/wp-json/nightreview/v1`). All of them are public, read-only JSON:

- **`GET /days`**: `{ spec, shop, network, contract, days: [ { day, number, root, tx } ] }`. `tx` is the Midnight transaction that recorded the day, or `null` until it is recorded.
- **`GET /day/{YYYY-MM-DD}`**: `{ spec, shop, day, number, prev, entries: [ { …the eight fields, leaf } ], merkle, root, tx }`.
- **`GET /review/{id}`**: `{ spec, shop, id, history: [ { day, entry, leaf, proof, merkle, prev, root, tx } ] }`, with every entry for that review, oldest first. `proof` is the path from the entry's leaf to its day's merkle root: `[ { side: "L"|"R", hash } ]`, where `side` says which side the sibling is on.

The shop also takes one private call, from its own helper only:

- **`POST /recorded`** with `Authorization: Bearer <token>`: `{ day, root, tx, block, network, contract }`. The shop stores `tx` for that day, but only if `root` is the day's root.

## 7. What a check proves

If a shop's days add up (section 6 against sections 2 to 4) and each day's root matches the one on Midnight, then every review the shop has shown since recording began is still there as it was, or its change or removal is itself on the record, with the day it happened.

It does **not** prove who wrote a review. That is up to the shop's own rules (for example, only buyers, from a link sent after delivery). That's a possible version 2.
