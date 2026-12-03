@echo off
setlocal
cd /d "%~dp0"

if not exist "Frontend\dist\index.html" (
  echo Ledgerly has not been built yet. Run "npm run build" from this folder first.
  pause
  exit /b 1
)

call :checkUrl "http://localhost:5000/api/health"
if errorlevel 1 (
  echo Starting the Ledgerly API...
  start "Ledgerly API" /min cmd /c "npm --prefix Backend run start"
  call :waitForApi
  if errorlevel 1 (
    echo The API did not start. Make sure MongoDB is running and Backend\.env is configured.
    pause
    exit /b 1
  )
)

call :checkUrl "http://localhost:5173"
if errorlevel 1 (
  echo Starting the Ledgerly app...
  start "Ledgerly App" /min cmd /c "npm --prefix Frontend run preview"
  call :waitForWeb
  if errorlevel 1 (
    echo The app server did not start. Make sure the Frontend dependencies are installed.
    pause
    exit /b 1
  )
)

start "" "http://localhost:5173"
exit /b 0

:checkUrl
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing '%~1' -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%

:waitForApi
for /l %%I in (1,1,30) do (
  call :checkUrl "http://localhost:5000/api/health"
  if not errorlevel 1 exit /b 0
  timeout /t 1 /nobreak >nul
)
exit /b 1

:waitForWeb
for /l %%I in (1,1,30) do (
  call :checkUrl "http://localhost:5173"
  if not errorlevel 1 exit /b 0
  timeout /t 1 /nobreak >nul
)
exit /b 1
