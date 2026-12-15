$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker is required. Install Docker Desktop, then rerun scripts/install.ps1." }
docker compose version | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Docker Compose v2 is required. Update Docker Desktop." }
docker info | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Docker Engine is not running. Start Docker Desktop and rerun." }
function New-RandomSecret {
    $bytes = New-Object byte[] 48
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd("=").Replace("+", "-").Replace("/", "_")
}
function Set-EnvValue([string]$Name, [string]$Value) {
    $lines = @(Get-Content ".env" -ErrorAction SilentlyContinue)
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match ("^" + [regex]::Escape($Name) + "=")) { $lines[$i] = "$Name=$Value"; $found = $true }
    }
    if (-not $found) { $lines += "$Name=$Value" }
    Set-Content -Path ".env" -Value $lines -Encoding ascii
}
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env"; Write-Host "Created .env from .env.example" }
$envText = Get-Content ".env" -Raw
if ($envText -match "(?m)^POSTGRES_PASSWORD=change-this-local-password$" -or $envText -notmatch "(?m)^POSTGRES_PASSWORD=.+$") {
    Set-EnvValue "POSTGRES_PASSWORD" ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N"))
}
$envText = Get-Content ".env" -Raw
if ($envText -match "(?m)^JWT_SECRET_KEY=replace-with-a-long-random-secret$" -or $envText -notmatch "(?m)^JWT_SECRET_KEY=.+$") { Set-EnvValue "JWT_SECRET_KEY" (New-RandomSecret) }
Set-EnvValue "APP_ENV" "development"
Set-EnvValue "REQUIRE_EMAIL_VERIFICATION" "false"
Set-EnvValue "FRONTEND_URL" "http://localhost:3000"
Set-EnvValue "FRONTEND_PUBLIC_URL" "http://localhost:3000"
Set-EnvValue "CORS_ORIGINS" "http://localhost:3000"
Set-EnvValue "APP_URL" "http://localhost:8000"
Set-EnvValue "NEXT_PUBLIC_API_URL" "http://localhost:8000"
Write-Host "Building and starting ShopGenius AI. The first build can take several minutes..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed. Inspect: docker compose logs --tail=150" }
Write-Host "Waiting for the API and web app..."
$apiReady = $false; $webReady = $false
for ($attempt = 0; $attempt -lt 90; $attempt++) {
    try { Invoke-WebRequest "http://localhost:8000/health/ready" -UseBasicParsing -TimeoutSec 3 | Out-Null; $apiReady = $true } catch {}
    try { Invoke-WebRequest "http://localhost:3000/" -UseBasicParsing -TimeoutSec 3 | Out-Null; $webReady = $true } catch {}
    if ($apiReady -and $webReady) { break }
    Start-Sleep -Seconds 4
}
if (-not ($apiReady -and $webReady)) { docker compose ps; throw "Startup timed out. Inspect: docker compose logs --tail=150" }
Write-Host ""
Write-Host "ShopGenius AI is running."
Write-Host "Dashboard: http://localhost:3000"
Write-Host "API docs:  http://localhost:8000/docs"
Write-Host "Health:    http://localhost:8000/health/ready"
Write-Host "Create your first account from the dashboard. Data is stored in Docker volumes."
Write-Host "Stop: docker compose down | Logs: docker compose logs -f"
