@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" copy ".env.example" ".env" >nul
node --use-system-ca --env-file=.env server.mjs
pause
