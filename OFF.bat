@echo off
cd /d "%~dp0"
echo Turning the bot OFF...
call npx wrangler deploy --var PAUSED:1
pause
