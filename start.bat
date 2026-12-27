@echo off
cd /d "%~dp0backend"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
rem Windows lets a second backend share port 8000, and requests then go to the first one, even if it no longer answers.
%PY% -c "import socket; s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1); s.bind(('127.0.0.1', 8000))" 2>nul
if errorlevel 1 (
  echo Port 8000 is already in use, most likely by an earlier ARQAU backend.
  echo Close its window or press Ctrl+C in it, then run start.bat again. Process:
  netstat -ano | findstr /C:":8000 " | findstr LISTENING
  echo Nothing was started.
  pause
  exit /b 1
)
echo Preparing the local database...
%PY% -m alembic upgrade head
if errorlevel 1 (
  echo The database could not be prepared. Nothing was started.
  pause
  exit /b 1
)
echo Starting ARQAU backend...
start "ARQAU Backend" cmd /k "%PY% -m uvicorn app.main:app --reload --reload-dir app --port 8000"
cd ..
echo Starting ARQAU frontend...
start "ARQAU Frontend" cmd /k "npm run dev"
echo Both services are starting.
echo Frontend: http://localhost:3000
echo Backend: http://localhost:8000
