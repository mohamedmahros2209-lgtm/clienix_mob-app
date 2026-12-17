@echo off
title CLIENIX Mobile Bridge Server (Tailscale VPN)
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  if exist "%ProgramFiles%\nodejs\npm.cmd" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  )
)

where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js is NOT installed on this PC.
  echo Please download and install Node.js LTS from: https://nodejs.org
  echo After installation, close this window and run start-office-server.bat again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm install --legacy-peer-deps
)

if not exist "dist" (
  echo Building frontend bundle...
  call npm run build
)

set "TS_IP="
where tailscale >nul 2>nul
if not errorlevel 1 (
  for /f "delims=" %%i in ('tailscale ip -4 2^>nul') do if not defined TS_IP set "TS_IP=%%i"
) else if exist "%ProgramFiles%\Tailscale\tailscale.exe" (
  for /f "delims=" %%i in ('"%ProgramFiles%\Tailscale\tailscale.exe" ip -4 2^>nul') do if not defined TS_IP set "TS_IP=%%i"
)

netsh advfirewall firewall show rule name="CLIENIX 3000" >nul 2>nul
if errorlevel 1 (
  netsh advfirewall firewall add rule name="CLIENIX 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>nul
)

echo.
echo ===================================================
echo  CLIENIX Mobile Bridge Server is starting on :3000
if defined TS_IP (
  echo  Tailscale URL for Android APK:
  echo    http://%TS_IP%:3000
) else (
  echo  Use your Tailscale IP in the Android APK:
  echo    http://100.x.x.x:3000
)
if not exist ".env" (
  echo  [Note] .env file not found - configure DB inside app or copy .env.example to .env
)
echo ===================================================
echo.
set NODE_ENV=production
call npx tsx server.ts
pause
