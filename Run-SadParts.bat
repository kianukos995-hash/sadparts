@echo off
chcp 65001 >nul
title SadParts Launcher

echo =========================================
echo   Запуск SadParts (Автозапчасти)
echo =========================================
echo.

cd /d "%~dp0"

echo 1. Проверка зависимостей...
if not exist "node_modules" (
    echo [!] Зависимости не найдены. Установка (npm install)...
    call npm install
)

echo.
echo 2. Запуск локального сервера...
start "SadParts Server" /min cmd /c "npm run dev"

echo.
echo 3. Ожидание запуска сервера...
timeout /t 5 >nul

echo.
echo 4. Открытие приложения...
start http://127.0.0.1:8880

echo.
echo =========================================
echo   Приложение запущено!
echo   Dev: http://127.0.0.1:8880  (Docker: :888)
echo =========================================
pause
