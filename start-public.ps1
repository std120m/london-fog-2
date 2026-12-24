# Запуск «Лондонского тумана» с доступом из интернета через туннель tuna.am.
# Перед первым запуском один раз выполните: tuna login
# Адрес для друзей скрипт сам покажет, скопирует в буфер обмена и откроет в браузере.
#
# Постоянный адрес: имя бесплатного поддомена tuna (https://my.tuna.am/domains) лежит
# одной строкой в tuna-subdomain.txt. Без этого файла адрес будет новым при каждом запуске.
# На бесплатном тарифе tuna держит только ОДИН туннель: Каракули и Туман — по очереди.
#   .\start-public.ps1                       -> поддомен из tuna-subdomain.txt или случайный
#   .\start-public.ps1 -Subdomain brave-otter-4821
#   .\start-public.ps1 -Port 3101

param(
  [string]$Subdomain = '',
  [int]$Port = 3200
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'Лондонский туман — сервер'

if (-not $Subdomain -and $env:LONDON_FOG_SUBDOMAIN) { $Subdomain = $env:LONDON_FOG_SUBDOMAIN }
$subdomainFile = Join-Path $PSScriptRoot 'tuna-subdomain.txt'
if (-not $Subdomain -and (Test-Path $subdomainFile)) {
  $Subdomain = (Get-Content $subdomainFile -TotalCount 1).Trim()
}

$tuna = (Get-Command tuna -ErrorAction SilentlyContinue).Source
if (-not $tuna) {
  $candidate = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\tuna.exe'
  if (Test-Path $candidate) { $tuna = $candidate }
}
if (-not $tuna) {
  $tuna = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter tuna.exe -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $tuna) {
  Write-Host 'tuna не найден. Установите: winget install --id yuccastream.tuna' -ForegroundColor Red
  exit 1
}

# Если прошлый запуск закрыли крестиком, его сервер и туннель могли остаться в фоне — гасим их.
$pidFile = Join-Path $PSScriptRoot '.running.pids'
# node может быть обёрткой (proto, nvm), настоящий сервер — её дочерний процесс: гасим всё дерево.
function Stop-Tree([int]$id) { & taskkill.exe /T /F /PID $id 2>$null | Out-Null }
$killedOld = $false

# Бесплатный tuna держит ОДИН туннель на аккаунт. Туннели других игр (Каракули, старый Туман),
# у которых сервер уже не работает, брошены: гасим их сами. Если игра за туннелем работает — спрашиваем.
function Get-OtherTunnels {
  Get-CimInstance Win32_Process -Filter "Name='tuna.exe'" -ErrorAction SilentlyContinue |
    Where-Object { -not $script:tunnel -or $_.ProcessId -ne $script:tunnel.Id } | ForEach-Object {
    $cl = "$($_.CommandLine)"
    $port = if ($cl -match '\bhttp\s+(\d+)') { [int]$Matches[1] } else { 0 }
    $dir = if ($cl -match '--log=(\S+)') { Split-Path -Parent ($Matches[1].Trim('"')) } else { '' }
    $name = if ($dir) { Split-Path -Leaf $dir } else { 'неизвестная программа' }
    $alive = $port -and (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    [pscustomobject]@{ Id = $_.ProcessId; Port = $port; Name = $name; Alive = [bool]$alive }
  }
}
function Clear-OtherTunnels([switch]$AskLive) {
  $stopped = $false
  foreach ($t in Get-OtherTunnels) {
    if (-not $t.Alive) {
      Write-Host "Закрываю брошенный туннель: $($t.Name), порт $($t.Port) — сервер за ним уже не работает." -ForegroundColor Yellow
      Stop-Tree $t.Id; $stopped = $true
    } elseif ($AskLive) {
      $ans = Read-Host "Туннель занят игрой «$($t.Name)» (порт $($t.Port)), она сейчас работает. Закрыть её туннель? [Д/н]"
      if ($ans -match '^(|д|да|y|yes)$') { Stop-Tree $t.Id; $stopped = $true }
    }
  }
  return $stopped
}
if (Test-Path $pidFile) {
  foreach ($old in Get-Content $pidFile) {
    $p = Get-Process -Id ([int]$old) -ErrorAction SilentlyContinue
    if ($p -and ($p.ProcessName -in 'node', 'tuna')) { Stop-Tree $p.Id; $killedOld = $true }
  }
  Remove-Item $pidFile -Force
}
# Порт ещё занят нашим же сервером от прошлого запуска? Гасим и его.
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($busy.OwningProcess)" -ErrorAction SilentlyContinue
  if ($proc -and $proc.Name -eq 'node.exe' -and $proc.CommandLine -match 'server\.js') {
    Write-Host "Останавливаю прошлый сервер игры на порту $Port..."
    Stop-Tree $proc.ProcessId; $killedOld = $true; Start-Sleep -Milliseconds 500
  } else {
    Write-Host "Порт $Port занят другой программой ($($proc.Name)). Закройте её или запустите с -Port 3300." -ForegroundColor Red
    exit 1
  }
}

$log = Join-Path $PSScriptRoot 'london-fog.log'
$errLog = Join-Path $PSScriptRoot 'london-fog.err.log'
$tunaLog = Join-Path $PSScriptRoot 'tuna.log'
# Старый лог нельзя читать: в нём адрес прошлого туннеля. Ждём, пока убитый tuna его отпустит.
function Clear-TunaLog {
  for ($i = 0; $i -lt 20 -and (Test-Path $tunaLog); $i++) {
    Remove-Item $tunaLog -Force -ErrorAction SilentlyContinue
    if (Test-Path $tunaLog) { Start-Sleep -Milliseconds 500 }
  }
  if (Test-Path $tunaLog) {
    Write-Host 'tuna.log занят: похоже, прошлый туннель ещё работает. Закройте его окно и запустите снова.' -ForegroundColor Red
    exit 1
  }
}
Clear-TunaLog

$env:PORT = "$Port"
$node = Start-Process -FilePath 'node' -ArgumentList 'server.js' -NoNewWindow -PassThru `
  -RedirectStandardOutput $log -RedirectStandardError $errLog
Start-Sleep -Seconds 1
if ($node.HasExited) {
  Write-Host 'Сервер не запустился, смотрите london-fog.err.log' -ForegroundColor Red
  Get-Content $errLog
  exit 1
}
Write-Host "Сервер запущен: http://localhost:$Port  (лог: london-fog.log)"

if (Clear-OtherTunnels) { Start-Sleep -Seconds 2 }
$tunaArgs = @('http', "$Port", "--log=$tunaLog", '--log-format=json', '--no-colors')
if ($Subdomain) { $tunaArgs += "--subdomain=$Subdomain" }
Write-Host "Открываю туннель: tuna $($tunaArgs[0..1] -join ' ')$(if ($Subdomain) { " --subdomain=$Subdomain" })"
$tunnel = Start-Process -FilePath $tuna -ArgumentList $tunaArgs -WindowStyle Hidden -PassThru
Set-Content -Path $pidFile -Value @($node.Id, $tunnel.Id)

function Read-TunaLog {
  if (-not (Test-Path $tunaLog)) { return @() }
  try { return Get-Content $tunaLog -ErrorAction Stop } catch { return @() }
}

try {
  # ждём адрес из лога tuna
  $url = $null
  $attempt = 1
  $deadline = (Get-Date).AddSeconds(30)
  while (-not $url -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
    $lines = Read-TunaLog
    if ($tunnel.HasExited -and -not ($lines -match '"level":"fatal"')) { break }
    foreach ($line in $lines) {
      if ($line -match '"level":"fatal"') {
        $msg = try { ($line | ConvertFrom-Json).msg } catch { $line }
        # Сервер tuna отпускает закрытый туннель не сразу: после перезапуска пробуем ещё пару раз.
        if ($msg -match 'limit' -and $attempt -lt 4) {
          if ($attempt -eq 1) { [void](Clear-OtherTunnels -AskLive); Write-Host 'tuna ещё держит прошлый туннель, ждём, пока отпустит...' -ForegroundColor Yellow }
          $attempt++
          if (-not $tunnel.HasExited) { Stop-Tree $tunnel.Id }
          Start-Sleep -Seconds 10
          Clear-TunaLog
          $tunnel = Start-Process -FilePath $tuna -ArgumentList $tunaArgs -WindowStyle Hidden -PassThru
          Set-Content -Path $pidFile -Value @($node.Id, $tunnel.Id)
          $deadline = (Get-Date).AddSeconds(30)
          break
        }
        Write-Host "`nТуннель не открылся: $msg" -ForegroundColor Red
        if ($msg -match 'limit') { Write-Host 'Бесплатный tuna держит один туннель на аккаунт. Закройте другой туннель (например, Каракули или игру на другом компьютере) и запустите снова.' -ForegroundColor Yellow }
        exit 1
      }
      $m = [regex]::Matches($line, 'https://[A-Za-z0-9.\-]+')
      foreach ($x in $m) {
        if ($x.Value -notmatch '://(my\.)?tuna\.am' -and $x.Value -notmatch 'docs') { $url = $x.Value; break }
      }
      if ($url) { break }
    }
  }
  if (-not $url) {
    if ($tunnel.HasExited) {
      Write-Host "`nТуннель не открылся. Смотрите tuna.log:" -ForegroundColor Red
      Read-TunaLog | Select-Object -Last 10
      exit 1
    }
    if ($Subdomain) { $url = "https://$Subdomain.a.tuna.free" }
    else {
      Write-Host "`nТуннель работает, но адрес не удалось прочитать. Посмотрите его на https://my.tuna.am или в tuna.log." -ForegroundColor Yellow
      Start-Process "http://localhost:$Port"
      while (-not $tunnel.HasExited -and -not $node.HasExited) { Start-Sleep -Seconds 1 }
      exit 0
    }
  }

  if (-not $url.EndsWith('/')) { $url += '/' }
  Write-Host ''
  Write-Host '  ================================================================' -ForegroundColor DarkYellow
  Write-Host '   Адрес для друзей:' -ForegroundColor Yellow
  Write-Host "   $url" -ForegroundColor Green
  Write-Host '  ================================================================' -ForegroundColor DarkYellow
  try { Set-Clipboard -Value $url; Write-Host '   Адрес скопирован в буфер обмена.' } catch { }
  Write-Host '   В игре: «Онлайн с другом» → «Создать комнату» → «Скопировать приглашение».'
  Write-Host '   Остановить сервер и туннель: Ctrl+C в этом окне.'
  Write-Host ''
  Start-Process $url

  while (-not $tunnel.HasExited -and -not $node.HasExited) { Start-Sleep -Seconds 1 }
  if ($node.HasExited) { Write-Host 'Сервер остановился, смотрите london-fog.err.log' -ForegroundColor Red }
  else { Write-Host 'Туннель закрылся, смотрите tuna.log' -ForegroundColor Red; Read-TunaLog | Select-Object -Last 5 }
}
finally {
  if ($tunnel -and -not $tunnel.HasExited) { Stop-Tree $tunnel.Id }
  if ($node) { Stop-Tree $node.Id }
  Remove-Item $pidFile -ErrorAction SilentlyContinue
  Write-Host 'Сервер и туннель остановлены.'
}
