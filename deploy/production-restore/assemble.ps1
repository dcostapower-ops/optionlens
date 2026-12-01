# ============================================================================
# StockVizor — assemble the production restore tree
# ----------------------------------------------------------------------------
# Populates .\public with the 46 assets captured from the LIVE Cloudflare
# deploy on 2026-12-01, then overlays the fixed admin console (m.html).
#
# Result: a tree identical to production except for m.html.
#
# Run from this directory:
#     .\assemble.ps1
#     npx wrangler deploy
# ============================================================================

$ErrorActionPreference = 'Stop'

$here   = $PSScriptRoot
$repo   = (Resolve-Path (Join-Path $here '..\..')).Path
$backup = Join-Path $repo 'backups\production-2026-12-01'
$fixed  = Join-Path $repo 'public\m.html'
$dest   = Join-Path $here 'public'

if (-not (Test-Path $backup)) { throw "Backup folder not found: $backup" }
if (-not (Test-Path $fixed))  { throw "Fixed m.html not found: $fixed" }

# Start clean — wrangler uploads ./public as the COMPLETE set, so a stale
# leftover file here would be published to production.
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
New-Item -ItemType Directory -Path $dest | Out-Null

# 1. Copy the live snapshot, excluding the manifest and the worker backup
Get-ChildItem $backup -Recurse -File |
  Where-Object { $_.Name -ne 'MANIFEST.md' -and $_.FullName -notmatch '\\worker\\' } |
  ForEach-Object {
      $rel    = $_.FullName.Substring($backup.Length + 1)
      $target = Join-Path $dest $rel
      $dir    = Split-Path $target -Parent
      if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
      Copy-Item $_.FullName $target
  }

$liveCount = (Get-ChildItem $dest -Recurse -File -Force).Count
Write-Host "Copied $liveCount live assets from the 2026-12-01 snapshot."

# 2. Overlay the fixed admin console
$before = (Get-Item (Join-Path $dest 'm.html')).Length
Copy-Item $fixed (Join-Path $dest 'm.html') -Force
$after  = (Get-Item (Join-Path $dest 'm.html')).Length
Write-Host "Replaced m.html: $before bytes (live) -> $after bytes (fixed)."

# 3. Strip OS/OneDrive junk. wrangler uploads EVERY file under ./public,
#    hidden ones included, so a stray desktop.ini would be published to
#    stockvizor.com. PowerShell's Get-ChildItem hides these without -Force,
#    which is how one slipped past the first count.
Get-ChildItem $dest -Recurse -File -Force |
  Where-Object { $_.Name -in @('desktop.ini','Thumbs.db','.DS_Store') } |
  ForEach-Object { Write-Host "Removed stray $($_.Name)"; Remove-Item $_.FullName -Force }

# 4. Sanity checks before anyone deploys. -Force so hidden files are counted.
$final = (Get-ChildItem $dest -Recurse -File -Force).Count
if ($final -ne 46) { throw "Expected 46 assets, found $final. Do NOT deploy." }

$bytes = (Get-ChildItem $dest -Recurse -File -Force | Measure-Object Length -Sum).Sum
if ($bytes -ne 21617399) { throw "Assets total $bytes bytes, expected 21617399. Do NOT deploy." }

$worker = Join-Path $here 'src\index.js'
if (-not (Test-Path $worker)) { throw "src\index.js missing. Do NOT deploy." }
$wsize = (Get-Item $worker).Length
if ($wsize -ne 199569) { throw "src\index.js is $wsize bytes, expected 199569. If it is 204247, git rewrote line endings - run: git config core.autocrlf false; git rm --cached -r .; git reset --hard. Do NOT deploy." }

Write-Host ""
Write-Host "Ready. $final assets, $bytes bytes, worker $wsize bytes."
Write-Host "Deploy with:  npx wrangler deploy"
