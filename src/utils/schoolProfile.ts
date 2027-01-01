export interface SchoolProfile {
  id?: number;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  principal_name?: string;
  manager_name?: string;
  accountant_name?: string;
}

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  name: 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL',
  address: '',
  phone: '',
  email: '',
  principal_name: '',
  manager_name: '',
  accountant_name: 'Accountant',
};

const STORAGE_KEY = 'school_accounts_profile_cache';
const SIGN_PREFS_KEY = 'school_accounts_print_sign_prefs';

export interface PrintSignatureOptions {
  includePrincipal: boolean;
  includeAccountant?: boolean;
  includePreparedBy?: boolean;
  includeManager: boolean;
  principalName?: string;
  accountantName?: string;
  preparedByName?: string;
  managerName?: string;
  includeDevCredit?: boolean;
}

export function getCachedSchoolProfile(): SchoolProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.name) {
        return { ...DEFAULT_SCHOOL_PROFILE, ...parsed };
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SCHOOL_PROFILE };
}

export function cacheAndBroadcastSchoolProfile(profile: SchoolProfile) {
  const merged = { ...DEFAULT_SCHOOL_PROFILE, ...profile };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('school-profile-updated', { detail: merged }));
  }
}

export async function fetchSchoolProfile(): Promise<SchoolProfile> {
  try {
    const res = await fetch('/api/school', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.name) {
        cacheAndBroadcastSchoolProfile(data);
        return { ...DEFAULT_SCHOOL_PROFILE, ...data };
      }
    }
  } catch {
    // fallback to cache
  }
  return getCachedSchoolProfile();
}

export function getPrintSignPrefs(): PrintSignatureOptions {
  try {
    const raw = localStorage.getItem(SIGN_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        includePrincipal: parsed.includePrincipal !== false,
        includeAccountant: parsed.includeAccountant === true,
        includePreparedBy: parsed.includePreparedBy === true,
        includeManager: parsed.includeManager !== false,
        principalName: typeof parsed.principalName === 'string' ? parsed.principalName : undefined,
        accountantName: typeof parsed.accountantName === 'string' ? parsed.accountantName : undefined,
        preparedByName: typeof parsed.preparedByName === 'string' ? parsed.preparedByName : undefined,
        managerName: typeof parsed.managerName === 'string' ? parsed.managerName : undefined,
        includeDevCredit: parsed.includeDevCredit === true,
      };
    }
  } catch {
    // ignore
  }
  return {
    includePrincipal: true,
    includeAccountant: false,
    includePreparedBy: false,
    includeManager: true,
    includeDevCredit: false,
  };
}

export function savePrintSignPrefs(prefs: PrintSignatureOptions) {
  try {
    localStorage.setItem(SIGN_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('print-sign-prefs-updated', { detail: prefs }));
  }
}

export function getInitials(name: string): string {
  const parts = String(name || 'AD')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
