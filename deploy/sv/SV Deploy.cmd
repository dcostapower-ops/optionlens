@echo off
REM Double-click this to open the SV Deploy window.
REM -STA is required for WinForms; -ExecutionPolicy Bypass avoids the
REM unsigned-script block without changing any machine-wide setting.
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0SV-Deploy.ps1"
if errorlevel 1 (
  echo.
  echo SV Deploy exited with an error. Press any key to close.
  pause >nul
)
