@echo off
cd /d "%~dp0backend"
start "PawMatch Server" cmd /k "python -m uvicorn main:app --reload"
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:8000"
