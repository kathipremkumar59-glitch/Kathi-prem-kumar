@echo off
title Create Kathi AI Desktop Shortcut
echo Creating "Kathi AI" shortcut icon on your Windows Desktop...
set "REPO_DIR=%~dp0"
set "TARGET=%REPO_DIR%start-kathi-ai.bat"
set "ICON=%REPO_DIR%web-app\public\kathi-ai.ico"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$sc = $ws.CreateShortcut((Join-Path $desktop 'Kathi AI.lnk')); " ^
  "$sc.TargetPath = '%TARGET%'; " ^
  "$sc.WorkingDirectory = '%REPO_DIR%'; " ^
  "$sc.IconLocation = '%ICON%,0'; " ^
  "$sc.Description = 'Launch Kathi AI v3.0 Cloud Intelligence Studio'; " ^
  "$sc.Save()"

echo.
echo Done! A "Kathi AI" icon has been created on your Desktop.
echo Double-click it anytime to launch Kathi AI!
pause
