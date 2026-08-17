@echo off
setlocal
cd /d "%~dp0"

set "KEY=%USERPROFILE%\.ssh\feminive_vps.pem"
set "REMOTE=ubuntu@168.75.80.21"
set "PKG=%TEMP%\aurora-telegram.tar.gz"

if not exist "%KEY%" (
  echo *** Chave nao encontrada: %KEY%
  goto erro
)

echo === [1/4] Checando TypeScript ===
call npx tsc --noEmit
if errorlevel 1 goto erro

echo.
echo === [2/4] Empacotando ===
if exist "%PKG%" del /q "%PKG%"
tar -czf "%PKG%" --exclude=node_modules --exclude=dist --exclude=.git --exclude=.env src package.json package-lock.json tsconfig.json ecosystem.config.cjs
if errorlevel 1 goto erro

echo.
echo === [3/4] Enviando para o VPS ===
scp -i "%KEY%" "%PKG%" %REMOTE%:~/aurora-telegram.tar.gz
if errorlevel 1 goto erro

echo.
echo === [4/4] Build + restart do PM2 ===
ssh -i "%KEY%" %REMOTE% "set -e; tar -xzf ~/aurora-telegram.tar.gz -C ~/aurora-telegram && cd ~/aurora-telegram && npm run build && pm2 restart aurora-telegram && sleep 3 && pm2 logs aurora-telegram --lines 20 --nostream"
if errorlevel 1 goto erro

echo.
echo ================= DEPLOY OK =================
echo Testa no privado do bot:
echo   /botao [Ver oferta](https://exemplo.com)
echo =============================================
pause
exit /b 0

:erro
echo.
echo ***************** FALHOU ********************
echo Nada foi reiniciado no VPS ^(ou o passo acima quebrou^).
echo =============================================
pause
exit /b 1
