# Production asset snapshot — 2026-12-01

Byte-exact copy of every asset served by the live Cloudflare Worker
`lingering-sun-c298` at https://stockvizor.com, fetched 2026-12-01.

## Why this exists

No folder, repo or branch held what was actually running. Three versions of
`charts.html` existed and none matched production:

| source | charts.html |
|---|---|
| **LIVE** | **710,714** |
| Stockvizor repo (GitHub) | 671,299 |
| `GitHub\optionlens\public\` (deploying PC, dated 8 Jul) | ~642,048 |

The Cloudflare deployment was the only copy of the production front end. This
snapshot is the first backup of it.

## What is here

**46 files.** Five files present in the Stockvizor repo are NOT deployed and so
are absent here — confirmed by a 9-byte Cloudflare "Not found" (its asset
handler's response, not the Worker's branded 404 page):

    companyinfo-builder.html   gap-analyzer.html   heat-preview.html
    universe-manager.html      vizardis-strategy-review.html

Six pages live behind rotating hashed routes. `deploy.ps1` generates fresh
32-char tokens on every deploy, so the routes used to fetch them are already
stale if a deploy has happened since. The files themselves are unaffected.

## Verification against the Stockvizor repo

- **22 identical** — every binary (images, hero-bg.mp4, favicons, tailwind.css)
- **24 differ** — all text, 2,809,500 bytes total
- **0** production files missing from the repo

So production content equals the repo's binaries plus 24 drifted text files.
`m.html` is listed as differing for a known reason: the repo copy carries the
admin-console fixes from this branch; this snapshot is the unmodified live file.

## Restoring

These are deploy-ready assets, not source. To restore, copy into the `public/`
of whatever tree deploys, then deploy. Note `wrangler deploy` uploads `public/`
as the COMPLETE set — anything missing from the deploying tree is deleted.

| file | live bytes | vs Stockvizor repo |
|---|---|---|
| `apple-touch-icon.png` | 3782 | identical |
| `auth-tier.js` | 8109 | differs |
| `backtest.html` | 134564 | differs |
| `chart-1.jpg` | 105590 | identical |
| `chart-2.jpg` | 95183 | identical |
| `chart-3.jpg` | 88095 | identical |
| `chart-4.jpg` | 100622 | identical |
| `charts.html` | 710714 | differs |
| `favicon-16.png` | 317 | identical |
| `favicon-64.png` | 1358 | identical |
| `favicon.ico` | 643 | identical |
| `favicon.png` | 643 | identical |
| `hero-bg.mp4` | 8150875 | identical |
| `hero-scene-1.png` | 1411806 | identical |
| `hero-scene-2.png` | 1689563 | identical |
| `hero-scene-3.png` | 1436296 | identical |
| `hero.jpg` | 612679 | identical |
| `hint-engine.js` | 20575 | differs |
| `home-preview.html` | 11522 | differs |
| `img/bear.jpg` | 1035227 | identical |
| `img/bull.jpg` | 1286493 | identical |
| `img/drop.png` | 636658 | identical |
| `img/flame.png` | 59600 | identical |
| `img/neutral.jpg` | 1121045 | identical |
| `index.html` | 91087 | differs |
| `index.js` | 51124 | differs |
| `logo-icon.png` | 759076 | identical |
| `logo.jpg` | 177937 | identical |
| `logout.html` | 36254 | differs |
| `m.html` | 235720 | differs |
| `maintenance.html` | 14469 | differs |
| `manifest.json` | 257 | differs |
| `r.html` | 56081 | differs |
| `r.html.bak` | 51819 | differs |
| `research.html` | 67301 | differs |
| `s.html` | 99021 | differs |
| `smart-rsi-tradingview.pine` | 27088 | differs |
| `sv-footer.js` | 2747 | differs |
| `sv-header.js` | 26609 | differs |
| `sv-helpers.js` | 26488 | differs |
| `tailwind.css` | 27401 | identical |
| `tour.js` | 122815 | differs |
| `v.html` | 465095 | differs |
| `vizardis-monitor.html` | 533627 | differs |
| `vizplan-helpers.js` | 12387 | differs |
| `vzd-api.js` | 4027 | differs |
