@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==========================================
echo   紙箱大亂鬥 3D - Cardboard Maze Brawler
echo ==========================================
echo.

if not exist "node_modules" (
    echo [1/2] 初次啟動，正在安裝相依套件...
    call npm install
    if errorlevel 1 (
        echo 安裝失敗，請確認已安裝 Node.js！
        pause
        exit /b 1
    )
)

echo [2/2] 正在啟動遊戲伺服器並開啟瀏覽器（支援區網平板連線）...
echo （關閉此視窗即可停止遊戲伺服器）
echo.
call npx vite --open --host
pause
