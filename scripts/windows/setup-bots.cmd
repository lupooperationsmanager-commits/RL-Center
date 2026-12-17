@echo off
setlocal
title RL center - optional offline bots
echo This creates a private Python environment in your local RL center folder.
echo Install RLBot v5 from https://rlbot.org/v5/ and Python 3.12 first.
echo It will download the RLBot Python interface and dependencies from PyPI.
choice /C YN /M "Set up offline bots"
if errorlevel 2 exit /b 0
set "ENV_DIR=%LOCALAPPDATA%\RL center\bots"
py -3.12 -m venv "%ENV_DIR%" || goto fail
"%ENV_DIR%\Scripts\python.exe" -I -m pip install --disable-pip-version-check rlbot==2.0.0b58 || goto fail
"%ENV_DIR%\Scripts\python.exe" -I -c "from rlbot.managers import MatchManager; print('Interface loaded.')" || goto fail
echo In RL center choose Steam or Epic in Setup. Start offline practice from Match Center.
pause
exit /b 0
:fail
echo The interface could not be installed. Check Python 3.12 and your internet connection.
pause
exit /b 1
