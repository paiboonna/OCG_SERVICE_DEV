$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nginxExe = Join-Path $repoRoot "tools/nginx-1.30.2/nginx.exe"
$nginxPrefix = Join-Path $repoRoot "tools/nginx-1.30.2"
$nginxConfig = Join-Path $repoRoot "nginx/nginx.windows.dev.conf"

if (-not (Test-Path $nginxExe)) {
    throw "nginx.exe not found at $nginxExe"
}

Push-Location $nginxPrefix
try {
    & $nginxExe -p "$nginxPrefix/" -c $nginxConfig -t
    if ($LASTEXITCODE -ne 0) {
        throw "nginx dev configuration test failed"
    }

    $running = Get-Process nginx -ErrorAction SilentlyContinue
    if ($running) {
        & $nginxExe -p "$nginxPrefix/" -s quit
        Start-Sleep -Seconds 1
    }

    Start-Process -FilePath $nginxExe -ArgumentList @("-p", "$nginxPrefix/", "-c", $nginxConfig) -WindowStyle Hidden
} finally {
    Pop-Location
}

Write-Host "nginx dev mode is serving budget-ui through Vite on http://localhost/."
Write-Host "nginx dev mode is serving budget-afdc through Vite on http://localhost/budget-afdc/."
Write-Host "Run .\run-budget-services.cmd for budget-ui and .\run-budget-afdc-services.cmd for AFDC services."
