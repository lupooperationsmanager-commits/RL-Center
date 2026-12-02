$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
npm run build -w @rl-center/desktop
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$makensis = Get-Command makensis -ErrorAction SilentlyContinue
if (-not $makensis) {
  Write-Host 'makensis was not found. The unsigned installer was not compiled.'
  exit 0
}
& $makensis.Source (Join-Path $root 'installer\rl-center.nsi')
exit $LASTEXITCODE
