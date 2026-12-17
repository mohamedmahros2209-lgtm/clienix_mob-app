@echo off
title CLIENIX Background Service Uninstaller
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"

echo Removing Windows auto-start task (CLIENIXMobileBridge)...
schtasks /Delete /F /TN "CLIENIXMobileBridge" >nul 2>nul

echo Stopping CLIENIX Bridge running on port 3000...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>nul
)

if exist "%APP_DIR%\run-background-server.vbs" (
  del /Q "%APP_DIR%\run-background-server.vbs" >nul 2>nul
)

echo.
echo CLIENIX background server stopped and auto-start removed.
echo.
pause
