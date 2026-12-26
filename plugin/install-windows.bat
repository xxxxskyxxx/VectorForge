@echo off
rem VectorForge installer for Windows: copies the panel and allows unsigned CEP panels for this user.
set "DEST=%APPDATA%\Adobe\CEP\extensions\com.vectorforge.panel"
if exist "%DEST%" rmdir /s /q "%DEST%"
"%SystemRoot%\System32\xcopy.exe" /e /i /y "%~dp0com.vectorforge.panel" "%DEST%" >nul
if exist "%DEST%\.debug" del /f /q /a "%DEST%\.debug"
for %%v in (9 10 11 12 13) do "%SystemRoot%\System32\reg.exe" add "HKCU\Software\Adobe\CSXS.%%v" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
echo Installed to: %DEST%
echo Restart Illustrator, then open Window ^> Extensions ^> VectorForge.
pause
