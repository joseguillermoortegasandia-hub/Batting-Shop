$ErrorActionPreference = 'Stop'
$adminRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$launcher = Join-Path $PSScriptRoot 'start-local-admin.ps1'
if (-not (Test-Path -LiteralPath (Join-Path $adminRoot 'dist-panel/index.html'))) {
    $env:PANEL_URL = 'http://127.0.0.1:18743'
    node --env-file=.env.local (Join-Path $adminRoot 'build-panel.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar el panel local.' }
}
$nodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$serverPath = Join-Path $PSScriptRoot 'local-admin-server.mjs'
$taskName = 'Batting Shop Admin 18743'
$userName = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$windowsPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action = New-ScheduledTaskAction -Execute $windowsPowerShell -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launcher + '" -Supervise') -WorkingDirectory $adminRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userName
$recovery = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId $userName -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$previous = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($previous -and $previous.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName }
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($trigger,$recovery) -Principal $principal -Settings $settings -Description 'Admin local exclusivo de Batting Shop; recuperacion automatica y arranque con Windows.' -Force | Out-Null
# Migrate only this project's own watchdog and worker to the scheduled task.
$owned = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine.Contains($serverPath) })
foreach ($process in ($owned | Where-Object { $_.CommandLine -notmatch '--serve' })) { Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue }
foreach ($process in ($owned | Where-Object { $_.CommandLine -match '--serve' })) { Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue }
Start-ScheduledTask -TaskName $taskName
Add-Type -AssemblyName System.Net.Http
$handler = [Net.Http.HttpClientHandler]::new()
$handler.UseProxy = $false
$client = [Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromSeconds(2)
try {
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        try {
            $health = $client.GetStringAsync('http://127.0.0.1:18743/__batting_shop_health').GetAwaiter().GetResult() | ConvertFrom-Json
            if ($health.service -eq 'batting-shop-admin-v1') { break }
        } catch { }
        if ([DateTime]::UtcNow -gt $deadline) { throw 'La tarea se registro, pero el administrador no respondio. Revisa artifacts/local-admin.' }
        Start-Sleep -Milliseconds 300
    } while ($true)
} finally { $client.Dispose(); $handler.Dispose() }
$oldShortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Batting Shop Admin.lnk'
if (Test-Path -LiteralPath $oldShortcut) { Remove-Item -LiteralPath $oldShortcut }
Write-Output 'Inicio automatico y recuperacion activados: Batting Shop Admin 18743.'

