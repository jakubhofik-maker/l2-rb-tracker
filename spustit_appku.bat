@echo off
title L2 RB Tracker
cd /d "%~dp0"
echo Spoustim L2 RB Tracker na http://localhost:8765 ...
echo (Toto okno nech otevrene, dokud aplikaci pouzivas.)
start "" http://localhost:8765
python -m http.server 8765 --bind 127.0.0.1
pause
