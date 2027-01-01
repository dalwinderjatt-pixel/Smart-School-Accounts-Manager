import React, { useState, useEffect } from 'react';
import { Download, Upload, Cloud, Lock, RefreshCw, Trash2, CheckCircle, Database, FileCode, ShieldCheck, AlertTriangle, Monitor } from 'lucide-react';
import { FinancialYear } from '../types';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../utils/dateUtils';
import { 
  googleSignIn, 
  googleSignInRedirect,
  completeRedirectSignIn,
  logout as googleLogout, 
  initAuth, 
  backupToDrive, 
  listBackupsFromDrive, 
  restoreFromDrive, 
  deleteBackupFromDrive,
  clearCachedDriveToken,
  autoBackupIfEnabled,
  hasPendingDriveBackup,
  getLastDriveSyncAt,
  getStoredDriveUser,
  notifyDriveStateChanged,
  notifyLocalDataChanged
} from '../lib/drive';
import { cacheAndBroadcastSchoolProfile, fetchSchoolProfile, getPrintSignPrefs, savePrintSignPrefs } from '../utils/schoolProfile';

export default function Settings() {
  const [fys, setFys] = useState<FinancialYear[]>([]);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [startYear, setStartYear] = useState('');
  const [carryBalances, setCarryBalances] = useState(true);

  // Accounts Management
  const [accounts, setAccounts] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any>(null);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accGroupId, setAccGroupId] = useState('');
  const [accError, setAccError] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<any>(null);
  const [deleteError, setDeleteError] = useState('');

  // School & Administrator Profile
  const [schoolName, setSchoolName] = useState('');
  const [adminName, setAdminName] = useState('Accountant');
  const [principalName, setPrincipalName] = useState('');
  const [managerName, setManagerName] = useState('');
  const [schoolAddress, setSchoolAddress] = useState('');
  const [schoolPhone, setSchoolPhone] = useState('');
  const [schoolEmail, setSchoolEmail] = useState('');
  const [includeDevCreditInPrint, setIncludeDevCreditInPrint] = useState(() => Boolean(getPrintSignPrefs().includeDevCredit));
  const [savingSchool, setSavingSchool] = useState(false);

  // Opening Balance States
  const [allAccounts, setAllAccounts] = useState<any[]>([]);
  const [editingOpBalAccount, setEditingOpBalAccount] = useState<any>(null);
  const [opBalAmount, setOpBalAmount] = useState('0');
  const [opBalType, setOpBalType] = useState<'Dr' | 'Cr'>('Dr');
  const [opBalError, setOpBalError] = useState('');

  // Backup & Health Stats
  const [backupStats, setBackupStats] = useState<{
    fileSize: number;
    lastModified: string;
    vouchers: number;
    entries: number;
    accounts: number;
    financialYears: number;
  } | null>(null);

  // Google Drive Sync States
  const [driveUser, setDriveUser] = useState<any>(() => getStoredDriveUser());
  const [driveToken, setDriveToken] = useState<string>('');
  const [driveBackups, setDriveBackups] = useState<any[]>([]);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [driveActionError, setDriveActionError] = useState('');
  const [driveSuccess, setDriveSuccess] = useState('');
  const [needsConsentRetry, setNeedsConsentRetry] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState<string | null>(null);
  const isElectronApp = typeof window !== 'undefined' && Boolean((window as any).electronDesktop?.isElectron);
  const [autoSync, setAutoSync] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('autoSyncEnabled') === 'true';
    }
    return false;
  });

  const handleAutoSyncToggle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    setAutoSync(checked);
    localStorage.setItem('autoSyncEnabled', checked ? 'true' : 'false');
    notifyDriveStateChanged();
    if (checked) {
      await autoBackupIfEnabled(undefined, { force: true });
      setDriveSuccess('Automatic background backup enabled! Changes made online or offline will auto-sync to your Google Drive.');
    } else {
      setDriveSuccess('Automatic background backup disabled.');
    }
  };

  const loadFys = () => {
    fetch('/api/financial-years').then(r => r.json()).then(setFys).catch(console.error);
  };
  const loadAccounts = () => {
    fetch('/api/accounts/expense-income').then(r => r.json()).then(setAccounts).catch(console.error);
  };
  const loadGroups = () => {
    fetch('/api/account-groups?all=1').then(r => r.json()).then(setGroups).catch(console.error);
  };
  const loadAllAccounts = () => {
    fetch('/api/accounts').then(r => r.json()).then(setAllAccounts).catch(console.error);
  };
  const loadBackupStats = () => {
    fetch('/api/backup/stats').then(r => r.json()).then(setBackupStats).catch(console.error);
  };
  const loadSchoolProfile = async () => {
    const profile = await fetchSchoolProfile();
    setSchoolName(profile.name || '');
    setAdminName(profile.accountant_name || 'Accountant');
    setPrincipalName(profile.principal_name || '');
    setManagerName(profile.manager_name || '');
    setSchoolAddress(profile.address || '');
    setSchoolPhone(profile.phone || '');
    setSchoolEmail(profile.email || '');
  };

  useEffect(() => {
    loadFys();
    loadAccounts();
    loadGroups();
    loadAllAccounts();
    loadBackupStats();
    loadSchoolProfile();

    let cancelled = false;

    // Initialize Google Drive Auth Listener
    const unsubscribe = initAuth(
      (user, token) => {
        if (cancelled) return;
        setDriveUser(user);
        setDriveToken(token);
        loadBackupsList(token);
      },
      (rememberedUser) => {
        if (cancelled) return;
        setDriveUser(rememberedUser || null);
        setDriveToken('');
        setDriveBackups([]);
      }
    );

    // Complete pending redirect sign-in if returning from no-popup login flow
    completeRedirectSignIn()
      .then(async (result) => {
        if (cancelled || !result) return;
        setDriveUser(result.user);
        setDriveToken(result.accessToken);
        const autoOn = localStorage.getItem('autoSyncEnabled') === 'true';
        setAutoSync(autoOn);
        setDriveSuccess('Google Drive connected successfully with automatic backup enabled!');
        if (autoOn) {
          await autoBackupIfEnabled(undefined, { force: true });
        }
        loadBackupsList(result.accessToken);
      })
      .catch((e: any) => {
        if (cancelled) return;
        console.error('Redirect sign-in completion error:', e);
        setDriveActionError(formatDriveAuthError(e));
      });

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const isScopeError = (msg: string) => {
    return (
      msg.includes('DRIVE_SCOPE_INSUFFICIENT') ||
      msg.includes('INSUFFICIENT') ||
      msg.includes('insufficient') ||
      msg.includes('scope') ||
      msg.includes('403') ||
      msg.includes('DRIVE_TOKEN_EXPIRED')
    );
  };

  const loadBackupsList = async (token: string) => {
    if (!token) return;
    setIsDriveLoading(true);
    setDriveActionError('');
    try {
      const list = await listBackupsFromDrive(token);
      setDriveBackups(list);
      setNeedsConsentRetry(false);
    } catch (e: any) {
      if (isScopeError(e.message || '')) {
        setDriveToken('');
        setDriveBackups([]);
        setNeedsConsentRetry(true);
        setDriveActionError(
          'Google Drive एक्सेस करने की अनुमति (Permissions) आवश्यक है। कृपया नीचे दिए गए Reconnect बटन पर क्लिक करके अनुमति दें।'
        );
      } else {
        console.warn('Notice in loadBackupsList:', e.message || e);
        setDriveActionError(e.message || 'Failed to load backups list from Google Drive');
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const formatDriveAuthError = (e: any): string => {
    const code = e?.code ? ` (Error Code: ${e.code})` : '';
    const msg = String(e?.message || '');
    if (e?.code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
      return isElectronApp
        ? `लॉगिन विंडो पूरा होने से पहले बंद हो गई। कृपया पुनः प्रयास करें या नीचे दिए गए "Alternative Login (No Popup / Redirect)" बटन का उपयोग करें। (Sign-in window closed before completion.)${code}`
        : `गूगल लॉगिन विंडो पूरा होने से पहले बंद हो गई। कृपया "Connect Google Drive" पर क्लिक करके लॉगिन पूरा होने तक विंडो खुली रखें और ब्राउज़र में Pop-ups Allow करें। (Sign-in window closed before completion.)${code}`;
    }
    if (e?.code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
      return `एक साथ कई लॉगिन रिक्वेस्ट भेजने के कारण पिछला रिक्वेस्ट रद्द हो गया। कृपया एक सेकंड रुककर फिर से प्रयास करें। (Multiple sign-in requests detected.)${code}`;
    }
    if (e?.code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return isElectronApp
        ? `लॉगिन पॉपअप ब्लॉक हो गया है। कृपया नीचे दिए गए "Alternative Login (No Popup / Redirect)" बटन का उपयोग करें। (Popup blocked.)${code}`
        : `ब्राउज़र ने गूगल लॉगिन पॉपअप ब्लॉक कर दिया है। कृपया ब्राउज़र एड्रेस बार से Pop-ups Allow करें और पुनः प्रयास करें। (Popup blocked.)${code}`;
    }
    if (e?.code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return `यह लोकल डोमेन Firebase Authorized Domains में शामिल नहीं है। कृपया ऐप को अपडेटेड EXE से खोलें या Firebase Console में localhost जोड़ें। (Domain not authorized in Firebase Auth.)${code}`;
    }
    if (e?.code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
      return `इंटरनेट कनेक्शन उपलब्ध नहीं है या Google सर्वर से संपर्क नहीं हो पाया। कृपया इंटरनेट चेक करें और पुनः प्रयास करें। (Network error while connecting to Google.)${code}`;
    }
    return `${msg || 'Google Sign-In failed'}${code}`;
  };

  const handleDriveConnect = async (forceAccountChooser = false) => {
    if (isDriveLoading) return;
    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      const result = await googleSignIn({
        loginHint: !forceAccountChooser ? driveUser?.email : undefined,
        forceAccountChooser,
        forceConsent: needsConsentRetry,
      });
      if (result) {
        setNeedsConsentRetry(false);
        setDriveUser(result.user);
        setDriveToken(result.accessToken);
        const autoOn = localStorage.getItem('autoSyncEnabled') === 'true';
        setAutoSync(autoOn);
        const hadPending = hasPendingDriveBackup();
        if (autoOn && (hadPending || !getLastDriveSyncAt())) {
          await autoBackupIfEnabled(undefined, { force: true });
          setDriveSuccess(
            hadPending
              ? 'Google Drive connected! Offline pending changes backed up automatically.'
              : 'Google Drive connected & automatic backup saved!'
          );
        } else {
          setDriveSuccess('Google Drive connected successfully with automatic backup enabled!');
        }
        await loadBackupsList(result.accessToken);
      }
    } catch (e: any) {
      const code = e?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        console.warn('Google sign-in popup dismissed:', code);
      } else {
        console.error('Sign-in error details:', e);
      }
      setDriveActionError(formatDriveAuthError(e));
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleDriveRedirectConnect = async (forceAccountChooser = false) => {
    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      await googleSignInRedirect({
        loginHint: !forceAccountChooser ? driveUser?.email : undefined,
        forceAccountChooser,
        forceConsent: needsConsentRetry,
      });
    } catch (e: any) {
      console.error('Redirect sign-in error details:', e);
      setDriveActionError(formatDriveAuthError(e));
      setIsDriveLoading(false);
    }
  };

  const handleDriveDisconnect = async () => {
    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      clearCachedDriveToken();
      await googleLogout();
      setDriveUser(null);
      setDriveToken('');
      setDriveBackups([]);
      setDriveSuccess('Google Drive disconnected.');
    } catch (e: any) {
      setDriveActionError(e.message || 'Logout failed');
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleBackupToDrive = async () => {
    if (!driveToken) return;
    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      await backupToDrive(driveToken);
      setDriveSuccess('Database successfully backed up to your Google Drive!');
      await loadBackupsList(driveToken);
    } catch (e: any) {
      if (isScopeError(e.message || '')) {
        setDriveActionError(
          'Google Drive एक्सेस करने की अनुमति (Permissions) समाप्त या अधूरी है। कृपया नीचे दिए गए "Re-grant Permissions" बटन पर क्लिक करें।'
        );
      } else {
        setDriveActionError(e.message || 'Backup failed');
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleRestoreFromDrive = async (fileId: string, fileName: string) => {
    if (!driveToken) return;
    const confirmed = window.confirm(
      `Warning: Are you sure you want to restore the database from the backup "${fileName}"? This will overwrite your current database with the backup data. This action is irreversible.`
    );
    if (!confirmed) return;

    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      await restoreFromDrive(driveToken, fileId);
      setDriveSuccess('Database restored successfully from Google Drive! Please refresh or navigate to update your view.');
      // Reload lists
      loadFys();
      loadAccounts();
      loadGroups();
      loadAllAccounts();
    } catch (e: any) {
      if (isScopeError(e.message || '')) {
        setDriveActionError('Google Drive एक्सेस करने की अनुमति आवश्यक है। कृपया Re-grant Permissions बटन पर क्लिक करके अनुमति दें।');
      } else {
        setDriveActionError(e.message || 'Restore failed');
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleDeleteFromDrive = async (fileId: string) => {
    if (!driveToken) return;
    const confirmed = window.confirm('Are you sure you want to delete this backup file from your Google Drive?');
    if (!confirmed) return;

    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      await deleteBackupFromDrive(driveToken, fileId);
      setDriveSuccess('Backup file deleted from Google Drive.');
      await loadBackupsList(driveToken);
    } catch (e: any) {
      if (isScopeError(e.message || '')) {
        setDriveActionError('Google Drive एक्सेस करने की अनुमति आवश्यक है। कृपया Re-grant Permissions बटन पर क्लिक करें।');
      } else {
        setDriveActionError(e.message || 'Delete failed');
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const saveToLocalComputer = async (
    blob: Blob,
    filename: string,
    description: string,
    mimeType: string,
    ext: string
  ): Promise<'picker' | 'download' | 'cancelled'> => {
    const picker = (window as any).showSaveFilePicker;
    const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
    if (typeof picker === 'function' && isTopWindow) {
      try {
        const handle = await picker({
          suggestedName: filename,
          types: [
            {
              description,
              accept: { [mimeType]: [ext] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return 'picker';
      } catch (err: any) {
        if (err?.name === 'AbortError') return 'cancelled';
        // Fallback to standard download if picker fails
      }
    }
    triggerBlobDownload(blob, filename);
    return 'download';
  };

  const handleDownloadDbBackup = async () => {
    setDriveActionError('');
    setDriveSuccess('');
    try {
      const res = await fetch('/api/backup', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to download .db backup');
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error('Authentication page intercepted download. Please refresh this app tab and try again.');
      }
      const blob = await res.blob();
      const fname = `SchoolAccounts_Backup_${new Date().toISOString().split('T')[0]}.db`;
      const mode = await saveToLocalComputer(blob, fname, 'SQLite Database Backup', 'application/octet-stream', '.db');
      if (mode !== 'cancelled') {
        setDriveSuccess(`Local backup saved on computer: ${fname}`);
      }
    } catch (e: any) {
      setDriveActionError(e.message || 'Failed to download SQLite backup');
    }
  };

  const handleDownloadJsonBackup = async () => {
    setDriveActionError('');
    setDriveSuccess('');
    try {
      const res = await fetch('/api/backup/json', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to download .json backup');
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error('Authentication page intercepted download. Please refresh this app tab and try again.');
      }
      const blob = await res.blob();
      const fname = `SchoolAccounts_DataBackup_${new Date().toISOString().split('T')[0]}.json`;
      const mode = await saveToLocalComputer(blob, fname, 'JSON Data Backup', 'application/json', '.json');
      if (mode !== 'cancelled') {
        setDriveSuccess(`Local backup saved on computer: ${fname}`);
      }
    } catch (e: any) {
      setDriveActionError(e.message || 'Failed to download JSON backup');
    }
  };

  const handleSaveToComputerAndDrive = async () => {
    setDriveActionError('');
    setDriveSuccess('');
    setIsDriveLoading(true);
    try {
      // 1. Save locally to computer
      const res = await fetch('/api/backup', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to prepare database backup');
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error('Authentication page intercepted download. Please refresh this app tab and try again.');
      }
      const blob = await res.blob();
      const fname = `SchoolAccounts_Backup_${new Date().toISOString().split('T')[0]}.db`;
      const localMode = await saveToLocalComputer(blob, fname, 'SQLite Database Backup', 'application/octet-stream', '.db');

      // 2. Upload to Google Drive if connected
      if (driveToken) {
        await backupToDrive(driveToken);
        await loadBackupsList(driveToken);
        setDriveSuccess(
          localMode === 'cancelled'
            ? 'Backup uploaded to Google Drive! (Local save was cancelled.)'
            : `Data saved on BOTH Local Computer (${fname}) and Google Drive! (डेटा कंप्यूटर और Google Drive दोनों पर सुरक्षित सेव हो गया।)`
        );
      } else {
        setDriveSuccess(
          localMode === 'cancelled'
            ? 'Local save cancelled. Connect Google Drive on the right to save to cloud.'
            : `Data saved on Local Computer (${fname}). Google Drive पर भी सेव करने के लिए दाईं तरफ "Connect Google Drive" बटन पर क्लिक करें।`
        );
      }
    } catch (e: any) {
      if (isScopeError(e.message || '')) {
        setDriveActionError('Local backup saved, lekin Google Drive permission आवश्यक है। कृपया "Connect Google Drive" पर क्लिक करके अनुमति दें।');
      } else {
        setDriveActionError(e.message || 'Dual backup failed');
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleVerifiedZipDownload = async (endpoint: string, fallbackName: string, key: string) => {
    setDownloadingZip(key);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      const res = await fetch(`${endpoint}?format=base64`, {
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error('Session authentication interrupted the download. Please reload the app tab and click Download again.');
      }
      if (!res.ok) {
        throw new Error(`Export failed with HTTP ${res.status}`);
      }
      const payload = await res.json();
      if (!payload || typeof payload.base64 !== 'string') {
        throw new Error('Invalid ZIP payload received from server.');
      }
      const binaryStr = atob(payload.base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      // Verify genuine PKZIP magic bytes (0x50 0x4B = "PK") so HTML/Cookie-Check pages can never pass
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        throw new Error('Downloaded bytes are not a valid ZIP archive. Blocked to prevent saving an auth page.');
      }
      const blob = new Blob([bytes], { type: 'application/zip' });
      triggerBlobDownload(blob, payload.filename || fallbackName);
      setDriveSuccess(`Verified ZIP downloaded: ${payload.filename || fallbackName} (${(bytes.length / 1024).toFixed(1)} KB)`);
    } catch (e: any) {
      setDriveActionError(e.message || 'Failed to export ZIP archive');
    } finally {
      setDownloadingZip(null);
    }
  };

  const saveSchoolProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setDriveActionError('');
    setDriveSuccess('');
    if (!schoolName.trim()) {
      setDriveActionError('School name is required (स्कूल का नाम आवश्यक है)');
      return;
    }
    setSavingSchool(true);
    try {
      const res = await fetch('/api/school', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: schoolName.trim(),
          accountant_name: adminName.trim() || 'Accountant',
          principal_name: principalName.trim(),
          manager_name: managerName.trim(),
          address: schoolAddress.trim(),
          phone: schoolPhone.trim(),
          email: schoolEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDriveActionError(data.error || 'Failed to save school profile');
      } else {
        cacheAndBroadcastSchoolProfile(data.school);
        const currentPrefs = getPrintSignPrefs();
        savePrintSignPrefs({
          ...currentPrefs,
          includeDevCredit: includeDevCreditInPrint,
        });
        setDriveSuccess('School Name, Administrator Name, Principal & Manager details updated! (स्कूल एवं एडमिन विवरण सेव हो गए)');
        notifyLocalDataChanged();
      }
    } catch {
      setDriveActionError('Network error while saving school profile');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleToggleDevCreditInPrint = (checked: boolean) => {
    setIncludeDevCreditInPrint(checked);
    const currentPrefs = getPrintSignPrefs();
    savePrintSignPrefs({
      ...currentPrefs,
      includeDevCredit: checked,
    });
    setDriveSuccess(
      checked
        ? 'Print & Preview में "Designed and Developed by : Mr. Dalwinder Singh" चालू कर दिया गया है।'
        : 'Print & Preview से "Designed and Developed by : Mr. Dalwinder Singh" हटा दिया गया है।'
    );
  };

  const saveAccount = async () => {
    if (savingAccount) return;
    setAccError('');
    if (!accName.trim() || !accGroupId) return setAccError('Name and Group are required');
    setSavingAccount(true);
    try {
      const url = editingAccount ? `/api/accounts/${editingAccount.id}` : '/api/accounts';
      const method = editingAccount ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: accName.trim(),
          group_id: parseInt(accGroupId, 10),
          ...(editingAccount ? { code: accCode.trim() } : {}),
        }),
      });
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }
      if (res.ok && data.success) {
        setShowAccountModal(false);
        loadAccounts();
        loadAllAccounts();
        setDriveSuccess(editingAccount ? 'Account updated successfully!' : 'New account created successfully!');
        notifyLocalDataChanged();
      } else {
        setAccError(data.error || `Failed to save account (${res.status})`);
      }
    } catch (err: any) {
      setAccError(err?.message ? `Error saving account: ${err.message}` : 'Error saving account');
    } finally {
      setSavingAccount(false);
    }
  };

  const deleteAccount = (acc: any) => {
    setAccountToDelete(acc);
    setDeleteError('');
  };

  const confirmDeleteAccount = async () => {
    if (!accountToDelete) return;
    try {
      const res = await fetch(`/api/accounts/${accountToDelete.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setAccountToDelete(null);
        loadAccounts();
        loadAllAccounts();
        notifyLocalDataChanged();
      } else {
        setDeleteError(data.error || 'Failed to delete account');
      }
    } catch (e) {
      setDeleteError('Error deleting account');
    }
  };

  const saveOpeningBalance = async () => {
    setOpBalError('');
    if (!editingOpBalAccount) return;
    const amount = parseFloat(opBalAmount);
    if (isNaN(amount) || amount < 0) {
      return setOpBalError('Please enter a valid amount');
    }
    try {
      const res = await fetch(`/api/accounts/${editingOpBalAccount.id}/opening-balance`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opening_balance: amount,
          opening_balance_type: opBalType
        })
      });
      const data = await res.json();
      if (data.success) {
        setEditingOpBalAccount(null);
        loadAllAccounts();
        loadAccounts();
        notifyLocalDataChanged();
      } else {
        setOpBalError(data.error || 'Failed to save opening balance');
      }
    } catch (e) {
      setOpBalError('Error saving opening balance');
    }
  };

  const handleActivateFy = async (fyId: number) => {
    try {
      const res = await fetch(`/api/financial-years/${fyId}/activate`, { method: 'PUT' });
      const data = await res.json();
      if (data.success) {
        setDriveSuccess('सत्र सफलतापूर्वक बदल दिया गया है! (Financial year activated successfully!)');
        loadFys();
        loadAllAccounts();
        loadAccounts();
        window.location.reload();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const submitNewSession = async () => {
    if (!sessionName || !startYear) return;
    const year = parseInt(startYear, 10);
    if (isNaN(year)) return;
    
    const endYear = year + 1;
    const payload = {
      name: sessionName,
      startDate: `${year}-04-01`,
      endDate: `${endYear}-03-31`
    };
    
    try {
      const url = carryBalances ? '/api/financial-years/transfer' : '/api/financial-years';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setShowSessionModal(false);
        setSessionName('');
        setStartYear('');
        setDriveSuccess(
          carryBalances 
            ? 'सत्र सफलतापूर्वक ट्रांसफर किया गया! प्रारंभिक शेष ले जाए गए हैं। (Session transferred successfully! Opening balances carried forward.)'
            : 'नया सत्र सफलतापूर्वक बनाया गया! (New session created successfully!)'
        );
        loadFys();
        loadAllAccounts();
        loadAccounts();
        notifyLocalDataChanged();
        window.location.reload();
      } else if (data.error) {
        setDriveActionError(data.error);
      }
    } catch (e) {
      console.error(e);
      setDriveActionError('Failed to create/transfer financial year');
    }
  };

  const handleLocalRestoreClick = () => {
    document.getElementById('local-restore-input')?.click();
  };

  const handleLocalRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isJson = file.name.endsWith('.json');
    const isDb = file.name.endsWith('.db');

    if (!isJson && !isDb) {
      setDriveActionError('कृपया केवल .json या .db बैकअप फाइल चुनें। (Please select a valid .json or .db backup file.)');
      e.target.value = '';
      return;
    }

    if (isJson) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const voucherCount = parsed?.summary?.vouchers ?? parsed?.data?.vouchers?.length ?? 'उपलब्ध';
        const accountCount = parsed?.summary?.accounts ?? parsed?.data?.accounts?.length ?? 'उपलब्ध';

        const confirmed = window.confirm(
          `चेतावनी (Warning): क्या आप "${file.name}" से डेटाबेस को रिस्टोर करना चाहते हैं?\n\n` +
          `पहचाने गए रिकॉर्ड्स (Detected Records):\n` +
          `- कुल खाते (Accounts): ${accountCount}\n` +
          `- कुल वाउचर्स (Vouchers): ${voucherCount}\n\n` +
          `यह आपके वर्तमान डेटाबेस को इस बैकअप से बदल देगा। क्या आप जारी रखना चाहते हैं? (This will overwrite current data. Continue?)`
        );
        if (!confirmed) {
          e.target.value = '';
          return;
        }

        setIsDriveLoading(true);
        setDriveActionError('');
        setDriveSuccess('');

        const res = await fetch('/api/restore/json', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: text,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to restore JSON database');
        }

        setDriveSuccess(`डेटाबेस सफलतापूर्वक रिस्टोर हो गया! (${data.message || 'JSON backup restored successfully!'})`);
        loadFys();
        loadAccounts();
        loadGroups();
        loadAllAccounts();
        loadBackupStats();
      } catch (err: any) {
        setDriveActionError(err.message || 'Failed to parse or restore JSON backup');
      } finally {
        setIsDriveLoading(false);
        e.target.value = '';
      }
      return;
    }

    const confirmed = window.confirm(
      `चेतावनी (Warning): क्या आप SQLite डेटाबेस फाइल "${file.name}" से रिस्टोर करना चाहते हैं? यह वर्तमान डेटाबेस को पूरी तरह बदल देगा। (This action is irreversible.)`
    );
    if (!confirmed) {
      e.target.value = '';
      return;
    }

    setIsDriveLoading(true);
    setDriveActionError('');
    setDriveSuccess('');
    try {
      const buffer = await file.arrayBuffer();
      const localRes = await fetch('/api/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: buffer,
      });

      if (!localRes.ok) {
        const errData = await localRes.json();
        throw new Error(errData.error || 'Failed to restore database');
      }

      setDriveSuccess('डेटाबेस सफलतापूर्वक रिस्टोर हो गया! (Database successfully restored from local backup!)');
      loadFys();
      loadAccounts();
      loadGroups();
      loadAllAccounts();
      loadBackupStats();
    } catch (e: any) {
      setDriveActionError(e.message || 'Local restore failed');
    } finally {
      setIsDriveLoading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="flex flex-1 flex-col relative">
      {showSessionModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] p-6 max-w-sm w-full">
            <h3 className="font-bold text-[#141414] uppercase tracking-widest text-xs mb-4">New Session</h3>
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Session Name</label>
                <input 
                  type="text" 
                  value={sessionName}
                  onChange={e => setSessionName(e.target.value)}
                  placeholder="e.g. 2027-28"
                  className="w-full border border-[#141414] border-opacity-20 p-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Start Year</label>
                <input 
                  type="number" 
                  value={startYear}
                  onChange={e => setStartYear(e.target.value)}
                  placeholder="e.g. 2027"
                  className="w-full border border-[#141414] border-opacity-20 p-2 text-xs"
                />
              </div>
              <div className="flex items-center space-x-2 pt-2 border-t border-[#141414] border-opacity-10">
                <input 
                  type="checkbox" 
                  id="carry-balances-checkbox"
                  checked={carryBalances}
                  onChange={e => setCarryBalances(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-[#141414]"
                />
                <label htmlFor="carry-balances-checkbox" className="text-[10px] font-bold text-[#141414] uppercase tracking-wider cursor-pointer select-none">
                  Carry forward closing balances to new session (बैलेंस ट्रांसफर करें)
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowSessionModal(false)} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[#141414] border border-[#141414]">Cancel</button>
              <button onClick={submitNewSession} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white bg-[#141414]">Create</button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-6 flex items-end justify-between shrink-0">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">System Settings</h2>
          <p className="text-sm opacity-60 italic text-[#141414]">Manage backups, users, and financial years</p>
        </div>
      </div>

      {/* Global Status Banner for Backup / Restore actions */}
      {(driveSuccess || driveActionError) && (
        <div className="mb-6 space-y-2">
          {driveSuccess && (
            <div className="bg-green-50 border border-green-200 text-green-900 p-4 text-xs font-bold uppercase tracking-wider flex items-center space-x-2">
              <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
              <span>{driveSuccess}</span>
            </div>
          )}
          {driveActionError && (
            <div className="bg-red-50 border border-red-200 text-red-900 p-4 text-xs">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2">
                  <p className="font-bold text-sm tracking-wide">
                    {isScopeError(driveActionError)
                      ? 'Google Drive अनुमति (Permission / Scope) आवश्यक है'
                      : 'त्रुटि (Error)'}
                  </p>
                  <p className="text-xs normal-case leading-relaxed opacity-90">{driveActionError}</p>
                  {(isScopeError(driveActionError) || isElectronApp) && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      {isScopeError(driveActionError) && (
                        <button
                          onClick={() => handleDriveConnect(false)}
                          disabled={isDriveLoading}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#4285F4] text-white text-xs font-bold uppercase tracking-wider hover:bg-blue-600 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          <Cloud className="w-4 h-4" />
                          <span>
                            {isDriveLoading ? 'Connecting...' : 'Reconnect Google Drive (अनुमति प्रदान करें)'}
                          </span>
                        </button>
                      )}
                      {isElectronApp && !driveToken && (
                        <button
                          onClick={() => handleDriveRedirectConnect(false)}
                          disabled={isDriveLoading}
                          className="inline-flex items-center gap-2 px-4 py-2 border border-[#141414] bg-white text-[#141414] text-xs font-bold uppercase tracking-wider hover:bg-[#F2F1ED] transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          <Cloud className="w-4 h-4 text-[#4285F4]" />
                          <span>Alternative Login (No Popup / Redirect)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {/* Institution & Administrator Profile */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] lg:col-span-2 flex flex-col">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex justify-between items-center">
            <div>
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                Institution & Administrator Profile (स्कूल एवं एडमिनिस्ट्रेटर विवरण)
              </h2>
              <p className="text-[11px] text-[#141414] opacity-65 italic mt-0.5">
                Change School Name, Administrator display name, and Principal / Manager names printed on registers
              </p>
            </div>
          </div>
          <form onSubmit={saveSchoolProfile} className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">
                  School Name (स्कूल का नाम) *
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={e => setSchoolName(e.target.value)}
                  required
                  placeholder="Enter School Name"
                  className="w-full border border-[#141414]/30 p-2.5 text-sm font-bold focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">
                  Role: Administrator Display Name (एडमिन / अकाउंटेंट नाम)
                </label>
                <input
                  type="text"
                  value={adminName}
                  onChange={e => setAdminName(e.target.value)}
                  placeholder="e.g. Dalwinder Singh / Accountant"
                  className="w-full border border-[#141414]/30 p-2.5 text-sm font-bold focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">
                  Principal Name (प्रिंसिपल का नाम - प्रिंट हस्ताक्षर के लिए)
                </label>
                <input
                  type="text"
                  value={principalName}
                  onChange={e => setPrincipalName(e.target.value)}
                  placeholder="Optional Principal Name"
                  className="w-full border border-[#141414]/30 p-2.5 text-xs focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">
                  Manager Name (मैनेजर का नाम - प्रिंट हस्ताक्षर के लिए)
                </label>
                <input
                  type="text"
                  value={managerName}
                  onChange={e => setManagerName(e.target.value)}
                  placeholder="Optional Manager Name"
                  className="w-full border border-[#141414]/30 p-2.5 text-xs focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">
                  Address / City
                </label>
                <input
                  type="text"
                  value={schoolAddress}
                  onChange={e => setSchoolAddress(e.target.value)}
                  placeholder="School Address"
                  className="w-full border border-[#141414]/30 p-2.5 text-xs focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Phone</label>
                  <input
                    type="text"
                    value={schoolPhone}
                    onChange={e => setSchoolPhone(e.target.value)}
                    placeholder="Phone"
                    className="w-full border border-[#141414]/30 p-2.5 text-xs focus:outline-none focus:border-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Email</label>
                  <input
                    type="email"
                    value={schoolEmail}
                    onChange={e => setSchoolEmail(e.target.value)}
                    placeholder="Email"
                    className="w-full border border-[#141414]/30 p-2.5 text-xs focus:outline-none focus:border-[#141414]"
                  />
                </div>
              </div>
            </div>
            <div className="border-t border-[#141414]/15 pt-4 mt-2">
              <label className="flex items-start gap-3 p-3 bg-[#FAF9F5] border border-[#141414]/20 cursor-pointer select-none hover:bg-[#F2F1ED] transition-colors">
                <input
                  type="checkbox"
                  checked={includeDevCreditInPrint}
                  onChange={e => handleToggleDevCreditInPrint(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#141414] cursor-pointer shrink-0"
                />
                <div className="flex-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#141414]">
                    Show &ldquo;Designed and Developed by : Mr. Dalwinder Singh&rdquo; in Print &amp; Preview
                  </div>
                  <div className="text-[11px] text-[#141414]/70 mt-0.5">
                    प्रिंट व प्रिंट प्रीव्यू में &ldquo;Designed and Developed by : Mr. Dalwinder Singh&rdquo; लाइन दिखाएं (डिफ़ॉल्ट रूप से बंद है)
                  </div>
                </div>
              </label>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSchool}
                className="px-6 py-2.5 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {savingSchool ? 'Saving...' : 'Save School & Admin Profile'}
              </button>
            </div>
          </form>
        </div>

        {/* Backup & Restore */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] flex flex-col">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex justify-between items-center">
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Database Backup & Security (डेटा बैकअप एवं सुरक्षा)</span>
            </h2>
            {backupStats && (
              <span className="text-[9px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 font-bold uppercase">
                Healthy • {(backupStats.fileSize / 1024).toFixed(1)} KB
              </span>
            )}
          </div>
          <div className="p-6 space-y-6 flex-1 flex flex-col justify-between">
            {/* Database Health Summary */}
            {backupStats && (
              <div className="bg-[#FCFBF7] border border-[#141414] border-opacity-15 p-3.5 grid grid-cols-3 gap-2 text-center">
                <div className="border-r border-[#141414] border-opacity-10 pr-2">
                  <div className="text-[10px] uppercase font-bold text-gray-500">Vouchers</div>
                  <div className="text-base font-bold font-mono text-[#141414]">{backupStats.vouchers}</div>
                </div>
                <div className="border-r border-[#141414] border-opacity-10 pr-2">
                  <div className="text-[10px] uppercase font-bold text-gray-500">Accounts</div>
                  <div className="text-base font-bold font-mono text-[#141414]">{backupStats.accounts}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-gray-500">Sessions</div>
                  <div className="text-base font-bold font-mono text-[#141414]">{backupStats.financialYears}</div>
                </div>
              </div>
            )}

            {/* Dual Download Options */}
            <div>
              <p className="text-xs text-[#141414] font-bold uppercase tracking-wider mb-2">
                Create & Download Backup (बैकअप डाउनलोड करें):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button 
                  type="button"
                  onClick={handleDownloadJsonBackup}
                  className="flex flex-col items-start p-3 bg-white border-2 border-[#141414] shadow-[3px_3px_0px_#141414] hover:bg-amber-50 transition-colors cursor-pointer text-left group"
                  title="Download complete database as portable JSON file"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#141414] mb-1">
                    <FileCode className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>JSON Backup (.json)</span>
                  </div>
                  <span className="text-[10px] text-gray-500 font-sans leading-tight">
                    सुरक्षित व पोर्टेबल (Cross-platform & verified)
                  </span>
                </button>

                <button 
                  type="button"
                  onClick={handleDownloadDbBackup}
                  className="flex flex-col items-start p-3 bg-[#141414] text-white shadow-[3px_3px_0px_rgba(0,0,0,0.2)] hover:bg-neutral-800 transition-colors cursor-pointer text-left"
                  title="Save raw SQLite .db file on computer"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                    <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Save DB to Computer (.db)</span>
                  </div>
                  <span className="text-[10px] text-gray-300 font-sans leading-tight">
                    पूर्ण बाइनरी SQLite डेटाबेस (Full DB binary)
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveToComputerAndDrive}
                disabled={isDriveLoading}
                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#0F5132] text-white text-xs font-bold uppercase tracking-widest hover:bg-[#0B3D26] transition-colors shadow-[3px_3px_0px_#141414] cursor-pointer disabled:opacity-50"
              >
                <Cloud className="w-4 h-4" />
                <Download className="w-4 h-4" />
                <span>
                  {isDriveLoading
                    ? 'Saving...'
                    : driveToken
                    ? 'Save to Computer + Google Drive (दोनों पर सेव करें)'
                    : 'Save to Computer (Drive Connect करके दोनों पर सेव करें)'}
                </span>
              </button>
            </div>
            
            {/* Universal Restore */}
            <div className="pt-4 border-t border-[#141414] border-opacity-20">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs text-[#141414] font-bold uppercase tracking-wider">
                  Restore Database (बैकअप रिस्टोर करें):
                </p>
                <span className="text-[9px] font-mono opacity-50 font-bold">.JSON or .DB</span>
              </div>
              <p className="text-[11px] text-[#141414] opacity-60 mb-3 italic">
                Select any prior .json or .db backup file to restore complete school records.
              </p>
              <input 
                type="file" 
                id="local-restore-input" 
                accept=".db,.json" 
                onChange={handleLocalRestore} 
                className="hidden" 
              />
              <button 
                type="button"
                onClick={handleLocalRestoreClick}
                disabled={isDriveLoading}
                className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 border-2 border-[#141414] text-[#141414] text-xs font-bold uppercase tracking-widest hover:bg-[#F2F1ED] shadow-[3px_3px_0px_#141414] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4 text-blue-700" />
                <span>Choose Backup File to Restore (.json / .db)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Cloud Backup */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] flex flex-col">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex justify-between items-center">
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">Google Drive Sync</h2>
            {driveToken && (
              <button 
                onClick={() => loadBackupsList(driveToken)}
                disabled={isDriveLoading}
                className="p-1 hover:bg-[#141414] hover:bg-opacity-5 rounded-full disabled:opacity-50"
                title="Refresh Google Drive files"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#141414] ${isDriveLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          <div className="p-6 space-y-4 flex-1 flex flex-col">
            {!driveToken ? (
              <>
                <div className={`flex items-center space-x-4 p-4 border ${driveUser?.email ? 'bg-blue-50 border-blue-200' : 'bg-yellow-50 border-yellow-200'}`}>
                  <Cloud className={`w-8 h-8 flex-shrink-0 ${driveUser?.email ? 'text-blue-600' : 'text-yellow-600'}`} />
                  <div>
                    <p className={`font-bold uppercase tracking-widest text-[10px] ${driveUser?.email ? 'text-blue-900' : 'text-yellow-900'}`}>
                      {driveUser?.email ? `Status: Account Saved (${driveUser.email})` : 'Status: Disconnected'}
                    </p>
                    <p className={`text-xs mt-1 italic ${driveUser?.email ? 'text-blue-800' : 'text-yellow-700'}`}>
                      {driveUser?.email
                        ? `${hasPendingDriveBackup() ? 'Offline बदलाव सेव हैं — ऑटोमैटिक अपलोड के लिए नीचे 1-Click Reconnect दबाएं।' : 'आपका Google अकाउंट सेव है। रीस्टार्ट के बाद सुरक्षित Drive सेशन चालू करने के लिए नीचे 1-Click Reconnect दबाएं।'}`
                        : 'Connect your Google Drive to enable secure, automated cloud database backups (even offline edits sync automatically when online).'}
                    </p>
                  </div>
                </div>
                
                <div className="mt-auto space-y-2">
                  <button 
                    onClick={() => handleDriveConnect(false)}
                    disabled={isDriveLoading}
                    className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-[#4285F4] text-white text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>
                      {isDriveLoading
                        ? 'Connecting...'
                        : driveUser?.email
                        ? `1-Click Reconnect (${driveUser.email})`
                        : 'Connect Google Drive (अनुमति प्रदान करें)'}
                    </span>
                  </button>
                  {driveUser?.email && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDriveConnect(true)}
                        disabled={isDriveLoading}
                        className="flex-1 px-3 py-2 border border-[#141414] border-opacity-30 bg-[#FCFBF7] text-[#141414] text-[10px] font-bold uppercase tracking-widest hover:bg-[#F2F1ED] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Switch Gmail Account
                      </button>
                      <button
                        type="button"
                        onClick={handleDriveDisconnect}
                        disabled={isDriveLoading}
                        className="px-3 py-2 border border-red-300 bg-red-50 text-red-700 text-[10px] font-bold uppercase tracking-widest hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Disconnect
                      </button>
                    </div>
                  )}
                  {isElectronApp && (
                    <button
                      type="button"
                      onClick={() => handleDriveRedirectConnect(false)}
                      disabled={isDriveLoading}
                      className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 border border-[#141414] bg-[#FCFBF7] text-[#141414] text-[10px] font-bold uppercase tracking-widest hover:bg-[#F2F1ED] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Cloud className="w-3.5 h-3.5 text-[#4285F4]" />
                      <span>Alternative Login (No Popup / Redirect)</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between bg-green-50 p-4 border border-green-200">
                  <div className="flex items-center space-x-3">
                    <Cloud className="w-8 h-8 text-green-600 flex-shrink-0" />
                    <div>
                      <p className="font-bold text-green-900 uppercase tracking-widest text-[10px]">Status: Sync Enabled</p>
                      <p className="text-xs text-green-700 mt-0.5 italic">{driveUser?.email || 'Logged in with Google'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    <button 
                      onClick={() => handleDriveConnect(true)}
                      disabled={isDriveLoading}
                      className="text-[10px] font-bold uppercase tracking-widest text-[#4285F4] hover:underline cursor-pointer disabled:opacity-50"
                      title="Switch Gmail account or re-grant Drive permissions"
                    >
                      Switch / Re-grant
                    </button>
                    <span className="text-gray-400 text-xs">|</span>
                    <button 
                      onClick={handleDriveDisconnect}
                      className="text-[10px] font-bold uppercase tracking-widest text-[#141414] hover:underline cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col space-y-4">
                  <div className="flex items-center space-x-2 bg-[#F2F1ED] p-3 border border-[#141414] border-opacity-20">
                    <input 
                      type="checkbox" 
                      id="auto-sync-toggle"
                      checked={autoSync}
                      onChange={handleAutoSyncToggle}
                      className="w-4 h-4 cursor-pointer accent-[#141414]"
                    />
                    <label htmlFor="auto-sync-toggle" className="text-[10px] font-bold text-[#141414] uppercase tracking-wider cursor-pointer select-none flex-1">
                      Enable Automatic Background Backups
                    </label>
                  </div>

                  <button 
                    onClick={handleBackupToDrive}
                    disabled={isDriveLoading}
                    className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>{isDriveLoading ? 'Syncing...' : 'Backup Current Database to Drive'}</span>
                  </button>

                  <div className="border border-[#141414] border-opacity-20 flex-1 flex flex-col min-h-[200px] max-h-[300px] bg-[#F2F1ED] bg-opacity-50 overflow-hidden">
                    <div className="bg-[#EAE9E4] px-4 py-2 border-b border-[#141414] border-opacity-20 flex justify-between items-center shrink-0">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#141414]">Cloud Backups</span>
                      <span className="text-[9px] font-mono opacity-60 font-bold">{driveBackups.length} found</span>
                    </div>
                    
                    <div className="overflow-y-auto divide-y divide-[#141414] divide-opacity-10 flex-1">
                      {isDriveLoading && driveBackups.length === 0 ? (
                        <div className="p-8 text-center text-xs opacity-60 italic">Loading cloud files...</div>
                      ) : driveBackups.length === 0 ? (
                        <div className="p-8 text-center text-xs opacity-60 italic">No cloud backups found on Google Drive. Click "Backup Current Database to Drive" to create one.</div>
                      ) : (
                        driveBackups.map(file => (
                          <div key={file.id} className="p-3 hover:bg-white flex items-center justify-between text-xs transition-colors">
                            <div className="overflow-hidden mr-2">
                              <p className="font-bold text-[#141414] truncate font-mono text-[11px]">{file.name}</p>
                              <p className="text-[10px] opacity-60 mt-0.5 font-sans">
                                {formatDateTimeDDMMYYYY(file.createdTime)}
                                {file.size && ` • ${(parseInt(file.size) / 1024).toFixed(1)} KB`}
                              </p>
                            </div>
                            <div className="flex items-center space-x-2 shrink-0">
                              <button 
                                onClick={() => handleRestoreFromDrive(file.id, file.name)}
                                disabled={isDriveLoading}
                                className="px-2 py-1 bg-[#141414] text-white text-[9px] font-bold uppercase tracking-widest hover:opacity-90 disabled:opacity-50"
                                title="Restore database from this backup"
                              >
                                Restore
                              </button>
                              <button 
                                onClick={() => handleDeleteFromDrive(file.id)}
                                disabled={isDriveLoading}
                                className="p-1 border border-[#141414] border-opacity-20 hover:bg-red-50 text-red-600 hover:border-red-600 rounded disabled:opacity-50"
                                title="Delete backup"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
            <p className="text-[10px] text-[#141414] opacity-50 text-center italic uppercase tracking-widest">
              * Backups are saved directly into your personal Google Drive and are accessible only by you.
            </p>
          </div>
        </div>

        {/* Complete Source Code & Desktop Windows EXE Export */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] lg:col-span-2 flex flex-col gap-4 p-6 bg-[#FCFBF7]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-[#141414] text-white shrink-0">
                <Monitor className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <h2 className="text-xs font-bold uppercase tracking-widest text-[#141414]">
                  Export Complete App Source Code &amp; Auto Windows EXE Builder (.ZIP)
                </h2>
                <p className="text-xs text-[#141414] opacity-80 mt-1 leading-relaxed">
                  Verified PK-ZIP browser memory download (zero Cookie Check / auth redirect). Double-click <span className="font-mono font-bold">BUILD_WINDOWS_EXE.bat</span> for Windows 10/11 (<span className="font-mono">x64</span> / <span className="font-mono">ia32</span> / <span className="font-mono">arm64</span>), or <span className="font-mono font-bold">BUILD_WIN7_32BIT_EXE.bat</span> for <span className="font-bold">Windows 7 32-bit (ia32)</span> Installer &amp; Portable EXEs.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <button
                type="button"
                disabled={downloadingZip !== null}
                onClick={() => handleVerifiedZipDownload(
                  '/api/export-full-source-zip',
                  'SchoolAccountsRegister_Complete_Source_Electron.zip',
                  'source'
                )}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest hover:bg-neutral-800 transition-colors shadow-[3px_3px_0px_rgba(20,20,20,0.2)] cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>{downloadingZip === 'source' ? 'Preparing Source ZIP...' : 'Auto Windows EXE Source ZIP'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingZip !== null}
                onClick={() => handleVerifiedZipDownload(
                  '/api/download-standalone-zip',
                  'SchoolAccountsRegister_Standalone_EXE_Ready.zip',
                  'standalone'
                )}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-white border-2 border-[#141414] text-[#141414] text-xs font-bold uppercase tracking-widest hover:bg-[#EAE9E4] transition-colors shadow-[3px_3px_0px_#141414] cursor-pointer disabled:opacity-50"
              >
                <FileCode className="w-4 h-4 text-amber-600" />
                <span>{downloadingZip === 'standalone' ? 'Preparing HTML ZIP...' : 'Offline HTML/JS ZIP'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Financial Year */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] md:col-span-2 flex flex-col">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex justify-between items-center">
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">Financial Years</h2>
            <button 
              onClick={() => setShowSessionModal(true)}
              className="text-[10px] font-bold text-[#141414] uppercase tracking-widest hover:opacity-70 transition-opacity"
            >
              + New Financial Year
            </button>
          </div>
          <table className="w-full text-left text-sm font-sans">
            <thead className="bg-[#F2F1ED]">
              <tr className="border-b border-[#141414] text-[#141414] uppercase tracking-widest text-[10px] font-bold">
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Name</th>
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Period</th>
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Status</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414] divide-opacity-20">
              {fys.map(fy => (
                <tr key={fy.id} className={fy.is_active ? "hover:bg-[#F2F1ED]" : "bg-[#EAE9E4] bg-opacity-30"}>
                  <td className={`py-4 px-6 font-bold text-[#141414] border-r border-[#141414] border-opacity-20 ${!fy.is_active && 'opacity-50'}`}>{fy.name}</td>
                  <td className={`py-4 px-6 text-[#141414] border-r border-[#141414] border-opacity-20 ${!fy.is_active ? 'opacity-50' : 'opacity-80'}`}>
                    {formatDateDDMMYYYY(fy.start_date)} - {formatDateDDMMYYYY(fy.end_date)}
                  </td>
                  <td className="py-4 px-6 border-r border-[#141414] border-opacity-20">
                    {fy.is_active ? (
                      <span className="bg-green-100 text-green-800 border border-green-800 px-2 py-1 text-[10px] font-bold uppercase tracking-widest">Active</span>
                    ) : (
                      <span className="bg-[#141414] text-white px-2 py-1 text-[10px] font-bold uppercase tracking-widest flex items-center w-max space-x-1">
                        <Lock className="w-3 h-3" />
                        <span>Closed</span>
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-right">
                    {fy.is_active ? (
                      <span className="text-[10px] font-bold text-green-800 uppercase tracking-widest opacity-60">
                        Current Session
                      </span>
                    ) : (
                      <button 
                        onClick={() => handleActivateFy(fy.id)}
                        className="text-[10px] font-bold text-blue-600 uppercase tracking-widest hover:underline cursor-pointer"
                      >
                        Activate / View Data
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] md:col-span-2 flex flex-col mt-8">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex justify-between items-center">
            <div>
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                Manage All Accounts & Heads (सभी खाते और हेड्स)
              </h2>
              <p className="text-[11px] text-[#141414] opacity-60 italic mt-0.5">
                Edit name, code, or group of any account including Cash, Bank, Capital, Income & Expense heads
              </p>
            </div>
            <button
              onClick={() => {
                setEditingAccount(null);
                setAccCode('');
                setAccName('');
                setAccGroupId('');
                setAccError('');
                if (groups.length === 0) loadGroups();
                setShowAccountModal(true);
              }}
              className="text-[10px] font-bold text-[#141414] uppercase tracking-widest hover:opacity-70 transition-opacity cursor-pointer"
            >
              + New Account
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm font-sans">
              <thead className="bg-[#F2F1ED]">
                <tr className="border-b border-[#141414] text-[#141414] uppercase tracking-widest text-[10px] font-bold">
                  <th className="py-3 px-6 border-r border-[#141414] border-opacity-20 w-28">Code</th>
                  <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Account / Head Name</th>
                  <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Group</th>
                  <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Type</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414] divide-opacity-20">
                {allAccounts.map(acc => {
                  const isProtected = acc.is_cash === 1 || acc.is_bank === 1;
                  const badgeClass =
                    acc.group_type === 'INCOME'
                      ? 'bg-green-100 text-green-800'
                      : acc.group_type === 'EXPENSE'
                      ? 'bg-red-100 text-red-800'
                      : acc.group_type === 'ASSET'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-900';
                  return (
                    <tr key={acc.id} className="hover:bg-[#F2F1ED]">
                      <td className="py-3.5 px-6 font-mono text-xs border-r border-[#141414] border-opacity-20 opacity-70">{acc.code}</td>
                      <td className="py-3.5 px-6 font-bold text-[#141414] border-r border-[#141414] border-opacity-20">
                        {acc.name}
                        {acc.is_cash === 1 && <span className="ml-2 text-[9px] font-mono uppercase px-1.5 py-0.5 bg-emerald-50 border border-emerald-300 text-emerald-700">Cash</span>}
                        {acc.is_bank === 1 && <span className="ml-2 text-[9px] font-mono uppercase px-1.5 py-0.5 bg-blue-50 border border-blue-300 text-blue-700">Bank</span>}
                      </td>
                      <td className="py-3.5 px-6 text-xs border-r border-[#141414] border-opacity-20 opacity-80">{acc.group_name}</td>
                      <td className="py-3.5 px-6 border-r border-[#141414] border-opacity-20">
                        <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${badgeClass}`}>
                          {acc.group_type}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-4">
                          <button
                            onClick={() => {
                              setEditingAccount(acc);
                              setAccCode(acc.code || '');
                              setAccName(acc.name);
                              setAccGroupId(acc.group_id.toString());
                              setAccError('');
                              setShowAccountModal(true);
                            }}
                            className="text-[10px] font-bold text-[#141414] opacity-70 uppercase tracking-widest hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            Edit
                          </button>
                          {!isProtected && (
                            <button
                              onClick={() => deleteAccount(acc)}
                              className="text-[10px] font-bold text-red-600 opacity-60 uppercase tracking-widest hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Session Starting / Opening Balances */}
        <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] md:col-span-2 flex flex-col mt-8">
          <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4">
            <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">Opening Balances (Session Start)</h2>
            <p className="text-[11px] text-[#141414] opacity-60 italic mt-0.5">Set the starting balance of Cash, Bank, Capital, and other accounts for the current session</p>
          </div>
          <table className="w-full text-left text-sm font-sans">
            <thead className="bg-[#F2F1ED]">
              <tr className="border-b border-[#141414] text-[#141414] uppercase tracking-widest text-[10px] font-bold">
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20 w-32">Code</th>
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Account Name</th>
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20">Account Group</th>
                <th className="py-3 px-6 border-r border-[#141414] border-opacity-20 w-48 text-right">Opening Balance (₹)</th>
                <th className="py-3 px-6 text-right w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414] divide-opacity-20 font-mono text-[13px]">
              {allAccounts.map(acc => (
                <tr key={acc.id} className="hover:bg-[#F2F1ED] text-[#141414]">
                  <td className="py-4 px-6 border-r border-[#141414] border-opacity-20 opacity-70">{acc.code}</td>
                  <td className="py-4 px-6 font-bold font-sans border-r border-[#141414] border-opacity-20">{acc.name}</td>
                  <td className="py-4 px-6 font-sans border-r border-[#141414] border-opacity-20 opacity-80">{acc.group_name}</td>
                  <td className="py-4 px-6 border-r border-[#141414] border-opacity-20 text-right font-bold">
                    {acc.opening_balance > 0 ? (
                      <span className={acc.opening_balance_type === 'Dr' ? 'text-green-800' : 'text-blue-800'}>
                        ₹{acc.opening_balance.toFixed(2)} {acc.opening_balance_type}
                      </span>
                    ) : (
                      <span className="opacity-40">₹0.00</span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-right font-sans">
                    <button 
                      onClick={() => {
                        setEditingOpBalAccount(acc);
                        setOpBalAmount((acc.opening_balance || 0).toString());
                        setOpBalType(acc.opening_balance_type || 'Dr');
                        setOpBalError('');
                      }}
                      className="text-[10px] font-bold text-blue-600 uppercase tracking-widest hover:underline"
                    >
                      Edit Balance
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      
      {showAccountModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveAccount();
            }}
            className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] p-6 max-w-sm w-full"
          >
            <h3 className="font-bold text-[#141414] uppercase tracking-widest text-xs mb-4">
              {editingAccount ? 'Edit Account' : 'New Account'}
            </h3>
            {accError && (
              <div className="mb-4 bg-red-100 border border-[#141414] text-[#141414] px-4 py-2 text-[10px] font-bold uppercase tracking-widest">
                {accError}
              </div>
            )}
            <div className="space-y-4 mb-6">
              {editingAccount && (
                <div>
                  <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Account Code</label>
                  <input
                    type="text"
                    value={accCode}
                    onChange={e => setAccCode(e.target.value)}
                    placeholder="e.g. A1002"
                    className="w-full border border-[#141414] border-opacity-20 p-2 text-xs font-mono uppercase focus:outline-none focus:border-[#141414]"
                  />
                </div>
              )}
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Account / Head Name</label>
                <input
                  type="text"
                  autoFocus
                  value={accName}
                  onChange={e => setAccName(e.target.value)}
                  placeholder="e.g. Stationery Expenses"
                  className="w-full border border-[#141414] border-opacity-20 p-2 text-xs focus:outline-none focus:border-[#141414]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Account Group (Type)</label>
                <select
                  value={accGroupId}
                  onChange={e => setAccGroupId(e.target.value)}
                  className="w-full border border-[#141414] border-opacity-20 p-2 text-xs focus:outline-none focus:border-[#141414]"
                >
                  <option value="">Select Group...</option>
                  {groups
                    .filter(g => {
                      if (editingAccount && (editingAccount.is_cash === 1 || editingAccount.is_bank === 1)) {
                        return g.type === 'ASSET';
                      }
                      return true;
                    })
                    .map(g => (
                      <option key={g.id} value={g.id}>{g.name} ({g.type})</option>
                    ))}
                </select>
                {editingAccount && (editingAccount.is_cash === 1 || editingAccount.is_bank === 1) && (
                  <p className="text-[10px] text-blue-700 mt-1">Cash/Bank accounts stay under Asset groups to keep payment rules valid.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAccountModal(false)} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[#141414] border border-[#141414] cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingAccount} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white bg-[#141414] cursor-pointer disabled:opacity-50">{savingAccount ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {accountToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] p-6 max-w-sm w-full">
            <h3 className="font-bold text-[#141414] uppercase tracking-widest text-xs mb-4">Confirm Deletion</h3>
            {deleteError && (
              <div className="mb-4 bg-red-100 border border-red-400 text-red-800 px-4 py-2 text-[10px] font-bold uppercase tracking-widest">
                {deleteError}
              </div>
            )}
            <p className="text-sm text-[#141414] opacity-80 mb-6 italic">
              Are you sure you want to delete the account <strong>"{accountToDelete.name}"</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button 
                onClick={() => setAccountToDelete(null)} 
                className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[#141414] border border-[#141414]"
              >
                Cancel
              </button>
              <button 
                onClick={confirmDeleteAccount} 
                className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white bg-red-600 hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {editingOpBalAccount && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] p-6 max-w-sm w-full">
            <h3 className="font-bold text-[#141414] uppercase tracking-widest text-xs mb-1">Set Opening Balance</h3>
            <p className="text-[11px] text-[#141414] opacity-60 mb-4 uppercase tracking-widest font-mono">{editingOpBalAccount.code} - {editingOpBalAccount.name}</p>
            {opBalError && (
              <div className="mb-4 bg-red-100 border border-[#141414] text-[#141414] px-4 py-2 text-[10px] font-bold uppercase tracking-widest">
                {opBalError}
              </div>
            )}
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Opening Balance (₹)</label>
                <input 
                  type="number" 
                  step="0.01"
                  value={opBalAmount}
                  onChange={e => setOpBalAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full border border-[#141414] border-opacity-20 p-2 text-xs focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-1">Balance Type</label>
                <div className="flex flex-col gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer">
                    <input 
                      type="radio" 
                      name="opBalType" 
                      value="Dr" 
                      checked={opBalType === 'Dr'} 
                      onChange={() => setOpBalType('Dr')} 
                      className="accent-[#141414]"
                    />
                    Debit (Dr) - For Cash/Bank/Assets
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer">
                    <input 
                      type="radio" 
                      name="opBalType" 
                      value="Cr" 
                      checked={opBalType === 'Cr'} 
                      onChange={() => setOpBalType('Cr')} 
                      className="accent-[#141414]"
                    />
                    Credit (Cr) - For Capital/Liabilities
                  </label>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditingOpBalAccount(null)} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[#141414] border border-[#141414]">Cancel</button>
              <button onClick={saveOpeningBalance} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white bg-[#141414]">Update Balance</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
