const { app, BrowserWindow, Menu, shell, dialog, session } = require('electron');
const Module = require('module');
const path = require('path');
const net = require('net');
const fs = require('fs');

// Electron 33 (Chromium 130) enables ThirdPartyStoragePartitioning and PartitionedCookies by default,
// which isolates Firebase Auth's hidden __/auth/iframe from the __/auth/handler popup on localhost
// and causes the popup to open and close immediately without completing sign-in.
app.commandLine.appendSwitch(
  'disable-features',
  'ThirdPartyStoragePartitioning,PartitionedCookies,BlockInsecurePrivateNetworkRequests'
);

let mainWindow = null;

function registerUnpackedNodeModules() {
  if (!app.isPackaged) return;
  const unpackedNM = path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules');
  if (fs.existsSync(unpackedNM)) {
    const existing = process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [];
    if (!existing.includes(unpackedNM)) {
      existing.unshift(unpackedNM);
      process.env.NODE_PATH = existing.join(path.delimiter);
      Module._initPaths();
    }
  }
}

function logStartupError(err) {
  const details = err && err.stack ? err.stack : String(err);
  try {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const logPath = path.join(userDataDir, 'startup-error.log');
    fs.writeFileSync(logPath, `[${new Date().toISOString()}]\n${details}\n`, 'utf8');
    return logPath;
  } catch (_) {
    return null;
  }
}

function showFatalError(title, err) {
  const logPath = logStartupError(err);
  const msg = (err && err.message ? err.message : String(err)) +
    (logPath ? `\n\nError log saved to:\n${logPath}` : '');
  console.error(title, err);
  try {
    dialog.showErrorBox(title, msg);
  } catch (_) {}
}

function findFreePort(preferredPort = 3842) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.listen(0, '127.0.0.1', () => {
        const port = fallback.address().port;
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

const http = require('http');

// Use a standard Firefox UA and strip Chromium Sec-CH-UA headers for Google sign-in hosts
// so accounts.google.com does not reject Electron's embedded Chromium with "This browser or app may not be secure".
const AUTH_FIREFOX_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

function getCleanUserAgent(ua) {
  return String(ua || '')
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*smartschool-accounts-manager\/[^\s]+/gi, '')
    .replace(/\s*SmartSchoolAccounts[^\s]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isGoogleAuthHost(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    if (
      host === 'accounts.google.com' ||
      host.startsWith('accounts.google.') ||
      host === 'consent.google.com' ||
      host === 'myaccount.google.com' ||
      host === 'accounts.youtube.com'
    ) {
      return true;
    }
    if (
      host.endsWith('.google.com') &&
      (
        pathname.startsWith('/o/oauth2/') ||
        pathname.startsWith('/signin/') ||
        pathname.startsWith('/ServiceLogin') ||
        pathname.startsWith('/AccountChooser') ||
        pathname.startsWith('/v3/signin/')
      )
    ) {
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

function isLocalAppUrl(url) {
  if (!url || url === 'about:blank' || url.startsWith('blob:')) return true;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    );
  } catch (_) {
    return false;
  }
}

function sanitizeUrlForLog(rawUrl) {
  if (!rawUrl) return 'empty';
  if (rawUrl === 'about:blank' || rawUrl.startsWith('blob:')) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch (_) {
    return 'invalid-url';
  }
}

function appendAuthLog(event, detail = '') {
  try {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    const logPath = path.join(userDataDir, 'auth-debug.log');
    const line = `[${new Date().toISOString()}] ${event}${detail ? ` | ${detail}` : ''}\n`;
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 65536) {
      fs.writeFileSync(logPath, line, 'utf8');
    } else {
      fs.appendFileSync(logPath, line, 'utf8');
    }
  } catch (_) {}
}

function isAuthPopupUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    if (
      host === 'accounts.google.com' ||
      host.startsWith('accounts.google.') ||
      host === 'consent.google.com' ||
      host === 'apis.google.com' ||
      host === 'oauth2.googleapis.com' ||
      host === 'accounts.youtube.com' ||
      host === 'myaccount.google.com'
    ) {
      return true;
    }
    if (
      host.endsWith('.google.com') &&
      (
        pathname.startsWith('/o/oauth2/') ||
        pathname.startsWith('/signin/') ||
        pathname.startsWith('/ServiceLogin') ||
        pathname.startsWith('/AccountChooser') ||
        pathname.startsWith('/v3/signin/')
      )
    ) {
      return true;
    }
    if (
      (host.endsWith('.firebaseapp.com') || host.endsWith('.web.app')) &&
      pathname.startsWith('/__/auth/')
    ) {
      return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

function checkLocalhostAvailable(port) {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: 'localhost', port, family: 4, path: '/api/health', timeout: 1500 },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function createAppWindow() {
  registerUnpackedNodeModules();

  const port = await findFreePort(3842);
  const userDataDir = app.getPath('userData');
  const dbFilePath = path.join(userDataDir, 'school_accounts.db');
  const distDir = path.join(__dirname, '..', 'dist');
  const bundledServerPath = path.join(distDir, 'server.cjs');

  if (!fs.existsSync(bundledServerPath)) {
    throw new Error(
      `Server bundle not found at: ${bundledServerPath}\nPlease run "npm run build" before packaging or starting Electron.`
    );
  }

  // Seed initial SQLite file from bundled copy if user's local DB doesn't exist yet (first run)
  if (!fs.existsSync(dbFilePath)) {
    const seededDb = path.join(__dirname, '..', 'school_accounts.db');
    if (fs.existsSync(seededDb)) {
      fs.mkdirSync(userDataDir, { recursive: true });
      fs.copyFileSync(seededDb, dbFilePath);
    }
  }

  process.env.NODE_ENV = 'production';
  process.env.ELECTRON_RUN = '1';
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(port);
  process.env.DB_PATH = dbFilePath;
  process.env.DIST_PATH = distDir;
  process.env.SKIP_AUTO_START = '1';

  const serverModule = require(bundledServerPath);
  registerServerCleanup(serverModule);
  if (typeof serverModule.startServer === 'function') {
    await serverModule.startServer();
  }

  // Strip Electron token from User-Agent at both app and session level before creating any window.
  // For Google sign-in hosts, send a consistent Firefox UA and strip Chromium Sec-CH-UA headers.
  const cleanUA = getCleanUserAgent(app.userAgentFallback);
  app.userAgentFallback = cleanUA;
  session.defaultSession.setUserAgent(cleanUA);

  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://*.google.com/*',
        'https://*.google.co.in/*',
        'https://*.google.co.uk/*',
        'https://*.google.ca/*',
        'https://*.google.com.au/*',
        'https://accounts.youtube.com/*'
      ]
    },
    (details, callback) => {
      if (isGoogleAuthHost(details.url)) {
        const headers = { ...details.requestHeaders };
        for (const key of Object.keys(headers)) {
          const lower = key.toLowerCase();
          if (lower.startsWith('sec-ch-ua') || lower === 'user-agent') {
            delete headers[key];
          }
        }
        headers['User-Agent'] = AUTH_FIREFOX_UA;
        callback({ requestHeaders: headers });
        return;
      }
      callback({ requestHeaders: details.requestHeaders });
    }
  );

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'SmartSchool Accounts Manager — Mr. Dalwinder Singh',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.webContents.setUserAgent(cleanUA);

  // Minimal clean desktop menu with Print & Reload shortcuts
  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        {
          label: 'Print Current Register',
          accelerator: 'CmdOrCtrl+P',
          click: () => {
            if (mainWindow) mainWindow.webContents.print();
          }
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ]);
  Menu.setApplicationMenu(menu);

  // Keep local pages, print popups, and Firebase/Google OAuth popups inside Electron
  // so window.opener stays intact (sending /__/auth/handler to external Chrome causes "The requested action is invalid.")
  // Omit parent: mainWindow so the OAuth popup behaves as a normal top-level popup window on Windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocalAppUrl(url)) {
      if (url && url !== 'about:blank') {
        appendAuthLog('popup:allow-local', sanitizeUrlForLog(url));
      }
      return { action: 'allow' };
    }
    if (isAuthPopupUrl(url)) {
      appendAuthLog('popup:allow-auth', sanitizeUrlForLog(url));
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          center: true,
          autoHideMenuBar: true,
          title: 'Sign in with Google — SmartSchool Accounts Manager',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false
          }
        }
      };
    }
    appendAuthLog('popup:external', sanitizeUrlForLog(url));
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Allow Firebase/Google OAuth redirect flows (no-popup fallback) to navigate inside mainWindow
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isLocalAppUrl(url)) {
      mainWindow.webContents.setUserAgent(cleanUA);
      return;
    }
    if (isAuthPopupUrl(url)) {
      if (isGoogleAuthHost(url)) {
        mainWindow.webContents.setUserAgent(AUTH_FIREFOX_UA);
      }
      appendAuthLog('main:auth-navigate', sanitizeUrlForLog(url));
      return;
    }
    appendAuthLog('main:block-navigate-external', sanitizeUrlForLog(url));
    event.preventDefault();
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('did-create-window', (childWindow, details) => {
    childWindow.setMenuBarVisibility(false);
    const initialUrl = (details && details.url) || '';
    childWindow.webContents.setUserAgent(isAuthPopupUrl(initialUrl) ? AUTH_FIREFOX_UA : cleanUA);
    appendAuthLog('popup:created', sanitizeUrlForLog(initialUrl));

    childWindow.webContents.on('did-navigate', (_e, url) => {
      appendAuthLog('popup:did-navigate', sanitizeUrlForLog(url));
    });
    childWindow.webContents.on('did-redirect-navigation', (_e, url) => {
      if (isGoogleAuthHost(url)) {
        childWindow.webContents.setUserAgent(AUTH_FIREFOX_UA);
      }
      appendAuthLog('popup:did-redirect', sanitizeUrlForLog(url));
    });
    childWindow.webContents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL) => {
      appendAuthLog(
        'popup:did-fail-load',
        `code=${errorCode} desc=${errorDescription} url=${sanitizeUrlForLog(validatedURL)}`
      );
    });
    childWindow.webContents.on('will-navigate', (event, url) => {
      if (isLocalAppUrl(url) || isAuthPopupUrl(url)) {
        if (isGoogleAuthHost(url)) {
          childWindow.webContents.setUserAgent(AUTH_FIREFOX_UA);
        }
        return;
      }
      appendAuthLog('popup:block-navigate-external', sanitizeUrlForLog(url));
      event.preventDefault();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
    });
    childWindow.on('closed', () => {
      appendAuthLog('popup:closed');
    });
    childWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isLocalAppUrl(url) || isAuthPopupUrl(url)) {
        appendAuthLog('popup:child-allow', sanitizeUrlForLog(url));
        return { action: 'allow' };
      }
      appendAuthLog('popup:child-external', sanitizeUrlForLog(url));
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url);
      }
      return { action: 'deny' };
    });
  });

  // Prefer http://localhost so Firebase Auth's default authorized domain "localhost" matches automatically
  const useLocalhost = await checkLocalhostAvailable(port);
  const appHost = useLocalhost ? 'localhost' : '127.0.0.1';
  const appUrl = `http://${appHost}:${port}/`;
  appendAuthLog('app:load-url', appUrl);
  await mainWindow.loadURL(appUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

process.on('uncaughtException', (err) => {
  showFatalError('SmartSchool Accounts Manager — Error', err);
});

let serverModuleRef = null;

function registerServerCleanup(mod) {
  serverModuleRef = mod;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(createAppWindow).catch((err) => {
    showFatalError('Failed to Launch SmartSchool Accounts Manager', err);
    app.quit();
  });

  app.on('before-quit', async () => {
    if (serverModuleRef) {
      try {
        if (typeof serverModuleRef.closeServer === 'function') {
          await serverModuleRef.closeServer();
        } else if (typeof serverModuleRef.closeDb === 'function') {
          await serverModuleRef.closeDb();
        }
      } catch (_) {}
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
