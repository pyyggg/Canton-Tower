$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

New-Item -ItemType Directory -Force -Path dist | Out-Null

& "$root\tools\esbuild.exe" js\main.js --bundle --format=iife --target=es2019 --outfile=dist\canton.bundle.js --tsconfig=tsconfig.json --legal-comments=none
if ($LASTEXITCODE -ne 0) { throw "esbuild failed" }

Write-Host ""
Write-Host "Built dist\canton.bundle.js" -ForegroundColor Green
Write-Host "index.html loads this bundle, so double-clicking it works from file://."
