@echo off
title DHCP Simulator Launcher

echo ========================================
echo    DHCP Simulator Dashboard
echo ========================================
echo.

echo Starting Backend Server...
cd backend
start "DHCP Backend" cmd /k "node app.js"
timeout /t 5 /nobreak >nul

echo.
echo Opening Web Dashboard...
cd ..
start frontend/index.html

echo.
echo ========================================
echo Dashboard opened in browser!
echo ========================================
echo.
echo Backend: http://localhost:3000
echo Frontend: frontend/index.html
echo.
echo Close this window when done.
timeout /t 3 /nobreak >nul
