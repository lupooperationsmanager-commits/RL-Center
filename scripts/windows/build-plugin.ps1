$ErrorActionPreference = 'Stop'
$sdk = $env:BAKKESMOD_SDK_DIR
if (-not $sdk) {
  Write-Error 'Set BAKKESMOD_SDK_DIR to a BakkesModSDK checkout. The SDK is not in this repository, so the DLL was not built.'
}
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$project = Join-Path $root 'native\rlcenter_career'
cmake -S $project -B (Join-Path $project 'build') "-DBAKKESMOD_SDK_DIR=$sdk"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
cmake --build (Join-Path $project 'build') --config Release
exit $LASTEXITCODE
