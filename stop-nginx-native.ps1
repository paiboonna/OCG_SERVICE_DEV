$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nginxExe = Join-Path $repoRoot "tools/nginx-1.30.2/nginx.exe"
$nginxPrefix = Join-Path $repoRoot "tools/nginx-1.30.2"
$nginxConfig = Join-Path $repoRoot "nginx/nginx.windows.conf"

if (Test-Path $nginxExe) {
    Push-Location $nginxPrefix
    try {
        & $nginxExe -p "$nginxPrefix/" -c $nginxConfig -s quit
    } finally {
        Pop-Location
    }
}
