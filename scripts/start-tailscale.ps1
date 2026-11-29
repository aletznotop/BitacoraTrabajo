param(
    [int]$Port = 3010,
    [switch]$DirectIp
)

$ErrorActionPreference = "Stop"

# Ensure Node.js is in PATH
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $env:PATH = "C:\Program Files\nodejs;$env:PATH"
}

$tsIp = (tailscale ip -4 2>$null | Select-Object -First 1).Trim()
if (-not $tsIp) {
    Write-Error "No se detectó una IP activa de Tailscale. Asegúrate de haber iniciado sesión en Tailscale."
    exit 1
}

Write-Host "IP privada Tailscale detectada: $tsIp" -ForegroundColor Cyan

if ($DirectIp) {
    Write-Host "Iniciando Bitácora ligada únicamente a la interfaz Tailscale: http://${tsIp}:${Port}" -ForegroundColor Green
    & "C:\Program Files\nodejs\node.exe" "node_modules\next\dist\bin\next" start -H $tsIp -p $Port
} else {
    Write-Host "Configurando Tailscale Serve privado (solo tu Tailnet) -> http://127.0.0.1:${Port}" -ForegroundColor Cyan
    tailscale serve --bg "http://127.0.0.1:${Port}"
    Write-Host ""
    tailscale serve status
    Write-Host ""
    Write-Host "Iniciando Bitácora en modo producción (solo localhost, expuesta únicamente vía Tailscale Serve)..." -ForegroundColor Green
    & "C:\Program Files\nodejs\node.exe" "node_modules\next\dist\bin\next" start -H 127.0.0.1 -p $Port
}
