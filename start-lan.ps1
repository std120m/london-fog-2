# Запуск «Лондонского тумана» для игры в домашней сети (компьютер + iPad/телефоны в том же Wi-Fi), без туннеля.
#   start-lan.cmd              -> порт 3200
#   start-lan.cmd -Port 3300
#   start-lan.cmd -Check       -> только проверить сеть и брандмауэр, ничего не запускать и не менять
param([int]$Port = 3200, [switch]$Check, [switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'Лондонский туман — игра в домашней сети'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Не найден Node.js. Установите его с https://nodejs.org (версия 18 или новее) и запустите снова.' -ForegroundColor Red
  exit 1
}

# ---- адрес компьютера в домашней сети: настоящий адаптер с выходом в сеть, без WSL/Hyper-V/VPN ----
$virtual = 'vEthernet|WSL|Hyper-V|VirtualBox|VMware|TAP|TUN|Wintun|WireGuard|sing-?box|Clash|ZeroTier|Tailscale|Hamachi|Loopback|Docker'
$cands = Get-NetIPConfiguration -ErrorAction SilentlyContinue | Where-Object {
  $_.IPv4Address -and $_.NetAdapter -and $_.NetAdapter.Status -eq 'Up' -and
  $_.InterfaceAlias -notmatch $virtual -and $_.InterfaceDescription -notmatch $virtual
} | ForEach-Object {
  foreach ($a in $_.IPv4Address) {
    if ($a.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)') {
      [pscustomobject]@{ Alias = $_.InterfaceAlias; IP = $a.IPAddress; Gw = [bool]$_.IPv4DefaultGateway; Home = $a.IPAddress -like '192.168.*' }
    }
  }
} | Sort-Object -Property @{ Expression = 'Gw'; Descending = $true }, @{ Expression = 'Home'; Descending = $true }
$lan = $cands | Select-Object -First 1
if (-not $lan) {
  Write-Host 'Не нашёл подключения к домашней сети (Wi-Fi или кабель). Подключитесь к роутеру и запустите снова.' -ForegroundColor Red
  exit 1
}
$url = "http://$($lan.IP):$Port/"

# ---- брандмауэр: в «общественной» сети Windows не пускает к игре другие устройства ----
$category = (Get-NetConnectionProfile -InterfaceAlias $lan.Alias -ErrorAction SilentlyContinue).NetworkCategory
$ruleName = "Лондонский туман (порт $Port)"
$hasRule = [bool](Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Where-Object Enabled -eq 'True')
$fix = @()
if ("$category" -eq 'Public') { $fix += "Set-NetConnectionProfile -InterfaceAlias '$($lan.Alias)' -NetworkCategory Private" }
if (-not $hasRule) { $fix += "New-NetFirewallRule -DisplayName '$ruleName' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private -RemoteAddress LocalSubnet | Out-Null" }

Write-Host ''
Write-Host "  Сеть: $($lan.Alias), адрес $($lan.IP), тип сети: $category"
if ("$category" -eq 'Public') {
  Write-Host '  Windows считает эту сеть общественной (как Wi-Fi в кафе) и не пускает другие устройства к игре.' -ForegroundColor Yellow
  Write-Host '  Если это ваша домашняя сеть, её можно сделать частной: так iPad сможет подключиться.' -ForegroundColor Yellow
}
if (-not $hasRule) { Write-Host "  Нет разрешения брандмауэра для порта $Port (только для устройств вашей домашней сети)." -ForegroundColor Yellow }

if ($Check) {
  if ($fix.Count) { Write-Host "`n  Нужно исправить (это сделает запуск без -Check, с вашего согласия):"; $fix | ForEach-Object { Write-Host "    $_" } }
  else { Write-Host "`n  Всё готово: устройства сети смогут открыть $url" -ForegroundColor Green }
  exit 0
}

if ($fix.Count) {
  Write-Host ''
  $ans = Read-Host '  Исправить сейчас? Windows попросит подтвердить права администратора [Д/н]'
  if ($ans -match '^(|д|да|y|yes)$') {
    $cmd = ($fix -join '; ')
    try {
      $p = Start-Process powershell -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd
      if ($p.ExitCode -eq 0) { Write-Host '  Готово: сеть настроена для игры.' -ForegroundColor Green }
      else { Write-Host '  Не получилось изменить настройки. iPad может не подключиться.' -ForegroundColor Red }
    } catch { Write-Host '  Вы отменили запрос прав. iPad может не подключиться; на этом компьютере игра работает.' -ForegroundColor Yellow }
  } else { Write-Host '  Хорошо, ничего не меняю. iPad может не подключиться; на этом компьютере игра работает.' -ForegroundColor Yellow }
}

# ---- игра уже запущена? ----
try {
  $ping = Invoke-RestMethod -Uri "http://localhost:$Port/api/ping" -TimeoutSec 2
  if ($ping.app -eq 'london-fog') {
    Write-Host "`n  Игра уже запущена. Адрес для iPad и других устройств: $url" -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $url }
    exit 0
  }
} catch { }
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $name = (Get-Process -Id $busy.OwningProcess -ErrorAction SilentlyContinue).ProcessName
  Write-Host "Порт $Port занят другой программой ($name). Закройте её или запустите: start-lan.cmd -Port 3300" -ForegroundColor Red
  exit 1
}

Write-Host ''
Write-Host '  ================================================================' -ForegroundColor DarkYellow
Write-Host '   Лондонский туман — игра в домашней сети' -ForegroundColor Yellow
Write-Host "   $url" -ForegroundColor Green
Write-Host '  ================================================================' -ForegroundColor DarkYellow
Write-Host '   На iPad или телефоне (в том же Wi-Fi) откройте в Safari адрес выше.'
Write-Host '   Онлайн-партия: «Онлайн с другом» → «Создать комнату» → «Скопировать приглашение».'
Write-Host '   Остановить игру: Ctrl+C или закройте это окно.'
Write-Host ''
try { Set-Clipboard -Value $url; Write-Host '   Адрес скопирован в буфер обмена.' } catch { }

if (-not $NoBrowser) { Start-Job -ArgumentList $url -ScriptBlock {
  param($u)
  for ($i = 0; $i -lt 40; $i++) {
    try { Invoke-WebRequest -Uri "${u}api/ping" -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process $u; return } catch { Start-Sleep -Milliseconds 250 }
  }
} | Out-Null }

$env:PORT = "$Port"
$env:LAN_URL = $url
& node server.js
