@echo off
setlocal
cd /d "%~dp0client"
if not exist node_modules (
  call npm.cmd ci
  if errorlevel 1 exit /b 1
)
call npm.cmd start
