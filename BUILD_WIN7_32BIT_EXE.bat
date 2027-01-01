@echo off
setlocal EnableExtensions EnableDelayedExpansion
title SmartSchool Accounts Manager - Windows 7 (32-bit x86) EXE Builder
cd /d "%~dp0"

echo ====================================================================
echo   SmartSchool Accounts Manager - Windows 7 (32-bit / ia32) Builder
echo   Designed and Developed by: Mr. Dalwinder Singh
echo   Target: Windows 7 SP1 32-bit (x86 / ia32) + Win 8/10/11 32/64-bit
echo ====================================================================
echo.

:: Compatibility & clean packaging flags
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
set "npm_config_update_notifier=false"
set "NODE_SKIP_PLATFORM_CHECK=1"
set "TARGET_ARCH=ia32"
set "WIN7_ELECTRON_VER=22.3.27"

:: ------------------------------------------------------------
:: STEP 1: Check RAM, disk, and Node.js
:: ------------------------------------------------------------
echo [1/6] Checking system environment and Node.js...

set "RAM_GB=0"
set "FREE_GB=0"
set "CUR_DRIVE=%~d0"
where powershell >nul 2>nul
if not errorlevel 1 (
  for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)" 2^>nul`) do set "RAM_GB=%%A"
  for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = '%CUR_DRIVE%'.TrimEnd(':'); [math]::Floor((Get-PSDrive -Name $d).Free / 1GB)" 2^>nul`) do set "FREE_GB=%%A"
)
for /f "delims=0123456789" %%X in ("!RAM_GB!") do set "RAM_GB=0"
for /f "delims=0123456789" %%X in ("!FREE_GB!") do set "FREE_GB=0"
if not defined RAM_GB set "RAM_GB=0"
if not defined FREE_GB set "FREE_GB=0"

set "NODE_HEAP=1536"
if !RAM_GB! GEQ 8 set "NODE_HEAP=4096"
if !RAM_GB! LSS 8 if !RAM_GB! GEQ 4 set "NODE_HEAP=2560"
set "NODE_OPTIONS=--max-old-space-size=!NODE_HEAP!"

call :find_node
if not defined NODE_EXE goto :node_missing

set "NODE_VER=unknown"
set "NODE_ARCH=unknown"
for /f "usebackq delims=" %%A in (`node -v 2^>nul`) do set "NODE_VER=%%A"
for /f "usebackq delims=" %%A in (`node -e "console.log(process.arch)" 2^>nul`) do set "NODE_ARCH=%%A"

echo   Node.js          : !NODE_VER! [!NODE_ARCH!]
echo   Target Electron  : v%WIN7_ELECTRON_VER% [Last official Win7 32-bit release]
echo   Target Arch      : Windows 7 32-bit [ia32 / x86]
echo   Output Folder    : %~dp0release-win7-32bit
echo.

:: ------------------------------------------------------------
:: STEP 2: Install npm packages
:: ------------------------------------------------------------
echo [2/6] Installing required packages...

if not exist "package.json" goto :missing_pkg

call npm install --no-audit --no-fund
if not errorlevel 1 goto :deps_ok

echo   Retrying npm install with --legacy-peer-deps...
call npm install --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 goto :deps_fail

:deps_ok
echo   Dependencies ready.
echo.

:: ------------------------------------------------------------
:: STEP 3: Pin Electron 22.3.27 (Required for Windows 7 32-bit)
:: ------------------------------------------------------------
echo [3/6] Installing Electron v%WIN7_ELECTRON_VER% for Windows 7 32-bit compatibility...

call npm install --no-save --no-audit --no-fund electron@%WIN7_ELECTRON_VER%
if errorlevel 1 goto :electron_fail
echo   Electron v%WIN7_ELECTRON_VER% ready.
echo.

:: ------------------------------------------------------------
:: STEP 4: Fetch Windows 32-bit (ia32) SQLite3 N-API binary
:: ------------------------------------------------------------
echo [4/6] Preparing 32-bit Windows [ia32] SQLite database driver...

if not exist "node_modules\sqlite3\package.json" goto :sqlite_fail

pushd "node_modules\sqlite3"
call npx --no-install prebuild-install --force -r napi --platform=win32 --arch=ia32
set "PREBUILD_RC=!errorlevel!"
popd

if not "!PREBUILD_RC!"=="0" (
  echo   Prebuild download failed, attempting source rebuild for ia32...
  call npx @electron/rebuild -f -w sqlite3 --arch ia32
  if errorlevel 1 goto :sqlite_fail
)

node -e "const fs=require('fs'),p='node_modules/sqlite3/build/Release/node_sqlite3.node';if(fs.existsSync(p)===false){process.exit(2);}const b=fs.readFileSync(p),pe=b.readUInt32LE(0x3c),m=b.readUInt16LE(pe+4);console.log('   Verified SQLite PE machine:',m===0x014c?'win32-ia32 (x86 OK)':'0x'+m.toString(16));if(m===0x014c){}else{process.exit(1);}"
if errorlevel 1 goto :sqlite_fail
echo.

:: ------------------------------------------------------------
:: STEP 5: Build frontend & Express server bundle
:: ------------------------------------------------------------
echo [5/6] Building SmartSchool Accounts Manager app bundle...

taskkill /F /IM "SmartSchool Accounts Manager.exe" >nul 2>nul
if exist "dist" rmdir /s /q "dist" >nul 2>nul

call npm run build
if errorlevel 1 goto :build_fail
if not exist "dist\index.html" goto :build_fail
if not exist "dist\server.cjs" goto :build_fail

echo   App bundle built successfully.
echo.

:: ------------------------------------------------------------
:: STEP 6: Package Windows 7 32-bit Installer & Portable EXE
:: ------------------------------------------------------------
echo [6/6] Packaging Windows 7 32-bit [ia32] EXE [Installer + Portable]...

call npx electron-builder --win --ia32 --config.win.signAndEditExecutable=false --config.directories.output=release-win7-32bit
if errorlevel 1 goto :pkg_fail

if not exist "release-win7-32bit\*.exe" goto :no_exe_found

echo.
echo ====================================================================
echo   SUCCESS. Your Windows 7 (32-bit x86) EXE files are ready!
echo ====================================================================
echo   Folder: %~dp0release-win7-32bit
echo.
for %%F in ("release-win7-32bit\*.exe") do call :print_exe "%%F"
echo.
echo   Copy either EXE to your Windows 7 32-bit PC and run it!
echo   (Requires Windows 7 Service Pack 1 + KB2999226/KB3063858 if clean Win7)
echo   Opening release-win7-32bit folder automatically...
start "" explorer "%~dp0release-win7-32bit"
echo.
pause
exit /b 0

:: ------------------------------------------------------------
:: Subroutines
:: ------------------------------------------------------------
:find_node
set "NODE_EXE="
for /f "usebackq delims=" %%A in (`where node 2^>nul`) do if not defined NODE_EXE set "NODE_EXE=%%A"
if defined NODE_EXE exit /b 0
if exist "%ProgramFiles%\nodejs\node.exe" goto :found_pf
if exist "%ProgramFiles(x86)%\nodejs\node.exe" goto :found_pf86
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" goto :found_local
exit /b 0

:found_pf
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
exit /b 0

:found_pf86
set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
exit /b 0

:found_local
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
exit /b 0

:print_exe
set "EXE_PATH=%~1"
set "EXE_NAME=%~nx1"
set "EXE_BYTES=%~z1"
set "FSIZE_MB="
where powershell >nul 2>nul
if not errorlevel 1 for /f "usebackq delims=" %%S in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[math]::Round(%EXE_BYTES% / 1MB, 1)" 2^>nul`) do set "FSIZE_MB=%%S"
if defined FSIZE_MB echo   - !EXE_NAME!  [!FSIZE_MB! MB]
if not defined FSIZE_MB echo   - !EXE_NAME!
exit /b 0

:missing_pkg
echo [ERROR] package.json not found. Extract the full ZIP before running this file.
goto :fail

:node_missing
echo.
echo [ERROR] Node.js is NOT installed on this PC.
echo   - If you are building on Windows 10/11 for a Windows 7 32-bit PC:
echo     Install Node.js LTS from https://nodejs.org/ and run this file again.
echo   - If you are building directly on Windows 7:
echo     Windows 7 cannot run Node 20/22 installers natively. Please build on
echo     any Windows 10/11 PC using this same BUILD_WIN7_32BIT_EXE.bat file
echo     and copy the resulting .exe from release-win7-32bit\ to Windows 7.
echo.
pause
exit /b 1

:deps_fail
echo [ERROR] npm install failed. Check internet connection and try again.
goto :fail

:electron_fail
echo [ERROR] Could not install Electron v%WIN7_ELECTRON_VER% for Windows 7.
goto :fail

:sqlite_fail
echo [ERROR] Could not prepare 32-bit Windows (ia32) SQLite3 binary.
goto :fail

:build_fail
echo [ERROR] App build (vite/esbuild) failed.
goto :fail

:pkg_fail
echo [ERROR] Electron Builder packaging failed for Win7 32-bit (ia32).
goto :fail

:no_exe_found
echo [ERROR] Packaging finished, but no .exe was found in release-win7-32bit\.
goto :fail

:fail
echo.
echo Build could not finish. Extract ZIP to C:\SmartSchool\ and try again.
echo.
pause
exit /b 1
