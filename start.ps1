# Runs Paisa Planner as one app at http://localhost:8000
# (also reachable from your phone on the same Wi-Fi at http://<this-PC's-IP>:8000).
$ErrorActionPreference = 'Stop'
$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    Write-Host 'Setting up the Python environment...'
    python -m venv (Join-Path $backend '.venv')
}
# Quick when nothing is missing; picks up packages added in new versions.
& $python -m pip install -q --disable-pip-version-check -r (Join-Path $backend 'requirements.txt')
if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    Write-Host 'Installing frontend packages...'
    npm --prefix $frontend install
}

Write-Host 'Building the app...'
npm --prefix $frontend run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }

Write-Host ''
Write-Host 'Paisa Planner is running at http://localhost:8000  (press Ctrl+C to stop)'
Set-Location $backend
& $python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
