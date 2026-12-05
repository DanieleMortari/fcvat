# setup-images.ps1
# Run this once to copy planet texture images into fcvat_refactor\images\
# Usage:  cd "h:\My Drive\Data\Claude workspace\FCVAT"
#         .\fcvat_refactor\setup-images.ps1

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $scriptDir "..\images"
$dst = Join-Path $scriptDir "images"

if (-not (Test-Path $src)) {
    Write-Error "Source images folder not found: $src"
    exit 1
}

New-Item -ItemType Directory -Force $dst | Out-Null

$count = 0
Get-ChildItem $src -Filter "*.jpg" | ForEach-Object {
    Copy-Item $_.FullName $dst -Force
    $count++
}

Write-Host "Copied $count image file(s) to $dst"
Write-Host "You can now open fcvat_refactor\index.html in a browser (or serve via a local web server)."
