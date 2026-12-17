@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Calradia icin Node.js 24 LTS kurun: https://nodejs.org/
  pause
  exit /b 1
)
echo Calradia - Yerel adres http://localhost:3000
node scripts/first-run.mjs
pause
