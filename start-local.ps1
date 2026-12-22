# Запуск «Лондонского тумана» на этом компьютере, без туннеля.
# Подходит для игры против бота, вдвоём за одним экраном и для друзей в той же Wi-Fi-сети.
param([int]$Port = 3200, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$url = "http://localhost:$Port/"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Не найден Node.js. Установите его с https://nodejs.org (версия 18 или новее) и запустите снова.' -ForegroundColor Red
  exit 1
}

# Игра уже запущена (например, из соседнего окна)? Тогда просто открываем её.
try {
  $ping = Invoke-RestMethod -Uri "${url}api/ping" -TimeoutSec 2
  if ($ping.app -eq 'london-fog') {
    Write-Host "Игра уже запущена: $url — открываю в браузере."
    if (-not $NoBrowser) { Start-Process $url }
    exit 0
  }
} catch { }

# Порт занят чем-то другим?
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $name = (Get-Process -Id $busy.OwningProcess -ErrorAction SilentlyContinue).ProcessName
  Write-Host "Порт $Port занят другой программой ($name). Закройте её или запустите: start-local.cmd -Port 3300" -ForegroundColor Red
  exit 1
}

Write-Host ''
Write-Host '  ================================================================' -ForegroundColor DarkYellow
Write-Host '   Лондонский туман — игра на этом компьютере' -ForegroundColor Yellow
Write-Host "   $url" -ForegroundColor Green
Write-Host '  ================================================================' -ForegroundColor DarkYellow
Write-Host '   Друзья в той же Wi-Fi-сети могут открыть адрес из строк ниже.'
Write-Host '   Остановить игру: Ctrl+C или закройте это окно.'
Write-Host ''

# Браузер открываем, как только сервер ответит.
if (-not $NoBrowser) { Start-Job -ArgumentList $url -ScriptBlock {
  param($u)
  for ($i = 0; $i -lt 40; $i++) {
    try { Invoke-WebRequest -Uri "${u}api/ping" -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process $u; return } catch { Start-Sleep -Milliseconds 250 }
  }
} | Out-Null }

$env:PORT = "$Port"
& node server.js
