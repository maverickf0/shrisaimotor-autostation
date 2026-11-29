@echo off
cd /d "%~dp0"
title Srisaimotor Server
echo ========================================================
echo             Srisaimotor - Browser Mode
echo ========================================================
echo Starting local server on http://localhost:4321...
start "" "http://localhost:4321"
npm run server
pause
