@echo off
cd /d "%~dp0"
title Srisaimotor AutoStation
echo ========================================================
echo       Srisaimotor AutoStation - Shop Operating System
echo ========================================================
echo Launching desktop application...

if exist "node_modules\electron\dist\electron.exe" (
    start "" "node_modules\electron\dist\electron.exe" "."
) else (
    npm run desktop
)
