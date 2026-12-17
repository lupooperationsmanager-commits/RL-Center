$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
npm run build
if ($LASTEXITCODE) {exit $LASTEXITCODE}
node scripts/windows/portable.cjs
if ($LASTEXITCODE) {exit $LASTEXITCODE}
$nsis = Join-Path $env:ProgramFiles 'NSIS\makensis.exe'
if (!(Test-Path $nsis)) { $nsis = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'NSIS\makensis.exe' }
if (!(Test-Path $nsis)) { Write-Host 'Portable build is ready. Install NSIS 3 to produce the setup EXE.'; exit 0 }
& $nsis 'installer\rl-center.nsi'
exit $LASTEXITCODE
