# SmartSchool Accounts Manager

A complete, production-ready, offline-first SmartSchool Accounts Manager application built with React, Vite, and SQLite, simulating an Electron desktop application architecture.

## Architecture

This application is built as a full-stack local application:
- **Frontend**: React (Vite) + Tailwind CSS + React Router
- **Backend**: Node.js + Express
- **Database**: SQLite3 (`school_accounts.db`)
- **IPC**: Uses HTTP REST API instead of traditional Electron IPC, allowing it to easily be packaged into Electron or run via a local lightweight server.

## Features

- **Double-Entry Accounting Engine**: Enforces debit = credit.
- **Traditional Registers**: Day Book, Cash Book, Bank Book, and General Ledger accurately representing physical school registers.
- **Voucher Entry**: Supports Receipt, Payment, Contra, and Journal vouchers.
- **Trial Balance**: Real-time checking of account balances.
- **Backup & Restore**: Download the local SQLite database from the Settings page.

## Running Locally

To run the application locally on your Windows/Mac/Linux machine:

1. **Install Dependencies**:
   \`\`\`bash
   npm install
   \`\`\`

2. **Run in Development Mode**:
   \`\`\`bash
   npm run dev
   \`\`\`
   This will start both the React frontend and the Express backend (via \`tsx server.ts\`).

3. **Build for Production**:
   \`\`\`bash
   npm run build
   \`\`\`
   This will bundle the React app into \`dist/\` and compile the Express server to \`dist/server.cjs\`.

4. **Start Production Server**:
   \`\`\`bash
   npm run start
   \`\`\`

## Electron Packaging

To package this as a true desktop app (e.g., using \`electron-builder\`):

1. Create a `main.js` script that spawns the Node.js Express server on an available port, then loads `http://localhost:<port>` into an `electron.BrowserWindow`.
2. Configure `electron-builder` to include the `dist/` and `server/` folders in the packaged output.
3. Replace the `download` backup endpoint with native Electron `dialog.showSaveDialog` calls.
