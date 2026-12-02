<#
  sv.ps1 - StockVizor deploy tool

  Model
  -----
  public/  =  baseline  +  overlay
      baseline : backups/production-2026-12-01/  - a byte-exact capture of what
                 Cloudflare was serving. Never edited.
      overlay  : deploy/sv/overlay/  - ONLY the files you are changing.

  So the overlay folder *is* the delta. Put a file there to ship it; the
  changeset is literally `dir overlay`. Nothing else can change by accident,
  because everything else comes from the immutable baseline.

  This matters because `wrangler deploy` treats ./public as the COMPLETE asset
  set: any file missing from it is DELETED from the live site. Assembling from
  a known-good baseline makes that impossible to do by mistake.

  Commands
  --------
    .\sv.ps1 build                  assemble public/ and run the integrity checks
    .\sv.ps1 plan    <env>          build, show the changeset, wrangler --dry-run
    .\sv.ps1 deploy  <env>          plan, confirm, deploy, then verify live
    .\sv.ps1 verify  <env>          fetch live files and compare against public/

    <env> is 'production' or 'staging'. There is no default: you always say it.
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('build', 'plan', 'deploy', 'verify')]
  [string]$Command,

  [Parameter(Position = 1)]
  [ValidateSet('production', 'staging')]
  [string]$Env,

  [switch]$Yes
)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------- paths ----
$here     = $PSScriptRoot
$repo     = (Resolve-Path (Join-Path $here '..\..')).Path
$baseline = Join-Path $repo 'backups\production-2026-12-01'
$overlay  = Join-Path $here 'overlay'
$dest     = Join-Path $here 'public'
$worker   = Join-Path $here 'src\index.js'

# Expected totals for the untouched baseline. Any mismatch means the baseline
# itself was modified, which invalidates every guarantee below.
$BASE_COUNT  = 46
$BASE_BYTES  = 21610389      # the PRISTINE baseline, before any overlay
$WORKER_SIZE = 199569

# Live origins. Staging has no custom domain by design.
$ORIGIN = @{
  production = 'https://stockvizor.com'
  staging    = 'https://stockvizor-stage.fdcosta.workers.dev'
}

function Fail($msg) { Write-Host ""; Write-Host "FAILED: $msg" -ForegroundColor Red; exit 1 }
function Ok($msg)   { Write-Host $msg -ForegroundColor Green }
function Head($msg) { Write-Host ""; Write-Host $msg -ForegroundColor Cyan }

function Require-Env {
  if (-not $Env) { Fail "This command needs an environment: production or staging." }
}

# ------------------------------------------------------- overlay listing ----
function Get-Overlay {
  if (-not (Test-Path $overlay)) { return @() }
  Get-ChildItem $overlay -Recurse -File -Force |
    Where-Object { $_.Name -notin @('desktop.ini', 'Thumbs.db', '.DS_Store', '.gitkeep') }
}

# --------------------------------------------------------------- build ----
function Invoke-Build {
  if (-not (Test-Path $baseline)) { Fail "Baseline not found: $baseline" }
  if (-not (Test-Path $worker))   { Fail "Worker not found: $worker" }

  # Verify the baseline is pristine BEFORE building anything from it.
  $bFiles = Get-ChildItem $baseline -Recurse -File -Force |
            Where-Object { $_.Name -ne 'MANIFEST.md' -and $_.FullName -notmatch '\\worker\\' }
  $bBytes = ($bFiles | Measure-Object Length -Sum).Sum
  if ($bFiles.Count -ne $BASE_COUNT) { Fail "Baseline has $($bFiles.Count) files, expected $BASE_COUNT." }
  if ($bBytes -ne $BASE_BYTES)       { Fail "Baseline is $bBytes bytes, expected $BASE_BYTES." }

  $wsize = (Get-Item $worker).Length
  if ($wsize -ne $WORKER_SIZE) {
    Fail ("src\index.js is $wsize bytes, expected $WORKER_SIZE. " +
          "If it is 204247, git rewrote line endings: " +
          "git config core.autocrlf false; git rm --cached -r .; git reset --hard")
  }

  # Rebuild from scratch. A leftover file here would be published to the live
  # site, so the folder is destroyed rather than merged into.
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  New-Item -ItemType Directory -Path $dest | Out-Null

  foreach ($f in $bFiles) {
    $rel    = $f.FullName.Substring($baseline.Length + 1)
    $target = Join-Path $dest $rel
    $dir    = Split-Path $target -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    Copy-Item $f.FullName $target
  }

  $changes = @()
  foreach ($f in Get-Overlay) {
    $rel    = $f.FullName.Substring($overlay.Length + 1)
    $target = Join-Path $dest $rel
    if (-not (Test-Path $target)) {
      $changes += [pscustomobject]@{ File = $rel; Kind = 'ADDED'; Before = 0; After = $f.Length }
    } else {
      $before = (Get-Item $target).Length
      if ((Get-FileHash $target -Algorithm SHA256).Hash -eq (Get-FileHash $f.FullName -Algorithm SHA256).Hash) {
        $changes += [pscustomobject]@{ File = $rel; Kind = 'IDENTICAL'; Before = $before; After = $f.Length }
      } else {
        $changes += [pscustomobject]@{ File = $rel; Kind = 'MODIFIED'; Before = $before; After = $f.Length }
      }
    }
    $dir = Split-Path $target -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    Copy-Item $f.FullName $target -Force
  }

  Get-ChildItem $dest -Recurse -File -Force |
    Where-Object { $_.Name -in @('desktop.ini', 'Thumbs.db', '.DS_Store') } |
    ForEach-Object { Write-Host "removed stray $($_.Name)"; Remove-Item $_.FullName -Force }

  # @() matters: in PowerShell 5.1, .Count on a single-object pipeline result
  # can come back null, which made this read 0 for a one-file addition and the
  # file-count guard then expected 46 instead of 47.
  $added = @($changes | Where-Object { $_.Kind -eq 'ADDED' }).Count
  $final = (Get-ChildItem $dest -Recurse -File -Force).Count
  if ($final -ne ($BASE_COUNT + $added)) {
    Fail "public/ has $final files, expected $($BASE_COUNT + $added). Do not deploy."
  }

  # Byte check, computed rather than hardcoded: start from the pristine
  # baseline, subtract what each overlay file replaced, add what it contributes.
  $wantBytes = $BASE_BYTES
  foreach ($c in $changes) { $wantBytes = $wantBytes - $c.Before + $c.After }
  $gotBytes = (Get-ChildItem $dest -Recurse -File -Force | Measure-Object Length -Sum).Sum
  if ($gotBytes -ne $wantBytes) {
    Fail "public/ is $gotBytes bytes, expected $wantBytes. Do not deploy."
  }

  Ok "Built public/: $final files (baseline $BASE_COUNT + $added added), $gotBytes bytes, worker $wsize bytes."
  $script:Changes = $changes
}

# ---------------------------------------------------------------- plan ----
function Invoke-Plan {
  Require-Env
  Invoke-Build
  $changes = @($script:Changes)

  Head "CHANGESET -> $Env"
  Write-Host "  comparing overlay\ against the baseline capture in" -ForegroundColor DarkGray
  Write-Host "  backups\production-2026-12-01\  (not against what is live right now)" -ForegroundColor DarkGray
  Write-Host ""
  if ($changes.Count -eq 0) {
    Write-Host "  (overlay is empty - this deploy would change no assets)"
  }
  foreach ($c in ($changes | Sort-Object File)) {
    $line = "  {0,-10} {1,-28} {2} -> {3} bytes" -f $c.Kind, $c.File, $c.Before, $c.After
    if ($c.Kind -eq 'IDENTICAL') { Write-Host $line -ForegroundColor DarkGray }
    else                         { Write-Host $line -ForegroundColor Yellow }
  }
  $replaced  = @($changes | Where-Object { $_.Kind -ne 'ADDED' }).Count
  $unchanged = $BASE_COUNT - $replaced
  Write-Host ("  {0,-10} {1} baseline assets" -f 'UNCHANGED', $unchanged)
  Write-Host "  DELETED    none - every baseline file is present by construction"
  Write-Host ""
  Write-Host "  To confirm what is actually live, run:  .\sv.ps1 verify $Env" -ForegroundColor DarkGray

  Head "WRANGLER DRY RUN"
  if ($Env -eq 'staging') { npx wrangler deploy -e staging --dry-run | Out-Host }
  else                    { npx wrangler deploy --env="" --dry-run | Out-Host }
  if ($LASTEXITCODE -ne 0) { Fail "wrangler --dry-run exited $LASTEXITCODE" }
}

# -------------------------------------------------------------- deploy ----
function Invoke-Deploy {
  Require-Env
  Invoke-Plan
  $real = @($script:Changes | Where-Object { $_.Kind -ne 'IDENTICAL' })

  Head "ABOUT TO DEPLOY TO $($Env.ToUpper())"
  if ($Env -eq 'production') {
    Write-Host "  worker  : lingering-sun-c298" -ForegroundColor Yellow
    Write-Host "  domains : stockvizor.com, www.stockvizor.com  (LIVE USERS)" -ForegroundColor Yellow
    Write-Host "  cron    : 0 1 * * *  auto-renewal, charges real cards" -ForegroundColor Yellow
  } else {
    Write-Host "  worker  : stockvizor-stage"
    Write-Host "  url     : $($ORIGIN[$Env])"
    Write-Host "  routes  : none    cron: none    (cannot serve stockvizor.com)"
  }
  Write-Host "  changes : $($real.Count) file(s) differ from the live baseline"

  if (-not $Yes) {
    $answer = Read-Host "Type the environment name to confirm"
    if ($answer -ne $Env) { Write-Host "Aborted - nothing deployed."; exit 0 }
  }

  Head "DEPLOYING"
  if ($Env -eq 'staging') { npx wrangler deploy -e staging | Out-Host }
  else                    { npx wrangler deploy --env="" | Out-Host }
  if ($LASTEXITCODE -ne 0) { Fail "wrangler deploy exited $LASTEXITCODE - verify the live site before retrying." }

  Start-Sleep -Seconds 5
  Invoke-Verify
}

# -------------------------------------------------------------- verify ----
# Fetches the files that actually changed and confirms the live bytes match.
# Hashed admin/app routes are resolved from the PATH_MAP in src\index.js, so
# this keeps working after deploy.ps1 rotates the route tokens.
function Invoke-Verify {
  Require-Env
  if (-not (Test-Path $dest)) { Fail "public/ not built. Run: .\sv.ps1 build" }

  $src = Get-Content $worker -Raw
  $map = @{}
  foreach ($m in [regex]::Matches($src, '"(/[0-9a-f]{32}|/[a-z-]+)":\s*"(/[^"]+\.html)"')) {
    $file = $m.Groups[2].Value.TrimStart('/')
    if (-not $map.ContainsKey($file)) { $map[$file] = $m.Groups[1].Value }
  }

  $origin  = $ORIGIN[$Env]
  $targets = @(Get-Overlay | ForEach-Object { $_.FullName.Substring($overlay.Length + 1).Replace('\', '/') })
  if ($targets.Count -eq 0) { $targets = @('index.html') }

  Head "VERIFY $Env  ($origin)"
  $bad = 0
  foreach ($rel in $targets) {
    $localPath = Join-Path $dest $rel
    $localHash = (Get-FileHash $localPath -Algorithm SHA256).Hash
    $localLen  = (Get-Item $localPath).Length
    if ($map.ContainsKey($rel)) { $path = $map[$rel] } else { $path = "/$rel" }

    # Use WebClient, NOT Invoke-WebRequest. On PowerShell 5.1, IWR decodes a
    # text response and re-encodes it on write, even with -OutFile, so the
    # bytes on disk are not the bytes the server sent. Measured 2026-12-02 on
    # this exact file: curl.exe 242,730 bytes, IWR 243,097, from the same
    # machine and URL. WebClient.DownloadFile streams raw bytes.
    $tmp = Join-Path $env:TEMP ("sv-verify-" + [guid]::NewGuid().ToString('N') + ".bin")
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      $wc = New-Object System.Net.WebClient
      $wc.Headers.Add('User-Agent', 'sv.ps1 deploy verifier')
      $wc.Headers.Add('Cache-Control', 'no-cache')
      $wc.DownloadFile("$origin$path", $tmp)
      $wc.Dispose()
      $liveLen = (Get-Item $tmp).Length

      # Cloudflare Web Analytics injects a beacon <script> just before </body>
      # on HTML responses when the feature is enabled on the zone. Measured
      # 2026-12-02 on m.html: +367 bytes at offset 242,715. It is added at the
      # edge, so the live bytes can never equal the deployed bytes for HTML
      # while it is on. Strip it before hashing, and say so.
      # Measured: the tag is 366 bytes and the insertion is 367, i.e. the tag
      # plus one newline. Stripping the tag alone leaves a stray byte, so try
      # both forms and accept whichever reconstructs the deployed file.
      $servedLen      = $liveLen
      $beaconStripped = $false
      $liveHash       = (Get-FileHash $tmp -Algorithm SHA256).Hash

      if ($liveHash -ne $localHash -and $rel -match '\.html?$') {
        $utf8 = New-Object Text.UTF8Encoding $false
        $text = [IO.File]::ReadAllText($tmp, [Text.Encoding]::UTF8)
        foreach ($rx in @('<script[^>]*data-cf-beacon[^>]*>\s*</script>\r?\n',
                          '<script[^>]*data-cf-beacon[^>]*>\s*</script>')) {
          $clean = [regex]::Replace($text, $rx, '')
          if ($clean.Length -eq $text.Length) { continue }
          [IO.File]::WriteAllText($tmp, $clean, $utf8)
          $try = (Get-FileHash $tmp -Algorithm SHA256).Hash
          if ($try -eq $localHash) { $liveHash = $try; $beaconStripped = $true; break }
        }
      }
      $liveLen = (Get-Item $tmp).Length
    } catch {
      Write-Host ("  {0,-24} FETCH FAILED  {1}" -f $rel, $_.Exception.Message) -ForegroundColor Red
      $bad++; continue
    } finally {
      if (Test-Path $tmp) { Remove-Item $tmp -Force }
    }

    if ($liveHash -eq $localHash) {
      Write-Host ("  {0,-24} {1,-36} {2} bytes  MATCH" -f $rel, $path, $liveLen) -ForegroundColor Green
      if ($beaconStripped) {
        Write-Host ("  {0,-24} served as {1} bytes; Cloudflare Web Analytics beacon stripped before hashing" -f '', $servedLen) -ForegroundColor DarkGray
      }
    } else {
      Write-Host ("  {0,-24} {1,-36} live {2}b {3}" -f $rel, $path, $liveLen, $liveHash.Substring(0,12)) -ForegroundColor Red
      Write-Host ("  {0,-24} {1,-36} local {2}b {3}" -f '', '', $localLen, $localHash.Substring(0,12)) -ForegroundColor Red
      $bad++
    }
  }

  if ($bad -gt 0) {
    Write-Host ""
    Write-Host "$bad file(s) do not match. Cloudflare's edge can lag a few seconds;" -ForegroundColor Yellow
    Write-Host "re-run '.\sv.ps1 verify $Env' before concluding the deploy failed." -ForegroundColor Yellow
    exit 1
  }
  Ok "Live matches local (SHA256)."
}

switch ($Command) {
  'build'  { Invoke-Build }
  'plan'   { Invoke-Plan }
  'deploy' { Invoke-Deploy }
  'verify' { Invoke-Verify }
}
