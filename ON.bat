@echo off
cd /d "%~dp0"
echo Turning the bot ON...
call npx wrangler deploy
pause
