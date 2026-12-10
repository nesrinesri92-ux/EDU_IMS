@echo off
title University Inventory System
cd /d "%~dp0"

echo ============================================
echo   University Inventory Management System
echo ============================================

if not exist "client\dist\index.html" (
  echo Building frontend for first-time production run...
  call npm --prefix client run build
)

echo Creating safety backup before startup...
call npm --prefix server run db:backup

echo Starting production server on http://localhost:4000 ...
set NODE_ENV=production
start "" cmd /c "timeout /t 3 >nul && start http://localhost:4000"
call npm --prefix server run start