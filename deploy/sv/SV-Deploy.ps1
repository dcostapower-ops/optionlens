<#
  SV Deploy - a window for deploying StockVizor.

  Shows what is about to change, deploys to staging first, and will not let
  production happen until that exact set of files has been deployed to staging
  AND verified against the live staging site. Everything it does is written to
  deploy-log.jsonl, so there is a permanent record of what went where and when.

  Start it by double-clicking "SV Deploy.cmd" next to this file.
#>

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ErrorActionPreference = 'Stop'

# ------------------------------------------------------------------ paths --
$here     = $PSScriptRoot
$repo     = (Resolve-Path (Join-Path $here '..\..')).Path
$baseline = Join-Path $repo 'backups\production-2026-12-01'
$overlay  = Join-Path $here 'overlay'
$svps1    = Join-Path $here 'sv.ps1'
$logFile  = Join-Path $here 'deploy-log.jsonl'

$STAGING_URL    = 'https://stockvizor-stage.fdcosta.workers.dev'
$PRODUCTION_URL = 'https://stockvizor.com'

# --------------------------------------------------------------- helpers --
function Get-OverlayFiles {
  if (-not (Test-Path $overlay)) { return @() }
  @(Get-ChildItem $overlay -Recurse -File -Force |
    Where-Object { $_.Name -notin @('desktop.ini','Thumbs.db','.DS_Store','.gitkeep') })
}

# A single value identifying "this exact set of files, with this exact
# content". The production gate compares the fingerprint deployed to staging
# against the fingerprint about to go to production, so editing a file after a
# staging deploy re-locks production automatically.
function Get-Fingerprint {
  $files = Get-OverlayFiles | Sort-Object FullName
  if ($files.Count -eq 0) { return 'EMPTY' }
  $parts = foreach ($f in $files) {
    $rel = $f.FullName.Substring($overlay.Length + 1)
    "$rel=" + (Get-FileHash $f.FullName -Algorithm SHA256).Hash
  }
  $bytes = [Text.Encoding]::UTF8.GetBytes(($parts -join '|'))
  $sha   = [Security.Cryptography.SHA256]::Create()
  (-join ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })).Substring(0,16)
}

function Get-Changeset {
  $rows = @()
  foreach ($f in Get-OverlayFiles) {
    $rel  = $f.FullName.Substring($overlay.Length + 1)
    $base = Join-Path $baseline $rel
    if (-not (Test-Path $base)) {
      $rows += [pscustomobject]@{ File=$rel; Kind='NEW FILE'; Before=0; After=$f.Length
                                  Hash=(Get-FileHash $f.FullName -Algorithm SHA256).Hash.Substring(0,12) }
    } else {
      $bh = (Get-FileHash $base      -Algorithm SHA256).Hash
      $oh = (Get-FileHash $f.FullName -Algorithm SHA256).Hash
      $kind = 'CHANGED'; if ($bh -eq $oh) { $kind = 'same as baseline' }
      $rows += [pscustomobject]@{ File=$rel; Kind=$kind; Before=(Get-Item $base).Length
                                  After=$f.Length; Hash=$oh.Substring(0,12) }
    }
  }
  ,$rows
}

function Read-Log {
  if (-not (Test-Path $logFile)) { return @() }
  @(Get-Content $logFile | Where-Object { $_.Trim() } | ForEach-Object {
      try { $_ | ConvertFrom-Json } catch { }
    })
}

function Write-Log($entry) {
  ($entry | ConvertTo-Json -Compress -Depth 6) | Add-Content -Path $logFile -Encoding UTF8
}

# Production is unlocked only by a SUCCESSFUL staging deploy of the identical
# fingerprint. sv.ps1 verifies against the live site as its last step, so a
# zero exit code means deployed and confirmed, not merely uploaded.
function Test-StagingGate($fp) {
  if ($fp -eq 'EMPTY') { return $false }
  $hit = Read-Log | Where-Object {
    $_.action -eq 'deploy' -and $_.env -eq 'staging' -and $_.result -eq 'ok' -and $_.fingerprint -eq $fp
  } | Select-Object -Last 1
  [bool]$hit
}

function Get-LastDeploy($env) {
  Read-Log | Where-Object { $_.action -eq 'deploy' -and $_.env -eq $env -and $_.result -eq 'ok' } |
    Select-Object -Last 1
}

# ------------------------------------------------------------------ form --
$F = New-Object Windows.Forms.Form
$F.Text = 'SV Deploy - StockVizor'
$F.Size = New-Object Drawing.Size(1020, 846)
$F.StartPosition = 'CenterScreen'
$F.Font = New-Object Drawing.Font('Segoe UI', 9)

$lblHead = New-Object Windows.Forms.Label
$lblHead.Location = New-Object Drawing.Point(14, 12)
$lblHead.Size = New-Object Drawing.Size(980, 18)
$lblHead.Font = New-Object Drawing.Font('Segoe UI', 9, [Drawing.FontStyle]::Bold)
$F.Controls.Add($lblHead)

$lblFp = New-Object Windows.Forms.Label
$lblFp.Location = New-Object Drawing.Point(14, 32)
$lblFp.Size = New-Object Drawing.Size(980, 18)
$lblFp.ForeColor = [Drawing.Color]::DimGray
$F.Controls.Add($lblFp)

# --- changes ---------------------------------------------------------------
$gbChg = New-Object Windows.Forms.GroupBox
$gbChg.Text = ' Files this deploy will change '
$gbChg.Location = New-Object Drawing.Point(14, 56)
$gbChg.Size = New-Object Drawing.Size(980, 180)
$F.Controls.Add($gbChg)

$lv = New-Object Windows.Forms.ListView
$lv.Location = New-Object Drawing.Point(12, 22)
$lv.Size = New-Object Drawing.Size(956, 146)
$lv.View = 'Details'; $lv.FullRowSelect = $true; $lv.GridLines = $true
[void]$lv.Columns.Add('File', 300)
[void]$lv.Columns.Add('Status', 150)
[void]$lv.Columns.Add('Live now', 120)
[void]$lv.Columns.Add('Will become', 120)
[void]$lv.Columns.Add('SHA256', 240)
$gbChg.Controls.Add($lv)

# --- environments ----------------------------------------------------------
$gbEnv = New-Object Windows.Forms.GroupBox
$gbEnv.Text = ' Environments '
$gbEnv.Location = New-Object Drawing.Point(14, 244)
$gbEnv.Size = New-Object Drawing.Size(980, 96)
$F.Controls.Add($gbEnv)

$lblStg = New-Object Windows.Forms.Label
$lblStg.Location = New-Object Drawing.Point(14, 24); $lblStg.Size = New-Object Drawing.Size(950, 30)
$gbEnv.Controls.Add($lblStg)

$lblPrd = New-Object Windows.Forms.Label
$lblPrd.Location = New-Object Drawing.Point(14, 58); $lblPrd.Size = New-Object Drawing.Size(950, 30)
$gbEnv.Controls.Add($lblPrd)

# --- buttons ---------------------------------------------------------------
function New-Btn($text, $x, $y, $w) {
  $b = New-Object Windows.Forms.Button
  $b.Text = $text
  $b.Location = New-Object Drawing.Point($x, $y)
  $b.Size = New-Object Drawing.Size($w, 40)
  $F.Controls.Add($b); $b
}
# row 1 - getting my work onto this machine, and looking at things
$btnPull     = New-Btn 'Get my latest changes'  14 350 200
$btnRefresh  = New-Btn 'Refresh'               222 350 110
$btnOpenLog  = New-Btn 'Open log'              340 350 110
# row 2 - deploying, left to right in the order you do it
$btnStage    = New-Btn '1.  Deploy to STAGING'  14 398 220
$btnVerStage = New-Btn 'Check staging'         242 398 140
$btnProd     = New-Btn '2.  Deploy to PRODUCTION' 390 398 230
$btnVerProd  = New-Btn 'Check production'      628 398 140

$btnPull.BackColor  = [Drawing.Color]::FromArgb(235, 235, 235)
$btnStage.BackColor = [Drawing.Color]::FromArgb(222, 240, 255)
$btnProd.BackColor  = [Drawing.Color]::FromArgb(255, 232, 222)
$btnProd.Font = New-Object Drawing.Font('Segoe UI', 9, [Drawing.FontStyle]::Bold)

# --- log -------------------------------------------------------------------
$gbLog = New-Object Windows.Forms.GroupBox
$gbLog.Text = ' Log '
$gbLog.Location = New-Object Drawing.Point(14, 450)
$gbLog.Size = New-Object Drawing.Size(980, 310)
$F.Controls.Add($gbLog)

$rtb = New-Object Windows.Forms.RichTextBox
$rtb.Location = New-Object Drawing.Point(12, 22)
$rtb.Size = New-Object Drawing.Size(956, 276)
$rtb.ReadOnly = $true; $rtb.BackColor = [Drawing.Color]::FromArgb(24, 24, 28)
$rtb.Font = New-Object Drawing.Font('Consolas', 9)
$gbLog.Controls.Add($rtb)

$status = New-Object Windows.Forms.Label
$status.Location = New-Object Drawing.Point(14, 772)
$status.Size = New-Object Drawing.Size(980, 20)
$F.Controls.Add($status)

function Say($text, $colour) {
  if (-not $colour) { $colour = [Drawing.Color]::Gainsboro }
  $rtb.SelectionStart  = $rtb.TextLength
  $rtb.SelectionColor  = $colour
  $rtb.AppendText("$text`r`n")
  $rtb.ScrollToCaret()
  [Windows.Forms.Application]::DoEvents()
}
function SayStamp($text, $colour) { Say ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $text) $colour }

# -------------------------------------------------------------- refresh ----
function Refresh-Ui {
  $lv.Items.Clear()
  $changes = Get-Changeset
  $fp = Get-Fingerprint

  foreach ($c in $changes) {
    $it = New-Object Windows.Forms.ListViewItem($c.File)
    [void]$it.SubItems.Add($c.Kind)
    [void]$it.SubItems.Add(("{0:N0}" -f $c.Before))
    [void]$it.SubItems.Add(("{0:N0}" -f $c.After))
    [void]$it.SubItems.Add($c.Hash)
    if ($c.Kind -eq 'same as baseline') { $it.ForeColor = [Drawing.Color]::Gray }
    elseif ($c.Kind -eq 'NEW FILE')     { $it.ForeColor = [Drawing.Color]::DarkGreen }
    else                                { $it.ForeColor = [Drawing.Color]::FromArgb(176, 92, 0) }
    [void]$lv.Items.Add($it)
  }

  $lblHead.Text = "overlay\  ->  $($changes.Count) file(s) to deploy      (everything else comes from the frozen baseline and cannot change)"
  $lblFp.Text   = "change id: $fp      folder: $overlay"

  $ls = Get-LastDeploy 'staging'
  $lp = Get-LastDeploy 'production'
  if ($ls) { $lblStg.Text = "STAGING      last deployed $($ls.ts)   change id $($ls.fingerprint)`r`n             $STAGING_URL" }
  else     { $lblStg.Text = "STAGING      nothing deployed from here yet`r`n             $STAGING_URL" }
  if ($lp) { $lblPrd.Text = "PRODUCTION   last deployed $($lp.ts)   change id $($lp.fingerprint)`r`n             $PRODUCTION_URL   (LIVE USERS)" }
  else     { $lblPrd.Text = "PRODUCTION   nothing deployed from here yet`r`n             $PRODUCTION_URL   (LIVE USERS)" }

  $gateOpen = Test-StagingGate $fp
  $btnProd.Enabled = $gateOpen
  if ($changes.Count -eq 0) {
    $status.Text = 'Nothing in overlay\ - put a changed file there to deploy it.'
    $status.ForeColor = [Drawing.Color]::DimGray
    $btnStage.Enabled = $false
  } elseif ($gateOpen) {
    $status.Text = "This exact change passed on staging. Production is unlocked."
    $status.ForeColor = [Drawing.Color]::DarkGreen
    $btnStage.Enabled = $true
  } else {
    $status.Text = "Production is LOCKED until this exact change is deployed to staging and verified."
    $status.ForeColor = [Drawing.Color]::FromArgb(176, 92, 0)
    $btnStage.Enabled = $true
  }
}

# ---------------------------------------------------------------- runner ---
# Runs sv.ps1 as a child process and streams its output into the log pane, so
# the window stays responsive and you can watch the deploy happen.
function Run-Sv($svCommand, $env) {
  if (-not (Test-Path $svps1)) {
    SayStamp "Cannot find sv.ps1 at: $svps1" ([Drawing.Color]::Tomato)
    SayStamp "Press 'Get my latest changes', or check the file is really there." ([Drawing.Color]::Tomato)
    return 1
  }
  $argv = @('-NoProfile','-ExecutionPolicy','Bypass','-File', "`"$svps1`"", $svCommand, $env)
  if ($svCommand -eq 'deploy') { $argv += '-Yes' }   # the window already confirmed
  # 'Live matches local' is sv.ps1's final word on a successful verify, and
  # deploy ends by verifying, so it covers both.
  Run-Proc 'powershell.exe' $argv $here "sv.ps1 $svCommand $env" 'Live matches local'
}

function Run-Proc($exe, $argv, $workDir, $label, $successPattern) {
  $outF = [IO.Path]::GetTempFileName()
  $errF = [IO.Path]::GetTempFileName()
  $script:ProcOut = New-Object Text.StringBuilder

  SayStamp "> $label" ([Drawing.Color]::DeepSkyBlue)

  foreach ($b in @($btnPull,$btnRefresh,$btnStage,$btnVerStage,$btnProd,$btnVerProd)) { $b.Enabled = $false }
  $F.Cursor = [Windows.Forms.Cursors]::WaitCursor

  $p = Start-Process -FilePath $exe -ArgumentList $argv -WorkingDirectory $workDir `
                     -NoNewWindow -PassThru -RedirectStandardOutput $outF -RedirectStandardError $errF
  # Touching .Handle forces .NET to cache the process handle. Without it,
  # Start-Process -PassThru returns an object whose ExitCode reads back empty
  # once the process has gone, even after WaitForExit - which is exactly what
  # happened here on 2026-12-03, pushing every run onto the text fallback.
  try { $null = $p.Handle } catch { }
  $posO = 0; $posE = 0
  while (-not $p.HasExited) {
    Start-Sleep -Milliseconds 250
    $posO = Drain $outF $posO ([Drawing.Color]::Gainsboro)
    $posE = Drain $errF $posE ([Drawing.Color]::Khaki)
    [Windows.Forms.Application]::DoEvents()
  }
  $p.WaitForExit()                 # without this ExitCode can come back null
  Start-Sleep -Milliseconds 400
  $posO = Drain $outF $posO ([Drawing.Color]::Gainsboro)
  $posE = Drain $errF $posE ([Drawing.Color]::Khaki)
  Remove-Item $outF, $errF -Force -ErrorAction SilentlyContinue

  $F.Cursor = [Windows.Forms.Cursors]::Default

  $code = $null
  try { $code = $p.ExitCode } catch { }
  if ($null -eq $code) {
    # Start-Process -PassThru does not reliably surface ExitCode on Windows
    # PowerShell 5.1 - seen returning empty for a run that plainly succeeded.
    # The production gate depends on this verdict, so rather than guessing a
    # default, read sv.ps1's own words out of the captured output. sv.ps1
    # prints 'FAILED:' on every failure path and nothing else does.
    # FAIL CLOSED. Judge success only on POSITIVE evidence that the command
    # finished its job. Looking for the absence of an error message is not
    # good enough: on 2026-12-03 powershell.exe failed to start sv.ps1 at all,
    # printed its own banner, and that output matched no failure pattern - so
    # the run was recorded as OK. A staging deploy judged that way would
    # unlock production off a deploy that never happened.
    $txt = $script:ProcOut.ToString()
    if ($successPattern -and $txt -match $successPattern) { $code = 0 } else { $code = 1 }
    SayStamp "(Windows reported no exit code; judged '$(if($code -eq 0){'ok'}else{'FAILED'})' - looked for: $successPattern)" ([Drawing.Color]::Gray)
  }
  if ($code -eq 0) { SayStamp "OK  ($label)" ([Drawing.Color]::LightGreen) }
  else             { SayStamp "FAILED - exit code $code  ($label)" ([Drawing.Color]::Tomato) }
  foreach ($b in @($btnPull,$btnRefresh,$btnStage,$btnVerStage,$btnVerProd)) { $b.Enabled = $true }
  $code
}

function Drain($file, $pos, $colour) {
  if (-not (Test-Path $file)) { return $pos }
  $fs = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
  try {
    if ($fs.Length -le $pos) { return $pos }
    [void]$fs.Seek($pos, 'Begin')
    $buf = New-Object byte[] ($fs.Length - $pos)
    $n = $fs.Read($buf, 0, $buf.Length)
    $text = [Text.Encoding]::UTF8.GetString($buf, 0, $n)
    if ($script:ProcOut) { [void]$script:ProcOut.Append($text) }
    foreach ($line in ($text -split "`r?`n")) {
      if ($line.Trim()) { Say ("    " + $line) $colour }
    }
    return $pos + $n
  } finally { $fs.Close() }
}

function Do-Deploy($env) {
  $fp = Get-Fingerprint
  $changes = Get-Changeset
  if ($changes.Count -eq 0) { return }

  $list = ($changes | ForEach-Object { "  - $($_.File)   $($_.Before) -> $($_.After) bytes" }) -join "`r`n"
  $warn = if ($env -eq 'production') {
    "`r`n`r`nThis is PRODUCTION. stockvizor.com, real users, right now."
  } else { "`r`n`r`nThis is staging only. No custom domain, no cron." }

  $answer = [Windows.Forms.MessageBox]::Show(
    "Deploy to $($env.ToUpper())?`r`n`r`n$list`r`n`r`nchange id: $fp$warn",
    "Confirm deploy to $env", 'YesNo',
    $(if ($env -eq 'production') { 'Warning' } else { 'Question' }))
  if ($answer -ne 'Yes') { SayStamp "cancelled - nothing deployed to $env" ([Drawing.Color]::Khaki); return }

  $code = Run-Sv 'deploy' $env
  Write-Log ([ordered]@{
    ts          = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    action      = 'deploy'
    env         = $env
    result      = $(if ($code -eq 0) { 'ok' } else { 'failed' })
    exitCode    = $code
    fingerprint = $fp
    files       = @($changes | ForEach-Object { [ordered]@{ file=$_.File; bytes=$_.After; sha=$_.Hash } })
  })

  if ($code -eq 0 -and $env -eq 'staging') {
    SayStamp "Staging verified. Production is now unlocked for change id $fp." ([Drawing.Color]::LightGreen)
  }
  Refresh-Ui
}

# ----------------------------------------------------------------- wiring --
$btnPull.Add_Click({
  # Fetches whatever Claude pushed. The overlay list refreshes afterwards, so
  # new or changed files appear without touching a terminal.
  $before = Get-Fingerprint
  $code = Run-Proc 'git.exe' @('pull','--ff-only') $repo 'git pull' 'Already up to date|Fast-forward|Updating '
  if ($code -ne 0) {
    SayStamp 'Could not pull. If it mentions local changes, say so and they can be sorted out.' ([Drawing.Color]::Khaki)
  }
  Refresh-Ui
  $after = Get-Fingerprint
  if ($after -ne $before) { SayStamp "New change to deploy. change id $before -> $after" ([Drawing.Color]::LightGreen) }
  elseif ($code -eq 0)    { SayStamp 'Already up to date - nothing new to deploy.' ([Drawing.Color]::DimGray) }
})
$btnRefresh.Add_Click({ Refresh-Ui; SayStamp 'refreshed' ([Drawing.Color]::DimGray) })
$btnStage.Add_Click({ Do-Deploy 'staging' })
$btnProd.Add_Click({ Do-Deploy 'production' })
$btnVerStage.Add_Click({
  $c = Run-Sv 'verify' 'staging'
  Write-Log ([ordered]@{ ts=(Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); action='verify'; env='staging'
                         result=$(if($c -eq 0){'ok'}else{'failed'}); exitCode=$c; fingerprint=(Get-Fingerprint) })
})
$btnVerProd.Add_Click({
  $c = Run-Sv 'verify' 'production'
  Write-Log ([ordered]@{ ts=(Get-Date).ToString('yyyy-MM-dd HH:mm:ss'); action='verify'; env='production'
                         result=$(if($c -eq 0){'ok'}else{'failed'}); exitCode=$c; fingerprint=(Get-Fingerprint) })
})
$btnOpenLog.Add_Click({
  if (Test-Path $logFile) { Start-Process notepad.exe $logFile }
  else { [Windows.Forms.MessageBox]::Show('No deploys recorded yet.', 'Log') | Out-Null }
})

$F.Add_Shown({
  Say "SV Deploy" ([Drawing.Color]::White)
  Say "Staging first, then production. Production stays locked until the same" ([Drawing.Color]::DimGray)
  Say "set of files has been deployed to staging and verified against the live site." ([Drawing.Color]::DimGray)
  Say "" 
  Refresh-Ui
  $h = Read-Log | Select-Object -Last 5
  if ($h) {
    Say "recent history:" ([Drawing.Color]::DimGray)
    foreach ($e in $h) { Say ("    {0}  {1,-7} {2,-10} {3}" -f $e.ts, $e.action, $e.env, $e.result) ([Drawing.Color]::DimGray) }
  }
})

[void]$F.ShowDialog()
