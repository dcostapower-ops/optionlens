# StockVizor deploy

Two ways in. **Use the window unless you have a reason not to.**

## The window — `SV Deploy.cmd`

Double-click **`SV Deploy.cmd`**. No typing, no flags.

```
 overlay\  ->  1 file(s) to deploy    (everything else comes from the frozen
                                       baseline and cannot change)
 change id: 7a1c9e04b2f3d851

 ┌ Files this deploy will change ──────────────────────────────────────────┐
 │ File      Status     Live now   Will become   SHA256                     │
 │ m.html    CHANGED     235,720       242,730   99d393ad3e61               │
 └──────────────────────────────────────────────────────────────────────────┘

 ┌ Environments ───────────────────────────────────────────────────────────┐
 │ STAGING      last deployed 2026-12-02 21:40   change id 7a1c9e04b2f3d851 │
 │ PRODUCTION   last deployed 2026-12-02 04:39   change id 3f20b77c91ea4d16 │
 └──────────────────────────────────────────────────────────────────────────┘

 [ Refresh ] [ 1. Deploy to STAGING ] [ Check staging ]
             [ 2. Deploy to PRODUCTION ] [ Check production ] [ Open log ]
```

**Production is locked until staging passes.** The *Deploy to PRODUCTION*
button is greyed out until this exact set of files — same files, same content —
has been deployed to staging *and* verified against the live staging site. Edit
a file afterwards and the change id moves, which re-locks production
automatically. There is no override in the UI.

Everything is written to **`deploy-log.jsonl`**: timestamp, environment,
success or failure, exit code, change id, and every file with its size and
hash. *Open log* shows it. It is gitignored, so it is a record of what *this
machine* deployed and never conflicts on pull.

The log pane streams `wrangler` output live as it runs, so you watch the deploy
rather than wait for a verdict.

### The normal round trip

1. **Ask in chat** for a change — "add X to the admin screen", "fix Y on the dashboard".
2. **Claude edits the file and puts a copy in `overlay\`**, then pushes to GitHub.
3. **Press *Get my latest changes*.** That is `git pull`. The file list refreshes
   and the new change appears with its before/after sizes. The log says
   `New change to deploy. change id a1b2… -> c3d4…`
4. **Press *1. Deploy to STAGING*.** Confirm. Watch the log.
5. **Look at it** on `stockvizor-stage.fdcosta.workers.dev`.
6. **Press *2. Deploy to PRODUCTION*** — only now enabled.

No terminal at any point.

### What this covers, and what it does not

| change | path |
|---|---|
| **Front-end files** — `m.html`, `v.html`, `s.html`, images, JS | This window. Claude drops the file in `overlay\` and you deploy it. |
| **Worker code** — `src\index.js`, the `/api/*` routes | **Not ready.** `src\index.js` here is esbuild *output*, not source. It deploys fine but is impractical to edit, and the readable source on this PC is missing four things production has. Reconcile that first — see below. |
| **Supabase** — Edge Functions, SQL, cron | Claude applies these directly through its Supabase connection. Nothing for you to deploy. |

### Putting a change in by hand

### Putting a change in

Copy the edited file into **`overlay\`**, keeping the path it has on the live
site (`m.html` at the root, `img\logo.png` in a subfolder). Press *Refresh* and
it appears in the list. That folder is the entire delta — nothing outside it can
change.

## The command line — `sv.ps1`

The window is a front end to this; both do the same work.

### Commands

Deploys the Cloudflare Worker and its static assets to **production** or
**staging**, where the only thing that can change is what you explicitly put in
`overlay/`.

```powershell
cd deploy\sv
.\sv.ps1 plan   staging       # show the changeset, deploy nothing
.\sv.ps1 deploy staging       # deploy, then verify the live bytes
.\sv.ps1 deploy production
```

## How the delta works

```
public/   =   baseline              +   overlay/
              46 files captured          ONLY the files you are changing
              from the live site
```

**`overlay/` is the delta.** Put a file there to ship it; `dir overlay` is
literally the changeset. Everything else is copied from an immutable baseline,
so no other file can change by accident.

That matters because `wrangler deploy` treats `./public` as the **complete**
asset set — any file missing from it is **deleted from the live site**, with no
warning. Assembling from a known-good baseline makes that impossible to do by
mistake. It also means you never hand-manage 46 files to change one.

Cloudflare already does delta *upload* on its own: it hashes each asset and
sends only what changed. The 2026-12-01 deploy reported `Found 1 new or
modified static asset` with `45 already uploaded` — independent confirmation
that the baseline matches production byte for byte.

## Commands

| command | what it does |
|---|---|
| `build` | assembles `public/`, runs the integrity checks, touches nothing remote |
| `plan <env>` | build + print the changeset + `wrangler --dry-run` |
| `deploy <env>` | plan, require you to type the environment name, deploy, then verify |
| `verify <env>` | fetch the changed files from the live origin and compare SHA256 |

`<env>` is `production` or `staging`. There is no default — you always say it.
`-Yes` skips the confirmation prompt (for scripted use only).

### Guards

`build` refuses to continue unless:

- the baseline is exactly **46 files / 21,610,389 bytes** — proves it was not edited
- `src\index.js` is exactly **199,569 bytes** — a CRLF-mangled checkout reads 204,247
- the assembled `public/` holds exactly `46 + (files added by the overlay)`, and its byte
  total matches baseline minus what each overlay file replaced plus what it adds —
  computed, not hardcoded

`public/` is destroyed and rebuilt every time rather than merged into, so a
stale file cannot survive into a deploy. `desktop.ini`, `Thumbs.db` and
`.DS_Store` are stripped — a hidden `desktop.ini` under OneDrive was caught
being counted as a 47th asset during the 2026-12-01 deploy.

`verify` downloads each changed file and compares **SHA256 of the raw bytes** —
a hash rather than a size, because a same-length content change would pass a
byte count.

It fetches with `System.Net.WebClient` and **strips Cloudflare's analytics
beacon before hashing**.

Cloudflare Web Analytics is enabled on this zone, so the edge injects

```html
<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/..."
        data-cf-beacon='{"version":"...","token":"..."}'></script>
```

immediately before `</body>` on HTML responses. Measured on `m.html`,
2026-12-02: the tag is 366 bytes and the insertion is **367** — tag plus a
newline — at offset 242,715.

Two consequences. **Live HTML can never equal deployed HTML** while the feature
is on, so a naive comparison always fails. And **every visitor receives 367
bytes that are not in this repository**, which is worth knowing on its own
account.

Not every client is injected. Same machine, same URL, no proxy
(`netsh winhttp show proxy` reports direct access):

| client | bytes |
|---|---|
| `curl.exe` | 242,730 — the deployed file |
| .NET stack (`WebClient`, `Invoke-WebRequest`) | 243,097 — beacon injected |

`verify` therefore strips the beacon, trying tag-plus-newline first and
tag-only second, and reports the served length when it did.

It resolves hashed routes (`/ab4d46…` → `m.html`) by parsing `PATH_MAP` out of
`src\index.js`, so it survives route-token rotation.

## Staging

`stockvizor-stage`, reachable only at
`https://stockvizor-stage.fdcosta.workers.dev`.

**`routes` and `triggers` are inheritable keys in wrangler.** Without the
explicit `routes = []` and `crons = []` overrides in `[env.staging]`, staging
would inherit production's routes and serve `stockvizor.com`, and would inherit
the 01:00 UTC auto-renewal cron — charging real customers twice a day. Never
remove those two lines.

Staging has its own KV namespace (`SCREENER_CACHE_STAGING`) and its own
Durable Object instance, so cache and coordinator state are separate.

### Staging secrets

Not copied from production. Set each with:

```powershell
npx wrangler secret put <NAME> --env staging
```

`SUPABASE_URL` · `SUPABASE_ANON_KEY` · `SUPABASE_SERVICE_ROLE_KEY` ·
`POLYGON_KEY` · `ANTHROPIC_KEY` · `MAINT_SECRET` ·
`STRIPE_SECRET_KEY` · `STRIPE_WEBHOOK_SECRET`

Staging points at the **same Supabase project** as production but uses **Stripe
test keys** (`sk_test_…`), so no real charges can occur. Because the database is
shared, **staging is for UI and read-path testing only** — do not exercise write
paths, batch jobs or schema changes against it. For that you would need a
separate Supabase project.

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

## The config had drifted too

A first deploy attempt on 2026-12-01 was aborted at wrangler's confirmation
prompt. It reported that the running Worker's settings differ from the
`wrangler.toml` captured from the deploying PC (dated 2026-05-31) — someone had
changed them through the Cloudflare dashboard since. Deploying would have
overwritten live settings with older ones:

| would have been lost | effect |
|---|---|
| `compatibility_flags = ["nodejs_compat"]` | Node compatibility off — any code path using a Node built-in breaks at runtime, whenever it is next hit |
| `compatibility_date` 2026-07-21 | rolled back three months to 2026-04-18 |
| two `custom_domain` route entries | these are what actually attach `stockvizor.com` and `www.stockvizor.com` to the Worker; the `/*` patterns are not the same thing |
| `observability.enabled`, `logs.enabled` | Workers Logs silently turned off |
| `preview_urls` | minor |

`wrangler.toml` here now carries the remote values, so a deploy changes the
Worker code and its assets and leaves the settings alone. Wrangler should no
longer prompt about config drift.

**If it prompts again, answer `n`** and treat the diff as new drift to
reconcile — do not accept the override.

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
