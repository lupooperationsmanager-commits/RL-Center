$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $root
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
npm run dist:win -w @rl-center/desktop
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host 'RL-center-beta-setup.exe is in apps\desktop\release.'
Write-Host 'Place rlcenter_career.dll in apps\desktop\resources\beta before this command if Setup should include the plugin.'
Write-Host 'installer\rl-center.nsi is not the beta installer.'
