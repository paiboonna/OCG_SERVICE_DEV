$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nginxExe = Join-Path $repoRoot "tools/nginx-1.30.2/nginx.exe"
$nginxPrefix = Join-Path $repoRoot "tools/nginx-1.30.2"
$nginxConfig = Join-Path $repoRoot "nginx/nginx.windows.conf"

if (-not (Test-Path $nginxExe)) {
    throw "nginx.exe not found at $nginxExe"
}

Push-Location $nginxPrefix
try {
    & $nginxExe -p "$nginxPrefix/" -c $nginxConfig -t
    if ($LASTEXITCODE -ne 0) {
        throw "nginx configuration test failed"
    }
    $running = Get-Process nginx -ErrorAction SilentlyContinue
    if ($running) {
        & $nginxExe -p "$nginxPrefix/" -c $nginxConfig -s reload
        if ($LASTEXITCODE -ne 0) {
            throw "nginx reload failed"
        }
    } else {
        Start-Process -FilePath $nginxExe -ArgumentList @("-p", "$nginxPrefix/", "-c", $nginxConfig) -WindowStyle Hidden
    }
} finally {
    Pop-Location
}

Write-Host "nginx is serving budget-ui on http://localhost and proxying /api to budget-api and budget-ai."
