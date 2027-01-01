@echo off
setlocal EnableExtensions EnableDelayedExpansion
title SmartSchool Accounts Manager - Auto Windows EXE Builder
cd /d "%~dp0"

echo ============================================================
echo   SmartSchool Accounts Manager - Auto Windows EXE Builder
echo   Designed and Developed by: Mr. Dalwinder Singh
echo ============================================================
echo.

:: Disable automatic code signing discovery - prevents non-Admin symlink errors
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
set "npm_config_update_notifier=false"

:: ------------------------------------------------------------
:: STEP 1: Auto-detect PC configuration (OS, Arch, CPU, RAM, Disk)
:: ------------------------------------------------------------
echo [1/5] Detecting your computer configuration...

set "OS_ARCH=x64"
set "RAW_ARCH=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "RAW_ARCH=%PROCESSOR_ARCHITEW6432%"
if /I "%RAW_ARCH%"=="AMD64" set "OS_ARCH=x64"
if /I "%RAW_ARCH%"=="ARM64" set "OS_ARCH=arm64"
if /I "%RAW_ARCH%"=="x86" set "OS_ARCH=ia32"

set "TARGET_ARCH=%OS_ARCH%"
set "WIN_VER=Windows"
set "RAM_GB=0"
set "FREE_GB=0"
set "CUR_DRIVE=%~d0"
set "CPU_CORES=%NUMBER_OF_PROCESSORS%"
if not defined CPU_CORES set "CPU_CORES=2"

where powershell >nul 2>nul
if errorlevel 1 goto :skip_ps_detect

for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[System.Environment]::OSVersion.VersionString" 2^>nul`) do set "WIN_VER=%%A"
for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "[math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)" 2^>nul`) do set "RAM_GB=%%A"
for /f "usebackq delims=" %%A in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$d = '%CUR_DRIVE%'.TrimEnd(':'); [math]::Floor((Get-PSDrive -Name $d).Free / 1GB)" 2^>nul`) do set "FREE_GB=%%A"

:skip_ps_detect
:: Guard against blank or non-numeric values before integer comparisons
for /f "delims=0123456789" %%X in ("!RAM_GB!") do set "RAM_GB=0"
if not defined RAM_GB set "RAM_GB=0"
for /f "delims=0123456789" %%X in ("!FREE_GB!") do set "FREE_GB=0"
if not defined FREE_GB set "FREE_GB=0"

set "IS_WIN7=0"
if "!WIN_VER:Windows NT 6.1.=!" NEQ "!WIN_VER!" set "IS_WIN7=1"
if "!IS_WIN7!"=="1" set "NODE_SKIP_PLATFORM_CHECK=1"

:: Auto-select safe Node.js memory heap limit based on available RAM
set "NODE_HEAP=2048"
if !RAM_GB! GEQ 8 set "NODE_HEAP=4096"
if !RAM_GB! LSS 8 if !RAM_GB! GEQ 4 set "NODE_HEAP=2560"
if !RAM_GB! LSS 4 if !RAM_GB! GTR 0 set "NODE_HEAP=1536"
set "NODE_OPTIONS=--max-old-space-size=!NODE_HEAP!"

echo   Windows OS       : !WIN_VER!
echo   Detected Arch    : !OS_ARCH! [raw: %RAW_ARCH%]
echo   CPU Cores        : !CPU_CORES!
if !RAM_GB! GTR 0 echo   System RAM       : !RAM_GB! GB [Node heap: !NODE_HEAP! MB]
if !RAM_GB! EQU 0 echo   System RAM       : Auto [Node heap: !NODE_HEAP! MB]
if !FREE_GB! GTR 0 echo   Free Disk Space  : !FREE_GB! GB on %CUR_DRIVE%
if "!IS_WIN7!"=="1" (
  echo   Build Target     : Windows 7 !TARGET_ARCH! [Electron 22.3.27 Compatibility Mode]
) else (
  echo   Build Target     : Windows !TARGET_ARCH! [Installer + Portable EXE]
)

if !FREE_GB! GTR 0 if !FREE_GB! LSS 2 echo   [WARNING] Low free disk space. At least 2 GB is recommended.
echo.

:: Warn gently if folder path is very long
set "CUR_DIR=%~dp0"
if not "!CUR_DIR:~100,1!"=="" echo   [WARNING] Folder path is quite long. Extracting to C:\SmartSchool\ is safer.

:: ------------------------------------------------------------
:: STEP 2: Check Node.js LTS - auto-locate or auto-install via winget
:: ------------------------------------------------------------
echo [2/5] Checking Node.js installation...

call :find_node
if defined NODE_EXE goto :node_found

echo   Node.js not found. Attempting automatic install via winget...
where winget >nul 2>nul
if errorlevel 1 goto :node_missing
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 goto :node_missing
call :find_node
if not defined NODE_EXE goto :node_missing

:node_found
set "NODE_VER=unknown"
set "NODE_MAJOR=0"
set "NODE_ARCH=x64"
for /f "usebackq delims=" %%A in (`node -v 2^>nul`) do set "NODE_VER=%%A"
for /f "usebackq delims=" %%A in (`node -e "console.log(process.versions.node.split('.')[0])" 2^>nul`) do set "NODE_MAJOR=%%A"
for /f "usebackq delims=" %%A in (`node -e "console.log(process.arch)" 2^>nul`) do set "NODE_ARCH=%%A"

for /f "delims=0123456789" %%X in ("!NODE_MAJOR!") do set "NODE_MAJOR=0"
if not defined NODE_MAJOR set "NODE_MAJOR=0"
if !NODE_MAJOR! LSS 18 echo   [WARNING] Old Node.js !NODE_VER! detected. Node.js 20 or 22 LTS is recommended.

echo   Node.js Version  : !NODE_VER! [!NODE_ARCH!]

set "ARCH_MISMATCH=0"
if /I "!NODE_ARCH!"=="!TARGET_ARCH!" goto :node_arch_ok
echo   [NOTE] Node.js arch [!NODE_ARCH!] differs from Windows OS arch [!TARGET_ARCH!].
echo   Auto-adjusting target EXE to match your PC [!TARGET_ARCH!].
set "ARCH_MISMATCH=1"

:node_arch_ok
echo.

:: ------------------------------------------------------------
:: STEP 3: Install dependencies automatically
:: ------------------------------------------------------------
echo [3/5] Installing required packages...

if not exist "package.json" goto :missing_pkg

call npm install --no-audit --no-fund
if not errorlevel 1 goto :deps_ok

echo.
echo   Standard npm install hit a conflict. Retrying with --legacy-peer-deps...
call npm install --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 goto :deps_fail

:deps_ok
if "!IS_WIN7!"=="1" (
  echo   Windows 7 detected: Installing Electron 22.3.27 for Win7 compatibility...
  call npm install --no-save --no-audit --no-fund electron@22.3.27
)
echo   Dependencies ready.
echo.

:: ------------------------------------------------------------
:: STEP 4: Build web frontend and server bundle
:: ------------------------------------------------------------
echo [4/5] Building SmartSchool Accounts Manager app bundle...

taskkill /F /IM "SmartSchool Accounts Manager.exe" >nul 2>nul
if exist "dist" rmdir /s /q "dist" >nul 2>nul

call npm run build
if errorlevel 1 goto :build_fail
if not exist "dist\index.html" goto :build_fail
if not exist "dist\server.cjs" goto :build_fail

echo   App bundle built successfully.
echo.

:: ------------------------------------------------------------
:: STEP 5: Package Windows Installer & Portable EXE for detected PC
:: ------------------------------------------------------------
echo [5/5] Packaging Windows !TARGET_ARCH! EXE [Installer + Portable]...

if "!ARCH_MISMATCH!"=="1" call :try_sqlite_rebuild
if /I "!TARGET_ARCH!"=="ia32" if exist "node_modules\sqlite3\package.json" (
  pushd "node_modules\sqlite3"
  call npx --no-install prebuild-install --force -r napi --platform=win32 --arch=ia32
  popd
)

call npx electron-builder --win --!TARGET_ARCH! --config.win.signAndEditExecutable=false
if not errorlevel 1 goto :pkg_done

echo.
echo   First packaging attempt failed. Retrying with native SQLite rebuild for !TARGET_ARCH!...
call npx @electron/rebuild -f -w sqlite3 --arch !TARGET_ARCH!
call npx electron-builder --win --!TARGET_ARCH! --config.win.signAndEditExecutable=false
if errorlevel 1 goto :pkg_fail

:pkg_done
if not exist "release\*.exe" goto :no_exe_found

echo.
echo ============================================================
echo   SUCCESS. Your Windows !TARGET_ARCH! EXE files are ready.
echo ============================================================
echo   Folder: %~dp0release
echo.
for %%F in ("release\*.exe") do call :print_exe "%%F"
echo.
echo   Opening release folder automatically...
start "" explorer "%~dp0release"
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

:try_sqlite_rebuild
echo   Checking native SQLite binary for !TARGET_ARCH!...
call npx @electron/rebuild -f -w sqlite3 --arch !TARGET_ARCH!
if errorlevel 1 echo   [NOTE] Rebuild skipped. Continuing with prebuilt SQLite binary.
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

:deps_fail
echo.
echo [ERROR] Dependency installation failed. Check your internet connection and try again.
goto :fail

:build_fail
echo.
echo [ERROR] App build failed. See the error message above.
goto :fail

:pkg_fail
echo.
echo [ERROR] Electron EXE packaging failed. Check the error output above.
goto :fail

:no_exe_found
echo [ERROR] Packaging finished, but no .exe file was found in the release folder.
goto :fail

:node_missing
echo.
echo [ERROR] Node.js is NOT installed and could not be auto-installed.
echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
echo.
pause
exit /b 1

:fail
echo.
echo Build could not finish. Please check the error above.
echo Tip: Ensure internet is connected and extract this folder to C:\SmartSchool\
echo.
pause
exit /b 1
