import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Purge any stale tokens left over in web storage
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('drive_access_token');
    sessionStorage.removeItem('drive_access_token');
    localStorage.removeItem('drive_token_saved_at');
  } catch {
    // ignore
  }
}

function buildDriveProvider(options?: {
  loginHint?: string;
  forceAccountChooser?: boolean;
  forceConsent?: boolean;
}) {
  const p = new GoogleAuthProvider();
  p.addScope('https://www.googleapis.com/auth/drive.file');
  const params: Record<string, string> = {};
  if (options?.forceAccountChooser || !options?.loginHint) {
    params.prompt = 'consent select_account';
  } else {
    params.login_hint = options.loginHint;
    if (options?.forceConsent) {
      params.prompt = 'consent';
    }
  }
  p.setCustomParameters(params);
  return p;
}

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const notifyDriveStateChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('drive-sync-state-changed'));
  }
};

export const markPendingDriveBackup = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('drive_pending_backup', '1');
    localStorage.setItem('drive_last_change_at', String(Date.now()));
    notifyDriveStateChanged();
  } catch {
    // ignore storage errors
  }
};

export const hasPendingDriveBackup = (): boolean => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('drive_pending_backup') === '1';
};

export const getLastDriveSyncAt = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('drive_last_sync_at');
};

export const clearCachedDriveToken = () => {
  cachedAccessToken = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem('drive_access_token');
    sessionStorage.removeItem('drive_access_token');
    localStorage.removeItem('drive_user_email');
    localStorage.removeItem('drive_user_name');
    localStorage.removeItem('drive_token_saved_at');
    localStorage.removeItem('drive_pending_backup');
    notifyDriveStateChanged();
  }
};

export const getStoredDriveUser = (): { email: string; displayName?: string } | null => {
  if (typeof window === 'undefined') return null;
  const email = localStorage.getItem('drive_user_email');
  if (!email) return null;
  return {
    email,
    displayName: localStorage.getItem('drive_user_name') || undefined,
  };
};

export function handleDriveApiError(status: number, errorText: string, action: string): never {
  let isScopeError = false;
  let isExpiredError = false;
  try {
    const json = JSON.parse(errorText);
    const reason = json?.error?.details?.[0]?.reason || json?.error?.errors?.[0]?.reason || '';
    const message = json?.error?.message || '';
    if (
      status === 403 &&
      (reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
       reason === 'insufficientPermissions' ||
       message.toLowerCase().includes('insufficient') ||
       message.toLowerCase().includes('scope'))
    ) {
      isScopeError = true;
    }
    if (status === 401 || reason === 'authError' || message.toLowerCase().includes('invalid credentials') || message.toLowerCase().includes('expired')) {
      isExpiredError = true;
    }
  } catch {
    if (errorText.includes('SCOPE_INSUFFICIENT') || errorText.includes('insufficient') || errorText.includes('scope')) {
      isScopeError = true;
    }
    if (status === 401) {
      isExpiredError = true;
    }
  }

  if (isScopeError) {
    cachedAccessToken = null;
    notifyDriveStateChanged();
    throw new Error('DRIVE_SCOPE_INSUFFICIENT: Google Drive का बैकअप लेने के लिए अनुमति (Permissions) की आवश्यकता है। कृपया "Connect Google Drive" बटन पर क्लिक करके अनुमति प्रदान करें।');
  }

  if (isExpiredError) {
    cachedAccessToken = null;
    notifyDriveStateChanged();
    throw new Error('DRIVE_TOKEN_EXPIRED: आपका Google सत्र समाप्त हो गया है। कृपया 1-Click Reconnect बटन पर क्लिक करके पुनः कनेक्ट करें।');
  }

  throw new Error(`Failed to ${action}: ${errorText}`);
}

// Initialize auth state listener.
export const initAuth = (
  onAuthSuccess?: (user: User | { email: string; displayName?: string }, token: string) => void,
  onAuthFailure?: (rememberedUser?: { email: string; displayName?: string } | null) => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (typeof window !== 'undefined' && user.email) {
        localStorage.setItem('drive_user_email', user.email);
        if (user.displayName) localStorage.setItem('drive_user_name', user.displayName);
      }
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        const remembered = user.email
          ? { email: user.email, displayName: user.displayName || undefined }
          : getStoredDriveUser();
        if (onAuthFailure) onAuthFailure(remembered);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure(getStoredDriveUser());
    }
  });
};

// Start Google sign-in (supports quick reconnect via login_hint or full account chooser)
export const googleSignIn = async (options?: {
  loginHint?: string;
  forceAccountChooser?: boolean;
  forceConsent?: boolean;
}): Promise<{ user: User; accessToken: string } | null> => {
  if (isSigningIn) {
    return null;
  }
  try {
    isSigningIn = true;
    const driveProvider = buildDriveProvider(options);
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Google Auth');
    }
    cachedAccessToken = credential.accessToken;
    if (typeof window !== 'undefined') {
      if (result.user.email) {
        localStorage.setItem('drive_user_email', result.user.email);
      }
      if (result.user.displayName) {
        localStorage.setItem('drive_user_name', result.user.displayName);
      }
      if (localStorage.getItem('autoSyncEnabled') !== 'false') {
        localStorage.setItem('autoSyncEnabled', 'true');
      }
      notifyDriveStateChanged();
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    const code = error?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      console.warn('Google sign-in popup dismissed:', code);
    } else {
      console.error('Sign in error:', error);
    }
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Alternative popup-free Google sign-in (fallback for Electron desktop EXE)
export const googleSignInRedirect = async (options?: {
  loginHint?: string;
  forceAccountChooser?: boolean;
  forceConsent?: boolean;
}): Promise<void> => {
  isSigningIn = true;
  try {
    const driveProvider = buildDriveProvider(options);
    await signInWithRedirect(auth, driveProvider);
  } catch (error: any) {
    isSigningIn = false;
    console.error('Redirect sign in error:', error);
    throw error;
  }
};

// Complete a pending redirect sign-in on mount, keeping access token strictly in memory
export const completeRedirectSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await getRedirectResult(auth);
    if (!result) return null;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Google redirect sign-in');
    }
    cachedAccessToken = credential.accessToken;
    if (typeof window !== 'undefined') {
      if (result.user.email) {
        localStorage.setItem('drive_user_email', result.user.email);
      }
      if (result.user.displayName) {
        localStorage.setItem('drive_user_name', result.user.displayName);
      }
      if (localStorage.getItem('autoSyncEnabled') !== 'false') {
        localStorage.setItem('autoSyncEnabled', 'true');
      }
      notifyDriveStateChanged();
    }
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Redirect result error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logout = async () => {
  try {
    await auth.signOut();
  } catch (e) {
    console.error('Logout error:', e);
  }
  clearCachedDriveToken();
};

// Drive Sync Functions
async function getOrCreateBackupFolder(accessToken: string): Promise<string> {
  const folderName = 'SmartSchool Accounts Manager Backups';
  const q = encodeURIComponent(`name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`;
  
  const searchRes = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    handleDriveApiError(searchRes.status, errText, 'search for backup folder');
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Folder not found, let's create it
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    handleDriveApiError(createRes.status, errText, 'create backup folder');
  }

  const createData = await createRes.json();
  return createData.id;
}

export async function backupToDrive(accessToken: string): Promise<any> {
  // 1. Fetch current local DB backup from our server
  const dbResponse = await fetch('/api/backup');
  if (!dbResponse.ok) {
    throw new Error('Failed to download local database backup');
  }
  const dbBlob = await dbResponse.blob();

  // 2. Get or create dedicated folder
  const folderId = await getOrCreateBackupFolder(accessToken);

  // 3. Upload to Google Drive using multipart upload
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const metadata = {
    name: `SchoolAccounts_Backup_${timestamp}.db`,
    mimeType: 'application/octet-stream',
    description: 'SmartSchool Accounts Manager SQLite Database Backup',
    parents: [folderId]
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', dbBlob);

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text();
    handleDriveApiError(res.status, errText, 'upload backup file to Google Drive');
  }

  return await res.json();
}

export async function listBackupsFromDrive(accessToken: string): Promise<any[]> {
  try {
    const folderId = await getOrCreateBackupFolder(accessToken);
    const q = encodeURIComponent(`'${folderId}' in parents and name contains 'SchoolAccounts_Backup_' and trashed = false`);
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=files(id,name,mimeType,createdTime,size)`;
    
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      handleDriveApiError(res.status, errText, 'fetch backups from Google Drive');
    }

    const data = await res.json();
    return data.files || [];
  } catch (e: any) {
    // If it's a scope or expired error, don't fallback silently, rethrow so UI alerts user to reconnect
    if (e.message?.includes('DRIVE_SCOPE_INSUFFICIENT') || e.message?.includes('DRIVE_TOKEN_EXPIRED')) {
      throw e;
    }
    console.error('Error listing backups:', e);
    // Fallback if folder creation/search fails, try listing by name anywhere under drive.file
    const q = encodeURIComponent("name contains 'SchoolAccounts_Backup_' and trashed = false");
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&fields=files(id,name,mimeType,createdTime,size)`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) {
      const errText = await res.text();
      handleDriveApiError(res.status, errText, 'fetch backups from Google Drive');
    }
    const data = await res.json();
    return data.files || [];
  }
}

export async function restoreFromDrive(accessToken: string, fileId: string): Promise<boolean> {
  // 1. Fetch binary database from Google Drive
  const driveRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!driveRes.ok) {
    const errText = await driveRes.text();
    handleDriveApiError(driveRes.status, errText, 'download backup file from Google Drive');
  }

  const dbBuffer = await driveRes.arrayBuffer();

  // 2. Send the binary data to our local restore API
  const localRes = await fetch('/api/restore', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
    },
    body: dbBuffer,
  });

  if (!localRes.ok) {
    const errData = await localRes.json();
    throw new Error(errData.error || 'Failed to restore database to server');
  }

  return true;
}

export async function deleteBackupFromDrive(accessToken: string, fileId: string): Promise<boolean> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    handleDriveApiError(res.status, errText, 'delete backup file from Google Drive');
  }

  return true;
}

let lastBackupTime = 0;
let isBackingUpAutomatically = false;
let autoBackupTimer: ReturnType<typeof setTimeout> | null = null;
let listenerRegistered = false;

export async function autoBackupIfEnabled(
  onStateChange?: (syncing: boolean) => void,
  options?: { force?: boolean }
) {
  if (typeof window === 'undefined') return;
  if (localStorage.getItem('autoSyncEnabled') !== 'true') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!cachedAccessToken) return;
  if (isBackingUpAutomatically) return;

  const now = Date.now();
  const hasPending = hasPendingDriveBackup();
  const minCooldownMs = hasPending ? 60000 : 300000;
  if (!options?.force && now - lastBackupTime < minCooldownMs) {
    return;
  }

  isBackingUpAutomatically = true;
  if (onStateChange) onStateChange(true);

  try {
    console.log('Triggering automatic background sync to Google Drive...');
    await backupToDrive(cachedAccessToken);
    lastBackupTime = Date.now();
    localStorage.removeItem('drive_pending_backup');
    localStorage.setItem('drive_last_sync_at', new Date().toISOString());
    notifyDriveStateChanged();
    console.log('Automatic background sync completed successfully.');
  } catch (e) {
    console.warn('Automatic background sync paused:', e);
  } finally {
    isBackingUpAutomatically = false;
    if (onStateChange) onStateChange(false);
  }
}

export function notifyLocalDataChanged() {
  if (typeof window === 'undefined') return;
  markPendingDriveBackup();
  window.dispatchEvent(new CustomEvent('local-db-changed'));
}

export function installAutoBackupInterceptor(onStateChange?: (syncing: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (listenerRegistered) return () => {};
  listenerRegistered = true;

  const onLocalDbChanged = () => {
    if (autoBackupTimer) clearTimeout(autoBackupTimer);
    autoBackupTimer = setTimeout(() => {
      autoBackupIfEnabled(onStateChange);
    }, 15000);
  };

  window.addEventListener('local-db-changed', onLocalDbChanged);
  return () => {
    window.removeEventListener('local-db-changed', onLocalDbChanged);
    listenerRegistered = false;
  };
}
