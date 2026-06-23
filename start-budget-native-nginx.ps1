$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$logs = Join-Path $repoRoot "logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

function Test-PortListening($port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Start-BudgetProcess($name, $port, $workdir, $file, [string[]]$procArgs) {
    if (Test-PortListening $port) {
        Write-Host "$name is already listening on port $port."
        return
    }

    Start-Process `
        -FilePath $file `
        -ArgumentList $procArgs `
        -WorkingDirectory $workdir `
        -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logs "$name.out.log") `
        -RedirectStandardError (Join-Path $logs "$name.err.log")

    Write-Host "Started $name on port $port."
}

Push-Location (Join-Path $repoRoot "budget-ui")
try {
    npm run build
} finally {
    Pop-Location
}

Push-Location (Join-Path $repoRoot "budget-afdc\budget-afdc-ui")
try {
    npm run build
} finally {
    Pop-Location
}

Start-BudgetProcess "budget-api" 3000 (Join-Path $repoRoot "budget-api") "node" @("server.js")
Start-BudgetProcess "budget-ai" 3010 (Join-Path $repoRoot "budget-ai") "npm.cmd" @("start")
Start-BudgetProcess "budget-afdc-api" 3011 (Join-Path $repoRoot "budget-afdc\budget-afdc-api") "node" @("server.js")

Start-Sleep -Seconds 4
& (Join-Path $repoRoot "start-nginx-native.ps1")

Write-Host ""
Write-Host "Ready:"
Write-Host "  Local: http://localhost/"
Write-Host "  AFDC:  http://localhost/budget-afdc/"
Write-Host "  Health: http://localhost/health"
