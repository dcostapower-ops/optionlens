# Production restore tree — StockVizor

A deploy-ready copy of **production as it runs today**, with one change:
the admin console (`m.html`) carries the six fixes from this branch.

Everything else is byte-identical to what Cloudflare is serving.

## Why this exists

No folder on any machine matched production.

`C:\Users\Franklin\OneDrive\Documents\github\optionlens` — the folder
`deploy.ps1` ships from — is dated **8 July 2026**. Production was last
code-deployed **21 August 2026**. Deploying from that folder would have
caused four regressions:

| regression | detail |
|---|---|
| **CORS opens to the internet** | production pins `Access-Control-Allow-Origin` to `https://stockvizor.com` (allowlist of 3, plus `Vary: Origin`); the July file sends `*` on every API response |
| **`/api/strategies` deleted** | GET/POST/DELETE on `user_backtest_strategies` — users' saved backtest strategies |
| **`/api/fundamentals` deleted** | ticker fundamentals with KV caching |
| **second admin URL deleted** | production maps *two* tokens to `m.html`; the July file has only `/ab4d46…`, not `/9b8ad070…` |

And `public/` in that folder is July-era too: 24 text files differ from live,
`charts.html` alone by ~69 KB. Since `wrangler deploy` uploads `public/` as the
**complete** set, deploying would have rolled the whole front end back to July.

This tree avoids all of that by starting from production itself.

## Contents

| path | what it is |
|---|---|
| `wrangler.toml` | the real production config, captured from the deploying PC — routes, KV, Durable Object, migrations, cron. **Not** the stripped copy in the repo root. |
| `src/index.js` | the deployed Worker, pulled from Cloudflare 2026-12-01. 199,569 bytes / 4,678 lines, syntax-verified, self-contained ESM (no imports), exports `ScreenerCoordinator` + default with `fetch()` and `scheduled()`. |
| `assemble.ps1` | populates `public/` from the live snapshot, then overlays the fixed `m.html`. |
| `public/` | not committed — `assemble.ps1` builds it. |

## Deploy

```powershell
cd deploy\production-restore
.\assemble.ps1
npx wrangler deploy
```

`assemble.ps1` wipes and rebuilds `public/`, then refuses to finish unless it
ends with exactly 46 assets and a `src/index.js` over 190 KB. If it throws,
do not deploy.

## Use plain `wrangler deploy`, not `deploy.ps1`

`deploy.ps1` rotates all seven route tokens on each run and patches them into
`src/index.js` and six HTML files — in *its* configured directory, which is the
July folder, not this one. The assets here already carry the current live
tokens, so rotation would desynchronise them. Deploy this tree directly.

Consequence: the hashed URLs for `/v`, `/s`, `/charts`, `/r`, `/research` and
`/backtest` stay exactly as they are now. Existing bookmarks keep working.

## What this does not touch

- **Worker secrets** — `POLYGON_KEY`, `SUPABASE_SERVICE_KEY`, `STRIPE_SECRET_KEY`,
  `ANTHROPIC_KEY`, `MAINT_SECRET` are held by Cloudflare and survive deploys.
  The regenerated `POLYGON_KEY` is unaffected.
- **KV contents** of `SCREENER_CACHE`, and Durable Object state.
- Supabase — no SQL or Edge Function changes here.

## `src/index.js` is bundled output, not source

It is what esbuild produced (`__defProp`/`__name` helpers, no comments).
Readable and deployable, but not a comfortable file to keep editing.

Before the next feature change, reconcile it with a real source file: take the
July `src/index.js` and port in what production has and it lacks — `_corsHeaders`
and the `ALLOWED_ORIGINS` set, `handleStrategies` + `_uidFromSession`,
`handleFundamentals` + `fetchTickerFundamentals` + `formatFundamentalsBlock`,
and the `/9b8ad070…` route-map entry. Two functions in the July file
(`fetchStripePriceId`, `_buildResearchImagePrompt`) are defined but never
called, which is why esbuild dropped them — they are not missing from production.

## Fixes in this `m.html`

Diff against live: 11 hunks, 120 lines added, 16 removed. Nothing else.

1. Health check reads `ta_cache` directly instead of `batch_state`, and flags
   divergence — "batch reporting success without writing".
2. Trade Ideas no longer unlocks when a batch claims `complete` with no rows.
3. `NaN%` on an empty universe → `0%`.
4. 7-day history no longer shows `—` for a real zero; renders `complete (0 rows)` in red.
5. `Indicator: 8/7` clamped to `7/7`.
6. New TA backfill progress card, via the `ta_backfill_status()` RPC.
