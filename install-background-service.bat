@echo off
title CLIENIX Background Service Installer (Tailscale)
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
cd /d "%APP_DIR%"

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
  echo Please install Node.js LTS from https://nodejs.org then run this script again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install --legacy-peer-deps
)

if not exist "dist" (
  echo Building frontend bundle...
  call npm run build
)

echo Stopping any existing CLIENIX server on port 3000...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>nul
)

echo Creating silent background launcher (run-background-server.vbs)...
(
  echo Set WshShell = CreateObject("WScript.Shell"^)
  echo WshShell.CurrentDirectory = "%APP_DIR%"
  echo WshShell.Run "cmd /c set ""PATH=%ProgramFiles%\nodejs;%PATH%"" && set ""NODE_ENV=production"" && npx tsx server.ts > clienix-bridge.log 2>&1", 0, False
) > "%APP_DIR%\run-background-server.vbs"

echo Opening port 3000 in Windows Firewall (if permitted)...
netsh advfirewall firewall show rule name="CLIENIX 3000" >nul 2>nul
if errorlevel 1 (
  netsh advfirewall firewall add rule name="CLIENIX 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>nul
)

echo Registering Windows auto-start task (CLIENIXMobileBridge)...
schtasks /Create /F /TN "CLIENIXMobileBridge" /TR "wscript.exe \"%APP_DIR%\run-background-server.vbs\"" /SC ONLOGON /RL HIGHEST >nul 2>nul
if errorlevel 1 (
  schtasks /Create /F /TN "CLIENIXMobileBridge" /TR "wscript.exe \"%APP_DIR%\run-background-server.vbs\"" /SC ONLOGON >nul 2>nul
)

echo Starting CLIENIX Bridge silently in background...
start "" wscript.exe "%APP_DIR%\run-background-server.vbs"

set "TS_IP="
where tailscale >nul 2>nul
if not errorlevel 1 (
  for /f "delims=" %%i in ('tailscale ip -4 2^>nul') do if not defined TS_IP set "TS_IP=%%i"
) else if exist "%ProgramFiles%\Tailscale\tailscale.exe" (
  for /f "delims=" %%i in ('"%ProgramFiles%\Tailscale\tailscale.exe" ip -4 2^>nul') do if not defined TS_IP set "TS_IP=%%i"
)

timeout /t 3 /nobreak >nul
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>nul
if errorlevel 1 (
  echo.
  echo [Notice] Waiting a moment for background server startup...
  timeout /t 3 /nobreak >nul
)

echo.
echo ===============================================================
echo  CLIENIX Mobile Bridge is now running SILENTLY in background!
echo  You can close this window safely. It will also auto-start
echo  every time Windows starts.
if defined TS_IP (
  echo.
  echo  Tailscale URL for your phone:
  echo    http://%TS_IP%:3000
)
echo.
echo  Log file: %APP_DIR%\clienix-bridge.log
echo  To stop/remove auto-start anytime: uninstall-background-service.bat
echo ===============================================================
echo.
pause
