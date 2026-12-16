@echo off
REM Launch Chrome with Remote Debugging (CDP) and persistent profile for Google Flow AI
set PROFILE_DIR=%~dp0flow-profile
if not exist "%PROFILE_DIR%" mkdir "%PROFILE_DIR%"

echo Launching Chrome with CDP on port 9222...
echo Profile: %PROFILE_DIR%
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="%PROFILE_DIR%" "https://labs.google/fx/tools/flow"
