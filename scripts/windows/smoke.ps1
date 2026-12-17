$ErrorActionPreference = 'Stop'
$env:RL_CENTER_USER_DATA = Join-Path $env:RUNNER_TEMP ('rl-smoke-'+[guid]::NewGuid())
$env:RL_CENTER_SMOKE = '1'
$bin = (Resolve-Path 'release\RL center\RL center.exe').Path
$proc = Start-Process -FilePath $bin -PassThru
if (!$proc.WaitForExit(60000)) { Stop-Process -Id $proc.Id -Force; throw 'Timed out opening the Windows build' }
if ($proc.ExitCode -ne 0 -or !(Test-Path (Join-Path $env:RL_CENTER_USER_DATA 'ready.txt'))) {throw 'The packaged app did not load the menu.'}
Get-Content (Join-Path $env:RL_CENTER_USER_DATA 'ready.txt')
