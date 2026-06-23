param(
    [switch]$SkipPortCheck
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$services = @(
    @{
        Name = "budget-api"
        Path = "budget-api"
        Port = 3000
        Command = "node server.js"
        Url = "http://localhost:3000"
    },
    @{
        Name = "budget-ai"
        Path = "budget-ai"
        Port = 3010
        Command = "npm run dev"
        Url = "http://localhost:3010"
    },
    @{
        Name = "budget-ui"
        Path = "budget-ui"
        Port = 5173
        Command = "npm run dev"
        Url = "http://localhost:5173"
    }
)

function Test-PortInUse {
    param([int]$Port)

    try {
        return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
    }
    catch {
        return $false
    }
}

Write-Host "Starting local budget services..." -ForegroundColor Cyan
Write-Host "Root: $root"
Write-Host ""

foreach ($service in $services) {
    $servicePath = Join-Path $root $service.Path

    if (-not (Test-Path -LiteralPath $servicePath)) {
        Write-Warning "Skip $($service.Name): folder not found at $servicePath"
        continue
    }

    if (-not $SkipPortCheck -and (Test-PortInUse -Port $service.Port)) {
        Write-Warning "Port $($service.Port) is already in use. $($service.Name) may already be running."
    }

    if ($service.Command -like "npm *" -and -not (Test-Path -LiteralPath (Join-Path $servicePath "node_modules"))) {
        Write-Warning "$($service.Name) has no node_modules folder. Run npm install in $servicePath first."
    }

    $title = "OCG $($service.Name) :$($service.Port)"
    $command = @"
`$Host.UI.RawUI.WindowTitle = "$title"
Set-Location -LiteralPath "$servicePath"
Write-Host "[$($service.Name)] $($service.Command)" -ForegroundColor Cyan
Write-Host "$($service.Url)" -ForegroundColor Green
$($service.Command)
"@

    Start-Process powershell.exe -ArgumentList @(
        "-NoExit",
        "-ExecutionPolicy", "Bypass",
        "-Command", $command
    )

    Write-Host "Started $($service.Name) -> $($service.Url)"
}

Write-Host ""
Write-Host "Opened one PowerShell window per service." -ForegroundColor Green
Write-Host "Close each service window or press Ctrl+C inside it to stop."
