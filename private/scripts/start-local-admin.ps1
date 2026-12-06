param([switch]$Background, [switch]$Supervise)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$adminRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
Set-Location -LiteralPath $adminRoot
$adminUrl = 'http://127.0.0.1:18743/'
$logPath = Join-Path $adminRoot 'artifacts\local-admin'
$nodePath = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$serverPath = Join-Path $PSScriptRoot 'local-admin-server.mjs'
New-Item -ItemType Directory -Path $logPath -Force | Out-Null
if ($Supervise) { & $nodePath $serverPath; exit $LASTEXITCODE }
$handler = [Net.Http.HttpClientHandler]::new()
$handler.UseProxy = $false
$client = [Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromSeconds(2)
function Test-AdminReady {
    try {
        $health = $client.GetStringAsync($adminUrl + '__batting_shop_health').GetAwaiter().GetResult() | ConvertFrom-Json
        $html = $client.GetStringAsync($adminUrl).GetAwaiter().GetResult()
        return $health.service -eq 'batting-shop-admin-v1' -and $html.Contains('id="adminEmail"')
    } catch { return $false }
}
$mutex = [Threading.Mutex]::new($false, 'Local\BattingShopAdmin18743')
$locked = $false
try {
    try { $locked = $mutex.WaitOne([TimeSpan]::FromSeconds(90)) }
    catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Otro inicio del admin sigue en curso.' }
    if (-not (Test-AdminReady)) {
        $env:PANEL_URL = $adminUrl.TrimEnd('/')
        & $nodePath --env-file=.env.local build-panel.mjs
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar el panel local.' }
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
        $task = Get-ScheduledTask -TaskName 'Batting Shop Admin 18743' -ErrorAction SilentlyContinue
        if ($task) {
            # Recover a stale task before starting it independently of this console.
            if ($task.State -eq 'Running') { Stop-ScheduledTask -TaskName $task.TaskName }
            Start-ScheduledTask -TaskName $task.TaskName
        } else {
            Start-Process -FilePath $nodePath -ArgumentList ('"' + $serverPath + '"') -WorkingDirectory $adminRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logPath "$stamp.out.log") -RedirectStandardError (Join-Path $logPath "$stamp.err.log") | Out-Null
        }
        $deadline = [DateTime]::UtcNow.AddSeconds(20)
        while (-not (Test-AdminReady)) {
            if ([DateTime]::UtcNow -gt $deadline) { throw "El admin no respondio en $adminUrl. Revisa $logPath; reserva el puerto 18743 para Batting Shop." }
            Start-Sleep -Milliseconds 250
        }
    }
} catch {
    Add-Content -LiteralPath (Join-Path $logPath 'startup.err.log') -Value "$(Get-Date -Format o) $_"
    throw
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose(); $client.Dispose(); $handler.Dispose()
}
Write-Output "Admin disponible en $adminUrl"
if (-not $Background) { Start-Process $adminUrl }
