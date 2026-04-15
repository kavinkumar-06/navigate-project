@echo off
echo Running Assessment Visibility Test...
cd /d %~dp0
node src/test-assessment-visibility.js
pause
