$ErrorActionPreference = 'Stop'
$adminRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$launcher = Join-Path $PSScriptRoot 'start-local-admin.ps1'
& $launcher -Background
$nodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$serverPath = Join-Path $PSScriptRoot 'local-admin-server.mjs'
$taskName = 'Batting Shop Admin 18743'
$userName = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$windowsPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action = New-ScheduledTaskAction -Execute $windowsPowerShell -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '" -Supervise') -WorkingDirectory $adminRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userName
$principal = New-ScheduledTaskPrincipal -UserId $userName -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Admin local exclusivo de Batting Shop; recuperacion automatica y arranque con Windows.' -Force | Out-Null
# Migrate only this project's own watchdog and worker to the scheduled task.
$owned = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine.Contains($serverPath) })
foreach ($process in ($owned | Where-Object { $_.CommandLine -notmatch '--serve' })) { Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue }
foreach ($process in ($owned | Where-Object { $_.CommandLine -match '--serve' })) { Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue }
Start-ScheduledTask -TaskName $taskName
$oldShortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Batting Shop Admin.lnk'
if (Test-Path -LiteralPath $oldShortcut) { Remove-Item -LiteralPath $oldShortcut }
Write-Output 'Inicio automatico y recuperacion activados: Batting Shop Admin 18743.'

