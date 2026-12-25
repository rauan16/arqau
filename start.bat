@echo off
cd /d "%~dp0backend"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
echo Preparing the local database...
%PY% -m alembic upgrade head
if errorlevel 1 (
  echo The database could not be prepared. Nothing was started.
  pause
  exit /b 1
)
echo Starting ARQAU backend...
start "ARQAU Backend" cmd /k "%PY% -m uvicorn app.main:app --reload --port 8000"
cd ..
echo Starting ARQAU frontend...
start "ARQAU Frontend" cmd /k "npm run dev"
echo Both services are starting.
echo Frontend: http://localhost:3000
echo Backend: http://localhost:8000
