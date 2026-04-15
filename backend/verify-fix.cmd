@echo off
echo ===================================================
echo NAVIGATE ASSESSMENT API FIX VERIFICATION
echo ===================================================
echo.
echo This script will:
echo 1. Start the server with the fixed API
echo 2. Verify that the syntax error is resolved
echo 3. Support timestamp-based assessment IDs
echo.
echo Choose test mode:
echo 1. Start server only
echo 2. Run full test suite
echo.
set /p choice="Enter your choice (1-2): "

cd "D:\capstone navigate\Navigate - Copy\backend"

if "%choice%"=="1" (
  echo.
  echo Starting server with fixed assessment API...
  echo Press Ctrl+C to stop the server when you've verified it's working.
  echo.
  node server.js
) else if "%choice%"=="2" (
  echo.
  echo Starting server and running tests...
  echo.
  start "Navigate Test Server" cmd /c "node server.js"
  
  timeout /t 3 /nobreak > nul
  
  echo Running assessment tests...
  node test-assessment-api.js
  
  echo.
  echo Tests complete. Please close the server window when done.
) else (
  echo Invalid choice. Please run the script again.
)
