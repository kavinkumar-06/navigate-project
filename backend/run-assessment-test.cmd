@echo off
echo ===================================================
echo NAVIGATE ASSESSMENT API TEST
echo ===================================================
echo.
echo This script will:
echo 1. Start the test server
echo 2. Run API tests to verify instructor assessments work
echo 3. Show detailed results
echo.
echo Starting test server...

rem Start the test server in a new window
start "Navigate Test Server" cmd /c "node test-server.js"

rem Wait a moment for the server to start
timeout /t 3 /nobreak > nul

rem Run the tests
echo.
echo Running API tests...
echo.
node test-assessment-api.js

echo.
echo Test complete. Please close the test server window.
echo.
echo If the test PASSED: 
echo   The instructor-created assessments are working correctly.
echo   Students will see the actual instructor-created content.
echo.
echo If the test FAILED:
echo   Check the error messages for details on what went wrong.
echo   You may need to restart the main server to apply changes.
echo ===================================================
