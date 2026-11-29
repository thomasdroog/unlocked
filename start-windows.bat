@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is niet geinstalleerd. Download de LTS-versie op https://nodejs.org en probeer opnieuw.
  start https://nodejs.org
  pause
  exit /b
)
start "" http://localhost:3000
node server.js
pause
