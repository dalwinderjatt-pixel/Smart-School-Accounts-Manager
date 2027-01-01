# SmartSchool Accounts Manager — Auto Windows EXE Builder (Electron)

Designed and Developed by: **Mr. Dalwinder Singh**

This ZIP contains the complete source code of your **SmartSchool Accounts Manager** application (React + Vite + Express + SQLite3) with a smart **`BUILD_WINDOWS_EXE.bat`** script that **automatically detects your computer's configuration** and builds the matching Windows Installer + Portable `.exe` files.

## What `BUILD_WINDOWS_EXE.bat` Auto-Detects & Fixes
- **Auto Architecture Detection (`x64` / `ia32` / `arm64`)**: Detects 64-bit Windows (`x64`), 32-bit Windows (`ia32`), or Windows on ARM (`arm64`) automatically — including when running inside a 32-bit CMD prompt on 64-bit Windows (`PROCESSOR_ARCHITEW6432`).
- **Auto RAM & Memory Tuning**: Reads total system RAM and automatically tunes `NODE_OPTIONS` heap size (1536 MB / 2560 MB / 4096 MB) so builds finish smoothly on 4 GB, 8 GB, or 16 GB+ PCs.
- **Auto Node.js Detection & Install**: Finds Node.js in PATH or standard install folders, and if missing on Windows 10/11, attempts automatic installation of **Node.js LTS** via `winget`.
- **Auto Dependency & SQLite Recovery**: Retries `npm install` with `--legacy-peer-deps` if a conflict occurs, closes any running copy of the app to prevent locked files, sets `CSC_IDENTITY_AUTO_DISCOVERY=false` + `signAndEditExecutable=false` (eliminating non-Admin symlink errors), and retries native SQLite rebuild only if needed for your detected architecture.
- **Auto Finish**: Lists the exact `.exe` files with file sizes and automatically opens the **`release/`** folder.

## Option A: One-Click Auto Build for Windows 10 / 11 (Recommended)
1. Extract this ZIP folder to a short clean path (for example `C:\SmartSchool\`).
2. Double-click **`BUILD_WINDOWS_EXE.bat`**.
3. Wait until it finishes — your **`release/`** folder opens automatically with the ready `.exe` files.

## Option B: Windows 7 (32-bit / x86 / ia32) EXE Build
> Electron 23+ dropped Windows 7 support, so **Windows 7 32-bit** requires **Electron 22.3.27** (`ia32`) + the 32-bit Windows SQLite driver.

1. Extract this ZIP folder to `C:\SmartSchool\` on **any Windows 10/11 PC** (with Node.js LTS installed) or a Windows 7 SP1 PC with Node.
2. Double-click **`BUILD_WIN7_32BIT_EXE.bat`**.
3. Wait until it finishes — it automatically installs **Electron 22.3.27** + **32-bit Windows SQLite (`win32-ia32`)** and outputs both the **Installer** and **Portable `.exe`** into **`release-win7-32bit/`**.
4. Copy the `.exe` from **`release-win7-32bit/`** to your **Windows 7 32-bit** PC and run it.

## Option C: Manual Terminal Commands
Open Command Prompt (CMD) or PowerShell inside the extracted folder and run:
```bash
npm install
npm run electron:start   # Optional: test desktop app directly
npm run electron:build   # Build Windows x64 Installer & Portable .exe
```
*(For Windows 7 32-bit manually: `npm install --no-save electron@22.3.27`, fetch `win32-ia32` sqlite3 prebuild, then `npx electron-builder --win --ia32 --config.win.signAndEditExecutable=false`.)*

## Output Location
After completion, check the **`release/`** (or **`release-win7-32bit/`**) folder:
- `SmartSchool Accounts Manager Setup 1.0.0.exe` (Windows NSIS Installer)
- `SmartSchool Accounts Manager 1.0.0.exe` (Portable standalone Windows `.exe`)
