@echo off
title CLIENIX Mobile Bridge Server (Radmin VPN)
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm install --legacy-peer-deps
)

if not exist "dist" (
  echo Building frontend bundle...
  call npm run build
)

echo.
echo ===================================================
echo  CLIENIX Mobile Bridge Server is starting on :3000
echo  Use your Radmin VPN IP in the Android APK:
echo    http://YOUR_RADMIN_IP:3000
echo ===================================================
echo.
set NODE_ENV=production
call npx tsx server.ts
pause
