# Leaderboard backend

A Cloudflare Worker with a D1 database. The game posts a finished run and reads the top 50 of two boards: the last 24 hours (`board=day`) and all time. Each player shows once per board, with their best run.

| Request | What it does |
|---|---|
| `GET /scores?board=day\|all&v=3&player=<id>` | The top 50; `player` marks your own row |
| `POST /scores` | Stores a run, answers `{ rank: { day, all }, best }` |
| `POST /reports` `{ id }` | Hides the name on that row for everybody, answers the neutral one shown instead |

## Deploy (once, needs your Cloudflare account)

```bash
cd backend/leaderboard
npm install
npx wrangler login
npx wrangler d1 create survive-board        # copy the database_id into wrangler.jsonc
npm run schema:remote
npx wrangler secret put IP_SALT             # any long random string
npm run deploy                              # prints https://survive-board.<you>.workers.dev
```

Then give the game the address and release:

```bash
# mobile/.env
EXPO_PUBLIC_BOARD_URL=https://survive-board.<you>.workers.dev
```

Without that variable the game never calls the network: the leaderboard says it is offline and runs are not posted. There is no board kept on the device.

## What is stored

| Field | Why |
|---|---|
| Street handle, score, level, days, shards, close calls, best grade, seed | The board row |
| A random device id | So a player shows once per board. Not an account |
| A salted hash of the IP address | Only to slow floods: one post per 20 s, 300 a day, five reports a day |
| Reported names (table `hidden`) | The board shows "Hacker 1234" instead. After three, none of that player's names show |

## Names

A name from the word list (`src/survival/badNames.ts`) never shows, also on old runs; the game refuses it as well. Everything else a player can report, and one report is enough. Scores always stay. To bring a name back: `npx wrangler d1 execute survive-board --remote --command "DELETE FROM hidden WHERE name = '…'"`.

## Limits

Scores are checked for plausibility (a score cannot exceed what its level, days and shards allow), not replayed, so a determined cheater can still post a high but possible score. Replaying the seed on the server is the next step if that ever matters. `v` is the rules version (`BOARD_V` in `mobile/src/game/board.ts`): raise it after a balance change and the boards start fresh. Version 1 holds the runs of four days; since version 2 a run has two (`daysOf` in `src/board.ts`), and since version 3 it asks for one shard instead of three (`shardsOf`). Only Story-Mode runs are posted; the boards of version 1001 are what Quick play left behind.

After a change here: `npm run deploy` again (no schema step unless `schema.sql` changed: then `npm run schema:remote` first), before the game that needs it is released.

Local run: `npm run schema:local && npm run dev`. Unit tests: `npx vitest run backend` from the repo root.
