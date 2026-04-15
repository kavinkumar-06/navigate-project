@echo off
echo Starting Navigate backend server with instructor assessments...
set ENABLE_MOCK_DATA=true
set NODE_ENV=development
echo Using mock data: %ENABLE_MOCK_DATA%
echo Environment: %NODE_ENV%

echo.
echo This configuration will ensure that:
echo - The instructor-created assessment is available in memory
echo - Students will see the actual quiz content, not placeholder data
echo.

node server.js
