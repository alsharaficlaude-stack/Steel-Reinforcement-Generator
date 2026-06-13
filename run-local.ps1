# run-local.ps1 — start PrecastOS locally on Windows
# Usage: right-click > Run with PowerShell, or:  powershell -ExecutionPolicy Bypass -File .\run-local.ps1
# Opens two windows (API server + frontend) and your browser.

$ErrorActionPreference = "Stop"
$repo = $PSScriptRoot

# Make sure node/pnpm are on PATH for this session
$env:Path = "C:\Program Files\nodejs;$env:APPDATA\npm;C:\Program Files\Git\bin;" + $env:Path

# Shared config
$DatabaseUrl = "postgresql://postgres:postgres@localhost:5432/precast"

Write-Host "Building API server..." -ForegroundColor Cyan
Push-Location $repo
pnpm --filter @workspace/api-server run build
Pop-Location

Write-Host "Starting API server on http://localhost:8080 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit","-Command",
  "`$env:Path='C:\Program Files\nodejs;'+`$env:Path; " +
  "`$env:PORT='8080'; `$env:NODE_ENV='development'; `$env:DATABASE_URL='$DatabaseUrl'; " +
  "Set-Location '$repo\artifacts\api-server'; node --enable-source-maps ./dist/index.mjs"
)

Start-Sleep -Seconds 2

Write-Host "Starting frontend on http://localhost:25511 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList @(
  "-NoExit","-Command",
  "`$env:Path='C:\Program Files\nodejs;'+`$env:APPDATA+'\npm;'+`$env:Path; " +
  "`$env:PORT='25511'; `$env:BASE_PATH='/'; `$env:NODE_ENV='development'; `$env:API_PROXY_TARGET='http://localhost:8080'; " +
  "Set-Location '$repo\artifacts\precast-platform'; node .\node_modules\vite\bin\vite.js --config vite.config.ts --host 0.0.0.0"
)

Start-Sleep -Seconds 6
Start-Process "http://localhost:25511/"
Write-Host "PrecastOS is starting. Browser opening at http://localhost:25511/" -ForegroundColor Green
