param(
  [switch]$Build,
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

# Keep system awake (CPU + network) while allowing the monitor/screen to turn off
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PowerKeepAwake {
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern uint SetThreadExecutionState(uint esFlags);
}
"@ -ErrorAction SilentlyContinue
$ES_CONTINUOUS = [uint32]::Parse("80000000", [System.Globalization.NumberStyles]::HexNumber)
$ES_SYSTEM_REQUIRED = [uint32]1
[void][PowerKeepAwake]::SetThreadExecutionState($ES_CONTINUOUS -bor $ES_SYSTEM_REQUIRED)

function Find-Cloudflared {
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  $candidates = @(
    "C:\Program Files (x86)\cloudflared\cloudflared.exe",
    "C:\Program Files\cloudflared\cloudflared.exe",
    "$env:LOCALAPPDATA\Microsoft\WinGet\Links\cloudflared.exe"
  )
  foreach ($path in $candidates) {
    if (Test-Path $path) { return $path }
  }
  return $null
}

$cloudflared = Find-Cloudflared
if (-not $cloudflared) {
  Write-Host "cloudflared not found. Installing via winget..." -ForegroundColor Yellow
  winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
  $cloudflared = Find-Cloudflared
  if (-not $cloudflared) {
    Write-Error "cloudflared installation finished, please open a new terminal and run again."
    exit 1
  }
}

# Free the target port if an earlier server instance is still listening
$existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
foreach ($conn in $existing) {
  Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
}

if ($Build -or -not (Test-Path ".next\BUILD_ID")) {
  Write-Host "Building StarxLabs WebFlasher..." -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "Starting StarxLabs WebFlasher on http://localhost:$Port ..." -ForegroundColor Cyan
$serverProc = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "npx next start -p $Port" -WorkingDirectory $PSScriptRoot -NoNewWindow -PassThru

try {
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    try {
      $resp = Invoke-WebRequest -Uri "http://localhost:$Port/api/auth/me" -UseBasicParsing -TimeoutSec 2
      if ($resp.StatusCode -eq 200) {
        $ready = $true
        break
      }
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }

  if (-not $ready) {
    Write-Error "Server failed to start on port $Port."
    exit 1
  }

  Write-Host "Server is ready! Starting public HTTPS tunnel (press Ctrl+C to stop)..." -ForegroundColor Green
  & $cloudflared tunnel --url "http://localhost:$Port"
} finally {
  if ($serverProc -and -not $serverProc.HasExited) {
    Write-Host "Stopping local server..." -ForegroundColor Yellow
    Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
  }
  $leftover = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($conn in $leftover) {
    Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
  }
  [void][PowerKeepAwake]::SetThreadExecutionState($ES_CONTINUOUS)
}
