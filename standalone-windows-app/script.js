/* ==========================================================================
   SmartSchool Accounts Manager — Offline Standalone Desktop Application (Vanilla JS)
   Designed and Developed by : Mr. Dalwinder Singh
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'school_accounts_offline_db_v1';
  const IDB_NAME = 'SchoolAccountsOfflineDB';
  const IDB_STORE = 'state';

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function jsStr(val) {
    return esc(
      String(val === null || val === undefined ? '' : val)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r?\n/g, ' ')
    );
  }

  function iconHtml(name, extraClass) {
    const svg = (window.AppIcons && window.AppIcons[name]) || '';
    if (!extraClass) return svg;
    return svg.replace('class="icon"', 'class="icon ' + esc(extraClass) + '"');
  }

  function formatINR(num, decimals) {
    const d = typeof decimals === 'number' ? decimals : 2;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: d,
      maximumFractionDigits: d
    }).format(Number(num || 0));
  }

  function formatDateDDMMYYYY(dateStr) {
    if (!dateStr) return '-';
    const s = String(dateStr).trim();
    const match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
      const year = match[1];
      const month = match[2].padStart(2, '0');
      const day = match[3].padStart(2, '0');
      return `${day}/${month}/${year}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  function formatDateIN(dateStr) {
    return formatDateDDMMYYYY(dateStr);
  }

  function formatDateShort(dateStr) {
    return formatDateDDMMYYYY(dateStr);
  }

  function formatDateTimeDDMMYYYY(dateInput) {
    if (!dateInput) return '-';
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return formatDateDDMMYYYY(dateInput);
    const datePart = formatDateDDMMYYYY(d);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${datePart} ${hh}:${mm}:${ss}`;
  }

  function formatDateLongGB(dateStr) {
    return formatDateDDMMYYYY(dateStr);
  }

  function formatDateMediumGB(dateStr) {
    return formatDateDDMMYYYY(dateStr);
  }

  function formatMonthLong(mStr) {
    if (!mStr) return '';
    try {
      const d = new Date(mStr + '-02');
      if (isNaN(d.getTime())) return mStr;
      return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    } catch (e) {
      return mStr;
    }
  }

  function parseISOLocal(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
  }

  function getDayName(dateStr, includeHindi) {
    const d = parseISOLocal(dateStr || new Date());
    if (!d) return '';
    const enList = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const hiList = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
    const en = enList[d.getDay()] || '';
    if (!includeHindi) return en;
    const hi = hiList[d.getDay()] || '';
    return hi ? en + ' (' + hi + ')' : en;
  }

  function shiftISODate(isoStr, deltaDays) {
    const d = parseISOLocal(isoStr) || new Date();
    d.setDate(d.getDate() + deltaDays);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
  }

  function isValidDateParts(year, month, day) {
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const dt = new Date(year, month - 1, day);
    return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
  }

  function parseDDMMYYYYToIso(raw) {
    const cleaned = String(raw || '').trim();
    if (!cleaned) return '';
    const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoMatch) {
      const y = parseInt(isoMatch[1], 10);
      const m = parseInt(isoMatch[2], 10);
      const d = parseInt(isoMatch[3], 10);
      if (isValidDateParts(y, m, d)) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      return null;
    }
    const sepMatch = cleaned.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (sepMatch) {
      const d = parseInt(sepMatch[1], 10);
      const m = parseInt(sepMatch[2], 10);
      const y = parseInt(sepMatch[3], 10);
      if (isValidDateParts(y, m, d)) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
      return null;
    }
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length === 8) {
      const d = parseInt(digits.slice(0, 2), 10);
      const m = parseInt(digits.slice(2, 4), 10);
      const y = parseInt(digits.slice(4, 8), 10);
      if (isValidDateParts(y, m, d)) {
        return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return null;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function currentMonthISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function cleanParticulars(val) {
    if (!val) return '';
    if (val.startsWith('To ')) return val.slice(3);
    if (val.startsWith('By ')) return val.slice(3);
    return val;
  }

  function numberToWordsINR(amount) {
    const num = Math.abs(Number(amount) || 0);
    if (num === 0) return 'Rupees Zero Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function twoDigits(n) {
      if (n < 20) return ones[n];
      const t = Math.floor(n / 10);
      const o = n % 10;
      return tens[t] + (o ? ' ' + ones[o] : '');
    }
    function threeDigits(n) {
      const h = Math.floor(n / 100);
      const r = n % 100;
      if (h && r) return ones[h] + ' Hundred ' + twoDigits(r);
      if (h) return ones[h] + ' Hundred';
      return twoDigits(r);
    }
    function convertInt(n) {
      if (n === 0) return '';
      const crore = Math.floor(n / 10000000);
      let rem = n % 10000000;
      const lakh = Math.floor(rem / 100000);
      rem = rem % 100000;
      const thousand = Math.floor(rem / 1000);
      const rest = rem % 1000;
      const parts = [];
      if (crore) parts.push(convertInt(crore) + ' Crore');
      if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
      if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
      if (rest) parts.push(threeDigits(rest));
      return parts.join(' ').trim();
    }
    const whole = Math.floor(num + 1e-9);
    const paise = Math.round((num - whole) * 100);
    let result = 'Rupees ' + (whole > 0 ? convertInt(whole) : 'Zero');
    if (paise > 0) result += ' and ' + twoDigits(paise) + ' Paise';
    return result + ' Only';
  }

  /* ------------------------------------------------------------------------
     IndexedDB Async Mirror (Backup durability alongside localStorage)
     ------------------------------------------------------------------------ */
  const IDBMirror = {
    open() {
      return new Promise((resolve) => {
        if (!window.indexedDB) return resolve(null);
        try {
          const req = window.indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = function () {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          };
          req.onsuccess = function () { resolve(req.result); };
          req.onerror = function () { resolve(null); };
        } catch (e) {
          resolve(null);
        }
      });
    },
    async save(data) {
      const db = await this.open();
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(JSON.stringify(data), 'db');
      } catch (e) { /* ignore */ }
    },
    async load() {
      const db = await this.open();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get('db');
          req.onsuccess = function () {
            if (req.result) {
              try { resolve(JSON.parse(req.result)); } catch (e) { resolve(null); }
            } else {
              resolve(null);
            }
          };
          req.onerror = function () { resolve(null); };
        } catch (e) {
          resolve(null);
        }
      });
    }
  };

  /* ------------------------------------------------------------------------
     Offline Database Engine (100% Client-Side SQL-Equivalent Logic)
     ------------------------------------------------------------------------ */
  function buildSeedDatabase() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const startYear = now.getMonth() >= 3 ? currentYear : currentYear - 1;
    const endYear = startYear + 1;
    const fyName = startYear + '-' + String(endYear).slice(-2);
    const createdAt = now.toISOString();

    const account_groups = [
      { id: 1, name: 'Fixed Assets', type: 'ASSET', is_default: 1 },
      { id: 2, name: 'Current Assets', type: 'ASSET', is_default: 1 },
      { id: 3, name: 'Cash-in-hand', type: 'ASSET', is_default: 1 },
      { id: 4, name: 'Bank Accounts', type: 'ASSET', is_default: 1 },
      { id: 5, name: 'Current Liabilities', type: 'LIABILITY', is_default: 1 },
      { id: 6, name: 'Capital Account', type: 'CAPITAL', is_default: 1 },
      { id: 7, name: 'Direct Incomes', type: 'INCOME', is_default: 1 },
      { id: 8, name: 'Indirect Incomes', type: 'INCOME', is_default: 1 },
      { id: 9, name: 'Direct Expenses', type: 'EXPENSE', is_default: 1 },
      { id: 10, name: 'Indirect Expenses', type: 'EXPENSE', is_default: 1 }
    ];

    const accounts = [
      { id: 1, code: 'A1001', name: 'Cash', group_id: 3, is_cash: 1, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 2, code: 'A1002', name: 'Bank A/c', group_id: 4, is_cash: 0, is_bank: 1, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 3, code: 'I1001', name: 'Tuition Fee', group_id: 8, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 4, code: 'I1002', name: 'Bus Fee', group_id: 8, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 5, code: 'I1003', name: 'T.C charges', group_id: 8, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 6, code: 'I1004', name: 'Readmission charges', group_id: 8, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 7, code: 'I1005', name: 'others', group_id: 8, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 8, code: 'E1001', name: 'Travel Allowance', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 9, code: 'E1002', name: 'Building Expenses', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 10, code: 'E1003', name: 'Computer expenses', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 11, code: 'E1004', name: 'Diesel', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 12, code: 'E1005', name: 'Labour Garden', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 13, code: 'E1006', name: 'electricity', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 14, code: 'E1007', name: 'staff salary', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 15, code: 'E1008', name: 'bank charges', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 16, code: 'E1009', name: 'staff welfare', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 17, code: 'E1010', name: 'students welfare', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 18, code: 'E1011', name: 'Laboratory', group_id: 10, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt },
      { id: 19, code: 'C1001', name: 'School Fund', group_id: 6, is_cash: 0, is_bank: 0, opening_balance: 0, opening_balance_type: 'Dr', is_active: 1, created_at: createdAt }
    ];

    return {
      schools: [
        {
          id: 1,
          name: 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL',
          address: 'School Address',
          city: 'City',
          district: '',
          state: 'State',
          pin: '',
          phone: '0000000000',
          email: 'info@school.edu',
          school_code: '',
          affiliation_number: '',
          principal_name: '',
          accountant_name: '',
          created_at: createdAt
        }
      ],
      financial_years: [
        {
          id: 1,
          name: fyName,
          start_date: startYear + '-04-01',
          end_date: endYear + '-03-31',
          is_active: 1,
          is_closed: 0,
          created_at: createdAt
        }
      ],
      account_groups,
      accounts,
      vouchers: [],
      voucher_entries: [],
      audit_logs: []
    };
  }

  const DB = {
    data: null,

    initSync() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.data = JSON.parse(raw);
        }
      } catch (e) {
        this.data = null;
      }
      if (!this.data || !Array.isArray(this.data.accounts)) {
        this.data = buildSeedDatabase();
        this.persist();
      } else {
        let renamed = false;
        this.data.accounts.forEach(a => {
          if (a.is_bank && String(a.name || '').trim().toLowerCase() === 'sbi main a/c') {
            a.name = 'Bank A/c';
            renamed = true;
          }
        });
        if (renamed) this.persist();
      }
      if (!this.data.settings || typeof this.data.settings !== 'object') {
        this.data.settings = {};
      }
      if (!Array.isArray(this.data.audit_logs)) {
        this.data.audit_logs = [];
      }
    },

    async ensureIDBRecovery() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          const idbData = await IDBMirror.load();
          if (idbData && Array.isArray(idbData.accounts)) {
            this.data = idbData;
            this.persist();
            return true;
          }
        }
      } catch (e) { /* ignore */ }
      return false;
    },

    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (e) {
        console.warn('localStorage save warning:', e);
      }
      IDBMirror.save(this.data);
    },

    nextId(tableName) {
      const list = this.data[tableName] || [];
      let maxId = 0;
      for (let i = 0; i < list.length; i++) {
        if ((list[i].id || 0) > maxId) maxId = list[i].id;
      }
      return maxId + 1;
    },

    getSchool() {
      return (this.data.schools && this.data.schools[0]) || { name: 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL' };
    },

    updateSchool(fields) {
      if (!this.data.schools || this.data.schools.length === 0) {
        this.data.schools = [{ id: 1, name: fields.name || 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL', created_at: new Date().toISOString() }];
      }
      const prev = { ...this.data.schools[0] };
      Object.assign(this.data.schools[0], fields);
      this.logAudit({
        action: 'UPDATE_SCHOOL_PROFILE',
        entity_type: 'SCHOOL',
        record_id: this.data.schools[0].id || 1,
        summary: 'Updated school profile (' + (this.data.schools[0].name || '') + ')',
        old_value: prev,
        new_value: { ...this.data.schools[0] }
      });
      this.persist();
      return this.data.schools[0];
    },

    getLockDate() {
      if (!this.data || !this.data.settings) return '';
      return String(this.data.settings.locked_before_date || '').trim();
    },

    setLockDate(dateStr) {
      const raw = String(dateStr || '').trim();
      if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return { success: false, error: 'Invalid date format. Use DD/MM/YYYY.' };
      }
      if (!this.data.settings || typeof this.data.settings !== 'object') this.data.settings = {};
      const prev = this.getLockDate();
      this.data.settings.locked_before_date = raw;
      const rawFmt = raw ? formatDateDDMMYYYY(raw) : '';
      this.logAudit({
        action: 'LOCK_DATE_UPDATED',
        entity_type: 'SECURITY',
        record_id: 0,
        summary: raw
          ? 'Date-Lock enabled up to ' + rawFmt + ' (entries on/before ' + rawFmt + ' are protected)'
          : 'Date-Lock cleared (all dates unlocked for editing)',
        old_value: { locked_before_date: prev },
        new_value: { locked_before_date: raw }
      });
      this.persist();
      return { success: true, locked_before_date: raw };
    },

    getLockedMonths() {
      if (!this.data || !this.data.settings) return [];
      const list = this.data.settings.locked_months;
      return Array.isArray(list) ? list.filter(m => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)) : [];
    },

    setLockedMonths(months) {
      if (!this.data.settings || typeof this.data.settings !== 'object') this.data.settings = {};
      const clean = Array.from(new Set((months || []).filter(m => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)))).sort();
      this.data.settings.locked_months = clean;
      this.persist();
      return clean;
    },

    lockMonth(monthStr) {
      const m = String(monthStr || '').trim();
      if (!/^\d{4}-\d{2}$/.test(m)) return { success: false, error: 'Invalid month format (YYYY-MM)' };
      const list = this.getLockedMonths();
      if (!list.includes(m)) {
        list.push(m);
        this.setLockedMonths(list);
        this.logAudit({
          action: 'MONTH_LOCKED',
          entity_type: 'SECURITY',
          record_id: 0,
          summary: 'Month ' + m + ' locked (is month ki entries/edits band ki gayi hain)',
          old_value: '',
          new_value: { locked_month: m, locked_months: list }
        });
      }
      return { success: true, month: m, locked_months: list };
    },

    unlockMonth(monthStr) {
      const m = String(monthStr || '').trim();
      const list = this.getLockedMonths();
      // Clear ONLY this specific month, leaving all other locked months intact!
      const updated = list.filter(x => x !== m);
      this.setLockedMonths(updated);
      this.logAudit({
        action: 'MONTH_UNLOCKED',
        entity_type: 'SECURITY',
        record_id: 0,
        summary: 'Month ' + m + ' unlocked (keval yahi month khola gaya hai, baki locked months surakshit hain)',
        old_value: '',
        new_value: { unlocked_month: m, remaining_locked_months: updated }
      });
      return { success: true, month: m, locked_months: updated };
    },

    isDateOrMonthLocked(dateStr) {
      if (!dateStr) return { locked: false };
      const month = String(dateStr).slice(0, 7);
      const lockedMonths = this.getLockedMonths();
      if (lockedMonths.includes(month)) {
        return { locked: true, month, reason: 'Month Locked: ' + month + ' माह की एंट्री लॉक है।' };
      }
      const lockDate = this.getLockDate();
      if (lockDate && String(dateStr) <= lockDate) {
        return { locked: true, month, reason: 'Date Locked: ' + formatDateDDMMYYYY(lockDate) + ' तक की तारीखें लॉक हैं।' };
      }
      return { locked: false, month };
    },

    logAudit(entry) {
      if (!Array.isArray(this.data.audit_logs)) this.data.audit_logs = [];
      const toStr = (v) => {
        if (v === undefined || v === null || v === '') return '';
        return typeof v === 'string' ? v : JSON.stringify(v);
      };
      this.data.audit_logs.push({
        id: this.nextId('audit_logs'),
        user_id: 1,
        action: String(entry.action || 'EVENT'),
        entity_type: String(entry.entity_type || ''),
        record_id: entry.record_id !== undefined && entry.record_id !== null ? entry.record_id : null,
        summary: String(entry.summary || ''),
        old_value: toStr(entry.old_value),
        new_value: toStr(entry.new_value),
        timestamp: new Date().toISOString()
      });
    },

    getAuditLogs(opts) {
      const o = opts || {};
      const actionFilter = String(o.action || '').trim();
      const search = String(o.search || '').trim().toLowerCase();
      const limit = Math.min(Math.max(parseInt(String(o.limit || '200'), 10) || 200, 1), 1000);
      const list = Array.isArray(this.data.audit_logs) ? [...this.data.audit_logs] : [];
      list.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
      return list.filter(item => {
        if (actionFilter && item.action !== actionFilter) return false;
        if (search) {
          const hay = [item.summary, item.action, item.entity_type, item.old_value, item.new_value].join(' ').toLowerCase();
          if (hay.indexOf(search) === -1) return false;
        }
        return true;
      }).slice(0, limit);
    },

    getGroupById(id) {
      return this.data.account_groups.find(g => Number(g.id) === Number(id)) || null;
    },

    getAccountById(id) {
      return this.data.accounts.find(a => Number(a.id) === Number(id)) || null;
    },

    getAccounts() {
      return this.data.accounts
        .map(a => {
          const g = this.getGroupById(a.group_id);
          return {
            ...a,
            group_name: g ? g.name : '',
            group_type: g ? g.type : ''
          };
        })
        .sort((a, b) => String(a.code).localeCompare(String(b.code)));
    },

    isAccountActiveForActiveFY(acc) {
      if (!acc) return false;
      const fy = this.getActiveFinancialYear();
      const start = fy ? fy.start_date : '1900-01-01';
      const end = fy ? fy.end_date : '2100-12-31';
      const postedVoucherIds = new Set(
        this.data.vouchers
          .filter(v => {
            if ((v.status || 'POSTED') !== 'POSTED') return false;
            if (fy && Number(v.financial_year_id) === Number(fy.id)) return true;
            return v.date >= start && v.date <= end;
          })
          .map(v => Number(v.id))
      );
      return this.data.voucher_entries.some(
        ve =>
          postedVoucherIds.has(Number(ve.voucher_id)) &&
          Number(ve.account_id) === Number(acc.id) &&
          (Number(ve.debit || 0) > 0 || Number(ve.credit || 0) > 0)
      );
    },

    getPostedEntrySumsByAccount() {
      const postedVoucherIds = new Set(
        this.data.vouchers.filter(v => (v.status || 'POSTED') === 'POSTED').map(v => Number(v.id))
      );
      const map = {};
      for (const ve of this.data.voucher_entries) {
        if (!postedVoucherIds.has(Number(ve.voucher_id))) continue;
        const aid = Number(ve.account_id);
        if (!map[aid]) map[aid] = { total_debit: 0, total_credit: 0 };
        map[aid].total_debit += Number(ve.debit || 0);
        map[aid].total_credit += Number(ve.credit || 0);
      }
      return map;
    },

    getCashBankAccounts() {
      const sums = this.getPostedEntrySumsByAccount();
      return this.data.accounts
        .filter(a => a.is_cash === 1 || a.is_cash === true || a.is_bank === 1 || a.is_bank === true)
        .map(a => {
          const s = sums[Number(a.id)] || { total_debit: 0, total_credit: 0 };
          const op = Number(a.opening_balance || 0);
          const opType = a.opening_balance_type || 'Dr';
          const td = s.total_debit + (opType === 'Dr' ? op : 0);
          const tc = s.total_credit + (opType === 'Cr' ? op : 0);
          return {
            ...a,
            total_debit: td,
            total_credit: tc,
            current_balance: td - tc
          };
        })
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    },

    getExpenseIncomeAccounts() {
      return this.getAccounts()
        .filter(a => a.group_type === 'INCOME' || a.group_type === 'EXPENSE')
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    },

    getAccountGroups(all) {
      const list = all
        ? this.data.account_groups
        : this.data.account_groups.filter(g => g.type === 'INCOME' || g.type === 'EXPENSE');
      return [...list].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    },

    createAccount({ name, group_id, is_cash = 0, is_bank = 0 }) {
      const targetGroup = this.getGroupById(group_id);
      if (!targetGroup) return { success: false, error: 'Selected account group not found' };
      const existingCodes = new Set(this.data.accounts.map(a => String(a.code || '').trim().toUpperCase()));
      const prefixMap = { INCOME: 'I', EXPENSE: 'E', LIABILITY: 'L', CAPITAL: 'C', ASSET: 'A' };
      const prefix = prefixMap[String(targetGroup.type || '').toUpperCase()] || 'A';
      let maxNum = 1000;
      existingCodes.forEach(c => {
        if (c.startsWith(prefix)) {
          const num = parseInt(c.slice(prefix.length).replace(/[^0-9]/g, ''), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      let nextNum = maxNum + 1;
      while (existingCodes.has(prefix + nextNum)) nextNum++;
      const newCode = prefix + nextNum;
      const defaultBalType = (targetGroup.type === 'INCOME' || targetGroup.type === 'LIABILITY' || targetGroup.type === 'CAPITAL') ? 'Cr' : 'Dr';
      const newAcc = {
        id: this.nextId('accounts'),
        code: newCode,
        name: String(name || '').trim(),
        group_id: Number(group_id),
        is_cash: is_cash ? 1 : 0,
        is_bank: is_bank ? 1 : 0,
        opening_balance: 0,
        opening_balance_type: defaultBalType,
        is_active: 1,
        created_at: new Date().toISOString()
      };
      this.data.accounts.push(newAcc);
      this.logAudit({
        action: 'CREATE_ACCOUNT',
        entity_type: 'ACCOUNT',
        record_id: newAcc.id,
        summary: 'Created account ' + newAcc.code + ' - ' + newAcc.name,
        old_value: '',
        new_value: { code: newAcc.code, name: newAcc.name, group_id: newAcc.group_id }
      });
      this.persist();
      return { success: true, id: newAcc.id, code: newCode };
    },

    updateAccount(id, { code, name, group_id }) {
      const acc = this.getAccountById(id);
      if (!acc) return { success: false, error: 'Account not found' };
      const cleanName = String(name || '').trim();
      if (!cleanName) return { success: false, error: 'Account name is required' };
      const nextGroup = this.getGroupById(group_id);
      if (!nextGroup) return { success: false, error: 'Selected account group not found' };
      if ((acc.is_cash === 1 || acc.is_bank === 1) && nextGroup.type !== 'ASSET') {
        return { success: false, error: 'Cash and Bank accounts must remain under an Asset group.' };
      }
      const prev = { code: acc.code, name: acc.name, group_id: acc.group_id };
      if (code !== undefined && String(code).trim() !== '') {
        const cleanCode = String(code).trim().toUpperCase();
        const dup = this.data.accounts.find(a => Number(a.id) !== Number(id) && String(a.code).toUpperCase() === cleanCode);
        if (dup) return { success: false, error: 'Account code already exists. Please use a unique code.' };
        acc.code = cleanCode;
      }
      acc.name = cleanName;
      acc.group_id = Number(group_id);
      this.logAudit({
        action: 'UPDATE_ACCOUNT',
        entity_type: 'ACCOUNT',
        record_id: acc.id,
        summary: 'Updated account ' + acc.code + ' - ' + acc.name,
        old_value: prev,
        new_value: { code: acc.code, name: acc.name, group_id: acc.group_id }
      });
      this.persist();
      return { success: true };
    },

    updateOpeningBalance(id, { opening_balance, opening_balance_type }) {
      const acc = this.getAccountById(id);
      if (!acc) return { success: false, error: 'Account not found' };
      const prev = { opening_balance: acc.opening_balance, opening_balance_type: acc.opening_balance_type };
      acc.opening_balance = parseFloat(opening_balance) || 0;
      acc.opening_balance_type = opening_balance_type || 'Dr';
      this.logAudit({
        action: 'UPDATE_OPENING_BALANCE',
        entity_type: 'ACCOUNT',
        record_id: acc.id,
        summary: 'Updated opening balance for ' + acc.name + ' to ₹' + acc.opening_balance + ' ' + acc.opening_balance_type,
        old_value: prev,
        new_value: { opening_balance: acc.opening_balance, opening_balance_type: acc.opening_balance_type }
      });
      this.persist();
      return { success: true };
    },

    deleteAccount(id) {
      const acc = this.getAccountById(id);
      const used = this.data.voucher_entries.some(ve => Number(ve.account_id) === Number(id));
      if (used) {
        return { success: false, error: 'Cannot delete account with existing transactions' };
      }
      this.data.accounts = this.data.accounts.filter(a => Number(a.id) !== Number(id));
      this.logAudit({
        action: 'DELETE_ACCOUNT',
        entity_type: 'ACCOUNT',
        record_id: id,
        summary: 'Deleted account ' + (acc ? acc.code + ' - ' + acc.name : id),
        old_value: acc ? { code: acc.code, name: acc.name, group_id: acc.group_id } : '',
        new_value: ''
      });
      this.persist();
      return { success: true };
    },

    getFinancialYears() {
      return [...this.data.financial_years].sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
    },

    getActiveFinancialYear() {
      return this.data.financial_years.find(fy => fy.is_active === 1 || fy.is_active === true) || null;
    },

    activateFinancialYear(id) {
      let target = null;
      this.data.financial_years.forEach(fy => {
        fy.is_active = Number(fy.id) === Number(id) ? 1 : 0;
        if (fy.is_active === 1) target = fy;
      });
      this.logAudit({
        action: 'ACTIVATE_FINANCIAL_YEAR',
        entity_type: 'FINANCIAL_YEAR',
        record_id: id,
        summary: 'Activated financial year ' + (target ? target.name : id),
        old_value: '',
        new_value: target ? { id: target.id, name: target.name } : ''
      });
      this.persist();
      return { success: true };
    },

    createFinancialYear({ name, startDate, endDate }) {
      this.data.financial_years.forEach(fy => { fy.is_active = 0; });
      const newFy = {
        id: this.nextId('financial_years'),
        name: name.trim(),
        start_date: startDate,
        end_date: endDate,
        is_active: 1,
        is_closed: 0,
        created_at: new Date().toISOString()
      };
      this.data.financial_years.push(newFy);
      this.logAudit({
        action: 'CREATE_FINANCIAL_YEAR',
        entity_type: 'FINANCIAL_YEAR',
        record_id: newFy.id,
        summary: 'Created financial year ' + newFy.name,
        old_value: '',
        new_value: { name: newFy.name, start_date: startDate, end_date: endDate }
      });
      this.persist();
      return { success: true, id: newFy.id };
    },

    transferFinancialYear({ name, startDate, endDate }) {
      if (!name || !startDate || !endDate) {
        return { success: false, error: 'Session Name, Start Date, and End Date are required' };
      }
      const sums = this.getPostedEntrySumsByAccount();
      // Close active FYs
      this.data.financial_years.forEach(fy => {
        if (fy.is_active === 1 || fy.is_active === true) fy.is_closed = 1;
        fy.is_active = 0;
      });
      const newFy = {
        id: this.nextId('financial_years'),
        name: name.trim(),
        start_date: startDate,
        end_date: endDate,
        is_active: 1,
        is_closed: 0,
        created_at: new Date().toISOString()
      };
      this.data.financial_years.push(newFy);

      // Update opening balances
      for (const acc of this.data.accounts) {
        const g = this.getGroupById(acc.group_id);
        const groupType = g ? g.type : '';
        const s = sums[Number(acc.id)] || { total_debit: 0, total_credit: 0 };
        if (groupType === 'ASSET' || groupType === 'LIABILITY' || groupType === 'CAPITAL') {
          let startVal = 0;
          if (acc.opening_balance_type === 'Dr') startVal = Number(acc.opening_balance || 0);
          else if (acc.opening_balance_type === 'Cr') startVal = -Number(acc.opening_balance || 0);
          const totalNet = startVal + s.total_debit - s.total_credit;
          if (totalNet > 0) {
            acc.opening_balance = totalNet;
            acc.opening_balance_type = 'Dr';
          } else if (totalNet < 0) {
            acc.opening_balance = Math.abs(totalNet);
            acc.opening_balance_type = 'Cr';
          } else {
            acc.opening_balance = 0;
            acc.opening_balance_type = 'Dr';
          }
        } else {
          acc.opening_balance = 0;
          acc.opening_balance_type = 'Dr';
        }
      }
      this.logAudit({
        action: 'TRANSFER_FINANCIAL_YEAR',
        entity_type: 'FINANCIAL_YEAR',
        record_id: newFy.id,
        summary: 'Transferred closing balances into new session ' + newFy.name,
        old_value: '',
        new_value: { name: newFy.name, start_date: startDate, end_date: endDate }
      });
      this.persist();
      return { success: true, newFyId: newFy.id };
    },

    getVoucherByNo(voucherNo) {
      const v = this.data.vouchers.find(x => x.voucher_no === voucherNo);
      if (!v) return null;
      const entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
      return { ...v, entries };
    },

    getVoucherSlipData(voucherNo) {
      const v = this.getVoucherByNo(voucherNo);
      if (!v) return null;
      const fy = this.data.financial_years.find(f => Number(f.id) === Number(v.financial_year_id));
      const enrichedEntries = v.entries.map(e => {
        const acc = this.getAccountById(e.account_id);
        return {
          ...e,
          account_name: acc ? acc.name : 'Unknown Account',
          account_code: acc ? acc.code : ''
        };
      });
      return { ...v, fy_name: fy ? fy.name : '', entries: enrichedEntries };
    },

    createVoucher({ type, date, fyId, particulars, narration, entries }) {
      const lockCheck = this.isDateOrMonthLocked(date);
      if (lockCheck.locked) {
        return { success: false, error: lockCheck.reason + ' केवल इसी माह का लॉक हटाने के लिए Audit Log & Lock पेज पर जाएं।' };
      }

      const totalDebit = entries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
      const totalCredit = entries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
      if (Math.abs(totalDebit - totalCredit) > 0.01) {
        return { success: false, error: 'Total Debit must equal Total Credit' };
      }

      if (type === 'PAYMENT') {
        const creditEntries = entries.filter(e => Number(e.credit || 0) > 0);
        if (creditEntries.length === 0) {
          return { success: false, error: 'Payment voucher must credit a Cash or Bank account. (भुगतान केवल Cash या Bank खाते से ही हो सकता है।)' };
        }
        for (const ce of creditEntries) {
          const acc = this.getAccountById(ce.accountId);
          if (!acc || (!acc.is_cash && !acc.is_bank)) {
            return { success: false, error: 'Payment is allowed only from Cash or Bank accounts. (भुगतान केवल Cash या Bank खाते से ही हो सकता है।)' };
          }
        }
      }

      const matching = this.data.vouchers
        .filter(v => v.type === type && Number(v.financial_year_id) === Number(fyId))
        .sort((a, b) => b.id - a.id);
      let nextNum = 1;
      if (matching.length > 0 && matching[0].voucher_no) {
        const parts = matching[0].voucher_no.split('-');
        const lastNum = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(lastNum)) nextNum = lastNum + 1;
      }
      const prefixMap = { RECEIPT: 'RCT', PAYMENT: 'PMT', CONTRA: 'CON', JOURNAL: 'JRN' };
      const voucherNo = prefixMap[type] + '-' + String(nextNum).padStart(4, '0');
      const voucherId = this.nextId('vouchers');

      this.data.vouchers.push({
        id: voucherId,
        voucher_no: voucherNo,
        type,
        date,
        financial_year_id: Number(fyId),
        particulars: particulars || '',
        narration: narration || '',
        status: 'POSTED',
        created_by: 1,
        created_at: new Date().toISOString()
      });

      for (const entry of entries) {
        this.data.voucher_entries.push({
          id: this.nextId('voucher_entries'),
          voucher_id: voucherId,
          account_id: Number(entry.accountId),
          debit: Number(entry.debit || 0),
          credit: Number(entry.credit || 0),
          narration: entry.narration || ''
        });
      }

      this.logAudit({
        action: 'CREATE_VOUCHER',
        entity_type: 'VOUCHER',
        record_id: voucherId,
        summary: 'Created ' + type + ' ' + voucherNo + ' (Date: ' + date + ', ₹' + totalDebit.toFixed(2) + ')',
        old_value: '',
        new_value: { voucher_no: voucherNo, type, date, particulars: particulars || '', amount: totalDebit }
      });

      this.persist();
      return { success: true, voucherId, voucherNo };
    },

    updateVoucher(voucherNo, { date, particulars, narration, entries }) {
      const v = this.data.vouchers.find(x => x.voucher_no === voucherNo);
      if (!v) return { success: false, error: 'Voucher not found' };

      const oldLockCheck = this.isDateOrMonthLocked(v.date);
      if (oldLockCheck.locked) {
        return { success: false, error: oldLockCheck.reason + ' Edit करने के लिए Audit Log & Lock पेज पर केवल इसी माह का लॉक हटाएं।' };
      }
      const newLockCheck = this.isDateOrMonthLocked(date);
      if (newLockCheck.locked) {
        return { success: false, error: newLockCheck.reason + ' इस माह में वाउचर ट्रांसफर/तारीख नहीं बदली जा सकती।' };
      }

      const totalDebit = entries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
      const totalCredit = entries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
      if (Math.abs(totalDebit - totalCredit) > 0.01) {
        return { success: false, error: 'Total Debit must equal Total Credit' };
      }

      if (v.type === 'PAYMENT') {
        const creditEntries = entries.filter(e => Number(e.credit || 0) > 0);
        if (creditEntries.length === 0) {
          return { success: false, error: 'Payment voucher must credit a Cash or Bank account. (भुगतान केवल Cash या Bank खाते से ही हो सकता है।)' };
        }
        for (const ce of creditEntries) {
          const acc = this.getAccountById(ce.accountId);
          if (!acc || (!acc.is_cash && !acc.is_bank)) {
            return { success: false, error: 'Payment is allowed only from Cash or Bank accounts. (भुगतान केवल Cash या Bank खाते से ही हो सकता है।)' };
          }
        }
      }

      const prevSnap = {
        voucher_no: v.voucher_no,
        date: v.date,
        particulars: v.particulars || '',
        narration: v.narration || '',
        amount: this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id)).reduce((s, e) => s + Number(e.debit || 0), 0)
      };

      v.date = date;
      v.particulars = particulars || '';
      v.narration = narration || '';

      this.data.voucher_entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) !== Number(v.id));
      for (const entry of entries) {
        this.data.voucher_entries.push({
          id: this.nextId('voucher_entries'),
          voucher_id: v.id,
          account_id: Number(entry.accountId),
          debit: Number(entry.debit || 0),
          credit: Number(entry.credit || 0),
          narration: entry.narration || ''
        });
      }

      this.logAudit({
        action: 'UPDATE_VOUCHER',
        entity_type: 'VOUCHER',
        record_id: v.id,
        summary: 'Updated ' + v.type + ' ' + voucherNo + ' (Date: ' + date + ', ₹' + totalDebit.toFixed(2) + ')',
        old_value: prevSnap,
        new_value: { voucher_no: voucherNo, date, particulars: particulars || '', narration: narration || '', amount: totalDebit }
      });

      this.persist();
      return { success: true, voucherNo };
    },

    deleteVoucher(voucherNo) {
      const v = this.data.vouchers.find(x => x.voucher_no === voucherNo);
      if (!v) return { success: false, error: 'Voucher not found' };
      const lockCheck = this.isDateOrMonthLocked(v.date);
      if (lockCheck.locked) {
        return { success: false, error: lockCheck.reason + ' Delete करने के लिए Audit Log & Lock पेज पर केवल इसी माह का लॉक हटाएं।' };
      }
      const prevAmt = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id)).reduce((s, e) => s + Number(e.debit || 0), 0);
      this.data.voucher_entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) !== Number(v.id));
      this.data.vouchers = this.data.vouchers.filter(x => Number(x.id) !== Number(v.id));
      this.logAudit({
        action: 'DELETE_VOUCHER',
        entity_type: 'VOUCHER',
        record_id: v.id,
        summary: 'Deleted ' + v.type + ' ' + voucherNo + ' (Date: ' + v.date + ', ₹' + prevAmt.toFixed(2) + ')',
        old_value: { voucher_no: voucherNo, type: v.type, date: v.date, particulars: v.particulars || '', amount: prevAmt },
        new_value: ''
      });
      this.persist();
      return { success: true };
    },

    getReceiptsPayments(fromDate, toDate) {
      const activeFy = this.getActiveFinancialYear();
      const todayStr = todayISO();
      const from = String(fromDate || (activeFy && activeFy.start_date) || (todayStr.slice(0, 4) + '-04-01'));
      const to = String(toDate || (activeFy && activeFy.end_date) || todayStr);

      const postedByVoucherId = {};
      for (const v of this.data.vouchers) {
        if ((v.status || 'POSTED') === 'POSTED') postedByVoucherId[Number(v.id)] = v;
      }

      const priorMap = {};
      const periodMap = {};
      const receiptMap = {};
      const paymentMap = {};
      let journalCashAdj = 0;

      for (const ve of this.data.voucher_entries) {
        const v = postedByVoucherId[Number(ve.voucher_id)];
        if (!v) continue;
        const acc = this.getAccountById(ve.account_id);
        if (!acc) continue;
        const g = this.getGroupById(acc.group_id);
        const dr = Number(ve.debit || 0);
        const cr = Number(ve.credit || 0);
        const vDate = String(v.date || '');
        const aid = Number(acc.id);

        if (acc.is_cash === 1 || acc.is_cash === true || acc.is_bank === 1 || acc.is_bank === true) {
          if (vDate < from) {
            if (!priorMap[aid]) priorMap[aid] = { dr: 0, cr: 0 };
            priorMap[aid].dr += dr;
            priorMap[aid].cr += cr;
          } else if (vDate >= from && vDate <= to) {
            if (!periodMap[aid]) periodMap[aid] = { dr: 0, cr: 0 };
            periodMap[aid].dr += dr;
            periodMap[aid].cr += cr;
            if (v.type === 'JOURNAL') journalCashAdj += (dr - cr);
          }
        } else if (vDate >= from && vDate <= to) {
          if (v.type === 'RECEIPT' && cr > 0) {
            if (!receiptMap[aid]) receiptMap[aid] = { id: aid, code: acc.code, name: acc.name, group_name: g ? g.name : 'General', amount: 0 };
            receiptMap[aid].amount += cr;
          } else if (v.type === 'PAYMENT' && dr > 0) {
            if (!paymentMap[aid]) paymentMap[aid] = { id: aid, code: acc.code, name: acc.name, group_name: g ? g.name : 'General', amount: 0 };
            paymentMap[aid].amount += dr;
          }
        }
      }

      let openingCash = 0, openingBank = 0, closingCash = 0, closingBank = 0;
      const bankOpeningDetails = [];
      const bankClosingDetails = [];

      const cbAccounts = this.data.accounts
        .filter(a => a.is_cash === 1 || a.is_cash === true || a.is_bank === 1 || a.is_bank === true)
        .sort((a, b) => (Number(b.is_cash || 0) - Number(a.is_cash || 0)) || String(a.code).localeCompare(String(b.code)));

      for (const acc of cbAccounts) {
        const opRaw = Number(acc.opening_balance || 0);
        const baseOp = (acc.opening_balance_type || 'Dr') === 'Cr' ? -opRaw : opRaw;
        const p = priorMap[Number(acc.id)] || { dr: 0, cr: 0 };
        const t = periodMap[Number(acc.id)] || { dr: 0, cr: 0 };
        const opBal = baseOp + p.dr - p.cr;
        const clBal = opBal + t.dr - t.cr;
        if (acc.is_cash === 1 || acc.is_cash === true) {
          openingCash += opBal;
          closingCash += clBal;
        } else {
          openingBank += opBal;
          closingBank += clBal;
          bankOpeningDetails.push({ id: acc.id, code: acc.code, name: acc.name, amount: opBal });
          bankClosingDetails.push({ id: acc.id, code: acc.code, name: acc.name, amount: clBal });
        }
      }

      const receipts = Object.values(receiptMap).filter(r => r.amount > 0)
        .sort((a, b) => String(a.group_name).localeCompare(String(b.group_name)) || String(a.code).localeCompare(String(b.code)));
      const payments = Object.values(paymentMap).filter(p => p.amount > 0)
        .sort((a, b) => String(a.group_name).localeCompare(String(b.group_name)) || String(a.code).localeCompare(String(b.code)));

      const totalReceiptHeads = receipts.reduce((s, r) => s + r.amount, 0) + (journalCashAdj > 0 ? journalCashAdj : 0);
      const totalPaymentHeads = payments.reduce((s, p) => s + p.amount, 0) + (journalCashAdj < 0 ? Math.abs(journalCashAdj) : 0);

      if (journalCashAdj > 0.005) {
        receipts.push({ id: -1, code: 'JRN', name: 'Other Journal Receipts (Cash/Bank Adj.)', group_name: 'Adjustments', amount: journalCashAdj });
      } else if (journalCashAdj < -0.005) {
        payments.push({ id: -2, code: 'JRN', name: 'Other Journal Payments (Cash/Bank Adj.)', group_name: 'Adjustments', amount: Math.abs(journalCashAdj) });
      }

      const grandTotalReceipts = openingCash + openingBank + totalReceiptHeads;
      const grandTotalPayments = totalPaymentHeads + closingCash + closingBank;

      return {
        fromDate: from,
        toDate: to,
        openingCash,
        openingBank,
        bankOpeningDetails,
        receipts,
        payments,
        closingCash,
        closingBank,
        bankClosingDetails,
        totalReceiptHeads,
        totalPaymentHeads,
        grandTotalReceipts,
        grandTotalPayments,
        isBalanced: Math.abs(grandTotalReceipts - grandTotalPayments) < 0.05,
        difference: grandTotalReceipts - grandTotalPayments
      };
    },

    getFinalAccounts(fromDate, toDate) {
      const activeFy = this.getActiveFinancialYear();
      const todayStr = todayISO();
      const from = String(fromDate || (activeFy && activeFy.start_date) || (todayStr.slice(0, 4) + '-04-01'));
      const to = String(toDate || (activeFy && activeFy.end_date) || todayStr);

      const postedByVoucherId = {};
      for (const v of this.data.vouchers) {
        if ((v.status || 'POSTED') === 'POSTED') postedByVoucherId[Number(v.id)] = v;
      }

      const periodSum = {};
      const cumSum = {};
      let cumIncome = 0, cumExpense = 0;

      for (const ve of this.data.voucher_entries) {
        const v = postedByVoucherId[Number(ve.voucher_id)];
        if (!v) continue;
        const vDate = String(v.date || '');
        const aid = Number(ve.account_id);
        const dr = Number(ve.debit || 0);
        const cr = Number(ve.credit || 0);
        if (vDate <= to) {
          if (!cumSum[aid]) cumSum[aid] = { dr: 0, cr: 0 };
          cumSum[aid].dr += dr;
          cumSum[aid].cr += cr;
          const acc = this.getAccountById(aid);
          const g = acc ? this.getGroupById(acc.group_id) : null;
          if (g && g.type === 'INCOME') cumIncome += (cr - dr);
          else if (g && g.type === 'EXPENSE') cumExpense += (dr - cr);
        }
        if (vDate >= from && vDate <= to) {
          if (!periodSum[aid]) periodSum[aid] = { dr: 0, cr: 0 };
          periodSum[aid].dr += dr;
          periodSum[aid].cr += cr;
        }
      }

      const expenses = [];
      const incomes = [];
      const assets = [];
      const liabilities = [];
      let openingBalanceDiff = 0;

      const sortedAccounts = [...this.data.accounts].sort((a, b) => {
        const ga = this.getGroupById(a.group_id);
        const gb = this.getGroupById(b.group_id);
        return String(ga ? ga.name : '').localeCompare(String(gb ? gb.name : '')) || String(a.code).localeCompare(String(b.code));
      });

      for (const acc of sortedAccounts) {
        const g = this.getGroupById(acc.group_id);
        const gType = g ? g.type : '';
        const gName = g ? g.name : 'General';
        const opAmt = Number(acc.opening_balance || 0);
        const opType = acc.opening_balance_type || 'Dr';
        const opSigned = opType === 'Cr' ? -opAmt : opAmt;
        openingBalanceDiff += opSigned;

        const p = periodSum[Number(acc.id)] || { dr: 0, cr: 0 };
        const c = cumSum[Number(acc.id)] || { dr: 0, cr: 0 };

        if (gType === 'EXPENSE') {
          const amt = p.dr - p.cr;
          if (Math.abs(amt) > 0.005) expenses.push({ id: acc.id, code: acc.code, name: acc.name, group_name: gName, amount: amt });
        } else if (gType === 'INCOME') {
          const amt = p.cr - p.dr;
          if (Math.abs(amt) > 0.005) incomes.push({ id: acc.id, code: acc.code, name: acc.name, group_name: gName, amount: amt });
        } else if (gType === 'ASSET' || gType === 'LIABILITY' || gType === 'CAPITAL') {
          const net = opSigned + c.dr - c.cr;
          if (Math.abs(net) < 0.005) continue;
          if (gType === 'ASSET') {
            if (net >= 0) assets.push({ id: acc.id, code: acc.code, name: acc.name, group_name: gName, amount: net });
            else liabilities.push({ id: acc.id, code: acc.code, name: acc.name + ' (Overdraft/Cr)', group_name: gName, amount: Math.abs(net) });
          } else {
            if (net <= 0) liabilities.push({ id: acc.id, code: acc.code, name: acc.name, group_name: gName, amount: Math.abs(net) });
            else assets.push({ id: acc.id, code: acc.code, name: acc.name + ' (Dr Balance)', group_name: gName, amount: net });
          }
        }
      }

      const cumulativeSurplus = cumIncome - cumExpense;
      if (Math.abs(cumulativeSurplus) > 0.005) {
        if (cumulativeSurplus > 0) {
          liabilities.push({ id: -101, code: 'SURP', name: 'Excess of Income over Expenditure (Surplus)', group_name: 'Capital Account / General Fund', amount: cumulativeSurplus });
        } else {
          assets.push({ id: -102, code: 'DEF', name: 'Excess of Expenditure over Income (Deficit)', group_name: 'Accumulated Deficit', amount: Math.abs(cumulativeSurplus) });
        }
      }
      if (Math.abs(openingBalanceDiff) > 0.01) {
        if (openingBalanceDiff > 0) {
          liabilities.push({ id: -201, code: 'OPDF', name: 'Difference in Opening Balances', group_name: 'Opening Adjustment', amount: openingBalanceDiff });
        } else {
          assets.push({ id: -202, code: 'OPDF', name: 'Difference in Opening Balances', group_name: 'Opening Adjustment', amount: Math.abs(openingBalanceDiff) });
        }
      }

      const totalExpenses = expenses.reduce((s, x) => s + x.amount, 0);
      const totalIncomes = incomes.reduce((s, x) => s + x.amount, 0);
      const totalAssets = assets.reduce((s, a) => s + a.amount, 0);
      const totalLiabilities = liabilities.reduce((s, l) => s + l.amount, 0);

      return {
        fromDate: from,
        toDate: to,
        incomeExpenditure: {
          expenses,
          incomes,
          totalExpenses,
          totalIncomes,
          surplus: totalIncomes - totalExpenses,
          grandTotal: Math.max(totalExpenses, totalIncomes)
        },
        balanceSheet: {
          liabilities,
          assets,
          totalLiabilities,
          totalAssets,
          cumulativeSurplus,
          openingBalanceDiff,
          isBalanced: Math.abs(totalAssets - totalLiabilities) < 0.05
        }
      };
    },

    searchVouchers(q) {
      if (!q || !q.trim()) return [];
      const term = q.trim().toLowerCase();
      const matched = this.data.vouchers.filter(v => {
        const entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        const inHeader =
          (v.voucher_no || '').toLowerCase().includes(term) ||
          (v.particulars || '').toLowerCase().includes(term) ||
          (v.narration || '').toLowerCase().includes(term) ||
          (v.date || '').toLowerCase().includes(term);
        if (inHeader) return true;
        return entries.some(e => {
          const acc = this.getAccountById(e.account_id);
          return (
            (e.narration || '').toLowerCase().includes(term) ||
            (acc && (acc.name || '').toLowerCase().includes(term)) ||
            String(e.debit || '').includes(term) ||
            String(e.credit || '').includes(term)
          );
        });
      }).sort((a, b) => {
        const dc = String(b.date).localeCompare(String(a.date));
        return dc !== 0 ? dc : b.id - a.id;
      }).slice(0, 100);

      return matched.map(v => {
        const fy = this.data.financial_years.find(f => Number(f.id) === Number(v.financial_year_id));
        const entries = this.data.voucher_entries
          .filter(e => Number(e.voucher_id) === Number(v.id))
          .map(e => {
            const acc = this.getAccountById(e.account_id);
            return {
              ...e,
              account_name: acc ? acc.name : 'Unknown',
              account_code: acc ? acc.code : ''
            };
          });
        return { ...v, fy_name: fy ? fy.name : '', entries };
      });
    },

    getDayBook(month) {
      const targetVouchers = this.data.vouchers
        .filter(v => (v.status || 'POSTED') === 'POSTED' && (!month || String(v.date).startsWith(month)))
        .sort((a, b) => {
          const dc = String(a.date).localeCompare(String(b.date));
          return dc !== 0 ? dc : a.id - b.id;
        });

      const out = [];
      for (const v of targetVouchers) {
        const entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        for (const e of entries) {
          const acc = this.getAccountById(e.account_id);
          out.push({
            voucher_no: v.voucher_no,
            date: v.date,
            type: v.type,
            v_particulars: v.particulars,
            debit: Number(e.debit || 0),
            credit: Number(e.credit || 0),
            narration: (e.narration && String(e.narration).trim()) ? String(e.narration).trim() : (v.narration ? String(v.narration).trim() : ''),
            account_name: acc ? acc.name : '',
            is_cash: acc && (acc.is_cash === 1 || acc.is_cash === true) ? 1 : 0,
            is_bank: acc && (acc.is_bank === 1 || acc.is_bank === true) ? 1 : 0
          });
        }
      }
      return out;
    },

    getLedger(accountId) {
      const targetAcc = this.getAccountById(accountId);
      if (!targetAcc) return [];

      const postedVouchers = this.data.vouchers
        .filter(v => (v.status || 'POSTED') === 'POSTED')
        .sort((a, b) => {
          const dc = String(a.date).localeCompare(String(b.date));
          return dc !== 0 ? dc : a.id - b.id;
        });

      const realEntries = [];
      for (const v of postedVouchers) {
        const vEntries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        for (const e of vEntries) {
          if (Number(e.account_id) === Number(accountId)) {
            const candidates = vEntries.filter(e2 => Number(e2.account_id) !== Number(e.account_id));
            candidates.sort((a, b) => {
              const aa = this.getAccountById(a.account_id);
              const ab = this.getAccountById(b.account_id);
              const pa = (aa && (aa.is_bank || aa.is_cash)) ? 0 : 1;
              const pb = (ab && (ab.is_bank || ab.is_cash)) ? 0 : 1;
              return pa - pb;
            });
            const opposing = candidates[0] || null;
            const opposingAcc = opposing ? this.getAccountById(opposing.account_id) : null;
            realEntries.push({
              date: v.date,
              voucher_no: v.voucher_no,
              type: v.type,
              debit: Number(e.debit || 0),
              credit: Number(e.credit || 0),
              narration: (e.narration && String(e.narration).trim()) ? String(e.narration).trim() : (v.narration ? String(v.narration).trim() : ''),
              voucher_narration: v.narration || '',
              particulars: v.particulars || '',
              opposing_account_id: opposingAcc ? opposingAcc.id : null,
              opposing_account_name: opposingAcc ? opposingAcc.name : null,
              opposing_is_cash: opposingAcc && opposingAcc.is_cash ? 1 : 0,
              opposing_is_bank: opposingAcc && opposingAcc.is_bank ? 1 : 0
            });
          }
        }
      }

      // Cash Account Special Rule: Include Bank/Cheque/Charges Payments as Dual Virtual Entries
      if (targetAcc.is_cash === 1 || targetAcc.is_cash === true) {
        const virtualEntries = [];
        for (const v of postedVouchers) {
          const vEntries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
          const hasCashEntry = vEntries.some(e => {
            const a = this.getAccountById(e.account_id);
            return a && (a.is_cash === 1 || a.is_cash === true);
          });
          if (hasCashEntry) continue;

          const bankCredEntries = vEntries.filter(e => {
            const a = this.getAccountById(e.account_id);
            return a && (a.is_bank === 1 || a.is_bank === true) && Number(e.credit || 0) > 0;
          });
          const expDebEntries = vEntries.filter(e => {
            const a = this.getAccountById(e.account_id);
            return a && !a.is_cash && !a.is_bank && Number(e.debit || 0) > 0;
          });

          if (bankCredEntries.length > 0 && expDebEntries.length > 0) {
            for (const bpBank of bankCredEntries) {
              const bankAcc = this.getAccountById(bpBank.account_id);
              for (const bpExp of expDebEntries) {
                const expAcc = this.getAccountById(bpExp.account_id);
                const rawNarr = (bpExp.narration || v.narration || v.particulars || '').trim();
                const cleanNarr = rawNarr.replace(/^\((.*)\)$/, '$1').trim();
                const receiptBracket = cleanNarr
                  ? '(' + expAcc.name + ' - ' + cleanNarr + ')'
                  : '(' + expAcc.name + ')';
                const paymentBracket = cleanNarr
                  ? '(' + bankAcc.name + ' - ' + cleanNarr + ')'
                  : '(' + bankAcc.name + ')';

                virtualEntries.push({
                  date: v.date,
                  voucher_no: v.voucher_no,
                  type: v.type,
                  debit: Number(bpExp.debit || 0),
                  credit: 0,
                  narration: receiptBracket,
                  receipt_subtitle: receiptBracket,
                  particulars: bankAcc.name,
                  bank_account_id: bankAcc.id,
                  bank_account_name: bankAcc.name,
                  payment_account_id: expAcc.id,
                  payment_account_name: expAcc.name,
                  payment_mode_label: 'Paid from Bank',
                  raw_narration: cleanNarr,
                  is_virtual: true,
                  is_bank_cheque: true
                });

                virtualEntries.push({
                  date: v.date,
                  voucher_no: v.voucher_no,
                  type: v.type,
                  debit: 0,
                  credit: Number(bpExp.debit || 0),
                  narration: paymentBracket,
                  particulars: expAcc.name,
                  bank_account_id: bankAcc.id,
                  bank_account_name: bankAcc.name,
                  payment_account_id: expAcc.id,
                  payment_account_name: expAcc.name,
                  payment_mode_label: 'Paid from Bank',
                  raw_narration: cleanNarr,
                  is_virtual: true,
                  is_bank_cheque: true
                });
              }
            }
          }
        }

        const combined = [...realEntries, ...virtualEntries];
        combined.sort((a, b) => {
          const dc = String(a.date).localeCompare(String(b.date));
          if (dc !== 0) return dc;
          if (a.voucher_no === b.voucher_no) return (b.debit || 0) - (a.debit || 0);
          return String(a.voucher_no).localeCompare(String(b.voucher_no));
        });
        return combined;
      }

      return realEntries;
    },

    getTrialBalance() {
      const sums = this.getPostedEntrySumsByAccount();
      return this.getAccounts()
        .map(a => {
          const s = sums[Number(a.id)] || { total_debit: 0, total_credit: 0 };
          const op = Number(a.opening_balance || 0);
          const opType = a.opening_balance_type || 'Dr';
          const td = s.total_debit + (opType === 'Dr' ? op : 0);
          const tc = s.total_credit + (opType === 'Cr' ? op : 0);
          const net = td - tc;
          return {
            id: a.id,
            code: a.code,
            name: a.name,
            group_name: a.group_name,
            total_debit: td,
            total_credit: tc,
            net_balance: net
          };
        })
        .filter(b => Math.abs(b.net_balance) > 0.0001 || Number((this.getAccountById(b.id) || {}).opening_balance || 0) !== 0);
    },

    getDashboard() {
      const sums = this.getPostedEntrySumsByAccount();
      let cashBalance = 0;
      let bankBalance = 0;

      for (const a of this.data.accounts) {
        const s = sums[Number(a.id)] || { total_debit: 0, total_credit: 0 };
        const op = Number(a.opening_balance || 0);
        const opVal = a.opening_balance_type === 'Dr' ? op : -op;
        const bal = opVal + s.total_debit - s.total_credit;
        if (a.is_cash === 1 || a.is_cash === true) cashBalance += bal;
        if (a.is_bank === 1 || a.is_bank === true) bankBalance += bal;
      }

      const today = todayISO();
      const currentMonth = today.slice(0, 7);
      let todayReceipts = 0;
      let todayPayments = 0;
      let monthReceipts = 0;
      let monthPayments = 0;
      let monthVouchers = 0;
      let totalVouchers = 0;
      const monthMap = {};
      const expenseMap = {};
      const incomeMap = {};
      const paymentModes = { cashPayments: 0, bankPayments: 0, cashReceipts: 0, bankReceipts: 0 };
      const postedList = [];

      for (const v of this.data.vouchers) {
        if ((v.status || 'POSTED') !== 'POSTED') continue;
        totalVouchers += 1;
        postedList.push(v);
        const entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        const mKey = String(v.date).slice(0, 7);
        if (mKey === currentMonth) monthVouchers += 1;

        for (const e of entries) {
          const acc = this.getAccountById(e.account_id);
          if (!acc) continue;
          const cr = Number(e.credit || 0);
          const dr = Number(e.debit || 0);

          if (v.type === 'PAYMENT' && acc.is_cash) paymentModes.cashPayments += cr;
          if (v.type === 'PAYMENT' && acc.is_bank) paymentModes.bankPayments += cr;
          if (v.type === 'RECEIPT' && acc.is_cash) paymentModes.cashReceipts += dr;
          if (v.type === 'RECEIPT' && acc.is_bank) paymentModes.bankReceipts += dr;

          if (acc.is_cash || acc.is_bank) continue;

          if (v.type === 'RECEIPT') {
            if (v.date === today) todayReceipts += cr;
            if (mKey === currentMonth) monthReceipts += cr;
            if (!monthMap[mKey]) monthMap[mKey] = { month: mKey, receipts: 0, payments: 0 };
            monthMap[mKey].receipts += cr;
            if (cr > 0) {
              if (!incomeMap[acc.id]) incomeMap[acc.id] = { id: acc.id, name: acc.name, amount: 0 };
              incomeMap[acc.id].amount += cr;
            }
          } else if (v.type === 'PAYMENT') {
            if (v.date === today) todayPayments += dr;
            if (mKey === currentMonth) monthPayments += dr;
            if (!monthMap[mKey]) monthMap[mKey] = { month: mKey, receipts: 0, payments: 0 };
            monthMap[mKey].payments += dr;

            if (dr > 0) {
              if (!expenseMap[acc.id]) expenseMap[acc.id] = { id: acc.id, name: acc.name, amount: 0 };
              expenseMap[acc.id].amount += dr;
            }
          }
        }
      }

      const recentVouchers = postedList
        .sort((a, b) => {
          const dc = String(b.date).localeCompare(String(a.date));
          return dc !== 0 ? dc : b.id - a.id;
        })
        .slice(0, 12)
        .map(v => {
          const entries = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
          const drSum = entries.reduce((s, e) => s + Number(e.debit || 0), 0);
          const crSum = entries.reduce((s, e) => s + Number(e.credit || 0), 0);
          const primaryEntry = entries.find(e => {
            const a = this.getAccountById(e.account_id);
            return a && !a.is_cash && !a.is_bank;
          });
          const primaryAcc = primaryEntry ? this.getAccountById(primaryEntry.account_id) : null;
          return {
            voucher_no: v.voucher_no,
            date: v.date,
            type: v.type,
            particulars: v.particulars || '',
            narration: v.narration || '',
            amount: Math.max(drSum, crSum),
            primary_account: primaryAcc ? primaryAcc.name : ''
          };
        });

      const totalAccounts = this.data.accounts.filter(a => a.is_active !== 0).length;

      const monthlyTrend = Object.values(monthMap)
        .sort((a, b) => String(a.month).localeCompare(String(b.month)))
        .slice(-12);

      const topExpenses = Object.values(expenseMap)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);

      const topIncome = Object.values(incomeMap)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);

      return {
        cashBalance,
        bankBalance,
        todayReceipts,
        todayPayments,
        monthReceipts,
        monthPayments,
        monthVouchers,
        totalVouchers,
        totalAccounts,
        recentVouchers,
        monthlyTrend,
        topExpenses,
        topIncome,
        paymentModes
      };
    },

    getDailyIncomeExpenses(requestedDate) {
      const postedVouchers = this.data.vouchers.filter(v => (v.status || 'POSTED') === 'POSTED');
      let latestVoucherDate = todayISO();
      if (postedVouchers.length > 0) {
        latestVoucherDate = postedVouchers.map(v => String(v.date || '')).sort().pop() || todayISO();
      }
      const targetDate = (requestedDate && String(requestedDate).trim()) || latestVoucherDate;

      const cbAccs = this.getAccounts().filter(a => Number(a.is_active) !== 0 && (a.is_cash === 1 || a.is_cash === true || a.is_bank === 1 || a.is_bank === true));
      const priorMap = {};
      const dayMap = {};

      for (const v of postedVouchers) {
        const dStr = String(v.date || '');
        const lines = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        for (const l of lines) {
          const aid = Number(l.account_id);
          if (dStr < targetDate) {
            if (!priorMap[aid]) priorMap[aid] = { dr: 0, cr: 0 };
            priorMap[aid].dr += Number(l.debit || 0);
            priorMap[aid].cr += Number(l.credit || 0);
          } else if (dStr === targetDate) {
            if (!dayMap[aid]) dayMap[aid] = { dr: 0, cr: 0 };
            dayMap[aid].dr += Number(l.debit || 0);
            dayMap[aid].cr += Number(l.credit || 0);
          }
        }
      }

      let openingCashBalance = 0;
      let closingCashInHand = 0;
      let openingBankBalance = 0;
      let closingBankBalance = 0;

      for (const acc of cbAccs) {
        const baseOp = (acc.opening_balance_type === 'Cr' ? -1 : 1) * Number(acc.opening_balance || 0);
        const p = priorMap[Number(acc.id)] || { dr: 0, cr: 0 };
        const t = dayMap[Number(acc.id)] || { dr: 0, cr: 0 };
        const opBal = baseOp + p.dr - p.cr;
        const clBal = opBal + t.dr - t.cr;
        if (acc.is_cash === 1 || acc.is_cash === true) {
          openingCashBalance += opBal;
          closingCashInHand += clBal;
        } else {
          openingBankBalance += opBal;
          closingBankBalance += clBal;
        }
      }

      const priorDates = postedVouchers.map(v => String(v.date || '')).filter(d => d && d < targetDate).sort();
      const lastActivityDate = priorDates.length > 0 ? priorDates[priorDates.length - 1] : null;

      const dayVouchers = postedVouchers.filter(v => String(v.date) === targetDate).sort((a, b) => Number(a.id) - Number(b.id));
      const incomeItems = [];
      const expenseItems = [];
      const bankIncomeItems = [];
      const bankExpenseItems = [];

      for (const v of dayVouchers) {
        const lines = this.data.voucher_entries
          .filter(e => Number(e.voucher_id) === Number(v.id))
          .map(e => {
            const acc = this.getAccountById(e.account_id);
            const grp = acc ? this.getGroupById(acc.group_id) : null;
            return {
              ...e,
              account_name: acc ? acc.name : 'Account',
              account_code: acc ? acc.code : '',
              is_cash: acc && (acc.is_cash === 1 || acc.is_cash === true) ? 1 : 0,
              is_bank: acc && (acc.is_bank === 1 || acc.is_bank === true) ? 1 : 0,
              group_name: grp ? grp.name : ''
            };
          });

        const cashDr = lines.filter(l => l.is_cash === 1).reduce((s, l) => s + Number(l.debit || 0), 0);
        const cashCr = lines.filter(l => l.is_cash === 1).reduce((s, l) => s + Number(l.credit || 0), 0);
        const bankDr = lines.filter(l => l.is_bank === 1).reduce((s, l) => s + Number(l.debit || 0), 0);
        const bankCr = lines.filter(l => l.is_bank === 1).reduce((s, l) => s + Number(l.credit || 0), 0);
        const cleanVchNarr = String(v.narration || '').trim();

        if (cashDr > 0.001) {
          const oppCredits = lines.filter(l => l.is_cash !== 1 && Number(l.credit || 0) > 0.001);
          const oppSum = oppCredits.reduce((s, l) => s + Number(l.credit || 0), 0);
          if (oppCredits.length > 0 && Math.abs(oppSum - cashDr) < 0.02) {
            for (const opp of oppCredits) {
              incomeItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: String(opp.narration || cleanVchNarr || v.particulars || '').trim(),
                amount: Number(opp.credit || 0),
                mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH'
              });
            }
          } else {
            const firstOpp = oppCredits[0] || lines.find(l => l.is_cash !== 1);
            incomeItems.push({
              voucher_no: v.voucher_no,
              type: v.type,
              account_id: firstOpp ? firstOpp.account_id : null,
              account_code: firstOpp ? firstOpp.account_code : '',
              head_name: firstOpp ? firstOpp.account_name : (v.particulars || 'Cash Receipt'),
              group_name: firstOpp ? firstOpp.group_name : '',
              narration: String(cleanVchNarr || v.particulars || '').trim(),
              amount: cashDr,
              mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH'
            });
          }
        }

        if (cashCr > 0.001) {
          const oppDebits = lines.filter(l => l.is_cash !== 1 && Number(l.debit || 0) > 0.001);
          const oppSum = oppDebits.reduce((s, l) => s + Number(l.debit || 0), 0);
          if (oppDebits.length > 0 && Math.abs(oppSum - cashCr) < 0.02) {
            for (const opp of oppDebits) {
              expenseItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: String(opp.narration || cleanVchNarr || v.particulars || '').trim(),
                amount: Number(opp.debit || 0),
                mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH'
              });
            }
          } else {
            const firstOpp = oppDebits[0] || lines.find(l => l.is_cash !== 1);
            expenseItems.push({
              voucher_no: v.voucher_no,
              type: v.type,
              account_id: firstOpp ? firstOpp.account_id : null,
              account_code: firstOpp ? firstOpp.account_code : '',
              head_name: firstOpp ? firstOpp.account_name : (v.particulars || 'Cash Payment'),
              group_name: firstOpp ? firstOpp.group_name : '',
              narration: String(cleanVchNarr || v.particulars || '').trim(),
              amount: cashCr,
              mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH'
            });
          }
        }

        if (cashDr <= 0.001 && cashCr <= 0.001) {
          if (bankDr > 0.001 && v.type !== 'CONTRA') {
            lines.filter(l => l.is_bank !== 1 && Number(l.credit || 0) > 0.001).forEach(opp => {
              bankIncomeItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                head_name: opp.account_name,
                narration: String(opp.narration || cleanVchNarr || '').trim(),
                amount: Number(opp.credit || 0),
                mode: 'BANK'
              });
            });
          }
          if (bankCr > 0.001 && v.type !== 'CONTRA') {
            lines.filter(l => l.is_bank !== 1 && Number(l.debit || 0) > 0.001).forEach(opp => {
              bankExpenseItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                head_name: opp.account_name,
                narration: String(opp.narration || cleanVchNarr || '').trim(),
                amount: Number(opp.debit || 0),
                mode: 'BANK'
              });
            });
          }
        }
      }

      const totalCashIncome = incomeItems.reduce((s, x) => s + x.amount, 0);
      const totalCashExpense = expenseItems.reduce((s, x) => s + x.amount, 0);
      const totalBankIncome = bankIncomeItems.reduce((s, x) => s + x.amount, 0);
      const totalBankExpense = bankExpenseItems.reduce((s, x) => s + x.amount, 0);

      return {
        date: targetDate,
        latestVoucherDate,
        lastActivityDate,
        openingCashBalance,
        totalCashIncome,
        totalCashExpense,
        closingCashInHand,
        openingBankBalance,
        closingBankBalance,
        totalBankIncome,
        totalBankExpense,
        incomeItems,
        expenseItems,
        bankIncomeItems,
        bankExpenseItems
      };
    },

    getDailyIncomeExpensesMonthly(month) {
      const targetMonth = String(month || currentMonthISO()).trim();
      const monthStart = targetMonth + '-01';
      const postedVouchers = this.data.vouchers.filter(v => (v.status || 'POSTED') === 'POSTED');
      const cashAccs = this.getAccounts().filter(a => Number(a.is_active) !== 0 && (a.is_cash === 1 || a.is_cash === true));
      const cashIdSet = new Set(cashAccs.map(a => Number(a.id)));

      let runningBalance = 0;
      for (const acc of cashAccs) {
        runningBalance += (acc.opening_balance_type === 'Cr' ? -1 : 1) * Number(acc.opening_balance || 0);
      }

      const monthDayMap = {};
      for (const v of postedVouchers) {
        const dStr = String(v.date || '');
        const lines = this.data.voucher_entries.filter(e => Number(e.voucher_id) === Number(v.id));
        if (dStr < monthStart) {
          for (const l of lines) {
            if (cashIdSet.has(Number(l.account_id))) {
              runningBalance += Number(l.debit || 0) - Number(l.credit || 0);
            }
          }
        } else if (dStr.startsWith(targetMonth)) {
          if (!monthDayMap[dStr]) monthDayMap[dStr] = { cashIncome: 0, cashExpense: 0, vIds: new Set() };
          monthDayMap[dStr].vIds.add(v.id);
          for (const l of lines) {
            if (cashIdSet.has(Number(l.account_id))) {
              monthDayMap[dStr].cashIncome += Number(l.debit || 0);
              monthDayMap[dStr].cashExpense += Number(l.credit || 0);
            }
          }
        }
      }

      const monthOpeningBalance = runningBalance;
      const days = Object.keys(monthDayMap).sort().map(d => {
        const rec = monthDayMap[d];
        const openingBalance = runningBalance;
        const closingCashInHand = openingBalance + rec.cashIncome - rec.cashExpense;
        runningBalance = closingCashInHand;
        return {
          date: d,
          openingBalance,
          cashIncome: rec.cashIncome,
          cashExpense: rec.cashExpense,
          closingCashInHand,
          voucherCount: rec.vIds.size
        };
      });

      return {
        month: targetMonth,
        monthOpeningBalance,
        monthClosingBalance: runningBalance,
        days
      };
    },

    getOverdrawnAccounts() {
      const sums = this.getPostedEntrySumsByAccount();
      const overdrawn = [];
      for (const a of this.getAccounts()) {
        if (!(a.is_cash === 1 || a.is_cash === true) || a.is_active === 0) continue;
        const s = sums[Number(a.id)] || { total_debit: 0, total_credit: 0 };
        const op = Number(a.opening_balance || 0);
        const opType = a.opening_balance_type || 'Dr';
        const td = s.total_debit + (opType === 'Dr' ? op : 0);
        const tc = s.total_credit + (opType === 'Cr' ? op : 0);
        const net = td - tc;
        if (net < -0.01) {
          overdrawn.push({
            id: a.id,
            code: a.code,
            name: a.name,
            is_cash: true,
            is_bank: false,
            group_name: a.group_name,
            balance: net,
            deficit: Math.abs(net),
            issueType: 'CASH_DEFICIT'
          });
        }
      }
      return {
        hasOverdraft: overdrawn.length > 0,
        count: overdrawn.length,
        accounts: overdrawn
      };
    },

    getBackupStats() {
      const jsonStr = JSON.stringify(this.data);
      return {
        fileSize: jsonStr.length,
        lastModified: new Date().toISOString(),
        vouchers: this.data.vouchers.length,
        entries: this.data.voucher_entries.length,
        accounts: this.data.accounts.length,
        financialYears: this.data.financial_years.length
      };
    },

    async exportJsonBackup() {
      const payload = {
        app: 'SmartSchool Accounts Manager',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        summary: {
          schools: this.data.schools.length,
          financialYears: this.data.financial_years.length,
          accountGroups: this.data.account_groups.length,
          accounts: this.data.accounts.length,
          vouchers: this.data.vouchers.length,
          voucherEntries: this.data.voucher_entries.length
        },
        data: this.data
      };
      const filename = 'SchoolAccounts_DataBackup_' + todayISO() + '.json';
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: filename,
            types: [{ description: 'JSON Data Backup', accept: { 'application/json': ['.json'] } }]
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    restoreJsonBackup(payload) {
      const tables = payload.data || payload;
      if (!tables || !Array.isArray(tables.accounts) || !Array.isArray(tables.vouchers)) {
        return { success: false, error: 'Invalid JSON backup format. Missing accounts or vouchers table.' };
      }
      this.data = {
        schools: Array.isArray(tables.schools) && tables.schools.length ? tables.schools : buildSeedDatabase().schools,
        financial_years: Array.isArray(tables.financial_years) && tables.financial_years.length ? tables.financial_years : buildSeedDatabase().financial_years,
        account_groups: Array.isArray(tables.account_groups) && tables.account_groups.length ? tables.account_groups : buildSeedDatabase().account_groups,
        accounts: tables.accounts,
        vouchers: tables.vouchers,
        voucher_entries: Array.isArray(tables.voucher_entries) ? tables.voucher_entries : [],
        audit_logs: Array.isArray(tables.audit_logs) ? tables.audit_logs : []
      };
      this.persist();
      return {
        success: true,
        message: 'Restored ' + tables.accounts.length + ' accounts and ' + tables.vouchers.length + ' vouchers.'
      };
    }
  };

  /* ------------------------------------------------------------------------
     Offline Excel / CSV Export Engine
     ------------------------------------------------------------------------ */
  const ExportUtils = {
    C: {
      INK: 'FF141414',
      PAPER: 'FFFCFBF7',
      BANNER: 'FFEAE9E4',
      THEAD: 'FFF2F1ED',
      FOOTER: 'FFFAF9F5',
      WHITE: 'FFFFFFFF',
      OPENING: 'FFF9F9F8',
      GREEN_FG: 'FF15803D',
      GREEN_BG: 'FFF0FDF4',
      RED_FG: 'FFB91C1C',
      RED_BG: 'FFFEF2F2',
      BLUE_FG: 'FF1D4ED8',
      BLUE_BG: 'FFEFF6FF',
      GRAY_FG: 'FF6B7280',
      MUTED_FG: 'FF555555',
      NEUTRAL_BG: 'FFF3F4F6',
      NEUTRAL_FG: 'FF374151',
      AMBER_FG: 'FFB45309',
      AMBER_BG: 'FFFFFBEB',
      MATCH_BG: 'FFDCFCE7',
      MATCH_FG: 'FF166534',
      WARN_BG: 'FFFEF3C7',
      WARN_FG: 'FF92400E',
      GRID: 'FFD4D3CE',
      DASH: 'FF9CA3AF'
    },

    getEffectiveSchoolAndSigns() {
      const school = DB.getSchool();
      let signState = { includePrincipal: true, includeManager: true, principalName: school.principal_name || '', managerName: school.manager_name || '' };
      try {
        if (typeof PrintUtils !== 'undefined' && PrintUtils.getStoredSignState) {
          signState = PrintUtils.getStoredSignState();
        }
      } catch (e) {}
      return {
        schoolName: school.name || 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL',
        signs: signState
      };
    },

    solidFill(argb) {
      return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
    },

    estHeight(texts, colWidth, base) {
      let maxLines = 1;
      (texts || []).forEach(t => {
        if (!t) return;
        let wrapped = 0;
        String(t).split('\n').forEach(ln => {
          wrapped += Math.max(1, Math.ceil(ln.length / (colWidth || 34)));
        });
        maxLines = Math.max(maxLines, wrapped);
      });
      return Math.max(base || 22, maxLines * 14 + 8);
    },

    styleRangeRow(ws, rowNum, cStart, cEnd, opts) {
      for (let c = cStart; c <= cEnd; c++) {
        const cell = ws.getCell(rowNum, c);
        if (opts.fillArgb) cell.fill = this.solidFill(opts.fillArgb);
        const b = Object.assign({}, cell.border || {});
        if (opts.top) b.top = opts.top;
        if (opts.bottom) b.bottom = opts.bottom;
        if (c === cStart && opts.left) b.left = opts.left;
        else if (c > cStart && opts.innerVertical) b.left = opts.innerVertical;
        if (c === cEnd && opts.right) b.right = opts.right;
        else if (c < cEnd && opts.innerVertical) b.right = opts.innerVertical;
        cell.border = b;
      }
    },

    createSheet(wb, name, colWidths) {
      const safe = String(name || 'Register').substring(0, 31).replace(/[\\/*?:[\]]/g, '') || 'Register';
      const ws = wb.addWorksheet(safe, {
        views: [{ showGridLines: false }],
        pageSetup: {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 }
        }
      });
      ws.columns = colWidths.map(w => ({ width: w }));
      return ws;
    },

    getTypeStyle(tVal) {
      const t = String(tVal || '').toUpperCase();
      if (t.includes('RECEIPT')) return { bg: this.C.GREEN_BG, fg: this.C.GREEN_FG };
      if (t.includes('PAYMENT')) return { bg: this.C.RED_BG, fg: this.C.RED_FG };
      if (t.includes('CONTRA')) return { bg: this.C.BLUE_BG, fg: this.C.BLUE_FG };
      return { bg: this.C.NEUTRAL_BG, fg: this.C.NEUTRAL_FG };
    },

    appendExcelSignatureAndFooter(ws, startRow, totalCols, schoolName, signs, reportDate) {
      let r = startRow;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const dottedTop = { style: 'dotted', color: { argb: this.C.DASH } };

      const blocks = [];
      if (signs && signs.includePreparedBy) {
        blocks.push('____________________________\nPREPARED BY' + (signs.preparedByName ? '\n(' + String(signs.preparedByName).trim() + ')' : ''));
      }
      if (signs && signs.includeAccountant) {
        blocks.push('____________________________\nACCOUNTANT SIGNATURE' + (signs.accountantName ? '\n(' + String(signs.accountantName).trim() + ')' : ''));
      }
      if (signs && signs.includePrincipal) {
        blocks.push('____________________________\nPRINCIPAL SIGNATURE' + (signs.principalName ? '\n(' + String(signs.principalName).trim() + ')' : ''));
      }
      if (signs && signs.includeManager) {
        blocks.push('____________________________\nMANAGER SIGNATURE' + (signs.managerName ? '\n(' + String(signs.managerName).trim() + ')' : ''));
      }

      if (blocks.length > 0) {
        ws.getRow(r).height = 60;
        if (blocks.length === 1) {
          const startCol = Math.max(totalCols - Math.max(Math.floor(totalCols / 2), 1) + 1, 1);
          if (startCol > 1) ws.mergeCells(r, 1, r, startCol - 1);
          if (totalCols > startCol) ws.mergeCells(r, startCol, r, totalCols);
          const tc = ws.getCell(r, startCol);
          tc.value = blocks[0];
          tc.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.INK } };
          tc.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
        } else {
          const step = totalCols / blocks.length;
          let curStart = 1;
          for (let i = 0; i < blocks.length; i++) {
            const curEnd = i === blocks.length - 1 ? totalCols : Math.max(curStart, Math.min(totalCols - (blocks.length - 1 - i), Math.round((i + 1) * step)));
            if (curEnd > curStart) ws.mergeCells(r, curStart, r, curEnd);
            const cell = ws.getCell(r, curStart);
            cell.value = blocks[i];
            cell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.INK } };
            cell.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
            curStart = curEnd + 1;
          }
        }
        this.styleRangeRow(ws, r, 1, totalCols, { fillArgb: this.C.WHITE, top: dottedTop, left: med, right: med });
        r++;
      }

      const dTarget = reportDate || new Date();
      const dateStr = formatDateDDMMYYYY(dTarget) + ' (' + getDayName(dTarget) + ')';
      ws.getRow(r).height = 24;
      const leftEnd = Math.max(Math.floor(totalCols / 2), 1);
      if (totalCols > 1) {
        if (leftEnd > 1) ws.mergeCells(r, 1, r, leftEnd);
        if (totalCols > leftEnd + 1) ws.mergeCells(r, leftEnd + 1, r, totalCols);
        const fL = ws.getCell(r, 1);
        fL.value = 'VERIFIED OFFICIAL REGISTER • ' + String(schoolName || '').toUpperCase() + ' • DATE: ' + dateStr.toUpperCase();
        fL.font = { name: 'Consolas', size: 8.5, color: { argb: this.C.GRAY_FG } };
        fL.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

        const showDevCred = PrintUtils.getStoredSignState().includeDevCredit === true;
        const fR = ws.getCell(r, leftEnd + 1);
        if (showDevCred) {
          fR.value = {
            richText: [
              { text: 'DESIGNED AND DEVELOPED BY : ', font: { name: 'Segoe UI', size: 8, color: { argb: this.C.GRAY_FG } } },
              { text: 'Mr. Dalwinder Singh', font: { name: 'Georgia', size: 10, bold: true, color: { argb: this.C.INK } } }
            ]
          };
        } else {
          fR.value = '';
        }
        fR.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };
      } else {
        const showDevCred = PrintUtils.getStoredSignState().includeDevCredit === true;
        const fO = ws.getCell(r, 1);
        fO.value = showDevCred
          ? 'VERIFIED OFFICIAL REGISTER • ' + String(schoolName || '').toUpperCase() + ' • DATE: ' + dateStr.toUpperCase() + ' | Designed and Developed by : Mr. Dalwinder Singh'
          : 'VERIFIED OFFICIAL REGISTER • ' + String(schoolName || '').toUpperCase() + ' • DATE: ' + dateStr.toUpperCase();
        fO.font = { name: 'Segoe UI', size: 8.5, color: { argb: this.C.GRAY_FG } };
        fO.alignment = { horizontal: 'center', vertical: 'middle' };
      }
      this.styleRangeRow(ws, r, 1, totalCols, { fillArgb: this.C.FOOTER, top: med, bottom: med, left: med, right: med });
    },

    async triggerExcelDownload(wb, fileName) {
      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName.endsWith('.xlsx') ? fileName : fileName + '.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    downloadCsvFile(rows, fileName) {
      const csvContent = rows.map(row => row.map(cell => {
        if (cell === null || cell === undefined) return '""';
        return '"' + String(cell).replace(/"/g, '""') + '"';
      }).join(',')).join('\r\n');
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName.endsWith('.csv') ? fileName : fileName + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    exportDayBook(monthLabel, receipts, payments, summary, format) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const fname = 'DayBook_' + String(monthLabel || '').replace(/[^a-zA-Z0-9-]/g, '_');

      if (format === 'csv' || !window.ExcelJS) {
        const csvRows = [
          [ctx.schoolName.toUpperCase()],
          ['DAY BOOK - ' + String(monthLabel || '').toUpperCase()],
          ['RECEIPTS (DEBIT SIDE)', '', '', '', '', '|', 'PAYMENTS (CREDIT SIDE)', '', '', '', ''],
          ['Date', 'Vch No.', 'Type', 'Particular', 'Amount (₹)', '|', 'Date', 'Vch No.', 'Type', 'Particular', 'Amount (₹)']
        ];
        const maxRows = Math.max(receipts.length, payments.length, 1);
        for (let i = 0; i < maxRows; i++) {
          const r = receipts[i];
          const p = payments[i];
          const rPart = r && !r.isPlaceholder ? [r.particulars || r.account_name || '-', r.narration ? String(r.narration).trim() : ''].filter(Boolean).join('\n') : '';
          const pPart = p && !p.isPlaceholder ? [p.particulars || p.account_name || '-', p.narration ? String(p.narration).trim() : ''].filter(Boolean).join('\n') : '';
          csvRows.push([
            r && !r.isPlaceholder ? formatDateShort(r.date) : '',
            r && !r.isPlaceholder ? (r.voucher_no || '-') : '',
            r && !r.isPlaceholder ? (r.type || '-') : '',
            rPart,
            r && !r.isPlaceholder ? (Number(r.amount || 0) > 0 ? Number(r.amount) : '-') : '',
            '|',
            p && !p.isPlaceholder ? formatDateShort(p.date) : '',
            p && !p.isPlaceholder ? (p.voucher_no || '-') : '',
            p && !p.isPlaceholder ? (p.type || '-') : '',
            pPart,
            p && !p.isPlaceholder ? (Number(p.amount || 0) > 0 ? Number(p.amount) : '-') : ''
          ]);
        }
        csvRows.push(['TOTAL RECEIPTS:', '', '', '', Number(summary.totalReceipts || 0), '|', 'TOTAL PAYMENTS:', '', '', '', Number(summary.totalPayments || 0)]);
        this.downloadCsvFile(csvRows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      const ws = this.createSheet(wb, 'Day Book', [10, 12, 11, 34, 15, 10, 12, 11, 34, 15]);
      const totalCols = 10;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 24;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Georgia', size: 13, bold: true, color: { argb: this.C.INK } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 20;
      ws.getCell(2, 1).value = 'DAY BOOK – ' + String(monthLabel || '').toUpperCase();
      ws.getCell(2, 1).font = { name: 'Georgia', size: 10.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.mergeCells(3, 1, 3, 5);
      ws.mergeCells(3, 6, 3, 10);
      ws.getRow(3).height = 22;
      ws.getCell(3, 1).value = 'RECEIPTS (DEBIT SIDE)';
      ws.getCell(3, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 3, 1, 5, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getCell(3, 6).value = 'PAYMENTS (CREDIT SIDE)';
      ws.getCell(3, 6).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(3, 6).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 3, 6, 10, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getRow(4).height = 20;
      const headers = ['DATE', 'VCH NO.', 'TYPE', 'PARTICULAR', 'AMOUNT (₹)', 'DATE', 'VCH NO.', 'TYPE', 'PARTICULAR', 'AMOUNT (₹)'];
      const hAligns = ['center', 'center', 'center', 'left', 'right', 'center', 'center', 'center', 'left', 'right'];
      headers.forEach((h, i) => {
        const c = ws.getCell(4, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.MUTED_FG } };
        c.alignment = { horizontal: hAligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(ws, 4, 1, 5, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });
      this.styleRangeRow(ws, 4, 6, 10, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      let rIdx = 5;
      const maxRows = Math.max(receipts.length, payments.length, 1);
      for (let i = 0; i < maxRows; i++) {
        const rec = receipts[i];
        const pay = payments[i];
        const rHas = rec && !rec.isPlaceholder;
        const pHas = pay && !pay.isPlaceholder;
        const rPart = rHas ? String(rec.particulars || rec.account_name || '-') : '';
        const rNarr = rHas && rec.narration ? String(rec.narration).trim() : '';
        const pPart = pHas ? String(pay.particulars || pay.account_name || '-') : '';
        const pNarr = pHas && pay.narration ? String(pay.narration).trim() : '';

        ws.getRow(rIdx).height = this.estHeight([rNarr ? rPart + '\n' + rNarr : rPart, pNarr ? pPart + '\n' + pNarr : pPart], 32, 24);
        this.styleRangeRow(ws, rIdx, 1, 5, { fillArgb: this.C.PAPER, bottom: grid, left: med, right: med, innerVertical: grid });
        this.styleRangeRow(ws, rIdx, 6, 10, { fillArgb: this.C.PAPER, bottom: grid, left: med, right: med, innerVertical: grid });

        if (rHas) {
          const c1 = ws.getCell(rIdx, 1);
          c1.value = formatDateShort(rec.date);
          c1.font = { name: 'Segoe UI', size: 9, color: { argb: this.C.INK } };
          c1.alignment = { horizontal: 'center', vertical: 'middle' };

          const c2 = ws.getCell(rIdx, 2);
          c2.value = rec.voucher_no || '-';
          c2.font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.INK } };
          c2.alignment = { horizontal: 'center', vertical: 'middle' };

          const c3 = ws.getCell(rIdx, 3);
          const tSt = this.getTypeStyle(rec.type);
          c3.value = String(rec.type || '-').toUpperCase();
          c3.font = { name: 'Segoe UI', size: 8, bold: true, color: { argb: tSt.fg } };
          c3.fill = this.solidFill(tSt.bg);
          c3.alignment = { horizontal: 'center', vertical: 'middle' };

          const c4 = ws.getCell(rIdx, 4);
          if (rNarr) {
            c4.value = { richText: [{ text: rPart, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } } }, { text: '\n' + rNarr, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: this.C.GRAY_FG } } }] };
          } else {
            c4.value = rPart;
            c4.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
          }
          c4.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

          const c5 = ws.getCell(rIdx, 5);
          const amt = Number(rec.amount || 0);
          c5.value = amt > 0 ? amt : '-';
          c5.numFmt = '#,##0.00';
          c5.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.GREEN_FG } };
          c5.alignment = { horizontal: 'right', vertical: 'middle' };
        }

        if (pHas) {
          const c6 = ws.getCell(rIdx, 6);
          c6.value = formatDateShort(pay.date);
          c6.font = { name: 'Segoe UI', size: 9, color: { argb: this.C.INK } };
          c6.alignment = { horizontal: 'center', vertical: 'middle' };

          const c7 = ws.getCell(rIdx, 7);
          c7.value = pay.voucher_no || '-';
          c7.font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.INK } };
          c7.alignment = { horizontal: 'center', vertical: 'middle' };

          const c8 = ws.getCell(rIdx, 8);
          const tSt = this.getTypeStyle(pay.type);
          c8.value = String(pay.type || '-').toUpperCase();
          c8.font = { name: 'Segoe UI', size: 8, bold: true, color: { argb: tSt.fg } };
          c8.fill = this.solidFill(tSt.bg);
          c8.alignment = { horizontal: 'center', vertical: 'middle' };

          const c9 = ws.getCell(rIdx, 9);
          if (pNarr) {
            c9.value = { richText: [{ text: pPart, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } } }, { text: '\n' + pNarr, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: this.C.GRAY_FG } } }] };
          } else {
            c9.value = pPart;
            c9.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
          }
          c9.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

          const c10 = ws.getCell(rIdx, 10);
          const amt = Number(pay.amount || 0);
          c10.value = amt > 0 ? amt : '-';
          c10.numFmt = '#,##0.00';
          c10.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.RED_FG } };
          c10.alignment = { horizontal: 'right', vertical: 'middle' };
        }
        rIdx++;
      }

      ws.getRow(rIdx).height = 24;
      ws.mergeCells(rIdx, 1, rIdx, 4);
      ws.mergeCells(rIdx, 6, rIdx, 9);
      this.styleRangeRow(ws, rIdx, 1, 5, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });
      this.styleRangeRow(ws, rIdx, 6, 10, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      const tl = ws.getCell(rIdx, 1);
      tl.value = 'TOTAL RECEIPTS:';
      tl.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      tl.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      const tvL = ws.getCell(rIdx, 5);
      tvL.value = Number(summary.totalReceipts || 0);
      tvL.numFmt = '₹#,##0.00';
      tvL.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: this.C.GREEN_FG } };
      tvL.alignment = { horizontal: 'right', vertical: 'middle' };
      tvL.border = Object.assign({}, tvL.border || {}, { bottom: dbl });

      const tr = ws.getCell(rIdx, 6);
      tr.value = 'TOTAL PAYMENTS:';
      tr.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      tr.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      const tvR = ws.getCell(rIdx, 10);
      tvR.value = Number(summary.totalPayments || 0);
      tvR.numFmt = '₹#,##0.00';
      tvR.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: this.C.RED_FG } };
      tvR.alignment = { horizontal: 'right', vertical: 'middle' };
      tvR.border = Object.assign({}, tvR.border || {}, { bottom: dbl });

      rIdx++;
      this.appendExcelSignatureAndFooter(ws, rIdx, totalCols, ctx.schoolName, ctx.signs);
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportCashBook(periodHeading, receipts, payments, summary, format, accountName, periodSubTitle) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const accLabel = accountName || 'Cash in Hand';
      const subtitle = periodSubTitle || ('DATE: ' + periodHeading);
      const fname = 'CashBook_' + String(periodHeading || 'Register').replace(/[^a-zA-Z0-9-]/g, '_');

      if (format === 'csv' || !window.ExcelJS) {
        const csvRows = [
          [ctx.schoolName.toUpperCase()],
          ['CASH BOOK - ' + accLabel.toUpperCase()],
          [subtitle.toUpperCase()],
          ['RECEIPTS (DEBIT SIDE)', '', '', '', '|', 'PAYMENTS (CREDIT SIDE)', '', '', ''],
          ['Date', 'Vch No.', 'Particulars', 'Amount (₹)', '|', 'Date', 'Vch No.', 'Particulars', 'Amount (₹)']
        ];
        const maxLen = Math.max(receipts.length, payments.length, 1);
        for (let i = 0; i < maxLen; i++) {
          const r = receipts[i];
          const p = payments[i];
          const rAmt = r && !r.isPlaceholder ? Number(r.amount != null ? r.amount : (r.debit || 0)) : 0;
          const pAmt = p && !p.isPlaceholder ? Number(p.amount != null ? p.amount : (p.credit || 0)) : 0;
          csvRows.push([
            r && !r.isPlaceholder ? (r.date ? formatDateIN(r.date) : '-') : '',
            r && !r.isPlaceholder ? (r.voucher_no || '-') : '',
            r && !r.isPlaceholder ? String(r.particulars || r.account_name || '-') : '',
            r && !r.isPlaceholder ? (rAmt > 0 ? rAmt : '-') : '',
            '|',
            p && !p.isPlaceholder ? (p.date ? formatDateIN(p.date) : '-') : '',
            p && !p.isPlaceholder ? (p.voucher_no || '-') : '',
            p && !p.isPlaceholder ? String(p.particulars || p.account_name || '-') : '',
            p && !p.isPlaceholder ? (pAmt > 0 ? pAmt : '-') : ''
          ]);
        }
        csvRows.push(['TOTAL RECEIPTS (Dr):', '', '', Number(summary.totalReceipts || 0), '|', 'TOTAL PAYMENTS (Cr):', '', '', Number(summary.totalPayments || 0)]);
        this.downloadCsvFile(csvRows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      const ws = this.createSheet(wb, 'Cash Book', [12, 12, 38, 16, 12, 12, 38, 16]);
      const totalCols = 8;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 18;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = 'CASH BOOK - ' + accLabel.toUpperCase();
      ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, totalCols);
      ws.getRow(3).height = 20;
      ws.getCell(3, 1).value = subtitle.toUpperCase();
      ws.getCell(3, 1).font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.INK } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.mergeCells(4, 1, 4, 4);
      ws.mergeCells(4, 5, 4, 8);
      ws.getRow(4).height = 22;
      ws.getCell(4, 1).value = 'RECEIPTS (DEBIT SIDE)';
      ws.getCell(4, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 4, 1, 4, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getCell(4, 5).value = 'PAYMENTS (CREDIT SIDE)';
      ws.getCell(4, 5).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 5).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 4, 5, 8, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getRow(5).height = 20;
      const cols = ['DATE', 'VCH NO.', 'PARTICULARS', 'AMOUNT (₹)', 'DATE', 'VCH NO.', 'PARTICULARS', 'AMOUNT (₹)'];
      const aligns = ['center', 'center', 'left', 'right', 'center', 'center', 'left', 'right'];
      cols.forEach((h, i) => {
        const c = ws.getCell(5, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.MUTED_FG } };
        c.alignment = { horizontal: aligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(ws, 5, 1, 4, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });
      this.styleRangeRow(ws, 5, 5, 8, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      const writeCashSide = (rowNum, colOffset, entry, isReceipt) => {
        if (!entry || entry.isPlaceholder) return;
        const part = String(entry.particulars || entry.account_name || '-');
        const isSys = entry.voucher_no === '-' || part.startsWith('Opening Balance') || part.startsWith('Closing Balance');
        const isClosing = part.startsWith('Closing Balance');
        const amt = Number(entry.amount != null ? entry.amount : (isReceipt ? entry.debit : entry.credit) || 0);

        if (isClosing) {
          this.styleRangeRow(ws, rowNum, colOffset + 1, colOffset + 4, { fillArgb: this.C.BLUE_BG, bottom: grid, left: med, right: med, innerVertical: grid });
        }

        const cDate = ws.getCell(rowNum, colOffset + 1);
        cDate.value = entry.date ? formatDateIN(entry.date) : '-';
        cDate.font = { name: 'Segoe UI', size: 9, color: { argb: this.C.GRAY_FG } };
        cDate.alignment = { horizontal: 'center', vertical: 'middle' };

        const cVch = ws.getCell(rowNum, colOffset + 2);
        cVch.value = entry.voucher_no || '-';
        cVch.font = { name: 'Consolas', size: 9, bold: !isSys, color: { argb: this.C.MUTED_FG } };
        cVch.alignment = { horizontal: 'center', vertical: 'middle' };

        const cPart = ws.getCell(rowNum, colOffset + 3);
        const lines = part.split('\n');
        const mainP = lines[0] || '';
        const subN = lines.slice(1).join('\n');
        if (isSys) {
          cPart.value = part;
          cPart.font = { name: 'Segoe UI', size: 9.5, bold: true, italic: true, color: { argb: this.C.BLUE_FG } };
        } else if (subN) {
          cPart.value = { richText: [{ text: mainP, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: mainP.includes('[Paid from Bank]') ? this.C.BLUE_FG : this.C.INK } } }, { text: '\n' + subN, font: { name: 'Segoe UI', size: 8.5, color: { argb: this.C.GRAY_FG } } }] };
        } else {
          cPart.value = mainP;
          cPart.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: mainP.includes('[Paid from Bank]') ? this.C.BLUE_FG : this.C.INK } };
        }
        cPart.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

        const cAmt = ws.getCell(rowNum, colOffset + 4);
        cAmt.value = amt > 0 ? amt : '-';
        cAmt.numFmt = '#,##0.00';
        cAmt.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: isSys ? this.C.BLUE_FG : (isReceipt ? this.C.GREEN_FG : this.C.RED_FG) } };
        cAmt.alignment = { horizontal: 'right', vertical: 'middle' };
      };

      let rIdx = 6;
      const maxLen = Math.max(receipts.length, payments.length, 1);
      for (let i = 0; i < maxLen; i++) {
        const r = receipts[i];
        const p = payments[i];
        ws.getRow(rIdx).height = this.estHeight([r && !r.isPlaceholder ? String(r.particulars || '') : '', p && !p.isPlaceholder ? String(p.particulars || '') : ''], 36, 22);
        this.styleRangeRow(ws, rIdx, 1, 4, { fillArgb: this.C.PAPER, bottom: grid, left: med, right: med, innerVertical: grid });
        this.styleRangeRow(ws, rIdx, 5, 8, { fillArgb: this.C.PAPER, bottom: grid, left: med, right: med, innerVertical: grid });
        writeCashSide(rIdx, 0, r, true);
        writeCashSide(rIdx, 4, p, false);
        rIdx++;
      }

      ws.getRow(rIdx).height = 24;
      ws.mergeCells(rIdx, 1, rIdx, 3);
      ws.mergeCells(rIdx, 5, rIdx, 7);
      this.styleRangeRow(ws, rIdx, 1, 4, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });
      this.styleRangeRow(ws, rIdx, 5, 8, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      const tl = ws.getCell(rIdx, 1);
      tl.value = 'TOTAL RECEIPTS (Dr):';
      tl.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      tl.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      const tvL = ws.getCell(rIdx, 4);
      tvL.value = Number(summary.totalReceipts || 0);
      tvL.numFmt = '₹#,##0.00';
      tvL.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: this.C.GREEN_FG } };
      tvL.alignment = { horizontal: 'right', vertical: 'middle' };
      tvL.border = Object.assign({}, tvL.border || {}, { bottom: dbl });

      const tr = ws.getCell(rIdx, 5);
      tr.value = 'TOTAL PAYMENTS (Cr):';
      tr.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      tr.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      const tvR = ws.getCell(rIdx, 8);
      tvR.value = Number(summary.totalPayments || 0);
      tvR.numFmt = '₹#,##0.00';
      tvR.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: this.C.RED_FG } };
      tvR.alignment = { horizontal: 'right', vertical: 'middle' };
      tvR.border = Object.assign({}, tvR.border || {}, { bottom: dbl });

      rIdx++;
      this.appendExcelSignatureAndFooter(ws, rIdx, totalCols, ctx.schoolName, ctx.signs);
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportCashBookSummaryLog(accountName, dailySummaryList, format, fileTag) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const fname = 'CashBook_Summary_' + String(fileTag || 'Log').replace(/[^a-zA-Z0-9-]/g, '_');

      if (format === 'csv' || !window.ExcelJS) {
        const rows = [
          [ctx.schoolName.toUpperCase()],
          ['DAILY OPENING & CLOSING BALANCES LOG'],
          ['ACCOUNT: ' + String(accountName || 'Cash').toUpperCase()],
          ['Date', 'Opening Balance (₹)', 'Daily Receipts (₹)', 'Daily Payments (₹)', 'Closing Balance (₹)']
        ];
        dailySummaryList.forEach(item => {
          const op = Number(item.openingBalance || 0);
          const cl = Number(item.closingBalance || 0);
          rows.push([
            item.date ? formatDateMediumGB(item.date) : '-',
            Math.abs(op).toFixed(2) + ' ' + (op >= 0 ? 'Dr' : 'Cr'),
            Number(item.totalReceipts || 0),
            Number(item.totalPayments || 0),
            Math.abs(cl).toFixed(2) + ' ' + (cl >= 0 ? 'Dr' : 'Cr')
          ]);
        });
        this.downloadCsvFile(rows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      const ws = this.createSheet(wb, 'Daily Summary Log', [18, 22, 20, 20, 22]);
      const totalCols = 5;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 18;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = 'DAILY OPENING & CLOSING BALANCES LOG';
      ws.getCell(2, 1).font = { name: 'Georgia', size: 13, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, totalCols);
      ws.getRow(3).height = 18;
      ws.getCell(3, 1).value = 'ACCOUNT: ' + String(accountName || 'Cash').toUpperCase();
      ws.getCell(3, 1).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.getRow(4).height = 22;
      const hTitles = ['DATE', 'OPENING BALANCE (₹)', 'DAILY RECEIPTS (₹)', 'DAILY PAYMENTS (₹)', 'CLOSING BALANCE (₹)'];
      const hAligns = ['left', 'right', 'right', 'right', 'right'];
      hTitles.forEach((h, i) => {
        const c = ws.getCell(4, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.MUTED_FG } };
        c.alignment = { horizontal: hAligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(ws, 4, 1, totalCols, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      let rIdx = 5;
      dailySummaryList.forEach(item => {
        ws.getRow(rIdx).height = 22;
        this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });
        const op = Number(item.openingBalance || 0);
        const rec = Number(item.totalReceipts || 0);
        const pay = Number(item.totalPayments || 0);
        const cl = Number(item.closingBalance || 0);

        const c1 = ws.getCell(rIdx, 1);
        c1.value = item.date ? formatDateMediumGB(item.date) : '-';
        c1.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
        c1.alignment = { horizontal: 'left', vertical: 'middle' };

        const c2 = ws.getCell(rIdx, 2);
        c2.value = '₹' + Math.abs(op).toFixed(2) + ' ' + (op >= 0 ? 'Dr' : 'Cr');
        c2.font = { name: 'Consolas', size: 9.5, color: { argb: op < 0 ? this.C.RED_FG : this.C.INK } };
        c2.alignment = { horizontal: 'right', vertical: 'middle' };

        const c3 = ws.getCell(rIdx, 3);
        c3.value = rec;
        c3.numFmt = '₹#,##0.00';
        c3.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.GREEN_FG } };
        c3.alignment = { horizontal: 'right', vertical: 'middle' };

        const c4 = ws.getCell(rIdx, 4);
        c4.value = pay;
        c4.numFmt = '₹#,##0.00';
        c4.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.RED_FG } };
        c4.alignment = { horizontal: 'right', vertical: 'middle' };

        const c5 = ws.getCell(rIdx, 5);
        c5.value = '₹' + Math.abs(cl).toFixed(2) + ' ' + (cl >= 0 ? 'Dr' : 'Cr');
        c5.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: cl < 0 ? this.C.RED_FG : this.C.INK } };
        c5.alignment = { horizontal: 'right', vertical: 'middle' };
        rIdx++;
      });

      this.appendExcelSignatureAndFooter(ws, rIdx, totalCols, ctx.schoolName, ctx.signs);
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    makeUniqueSheetName(rawName, usedNames) {
      const cleaned = String(rawName || 'Ledger').replace(/[\\/*?:[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Ledger';
      let candidate = cleaned.substring(0, 31).trim() || 'Ledger';
      if (!usedNames.has(candidate.toLowerCase())) {
        usedNames.add(candidate.toLowerCase());
        return candidate;
      }
      let counter = 2;
      while (true) {
        const suffix = ' (' + counter + ')';
        candidate = cleaned.substring(0, Math.max(31 - suffix.length, 1)).trim() + suffix;
        if (!usedNames.has(candidate.toLowerCase())) {
          usedNames.add(candidate.toLowerCase());
          return candidate;
        }
        counter++;
      }
    },

    writeLedgerWorksheet(wb, opts) {
      const ctx = opts.ctx;
      const isBankBook = opts.variant === 'bankbook';
      const ws = this.createSheet(wb, opts.sheetName, [13, 44, 13, 15, 15, 18]);
      const totalCols = 6;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 20;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = isBankBook ? ('BANK BOOK - ' + opts.accountName.toUpperCase()) : opts.accountName.toUpperCase();
      ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, totalCols);
      ws.getRow(3).height = 18;
      ws.getCell(3, 1).value = 'ACCOUNT CODE: ' + opts.accountCode + ' | ' + String(opts.groupName || 'ACCOUNT').toUpperCase();
      ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.getRow(4).height = 22;
      const hTitles = ['DATE', 'PARTICULARS', 'VCH NO.', 'DEBIT (₹)', 'CREDIT (₹)', 'BALANCE (₹)'];
      const hAligns = ['left', 'left', 'center', 'right', 'right', 'right'];
      hTitles.forEach((h, i) => {
        const c = ws.getCell(4, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        c.alignment = { horizontal: hAligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(ws, 4, 1, totalCols, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      ws.getRow(5).height = 22;
      this.styleRangeRow(ws, 5, 1, totalCols, { fillArgb: this.C.OPENING, bottom: grid, left: med, right: med, innerVertical: grid });
      ws.getCell(5, 1).value = '-';
      ws.getCell(5, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(5, 2).value = 'OPENING BALANCE';
      ws.getCell(5, 2).font = { name: 'Segoe UI', size: 9, bold: true, italic: true, color: { argb: this.C.INK } };
      ws.getCell(5, 2).alignment = { horizontal: 'left', vertical: 'middle' };
      ws.getCell(5, 3).value = '-';
      ws.getCell(5, 3).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(5, 4).value = '-';
      ws.getCell(5, 4).alignment = { horizontal: 'right', vertical: 'middle' };
      ws.getCell(5, 5).value = '-';
      ws.getCell(5, 5).alignment = { horizontal: 'right', vertical: 'middle' };
      ws.getCell(5, 6).value = Math.abs(opts.openingBalance || 0).toFixed(2) + ' ' + ((opts.openingBalance || 0) >= 0 ? 'Dr' : 'Cr');
      ws.getCell(5, 6).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(5, 6).alignment = { horizontal: 'right', vertical: 'middle' };

      let rIdx = 6;
      let totalDr = 0;
      let totalCr = 0;
      const entries = opts.entries || [];
      if (entries.length === 0) {
        ws.getRow(rIdx).height = 24;
        ws.mergeCells(rIdx, 1, rIdx, totalCols);
        const ec = ws.getCell(rIdx, 1);
        ec.value = 'No transactions found for this account.';
        ec.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: this.C.GRAY_FG } };
        ec.alignment = { horizontal: 'center', vertical: 'middle' };
        this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med });
        rIdx++;
      } else {
        entries.forEach(e => {
          const dr = Number(e.debit || 0);
          const cr = Number(e.credit || 0);
          totalDr += dr;
          totalCr += cr;

          let modeTag = '';
          let modeColor = this.C.BLUE_FG;
          if (opts.accountFlags && !opts.accountFlags.is_cash && !opts.accountFlags.is_bank && e.type === 'PAYMENT') {
            if (e.opposing_is_bank === 1) {
              modeTag = ' [Paid from Bank' + (e.opposing_account_name ? ' (' + e.opposing_account_name + ')' : '') + ']';
              modeColor = this.C.BLUE_FG;
            } else if (e.opposing_is_cash === 1) {
              modeTag = ' [Paid in Cash]';
              modeColor = this.C.GREEN_FG;
            }
          }
          const narr = String(e.narration || e.voucher_narration || '').trim();
          const part = String(e.particulars || '').trim();
          const combined = [e.type || '', modeTag, part, narr ? 'Narration: ' + narr : ''].filter(Boolean).join('\n');
          ws.getRow(rIdx).height = this.estHeight([combined], 40, 24);
          this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });

          const c1 = ws.getCell(rIdx, 1);
          c1.value = formatDateIN(e.date);
          c1.font = { name: 'Consolas', size: 9, color: { argb: this.C.INK } };
          c1.alignment = { horizontal: 'left', vertical: 'middle' };

          const runs = [];
          if (e.type) runs.push({ text: String(e.type).toUpperCase(), font: { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.INK } } });
          if (modeTag) runs.push({ text: modeTag, font: { name: 'Segoe UI', size: 8, bold: true, color: { argb: modeColor } } });
          if (part) runs.push({ text: (runs.length ? '\n' : '') + part, font: { name: 'Segoe UI', size: 9, color: { argb: this.C.INK } } });
          if (narr) {
            runs.push({ text: (runs.length ? '\n' : '') + 'NARRATION: ', font: { name: 'Segoe UI', size: 8, bold: true, color: { argb: this.C.GRAY_FG } } });
            runs.push({ text: narr, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: this.C.MUTED_FG } } });
          }
          const c2 = ws.getCell(rIdx, 2);
          c2.value = runs.length ? { richText: runs } : '-';
          c2.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

          const c3 = ws.getCell(rIdx, 3);
          c3.value = e.voucher_no || '-';
          c3.font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.INK } };
          c3.alignment = { horizontal: 'center', vertical: 'middle' };

          const c4 = ws.getCell(rIdx, 4);
          c4.value = dr > 0 ? dr : '-';
          c4.numFmt = '#,##0.00';
          c4.font = { name: 'Consolas', size: 9.5, color: { argb: this.C.INK } };
          c4.alignment = { horizontal: 'right', vertical: 'middle' };

          const c5 = ws.getCell(rIdx, 5);
          c5.value = cr > 0 ? cr : '-';
          c5.numFmt = '#,##0.00';
          c5.font = { name: 'Consolas', size: 9.5, color: { argb: this.C.INK } };
          c5.alignment = { horizontal: 'right', vertical: 'middle' };

          const c6 = ws.getCell(rIdx, 6);
          c6.value = Math.abs(e.balance || 0).toFixed(2) + ' ' + ((e.balance || 0) >= 0 ? 'Dr' : 'Cr');
          c6.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
          c6.alignment = { horizontal: 'right', vertical: 'middle' };

          rIdx++;
        });
      }

      ws.getRow(rIdx).height = 24;
      ws.mergeCells(rIdx, 1, rIdx, 3);
      this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.THEAD, top: med, bottom: thin, left: med, right: med, innerVertical: grid });

      const tL = ws.getCell(rIdx, 1);
      tL.value = 'TOTAL:';
      tL.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      tL.alignment = { horizontal: 'right', vertical: 'middle' };

      const tD = ws.getCell(rIdx, 4);
      tD.value = totalDr;
      tD.numFmt = '#,##0.00';
      tD.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      tD.alignment = { horizontal: 'right', vertical: 'middle' };

      const tC = ws.getCell(rIdx, 5);
      tC.value = totalCr;
      tC.numFmt = '#,##0.00';
      tC.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      tC.alignment = { horizontal: 'right', vertical: 'middle' };

      const tB = ws.getCell(rIdx, 6);
      tB.value = Math.abs(opts.closingBalance || 0).toFixed(2) + ' ' + ((opts.closingBalance || 0) >= 0 ? 'Dr' : 'Cr');
      tB.font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.INK } };
      tB.alignment = { horizontal: 'right', vertical: 'middle' };
      tB.border = Object.assign({}, tB.border || {}, { bottom: dbl });

      rIdx++;
      this.appendExcelSignatureAndFooter(ws, rIdx, totalCols, ctx.schoolName, ctx.signs);
    },

    exportLedger(accountName, accountCode, groupName, fromDate, toDate, openingBalance, closingBalance, entries, format, variant, accountFlags) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const isBankBook = variant === 'bankbook';
      const fname = (isBankBook ? 'BankBook_' : 'Ledger_') + accountName.replace(/[^a-zA-Z0-9]/g, '_');

      if (format === 'csv' || !window.ExcelJS) {
        const opText = Math.abs(openingBalance || 0).toFixed(2) + ' ' + ((openingBalance || 0) >= 0 ? 'Dr' : 'Cr');
        const rows = [
          [ctx.schoolName.toUpperCase()],
          [isBankBook ? ('BANK BOOK - ' + accountName.toUpperCase()) : accountName.toUpperCase()],
          ['ACCOUNT CODE: ' + accountCode + ' | ' + String(groupName || 'ACCOUNT').toUpperCase()],
          ['Date', 'Particulars', 'Vch No.', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)'],
          ['-', 'OPENING BALANCE', '-', '-', '-', opText]
        ];
        let tDr = 0, tCr = 0;
        entries.forEach(e => {
          const dr = Number(e.debit || 0), cr = Number(e.credit || 0);
          tDr += dr; tCr += cr;
          const details = [e.type || '', e.particulars || '', (e.narration || e.voucher_narration) ? 'Narration: ' + (e.narration || e.voucher_narration) : ''].filter(Boolean).join('\n') || '-';
          rows.push([formatDateIN(e.date), details, e.voucher_no || '-', dr > 0 ? dr : '-', cr > 0 ? cr : '-', Math.abs(e.balance || 0).toFixed(2) + ' ' + ((e.balance || 0) >= 0 ? 'Dr' : 'Cr')]);
        });
        rows.push(['TOTAL:', '', '', tDr, tCr, Math.abs(closingBalance || 0).toFixed(2) + ' ' + ((closingBalance || 0) >= 0 ? 'Dr' : 'Cr')]);
        this.downloadCsvFile(rows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      this.writeLedgerWorksheet(wb, {
        sheetName: isBankBook ? 'Bank Book' : 'Ledger',
        accountName,
        accountCode,
        groupName,
        fromDate,
        toDate,
        openingBalance,
        closingBalance,
        entries,
        variant,
        accountFlags,
        ctx
      });
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportAllLedgers(ledgersData) {
      if (!window.ExcelJS) {
        alert('Excel engine unavailable.');
        return;
      }
      const ctx = this.getEffectiveSchoolAndSigns();
      const wb = new window.ExcelJS.Workbook();
      const usedNames = new Set(['summary index']);

      const prepared = ledgersData.map(item => {
        const acc = item.account;
        const opRaw = Number(acc.opening_balance || 0);
        const opType = acc.opening_balance_type || 'Dr';
        const opSigned = opType === 'Dr' ? opRaw : -opRaw;
        let running = opSigned;
        let totalDr = 0;
        let totalCr = 0;
        const entriesWithBal = (item.entries || []).map(e => {
          const dr = Number(e.debit || 0);
          const cr = Number(e.credit || 0);
          totalDr += dr;
          totalCr += cr;
          running += dr - cr;
          return Object.assign({}, e, { balance: running });
        });
        const sheetName = this.makeUniqueSheetName((acc.code ? acc.code + ' ' : '') + acc.name, usedNames);
        return { acc, opSigned, closing: running, totalDr, totalCr, entriesWithBal, sheetName };
      });

      const idxWs = this.createSheet(wb, 'Summary Index', [12, 34, 22, 18, 16, 16, 18, 10]);
      const totalCols = 8;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      idxWs.mergeCells(1, 1, 1, totalCols);
      idxWs.getRow(1).height = 20;
      idxWs.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      idxWs.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: this.C.MUTED_FG } };
      idxWs.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(idxWs, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      idxWs.mergeCells(2, 1, 2, totalCols);
      idxWs.getRow(2).height = 24;
      idxWs.getCell(2, 1).value = 'ALL GENERAL LEDGERS — MASTER INDEX';
      idxWs.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: this.C.INK } };
      idxWs.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(idxWs, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      idxWs.mergeCells(3, 1, 3, totalCols);
      idxWs.getRow(3).height = 18;
      idxWs.getCell(3, 1).value = 'TOTAL ACTIVE ACCOUNTS: ' + prepared.length + ' | GENERATED ON: ' + formatDateDDMMYYYY(new Date()) + ' (Click any Account Name to open its Ledger sheet)';
      idxWs.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      idxWs.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(idxWs, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      idxWs.getRow(4).height = 22;
      const idxHeaders = ['CODE', 'ACCOUNT NAME (OPEN SHEET)', 'GROUP', 'OPENING BAL', 'TOTAL DEBIT (₹)', 'TOTAL CREDIT (₹)', 'CLOSING BAL', 'ENTRIES'];
      const idxAligns = ['left', 'left', 'left', 'right', 'right', 'right', 'right', 'center'];
      idxHeaders.forEach((h, i) => {
        const c = idxWs.getCell(4, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        c.alignment = { horizontal: idxAligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(idxWs, 4, 1, totalCols, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      let rIdx = 5;
      let grandDr = 0;
      let grandCr = 0;
      let grandEntries = 0;

      prepared.forEach(p => {
        grandDr += p.totalDr;
        grandCr += p.totalCr;
        grandEntries += p.entriesWithBal.length;

        idxWs.getRow(rIdx).height = 21;
        this.styleRangeRow(idxWs, rIdx, 1, totalCols, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });

        const c1 = idxWs.getCell(rIdx, 1);
        c1.value = p.acc.code || '-';
        c1.font = { name: 'Consolas', size: 9, color: { argb: this.C.GRAY_FG } };
        c1.alignment = { horizontal: 'left', vertical: 'middle' };

        const c2 = idxWs.getCell(rIdx, 2);
        c2.value = { text: p.acc.name, hyperlink: "#'" + p.sheetName.replace(/'/g, "''") + "'!A1" };
        c2.font = { name: 'Segoe UI', size: 9.5, bold: true, underline: true, color: { argb: this.C.BLUE_FG } };
        c2.alignment = { horizontal: 'left', vertical: 'middle' };

        const c3 = idxWs.getCell(rIdx, 3);
        c3.value = p.acc.group_name || 'General';
        c3.font = { name: 'Segoe UI', size: 8.5, color: { argb: this.C.MUTED_FG } };
        c3.alignment = { horizontal: 'left', vertical: 'middle' };

        const c4 = idxWs.getCell(rIdx, 4);
        c4.value = Math.abs(p.opSigned).toFixed(2) + ' ' + (p.opSigned >= 0 ? 'Dr' : 'Cr');
        c4.font = { name: 'Consolas', size: 9, color: { argb: this.C.INK } };
        c4.alignment = { horizontal: 'right', vertical: 'middle' };

        const c5 = idxWs.getCell(rIdx, 5);
        c5.value = p.totalDr > 0 ? p.totalDr : '-';
        c5.numFmt = '#,##0.00';
        c5.font = { name: 'Consolas', size: 9, color: { argb: this.C.INK } };
        c5.alignment = { horizontal: 'right', vertical: 'middle' };

        const c6 = idxWs.getCell(rIdx, 6);
        c6.value = p.totalCr > 0 ? p.totalCr : '-';
        c6.numFmt = '#,##0.00';
        c6.font = { name: 'Consolas', size: 9, color: { argb: this.C.INK } };
        c6.alignment = { horizontal: 'right', vertical: 'middle' };

        const c7 = idxWs.getCell(rIdx, 7);
        c7.value = Math.abs(p.closing).toFixed(2) + ' ' + (p.closing >= 0 ? 'Dr' : 'Cr');
        c7.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
        c7.alignment = { horizontal: 'right', vertical: 'middle' };

        const c8 = idxWs.getCell(rIdx, 8);
        c8.value = p.entriesWithBal.length;
        c8.font = { name: 'Consolas', size: 9, color: { argb: this.C.GRAY_FG } };
        c8.alignment = { horizontal: 'center', vertical: 'middle' };

        rIdx++;
      });

      idxWs.getRow(rIdx).height = 24;
      idxWs.mergeCells(rIdx, 1, rIdx, 4);
      this.styleRangeRow(idxWs, rIdx, 1, totalCols, { fillArgb: this.C.THEAD, top: med, bottom: thin, left: med, right: med, innerVertical: grid });
      const mL = idxWs.getCell(rIdx, 1);
      mL.value = 'GRAND TOTAL (ALL LEDGERS):';
      mL.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      mL.alignment = { horizontal: 'right', vertical: 'middle' };

      const mD = idxWs.getCell(rIdx, 5);
      mD.value = grandDr;
      mD.numFmt = '#,##0.00';
      mD.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      mD.alignment = { horizontal: 'right', vertical: 'middle' };
      mD.border = Object.assign({}, mD.border || {}, { bottom: dbl });

      const mC = idxWs.getCell(rIdx, 6);
      mC.value = grandCr;
      mC.numFmt = '#,##0.00';
      mC.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      mC.alignment = { horizontal: 'right', vertical: 'middle' };
      mC.border = Object.assign({}, mC.border || {}, { bottom: dbl });

      idxWs.getCell(rIdx, 7).value = prepared.length + ' Accounts';
      idxWs.getCell(rIdx, 7).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.INK } };
      idxWs.getCell(rIdx, 7).alignment = { horizontal: 'right', vertical: 'middle' };

      idxWs.getCell(rIdx, 8).value = grandEntries;
      idxWs.getCell(rIdx, 8).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.INK } };
      idxWs.getCell(rIdx, 8).alignment = { horizontal: 'center', vertical: 'middle' };

      rIdx++;
      this.appendExcelSignatureAndFooter(idxWs, rIdx, totalCols, ctx.schoolName, ctx.signs);

      prepared.forEach(p => {
        this.writeLedgerWorksheet(wb, {
          sheetName: p.sheetName,
          accountName: p.acc.name,
          accountCode: p.acc.code || '-',
          groupName: p.acc.group_name || 'Account',
          fromDate: p.entriesWithBal.length > 0 ? p.entriesWithBal[0].date : 'Start',
          toDate: p.entriesWithBal.length > 0 ? p.entriesWithBal[p.entriesWithBal.length - 1].date : 'Current',
          openingBalance: p.opSigned,
          closingBalance: p.closing,
          entries: p.entriesWithBal,
          variant: 'ledger',
          accountFlags: { is_cash: p.acc.is_cash, is_bank: p.acc.is_bank },
          ctx
        });
      });

      const fname = 'All_Ledgers_' + todayISO();
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportTrialBalance(rowsData, totalDebit, totalCredit, asOnDate, format) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;
      const diffAmount = Math.abs(totalDebit - totalCredit);
      const adjDr = Math.max(totalDebit, totalCredit);
      const adjCr = Math.max(totalDebit, totalCredit);
      const fname = 'TrialBalance_' + asOnDate.replace(/[^0-9-]/g, '');

      const grouped = {};
      rowsData.forEach(r => {
        const g = r.group_name || 'General';
        if (!grouped[g]) grouped[g] = [];
        grouped[g].push(r);
      });

      if (format === 'csv' || !window.ExcelJS) {
        const rows = [
          [ctx.schoolName.toUpperCase()],
          ['TRIAL BALANCE (तलपट)'],
          ['AS OF: ' + asOnDate],
          ['Code', 'Account Name', 'Debit Balance (₹)', 'Credit Balance (₹)']
        ];
        Object.keys(grouped).forEach(g => {
          rows.push([g.toUpperCase(), '', '', '']);
          grouped[g].forEach(r => {
            const dr = Number(r.debit || 0), cr = Number(r.credit || 0);
            rows.push([r.code || '-', r.name || '-', dr > 0 ? dr : '-', cr > 0 ? cr : '-']);
          });
        });
        if (!isBalanced) {
          rows.push(['-', 'Difference in Opening Balances (प्रारंभिक शेष में अंतर)', totalDebit < totalCredit ? diffAmount : '-', totalDebit > totalCredit ? diffAmount : '-']);
        }
        rows.push(['GRAND TOTAL', '', adjDr, adjCr]);
        rows.push([isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE', '', '', '']);
        this.downloadCsvFile(rows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      const ws = this.createSheet(wb, 'Trial Balance', [14, 46, 22, 22]);
      const totalCols = 4;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 20;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = 'TRIAL BALANCE (तलपट)';
      ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, totalCols);
      ws.getRow(3).height = 18;
      ws.getCell(3, 1).value = 'AS OF: ' + asOnDate;
      ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.getRow(4).height = 22;
      const cols = ['CODE', 'ACCOUNT NAME', 'DEBIT BALANCE (₹)', 'CREDIT BALANCE (₹)'];
      const aligns = ['left', 'left', 'right', 'right'];
      cols.forEach((h, i) => {
        const c = ws.getCell(4, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        c.alignment = { horizontal: aligns[i], vertical: 'middle' };
      });
      this.styleRangeRow(ws, 4, 1, totalCols, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      let rIdx = 5;
      Object.keys(grouped).forEach(gName => {
        ws.getRow(rIdx).height = 20;
        ws.mergeCells(rIdx, 1, rIdx, totalCols);
        const gc = ws.getCell(rIdx, 1);
        gc.value = gName.toUpperCase();
        gc.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        gc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
        this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.BANNER, top: grid, bottom: grid, left: med, right: med });
        rIdx++;

        grouped[gName].forEach(r => {
          ws.getRow(rIdx).height = 21;
          this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });
          const dr = Number(r.debit || 0), cr = Number(r.credit || 0);

          const c1 = ws.getCell(rIdx, 1);
          c1.value = r.code || '-';
          c1.font = { name: 'Consolas', size: 9, color: { argb: this.C.GRAY_FG } };
          c1.alignment = { horizontal: 'left', vertical: 'middle' };

          const c2 = ws.getCell(rIdx, 2);
          c2.value = r.name || '-';
          c2.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
          c2.alignment = { horizontal: 'left', vertical: 'middle' };

          const c3 = ws.getCell(rIdx, 3);
          c3.value = dr > 0 ? dr : '-';
          c3.numFmt = '#,##0.00';
          c3.font = { name: 'Consolas', size: 9.5, color: { argb: this.C.INK } };
          c3.alignment = { horizontal: 'right', vertical: 'middle' };

          const c4 = ws.getCell(rIdx, 4);
          c4.value = cr > 0 ? cr : '-';
          c4.numFmt = '#,##0.00';
          c4.font = { name: 'Consolas', size: 9.5, color: { argb: this.C.INK } };
          c4.alignment = { horizontal: 'right', vertical: 'middle' };
          rIdx++;
        });
      });

      if (!isBalanced) {
        ws.getRow(rIdx).height = 22;
        this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.AMBER_BG, top: thin, bottom: grid, left: med, right: med, innerVertical: grid });
        ws.getCell(rIdx, 1).value = '-';
        ws.getCell(rIdx, 1).font = { name: 'Consolas', size: 9, color: { argb: this.C.AMBER_FG } };
        const dN = ws.getCell(rIdx, 2);
        dN.value = 'Difference in Opening Balances (प्रारंभिक शेष में अंतर)';
        dN.font = { name: 'Segoe UI', size: 9.5, bold: true, italic: true, color: { argb: this.C.AMBER_FG } };
        dN.alignment = { horizontal: 'left', vertical: 'middle' };
        const dD = ws.getCell(rIdx, 3);
        dD.value = totalDebit < totalCredit ? diffAmount : '-';
        dD.numFmt = '#,##0.00';
        dD.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.AMBER_FG } };
        dD.alignment = { horizontal: 'right', vertical: 'middle' };
        const dC = ws.getCell(rIdx, 4);
        dC.value = totalDebit > totalCredit ? diffAmount : '-';
        dC.numFmt = '#,##0.00';
        dC.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.AMBER_FG } };
        dC.alignment = { horizontal: 'right', vertical: 'middle' };
        rIdx++;
      }

      ws.getRow(rIdx).height = 24;
      ws.mergeCells(rIdx, 1, rIdx, 2);
      this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: this.C.THEAD, top: med, bottom: thin, left: med, right: med, innerVertical: grid });
      const gtL = ws.getCell(rIdx, 1);
      gtL.value = 'GRAND TOTAL';
      gtL.font = { name: 'Georgia', size: 10, bold: true, italic: true, color: { argb: this.C.INK } };
      gtL.alignment = { horizontal: 'right', vertical: 'middle' };
      const gtD = ws.getCell(rIdx, 3);
      gtD.value = adjDr;
      gtD.numFmt = '#,##0.00';
      gtD.font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.INK } };
      gtD.alignment = { horizontal: 'right', vertical: 'middle' };
      const gtC = ws.getCell(rIdx, 4);
      gtC.value = adjCr;
      gtC.numFmt = '#,##0.00';
      gtC.font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.INK } };
      gtC.alignment = { horizontal: 'right', vertical: 'middle' };
      gtC.border = Object.assign({}, gtC.border || {}, { bottom: dbl });
      rIdx++;

      ws.getRow(rIdx).height = 20;
      ws.mergeCells(rIdx, 1, rIdx, totalCols);
      const st = ws.getCell(rIdx, 1);
      st.value = isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE';
      st.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: isBalanced ? this.C.MATCH_FG : this.C.WARN_FG } };
      st.alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: isBalanced ? this.C.MATCH_BG : this.C.WARN_BG, top: thin, bottom: thin, left: med, right: med });
      rIdx++;

      this.appendExcelSignatureAndFooter(ws, rIdx, totalCols, ctx.schoolName, ctx.signs);
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    writeDualStatementWorksheet(wb, sheetName, schoolName, title, subtitle, leftBanner, rightBanner, leftRows, rightRows, leftTotalLabel, rightTotalLabel, leftTotalAmount, rightTotalAmount, statusText, isOk, signs) {
      const ws = this.createSheet(wb, sheetName, [42, 18, 42, 18]);
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };
      const dbl = { style: 'double', color: { argb: this.C.INK } };

      ws.mergeCells(1, 1, 1, 4);
      ws.getRow(1).height = 20;
      ws.getCell(1, 1).value = schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, 4, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, 4);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = title;
      ws.getCell(2, 1).font = { name: 'Georgia', size: 13.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, 4, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, 4);
      ws.getRow(3).height = 18;
      ws.getCell(3, 1).value = subtitle;
      ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, 4, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.getRow(4).height = 21;
      ws.mergeCells(4, 1, 4, 2);
      ws.mergeCells(4, 3, 4, 4);
      ws.getCell(4, 1).value = leftBanner;
      ws.getCell(4, 1).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(4, 3).value = rightBanner;
      ws.getCell(4, 3).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 3).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 4, 1, 4, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });
      ws.getCell(4, 2).border = Object.assign({}, ws.getCell(4, 2).border || {}, { right: med });

      ws.getRow(5).height = 20;
      ['PARTICULARS', 'AMOUNT (₹)', 'PARTICULARS', 'AMOUNT (₹)'].forEach((h, i) => {
        const c = ws.getCell(5, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        c.alignment = { horizontal: i % 2 === 1 ? 'right' : 'left', vertical: 'middle' };
      });
      this.styleRangeRow(ws, 5, 1, 4, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });
      ws.getCell(5, 2).border = Object.assign({}, ws.getCell(5, 2).border || {}, { right: med });

      let rIdx = 6;
      const maxLen = Math.max(leftRows.length, rightRows.length, 1);
      for (let i = 0; i < maxLen; i++) {
        const l = leftRows[i] || { label: '', amount: null };
        const r = rightRows[i] || { label: '', amount: null };
        ws.getRow(rIdx).height = 20;
        this.styleRangeRow(ws, rIdx, 1, 4, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });

        const c1 = ws.getCell(rIdx, 1);
        c1.value = l.label || '';
        c1.font = { name: 'Segoe UI', size: 9, bold: Boolean(l.bold), italic: Boolean(l.isGroup), color: { argb: l.isGroup ? this.C.MUTED_FG : this.C.INK } };
        c1.alignment = { horizontal: 'left', vertical: 'middle', indent: l.indent || 0 };
        if (l.isGroup) {
          c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: this.C.PAPER } };
          ws.getCell(rIdx, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: this.C.PAPER } };
        }
        const c2 = ws.getCell(rIdx, 2);
        c2.value = l.amount === null || l.amount === undefined ? '' : l.amount;
        if (typeof l.amount === 'number') c2.numFmt = '#,##0.00';
        c2.font = { name: 'Consolas', size: 9, bold: Boolean(l.bold), color: { argb: l.colorArgb || this.C.INK } };
        c2.alignment = { horizontal: 'right', vertical: 'middle' };
        c2.border = Object.assign({}, c2.border || {}, { right: med });

        const c3 = ws.getCell(rIdx, 3);
        c3.value = r.label || '';
        c3.font = { name: 'Segoe UI', size: 9, bold: Boolean(r.bold), italic: Boolean(r.isGroup), color: { argb: r.isGroup ? this.C.MUTED_FG : this.C.INK } };
        c3.alignment = { horizontal: 'left', vertical: 'middle', indent: r.indent || 0 };
        if (r.isGroup) {
          c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: this.C.PAPER } };
          ws.getCell(rIdx, 4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: this.C.PAPER } };
        }
        const c4 = ws.getCell(rIdx, 4);
        c4.value = r.amount === null || r.amount === undefined ? '' : r.amount;
        if (typeof r.amount === 'number') c4.numFmt = '#,##0.00';
        c4.font = { name: 'Consolas', size: 9, bold: Boolean(r.bold), color: { argb: r.colorArgb || this.C.INK } };
        c4.alignment = { horizontal: 'right', vertical: 'middle' };

        rIdx++;
      }

      ws.getRow(rIdx).height = 24;
      this.styleRangeRow(ws, rIdx, 1, 4, { fillArgb: this.C.THEAD, top: med, bottom: thin, left: med, right: med, innerVertical: grid });
      ws.getCell(rIdx, 1).value = leftTotalLabel;
      ws.getCell(rIdx, 1).font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      ws.getCell(rIdx, 1).alignment = { horizontal: 'right', vertical: 'middle' };
      const lTot = ws.getCell(rIdx, 2);
      lTot.value = leftTotalAmount;
      lTot.numFmt = '#,##0.00';
      lTot.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      lTot.alignment = { horizontal: 'right', vertical: 'middle' };
      lTot.border = Object.assign({}, lTot.border || {}, { right: med, bottom: dbl });

      ws.getCell(rIdx, 3).value = rightTotalLabel;
      ws.getCell(rIdx, 3).font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      ws.getCell(rIdx, 3).alignment = { horizontal: 'right', vertical: 'middle' };
      const rTot = ws.getCell(rIdx, 4);
      rTot.value = rightTotalAmount;
      rTot.numFmt = '#,##0.00';
      rTot.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      rTot.alignment = { horizontal: 'right', vertical: 'middle' };
      rTot.border = Object.assign({}, rTot.border || {}, { bottom: dbl });
      rIdx++;

      if (statusText) {
        ws.getRow(rIdx).height = 20;
        ws.mergeCells(rIdx, 1, rIdx, 4);
        const st = ws.getCell(rIdx, 1);
        st.value = statusText;
        st.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: isOk ? this.C.MATCH_FG : this.C.WARN_FG } };
        st.alignment = { horizontal: 'center', vertical: 'middle' };
        this.styleRangeRow(ws, rIdx, 1, 4, { fillArgb: isOk ? this.C.MATCH_BG : this.C.WARN_BG, top: thin, bottom: thin, left: med, right: med });
        rIdx++;
      }

      this.appendExcelSignatureAndFooter(ws, rIdx, 4, schoolName, signs);
      return ws;
    },

    exportReceiptsPayments(data, format) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const fname = 'Receipts_Payments_' + data.fromDate + '_to_' + data.toDate;
      const leftRows = [
        { label: 'OPENING BALANCES', isGroup: true },
        { label: 'Cash in Hand', amount: data.openingCash, indent: 1 },
        { label: 'Cash at Bank (Total)', amount: data.openingBank, indent: 1 },
        ...(data.bankOpeningDetails || []).map(b => ({ label: '• ' + b.name, amount: b.amount, indent: 2 })),
        { label: 'RECEIPTS DURING PERIOD', isGroup: true },
        ...(data.receipts || []).map(r => ({ label: r.name, amount: r.amount, indent: 1, colorArgb: this.C.GREEN }))
      ];
      const rightRows = [
        { label: 'PAYMENTS DURING PERIOD', isGroup: true },
        ...(data.payments || []).map(p => ({ label: p.name, amount: p.amount, indent: 1, colorArgb: this.C.RED })),
        { label: 'CLOSING BALANCES', isGroup: true },
        { label: 'Cash in Hand', amount: data.closingCash, indent: 1, bold: true },
        { label: 'Cash at Bank (Total)', amount: data.closingBank, indent: 1, bold: true },
        ...(data.bankClosingDetails || []).map(b => ({ label: '• ' + b.name, amount: b.amount, indent: 2 }))
      ];

      if (format === 'csv' || !window.ExcelJS) {
        const rows = [
          [ctx.schoolName.toUpperCase()],
          ['RECEIPTS & PAYMENTS ACCOUNT'],
          ['Period: ' + data.fromDate + ' to ' + data.toDate],
          ['Receipts Particulars', 'Amount (₹)', 'Payments Particulars', 'Amount (₹)']
        ];
        const maxLen = Math.max(leftRows.length, rightRows.length);
        for (let i = 0; i < maxLen; i++) {
          rows.push([
            leftRows[i] ? leftRows[i].label : '',
            leftRows[i] && typeof leftRows[i].amount === 'number' ? leftRows[i].amount : '',
            rightRows[i] ? rightRows[i].label : '',
            rightRows[i] && typeof rightRows[i].amount === 'number' ? rightRows[i].amount : ''
          ]);
        }
        rows.push(['GRAND TOTAL', data.grandTotalReceipts, 'GRAND TOTAL', data.grandTotalPayments]);
        this.downloadCsvFile(rows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      this.writeDualStatementWorksheet(
        wb, 'Receipts & Payments', ctx.schoolName,
        'RECEIPTS & PAYMENTS ACCOUNT (प्राप्ति एवं भुगतान खाता)',
        'PERIOD: ' + data.fromDate + ' TO ' + data.toDate,
        'RECEIPTS (DR)', 'PAYMENTS (CR)',
        leftRows, rightRows,
        'TOTAL RECEIPTS', 'TOTAL PAYMENTS',
        data.grandTotalReceipts, data.grandTotalPayments,
        data.isBalanced ? '● RECEIPTS & PAYMENTS RECONCILED' : '▲ DIFFERENCE: ₹' + Math.abs(data.difference).toFixed(2),
        data.isBalanced, ctx.signs
      );
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportFinalAccounts(data, format) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const fname = 'Final_Accounts_' + data.fromDate + '_to_' + data.toDate;
      const ie = data.incomeExpenditure;
      const bs = data.balanceSheet;

      const ieLeft = (ie.expenses || []).map(x => ({ label: x.name, amount: x.amount, colorArgb: this.C.RED }));
      const ieRight = (ie.incomes || []).map(x => ({ label: x.name, amount: x.amount, colorArgb: this.C.GREEN }));
      if (ie.surplus > 0.005) ieLeft.push({ label: 'Excess of Income over Expenditure (Surplus)', amount: ie.surplus, bold: true, colorArgb: this.C.GREEN });
      else if (ie.surplus < -0.005) ieRight.push({ label: 'Excess of Expenditure over Income (Deficit)', amount: Math.abs(ie.surplus), bold: true, colorArgb: this.C.RED });

      const bsLeft = (bs.liabilities || []).map(x => ({ label: x.name, amount: x.amount, bold: x.id < 0 }));
      const bsRight = (bs.assets || []).map(x => ({ label: x.name, amount: x.amount, bold: x.id < 0 }));

      if (format === 'csv' || !window.ExcelJS) {
        const rows = [
          [ctx.schoolName.toUpperCase()],
          ['INCOME & EXPENDITURE ACCOUNT'],
          ['Period: ' + data.fromDate + ' to ' + data.toDate],
          ['Expenditure', 'Amount (₹)', 'Income', 'Amount (₹)']
        ];
        const m1 = Math.max(ieLeft.length, ieRight.length);
        for (let i = 0; i < m1; i++) {
          rows.push([ieLeft[i] ? ieLeft[i].label : '', ieLeft[i] ? ieLeft[i].amount : '', ieRight[i] ? ieRight[i].label : '', ieRight[i] ? ieRight[i].amount : '']);
        }
        rows.push(['TOTAL', ie.grandTotal, 'TOTAL', ie.grandTotal]);
        rows.push(['']);
        rows.push(['BALANCE SHEET AS ON ' + data.toDate]);
        rows.push(['Capital & Liabilities', 'Amount (₹)', 'Assets', 'Amount (₹)']);
        const m2 = Math.max(bsLeft.length, bsRight.length);
        for (let i = 0; i < m2; i++) {
          rows.push([bsLeft[i] ? bsLeft[i].label : '', bsLeft[i] ? bsLeft[i].amount : '', bsRight[i] ? bsRight[i].label : '', bsRight[i] ? bsRight[i].amount : '']);
        }
        rows.push(['TOTAL', bs.totalLiabilities, 'TOTAL', bs.totalAssets]);
        this.downloadCsvFile(rows, fname);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      this.writeDualStatementWorksheet(
        wb, 'Income & Expenditure', ctx.schoolName,
        'INCOME & EXPENDITURE ACCOUNT (आय एवं व्यय खाता)',
        'PERIOD: ' + data.fromDate + ' TO ' + data.toDate,
        'EXPENDITURE (DR)', 'INCOME (CR)',
        ieLeft, ieRight,
        'TOTAL EXPENDITURE', 'TOTAL INCOME',
        ie.grandTotal, ie.grandTotal,
        ie.surplus >= 0 ? '● NET SURPLUS: ₹' + ie.surplus.toFixed(2) : '▲ NET DEFICIT: ₹' + Math.abs(ie.surplus).toFixed(2),
        ie.surplus >= 0, ctx.signs
      );
      this.writeDualStatementWorksheet(
        wb, 'Balance Sheet', ctx.schoolName,
        'BALANCE SHEET (स्थिति विवरण)',
        'AS ON: ' + data.toDate,
        'CAPITAL & LIABILITIES', 'ASSETS',
        bsLeft, bsRight,
        'TOTAL LIABILITIES', 'TOTAL ASSETS',
        bs.totalLiabilities, bs.totalAssets,
        bs.isBalanced ? '● BALANCE SHEET TALLIED' : '▲ CHECK DIFFERENCE IN OPENING BALANCES',
        bs.isBalanced, ctx.signs
      );
      this.triggerExcelDownload(wb, fname).catch(err => console.error(err));
    },

    exportDailyIncomeExpenses(report, format) {
      const ctx = this.getEffectiveSchoolAndSigns();
      const signs = { ...ctx.signs, includePreparedBy: true, includeAccountant: true, includePrincipal: true };
      const ddmmyyyy = formatDateDDMMYYYY(report.date);
      const dayName = getDayName(report.date);
      const fileBase = 'Daily_Income_Expenses_' + report.date;

      const leftRows = [
        { vch: '-', particulars: report.lastActivityDate ? ('Opening Balance (Last Day Closing • ' + formatDateDDMMYYYY(report.lastActivityDate) + ')') : 'Opening Balance (Initial Cash b/d)', amount: report.openingCashBalance, isSys: true },
        ...(report.incomeItems || []).map(it => ({ vch: it.voucher_no || '-', particulars: it.narration ? it.head_name + ' (' + it.narration + ')' : it.head_name, amount: Number(it.amount || 0), isSys: false }))
      ];
      const rightRows = [
        ...(report.expenseItems || []).map(it => ({ vch: it.voucher_no || '-', particulars: it.narration ? it.head_name + ' (' + it.narration + ')' : it.head_name, amount: Number(it.amount || 0), isSys: false })),
        { vch: '-', particulars: 'Daily Cash in Hand (Closing Balance c/d)', amount: report.closingCashInHand, isSys: true }
      ];

      if (format === 'csv' || !window.ExcelJS) {
        const csvRows = [
          [ctx.schoolName.toUpperCase()],
          ['DAILY INCOME & EXPENSES REGISTER'],
          ['DATE: ' + ddmmyyyy, 'DAY: ' + dayName, 'OPENING BALANCE: ' + Number(report.openingCashBalance || 0).toFixed(2), 'CASH IN HAND: ' + Number(report.closingCashInHand || 0).toFixed(2)],
          ['INCOME / RECEIPTS', 'AMOUNT (₹)', '|', 'EXPENSES / PAYMENTS', 'AMOUNT (₹)']
        ];
        const maxLen = Math.max(leftRows.length, rightRows.length, 1);
        for (let i = 0; i < maxLen; i++) {
          csvRows.push([
            leftRows[i] ? leftRows[i].particulars : '',
            leftRows[i] ? leftRows[i].amount.toFixed(2) : '',
            '|',
            rightRows[i] ? rightRows[i].particulars : '',
            rightRows[i] ? rightRows[i].amount.toFixed(2) : ''
          ]);
        }
        csvRows.push(['TODAY TOTAL INCOME', Number(report.totalCashIncome || 0).toFixed(2), '|', 'TODAY TOTAL EXPENSES', Number(report.totalCashExpense || 0).toFixed(2)]);
        csvRows.push(['OPENING BALANCE (LAST DAY CLOSING)', Number(report.openingCashBalance || 0).toFixed(2), '|', 'DAILY CASH IN HAND', Number(report.closingCashInHand || 0).toFixed(2)]);
        this.downloadCsvFile(csvRows, fileBase);
        return;
      }

      const wb = new window.ExcelJS.Workbook();
      const ws = this.createSheet(wb, 'Daily Income & Expenses', [44, 18, 44, 18]);
      const totalCols = 4;
      const med = { style: 'medium', color: { argb: this.C.INK } };
      const thin = { style: 'thin', color: { argb: this.C.INK } };
      const grid = { style: 'thin', color: { argb: this.C.GRID } };

      ws.mergeCells(1, 1, 1, totalCols);
      ws.getRow(1).height = 20;
      ws.getCell(1, 1).value = ctx.schoolName.toUpperCase();
      ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: this.C.MUTED_FG } };
      ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
      this.styleRangeRow(ws, 1, 1, totalCols, { fillArgb: this.C.PAPER, top: med, left: med, right: med });

      ws.mergeCells(2, 1, 2, totalCols);
      ws.getRow(2).height = 24;
      ws.getCell(2, 1).value = 'DAILY INCOME & EXPENSES STATEMENT';
      ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: this.C.INK } };
      ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 2, 1, totalCols, { fillArgb: this.C.PAPER, left: med, right: med });

      ws.mergeCells(3, 1, 3, totalCols);
      ws.getRow(3).height = 20;
      ws.getCell(3, 1).value = 'DATE: ' + ddmmyyyy + '   |   DAY: ' + dayName.toUpperCase() + '   |   OPENING: ₹' + Number(report.openingCashBalance || 0).toFixed(2) + '   |   CASH IN HAND: ₹' + Number(report.closingCashInHand || 0).toFixed(2);
      ws.getCell(3, 1).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
      this.styleRangeRow(ws, 3, 1, totalCols, { fillArgb: this.C.PAPER, bottom: thin, left: med, right: med });

      ws.mergeCells(4, 1, 4, 2);
      ws.mergeCells(4, 3, 4, 4);
      ws.getRow(4).height = 22;
      ws.getCell(4, 1).value = 'DAILY INCOME / RECEIPTS (आवक)';
      ws.getCell(4, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 4, 1, 2, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getCell(4, 3).value = 'DAILY EXPENSES / PAYMENTS (खर्च)';
      ws.getCell(4, 3).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: this.C.INK } };
      ws.getCell(4, 3).alignment = { horizontal: 'center', vertical: 'middle' };
      this.styleRangeRow(ws, 4, 3, 4, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getRow(5).height = 20;
      ['INCOME PARTICULARS', 'AMOUNT (₹)', 'EXPENSE PARTICULARS', 'AMOUNT (₹)'].forEach((h, i) => {
        const c = ws.getCell(5, i + 1);
        c.value = h;
        c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: this.C.INK } };
        c.alignment = { horizontal: i === 1 || i === 3 ? 'right' : 'left', vertical: 'middle' };
      });
      this.styleRangeRow(ws, 5, 1, 2, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });
      this.styleRangeRow(ws, 5, 3, 4, { fillArgb: this.C.THEAD, bottom: thin, left: med, right: med, innerVertical: grid });

      let r = 6;
      const maxLen = Math.max(leftRows.length, rightRows.length, 1);
      for (let i = 0; i < maxLen; i++) {
        const L = leftRows[i];
        const R = rightRows[i];
        ws.getRow(r).height = this.estHeight([L ? L.particulars : '', R ? R.particulars : ''], 42, 22);
        this.styleRangeRow(ws, r, 1, 2, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });
        this.styleRangeRow(ws, r, 3, 4, { fillArgb: this.C.WHITE, bottom: grid, left: med, right: med, innerVertical: grid });

        if (L) {
          ws.getCell(r, 1).value = L.particulars;
          ws.getCell(r, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, italic: !!L.isSys, color: { argb: L.isSys ? this.C.BLUE_FG : this.C.INK } };
          ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          ws.getCell(r, 2).value = L.amount;
          ws.getCell(r, 2).numFmt = '#,##0.00';
          ws.getCell(r, 2).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: L.isSys ? this.C.BLUE_FG : this.C.GREEN_FG } };
          ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };
        }
        if (R) {
          ws.getCell(r, 3).value = R.particulars;
          ws.getCell(r, 3).font = { name: 'Segoe UI', size: 9.5, bold: true, italic: !!R.isSys, color: { argb: R.isSys ? this.C.BLUE_FG : this.C.INK } };
          ws.getCell(r, 3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          ws.getCell(r, 4).value = R.amount;
          ws.getCell(r, 4).numFmt = '#,##0.00';
          ws.getCell(r, 4).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: R.isSys ? this.C.BLUE_FG : this.C.RED_FG } };
          ws.getCell(r, 4).alignment = { horizontal: 'right', vertical: 'middle' };
        }
        r++;
      }

      ws.getRow(r).height = 24;
      this.styleRangeRow(ws, r, 1, 2, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });
      this.styleRangeRow(ws, r, 3, 4, { fillArgb: this.C.BANNER, top: thin, bottom: thin, left: med, right: med });

      ws.getCell(r, 1).value = "TODAY'S TOTAL INCOME:";
      ws.getCell(r, 1).font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      ws.getCell(r, 2).value = Number(report.totalCashIncome || 0);
      ws.getCell(r, 2).numFmt = '₹#,##0.00';
      ws.getCell(r, 2).font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.GREEN_FG } };
      ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };

      ws.getCell(r, 3).value = "TODAY'S TOTAL EXPENSES:";
      ws.getCell(r, 3).font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: this.C.INK } };
      ws.getCell(r, 3).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      ws.getCell(r, 4).value = Number(report.totalCashExpense || 0);
      ws.getCell(r, 4).numFmt = '₹#,##0.00';
      ws.getCell(r, 4).font = { name: 'Consolas', size: 10, bold: true, color: { argb: this.C.RED_FG } };
      ws.getCell(r, 4).alignment = { horizontal: 'right', vertical: 'middle' };
      r++;

      this.appendExcelSignatureAndFooter(ws, r, totalCols, ctx.schoolName, signs, report.date);
      this.triggerExcelDownload(wb, fileBase).catch(err => console.error(err));
    }
  };

  /* ------------------------------------------------------------------------
     Offline Print Engine (Standalone HTML + Direct Print + Modal)
     ------------------------------------------------------------------------ */
  const PrintUtils = {
    buildSignatureHtml(signOpts) {
      if (!signOpts || (!signOpts.includePreparedBy && !signOpts.includeAccountant && !signOpts.includePrincipal && !signOpts.includeManager)) return '';
      const blocks = [];
      if (signOpts.includePreparedBy) {
        blocks.push(
          '<div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;">' +
          '  <div style="height:26px;"></div>' +
          '  <div style="border-top:1.5px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;">Prepared By</div>' +
          (signOpts.preparedByName ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(signOpts.preparedByName) + '</div>' : '<div style="font-size:9px;color:#6B7280;margin-top:2px;font-style:italic;">Name &amp; Sign</div>') +
          '</div>'
        );
      }
      if (signOpts.includeAccountant) {
        blocks.push(
          '<div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;">' +
          '  <div style="height:26px;"></div>' +
          '  <div style="border-top:1.5px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;">Accountant Signature</div>' +
          (signOpts.accountantName ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(signOpts.accountantName) + '</div>' : '') +
          '</div>'
        );
      }
      if (signOpts.includePrincipal) {
        blocks.push(
          '<div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;">' +
          '  <div style="height:26px;"></div>' +
          '  <div style="border-top:1.5px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;">Principal Signature</div>' +
          (signOpts.principalName ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(signOpts.principalName) + '</div>' : '') +
          '</div>'
        );
      }
      if (signOpts.includeManager) {
        blocks.push(
          '<div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;">' +
          '  <div style="height:26px;"></div>' +
          '  <div style="border-top:1.5px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;">Manager Signature</div>' +
          (signOpts.managerName ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(signOpts.managerName) + '</div>' : '') +
          '</div>'
        );
      }
      return '<div class="print-signatures-block" style="display:flex;flex-wrap:nowrap;justify-content:' + (blocks.length === 1 ? 'flex-end' : 'space-between') + ';align-items:flex-end;gap:16px;padding:8px 20px 10px 20px;border-top:1px dashed rgba(20,20,20,0.35);background:#fff;page-break-inside:avoid;">' + blocks.join('') + '</div>';
    },

    buildFullHtml(elementId, title, opts) {
      const options = opts || {};
      const el = document.getElementById(elementId);
      const school = DB.getSchool();
      let inner = el ? el.innerHTML : '<div style="padding:20px;">No register data found.</div>';
      const tmp = document.createElement('div');
      tmp.innerHTML = inner;
      tmp.querySelectorAll('.print-footer-credit, .print-signatures-block').forEach(n => n.remove());
      inner = tmp.innerHTML;
      const signHtml = this.buildSignatureHtml(options.signatures);
      const showDevCredit = (options.includeDevCredit !== undefined ? options.includeDevCredit : (options.signatures && options.signatures.includeDevCredit)) === true;
      const hideToolbar = options.hideToolbar === true;
      const autoPrint = options.autoPrint !== false;
      const orientation = options.orientation === 'portrait' ? 'portrait' : 'landscape';
      const compact = options.compact === true;
      const pDateTarget = options.reportDate || new Date();
      const pDateFmt = formatDateDDMMYYYY(pDateTarget);
      const pDayFmt = getDayName(pDateTarget);

      return '<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">' +
        '<title>' + esc(title) + '</title>' +
        '<style>' +
        '@page { size: A4 ' + orientation + '; margin: ' + (compact ? '5mm' : '7mm') + '; }' +
        '* { box-sizing: border-box; }' +
        'html, body { margin:0; padding:' + (hideToolbar ? '8px' : '12px') + '; background:#fff; color:#141414; height:auto !important; overflow:visible !important; font-family: "Segoe UI", "Nirmala UI", sans-serif; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
        '.font-serif { font-family: Georgia, "Times New Roman", serif !important; } ' +
        '.font-mono { font-family: "Segoe UI", Roboto, Arial, Helvetica, "Noto Sans", sans-serif !important; font-variant-numeric: tabular-nums !important; font-weight: 700 !important; letter-spacing: 0.015em; }' +
        '.register-frame td.text-right, .register-frame .kpi-val, .register-frame .totals-bar .font-mono { font-family: "Segoe UI", Roboto, Arial, Helvetica, "Noto Sans", sans-serif !important; font-variant-numeric: tabular-nums !important; font-weight: 800 !important; letter-spacing: 0.02em; -webkit-text-stroke: 0.25px currentColor; }' +
        '.register-frame, .register-frame * { font-style: normal !important; font-synthesis: weight !important; font-variant-numeric: normal !important; }' +
        '.register-frame div, .register-frame table { min-width: 0 !important; max-width: 100% !important; }' +
        '.print-toolbar { display:flex; align-items:center; justify-content:space-between; padding:10px 16px; background:#EAE9E4; border:1px solid #141414; margin-bottom:14px; gap:10px; }' +
        '.print-toolbar button { background:#141414; color:#fff; border:1px solid #141414; padding:8px 16px; font-size:12px; font-weight:bold; text-transform:uppercase; cursor:pointer; }' +
        '.print-toolbar button.secondary { background:#fff; color:#141414; }' +
        '@media print { .print-toolbar, .no-print { display:none !important; } body { padding:0 !important; } }' +
        '.register-frame { border:2px solid #141414; background:#fff; width:100%; display:block !important; }' +
        '.register-scroll, .register-min-width { display:block !important; width:100% !important; min-width:100% !important; height:auto !important; max-height:none !important; overflow:visible !important; }' +
        '.register-header-box { text-align:center; padding:' + (compact ? '6px 10px' : '10px 14px') + '; border-bottom:1px solid #141414; background:#FCFBF7; }' +
        '.daily-header-compact { text-align:center; padding:6px 12px !important; border-bottom:1px solid #141414; background:#FCFBF7; }' +
        '.daily-header-compact h3 { font-size:14px !important; margin:1px 0 0 0 !important; line-height:1.2 !important; }' +
        '.daily-kpi-strip { display:table !important; table-layout:fixed !important; width:100% !important; border-bottom:2px solid #141414; background:#FAF9F5; }' +
        '.daily-kpi-strip > div { display:table-cell !important; width:25% !important; padding:5px 8px !important; vertical-align:top !important; border-right:1px solid #141414; }' +
        '.daily-kpi-strip > div:last-child { border-right:none; }' +
        '.daily-kpi-strip .kpi-lbl { font-size:8px !important; line-height:1.15 !important; }' +
        '.daily-kpi-strip .kpi-val { font-size:12.5px !important; margin-top:2px !important; }' +
        '.daily-kpi-strip .kpi-sub { font-size:8px !important; margin-top:1px !important; }' +
        '.dual-columns { display:table !important; table-layout:fixed !important; width:100% !important; border-collapse:collapse !important; }' +
        '.dual-columns > div { display:table-cell !important; width:50% !important; vertical-align:top !important; }' +
        '.totals-bar { display:table !important; table-layout:fixed !important; width:100% !important; break-inside:avoid !important; page-break-inside:avoid !important; }' +
        '.totals-bar > div { display:table-cell !important; width:50% !important; padding:6px 12px; background:#EAE9E4; border-top:1px solid #141414; font-weight:bold; font-size:11px; }' +
        '.dual-column-left, .totals-bar > div:first-child { border-right:2px solid #141414 !important; }' +
        '.side-banner { background:#EAE9E4; text-align:center; padding:5px; border-bottom:1px solid #141414; font-weight:bold; font-size:10px; text-transform:uppercase; }' +
        'table { width:100% !important; border-collapse:collapse !important; table-layout:fixed !important; font-size:' + (compact ? '9.5px' : '10.5px') + '; page-break-inside:auto; }' +
        'thead { display:table-header-group !important; position:static !important; }' +
        'tbody { display:table-row-group !important; }' +
        'tr { break-inside:avoid !important; page-break-inside:avoid !important; page-break-after:auto !important; height:auto !important; }' +
        'th, td { padding:' + (compact ? '3px 5px' : '5px 7px') + '; line-height:' + (compact ? '1.2' : '1.3') + '; border-bottom:1px solid rgba(20,20,20,0.18); border-right:1px solid rgba(20,20,20,0.18); word-break:break-word; vertical-align:top; }' +
        'th:last-child, td:last-child { border-right:none; }' +
        'thead th { background:#F2F1ED; border-bottom:1px solid #141414; font-size:' + (compact ? '9.5px' : '10px') + '; text-transform:uppercase; text-align:left; }' +
        '.text-right { text-align:right !important; } .text-center { text-align:center !important; }' +
        '.text-green { color:#15803D; } .text-red { color:#B91C1C; } .text-blue { color:#1D4ED8; }' +
        '.print-signatures-block, .print-footer-credit { break-inside:avoid !important; page-break-inside:avoid !important; }' +
        '.print-footer-credit { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; border-top:2px solid #141414; background:#FAF9F5; padding:8px 16px; font-size:11px; }' +
        '.no-print { display:none !important; }' +
        '</style></head><body>' +
        (hideToolbar ? '' :
          '<div class="print-toolbar">' +
          '<div><button onclick="window.focus();window.print();">Print Now (प्रिंट करें)</button> ' +
          '<button class="secondary" onclick="window.close()">Close (बंद करें)</button></div>' +
          '<span style="font-size:12px;">A4 ' + (orientation === 'portrait' ? 'Portrait' : 'Landscape') + (compact ? ' • Compact' : '') + ' (Multi-Page Auto Header)</span>' +
          '</div>') +
        '<div class="register-frame">' + inner + signHtml +
        '<div class="print-footer-credit">' +
        '  <div class="font-mono" style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#374151;">Verified Official Register • ' + esc(school.name || 'SmartSchool Accounts Manager') + ' • Date: ' + esc(pDateFmt) + ' (' + esc(pDayFmt) + ')</div>' +
        (showDevCredit ? '  <div style="text-align:right;"><span style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#6B7280;">Designed and Developed by : </span><span class="font-serif" style="font-weight:700;font-size:12px;color:#141414;">Mr. Dalwinder Singh</span></div>' : '') +
        '</div></div>' +
        (autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},400);};</script>' : '') +
        '</body></html>';
    },

    getStoredSignState() {
      const school = DB.getSchool();
      try {
        const raw = localStorage.getItem('school_accounts_print_sign_prefs');
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            includePreparedBy: parsed.includePreparedBy === true,
            includeAccountant: parsed.includeAccountant === true,
            includePrincipal: parsed.includePrincipal !== false,
            includeManager: parsed.includeManager !== false,
            preparedByName: typeof parsed.preparedByName === 'string' ? parsed.preparedByName : '',
            accountantName: typeof parsed.accountantName === 'string' ? parsed.accountantName : (school.accountant_name || ''),
            principalName: typeof parsed.principalName === 'string' ? parsed.principalName : (school.principal_name || ''),
            managerName: typeof parsed.managerName === 'string' ? parsed.managerName : (school.manager_name || ''),
            includeDevCredit: parsed.includeDevCredit === true
          };
        }
      } catch (e) {}
      return {
        includePreparedBy: false,
        includeAccountant: false,
        includePrincipal: true,
        includeManager: true,
        preparedByName: '',
        accountantName: school.accountant_name || '',
        principalName: school.principal_name || '',
        managerName: school.manager_name || '',
        includeDevCredit: false
      };
    },

    saveSignState(state) {
      try {
        localStorage.setItem('school_accounts_print_sign_prefs', JSON.stringify(state));
      } catch (e) {}
      this.syncFooterSignatures(state);
    },

    syncFooterSignatures(signState) {
      const state = signState || this.getStoredSignState();
      const html = this.buildSignatureHtml(state);
      document.querySelectorAll('.print-footer-credit').forEach(footer => {
        const prev = footer.previousElementSibling;
        if (prev && prev.classList.contains('print-only-signatures')) {
          prev.remove();
        }
        if (html) {
          const wrap = document.createElement('div');
          wrap.innerHTML = html;
          const block = wrap.firstElementChild;
          if (block) {
            block.classList.add('print-only-signatures');
            footer.parentNode.insertBefore(block, footer);
          }
        }
      });
    },

    getSignState() {
      const stored = this.getStoredSignState();
      const incPrep = document.getElementById('pm-inc-prepared');
      const incAcc = document.getElementById('pm-inc-accountant');
      const incP = document.getElementById('pm-inc-principal');
      const incM = document.getElementById('pm-inc-manager');
      const incDev = document.getElementById('pm-inc-devcredit');
      const namePrep = document.getElementById('pm-name-prepared');
      const nameAcc = document.getElementById('pm-name-accountant');
      const nameP = document.getElementById('pm-name-principal');
      const nameM = document.getElementById('pm-name-manager');
      return {
        includePreparedBy: incPrep ? incPrep.checked : stored.includePreparedBy,
        includeAccountant: incAcc ? incAcc.checked : stored.includeAccountant,
        includePrincipal: incP ? incP.checked : stored.includePrincipal,
        includeManager: incM ? incM.checked : stored.includeManager,
        preparedByName: namePrep ? namePrep.value.trim() : stored.preparedByName,
        accountantName: nameAcc ? nameAcc.value.trim() : stored.accountantName,
        principalName: nameP ? nameP.value.trim() : stored.principalName,
        managerName: nameM ? nameM.value.trim() : stored.managerName,
        includeDevCredit: incDev ? incDev.checked : (stored.includeDevCredit === true)
      };
    },

    getLayoutState() {
      const compactEl = document.getElementById('pm-compact');
      const orientEl = document.getElementById('pm-orientation');
      return {
        compact: compactEl ? Boolean(compactEl.checked) : false,
        orientation: orientEl && orientEl.value === 'portrait' ? 'portrait' : 'landscape'
      };
    },

    refreshPreview(elementId, title) {
      const signState = this.getSignState();
      const layoutState = this.getLayoutState();
      this.saveSignState(signState);
      const frame = document.getElementById('pm-preview-iframe');
      if (!frame) return;
      frame.srcdoc = this.buildFullHtml(elementId, title, {
        autoPrint: false,
        hideToolbar: true,
        signatures: signState,
        orientation: layoutState.orientation,
        compact: layoutState.compact,
        reportDate: this._currentReportDate || ''
      });
    },

    openPrintModal(opts) {
      const school = DB.getSchool();
      const stored = this.getStoredSignState();
      const def = opts.defaultSignatures || {};
      const effPrep = def.includePreparedBy !== undefined ? def.includePreparedBy : stored.includePreparedBy;
      const effAcc = def.includeAccountant !== undefined ? def.includeAccountant : stored.includeAccountant;
      const effP = def.includePrincipal !== undefined ? def.includePrincipal : stored.includePrincipal;
      const effM = def.includeManager !== undefined ? def.includeManager : stored.includeManager;
      this._currentReportDate = opts.reportDate || '';
      const initState = { ...stored, includePreparedBy: effPrep, includeAccountant: effAcc, includePrincipal: effP, includeManager: effM };
      this.saveSignState(initState);

      const html = '' +
        '<div class="modal-backdrop no-print" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box" style="max-width:1140px;width:96vw;max-height:94vh;display:flex;flex-direction:column;overflow:hidden;">' +
        '    <div class="card-header" style="flex-shrink:0;">' +
        '      <div>' +
        '        <h3 class="card-title">Print Preview & Export (' + esc(opts.title) + ')</h3>' +
        '        <p class="card-sub">' + esc(school.name || 'SmartSchool Accounts Manager') + (opts.subtitle ? ' • ' + esc(opts.subtitle) : '') + '</p>' +
        '      </div>' +
        '      <button type="button" class="btn" style="padding:4px 8px;" onclick="App.closeModal()">' + iconHtml('x') + '</button>' +
        '    </div>' +
        '    <div style="padding:12px 18px;background:#FAF9F5;border-bottom:1px solid #141414;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">' +
        '      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
        '          <input type="checkbox" id="pm-inc-prepared" ' + (effPrep ? 'checked' : '') + ' onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Prepared By' +
        '        </label>' +
        '        <input type="text" id="pm-name-prepared" class="input" style="padding:4px 8px;font-size:11px;width:115px;" placeholder="Prepared By" value="' + esc(stored.preparedByName || '') + '" oninput="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" />' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
        '          <input type="checkbox" id="pm-inc-accountant" ' + (effAcc ? 'checked' : '') + ' onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Accountant Sign' +
        '        </label>' +
        '        <input type="text" id="pm-name-accountant" class="input" style="padding:4px 8px;font-size:11px;width:115px;" placeholder="Accountant Name" value="' + esc(stored.accountantName || '') + '" oninput="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" />' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
        '          <input type="checkbox" id="pm-inc-principal" ' + (effP ? 'checked' : '') + ' onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Principal Sign' +
        '        </label>' +
        '        <input type="text" id="pm-name-principal" class="input" style="padding:4px 8px;font-size:11px;width:115px;" placeholder="Principal Name" value="' + esc(stored.principalName || '') + '" oninput="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" />' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
        '          <input type="checkbox" id="pm-inc-manager" ' + (effM ? 'checked' : '') + ' onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Manager Sign' +
        '        </label>' +
        '        <input type="text" id="pm-name-manager" class="input" style="padding:4px 8px;font-size:11px;width:115px;" placeholder="Manager Name" value="' + esc(stored.managerName || '') + '" oninput="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" />' +
        '        <label style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;border-left:1px solid rgba(20,20,20,0.2);padding-left:10px;">' +
        '          <input type="checkbox" id="pm-compact" onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Compact Fit (अधिक एंट्री)' +
        '        </label>' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;cursor:pointer;border-left:1px solid rgba(20,20,20,0.2);padding-left:10px;">' +
        '          <input type="checkbox" id="pm-inc-devcredit" ' + (stored.includeDevCredit ? 'checked' : '') + ' onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')" /> Designed &amp; Developed by Mr. Dalwinder Singh' +
        '        </label>' +
        '        <select id="pm-orientation" class="select" style="padding:4px 8px;font-size:11px;font-weight:700;" onchange="App.refreshPrintPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\')">' +
        '          <option value="landscape">Landscape (A4)</option>' +
        '          <option value="portrait">Portrait (A4)</option>' +
        '        </select>' +
        '      </div>' +
        '      <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '        <button type="button" class="btn btn-primary" onclick="App.printFromPreview(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\', \'' + jsStr(opts.fileName) + '\')">' + iconHtml('printer') + ' <span>Print Now</span></button>' +
        '        <button type="button" class="btn" onclick="App.printInNewWindow(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\', \'' + jsStr(opts.fileName) + '\')">' + iconHtml('externalLink') + ' <span>New Tab</span></button>' +
        '        <button type="button" class="btn" onclick="App.downloadPrintableHtml(\'' + jsStr(opts.elementId) + '\', \'' + jsStr(opts.title) + '\', \'' + jsStr(opts.fileName) + '\')">' + iconHtml('download') + ' <span>Save HTML</span></button>' +
        '      </div>' +
        '    </div>' +
        '    <div id="pm-print-notice" style="display:none;padding:8px 18px;background:#FEF3C7;border-bottom:1px solid #D97706;color:#92400E;font-size:12px;font-weight:600;"></div>' +
        '    <div style="flex:1;background:#D7D5CC;padding:14px;overflow:auto;min-height:460px;">' +
        '      <iframe id="pm-preview-iframe" title="Print Preview" style="width:100%;height:520px;border:1px solid #141414;background:#fff;"></iframe>' +
        '    </div>' +
        '  </div>' +
        '</div>';
      document.getElementById('modal-root').innerHTML = html;
      this.refreshPreview(opts.elementId, opts.title);
    }
  };

  /* ------------------------------------------------------------------------
     Application State & Router
     ------------------------------------------------------------------------ */
  const App = {
    route: 'dashboard',
    params: {},
    state: {
      daybookMonth: currentMonthISO(),
      dailyIncomeDate: '',
      dailyIncomeMonth: currentMonthISO(),
      dailyIncomeTab: 'daily',
      cashbookAccountId: '',
      cashbookDate: todayISO(),
      cashbookMonth: currentMonthISO(),
      cashbookTab: 'daily-register',
      bankbookAccountId: '',
      ledgerAccountId: '',
      searchQuery: '',
      searchExecuted: false,
      overdraftExpanded: false,
      overdraftMinimized: false,
      settingsMsg: '',
      settingsErr: '',
      dashTrendRange: '6M',
      dashChartMode: 'bars',
      dashBreakdownTab: 'expenses',
      dashVoucherFilter: 'ALL',
      dashVoucherQuery: '',
      daybookError: '',
      rpFrom: '',
      rpTo: '',
      faFrom: '',
      faTo: '',
      faTab: 'ie',
      auditAction: '',
      auditSearch: '',
      auditMsg: '',
      auditErr: '',
      auditExpandedId: null,
      voucherSavedNo: ''
    },

    init() {
      DB.initSync();
      this.hydrateStaticIcons();
      this.applyDesktopSidebarState();
      this.renderChrome();

      window.addEventListener('hashchange', () => this.onHashChange());
      this.onHashChange();

      // Recover from IndexedDB if localStorage was wiped
      DB.ensureIDBRecovery().then(recovered => {
        if (recovered) {
          this.renderChrome();
          this.renderCurrentPage();
        }
      });

      // Global outside click for export dropdowns
      document.addEventListener('click', (e) => {
        document.querySelectorAll('.dropdown-menu').forEach(menu => {
          const wrap = menu.closest('.dropdown-wrap');
          if (wrap && !wrap.contains(e.target)) {
            menu.classList.add('hidden');
          }
        });
      });
    },

    hydrateStaticIcons() {
      document.querySelectorAll('[data-icon]').forEach(el => {
        const key = el.getAttribute('data-icon');
        el.innerHTML = iconHtml(key);
      });
    },

    applyDesktopSidebarState() {
      const shell = document.getElementById('app-shell');
      if (!shell) return;
      const hidden = localStorage.getItem('smartschool_sidebar_hidden') === 'true';
      shell.classList.toggle('sidebar-collapsed', hidden);
    },

    handleHeaderSidebarToggle() {
      if (window.innerWidth <= 768) {
        const sb = document.getElementById('sidebar');
        this.toggleSidebar(!(sb && sb.classList.contains('open')));
      } else {
        const shell = document.getElementById('app-shell');
        if (!shell) return;
        const nextHidden = !shell.classList.contains('sidebar-collapsed');
        shell.classList.toggle('sidebar-collapsed', nextHidden);
        localStorage.setItem('smartschool_sidebar_hidden', String(nextHidden));
      }
    },

    toggleSidebar(open) {
      const sb = document.getElementById('sidebar');
      const ov = document.getElementById('sidebar-overlay');
      if (window.innerWidth <= 768) {
        if (open) {
          sb.classList.add('open');
          ov.classList.remove('hidden');
        } else {
          sb.classList.remove('open');
          ov.classList.add('hidden');
        }
      } else if (open === false) {
        const shell = document.getElementById('app-shell');
        if (shell) {
          shell.classList.add('sidebar-collapsed');
          localStorage.setItem('smartschool_sidebar_hidden', 'true');
        }
      } else if (open === true) {
        const shell = document.getElementById('app-shell');
        if (shell) {
          shell.classList.remove('sidebar-collapsed');
          localStorage.setItem('smartschool_sidebar_hidden', 'false');
        }
      }
    },

    navigate(hashPath) {
      window.location.hash = hashPath;
      if (window.innerWidth <= 768) {
        this.toggleSidebar(false);
      }
    },

    onHashChange() {
      const raw = (window.location.hash || '#/').replace(/^#/, '');
      const [pathPart, queryPart] = raw.split('?');
      const queryParams = {};
      if (queryPart) {
        new URLSearchParams(queryPart).forEach((v, k) => { queryParams[k] = v; });
      }
      this.params = { ...queryParams };

      if (pathPart === '/' || pathPart === '' || pathPart === '/dashboard') {
        this.route = 'dashboard';
      } else if (pathPart === '/search') {
        this.route = 'search';
      } else if (pathPart === '/reports/daybook') {
        this.route = 'daybook';
      } else if (pathPart === '/reports/daily-income-expenses') {
        this.route = 'daily-income-expenses';
      } else if (pathPart === '/reports/cashbook') {
        this.route = 'cashbook';
      } else if (pathPart === '/reports/bankbook') {
        this.route = 'bankbook';
      } else if (pathPart === '/reports/ledger') {
        this.route = 'ledger';
        if (queryParams.account) this.state.ledgerAccountId = queryParams.account;
      } else if (pathPart === '/reports/trial-balance') {
        this.route = 'trial-balance';
      } else if (pathPart === '/reports/receipts-payments') {
        this.route = 'receipts-payments';
      } else if (pathPart === '/reports/final-accounts') {
        this.route = 'final-accounts';
      } else if (pathPart === '/audit-log') {
        this.route = 'audit-log';
      } else if (pathPart === '/vouchers/new') {
        this.route = 'voucher-new';
      } else if (pathPart.startsWith('/vouchers/edit/')) {
        this.route = 'voucher-edit';
        this.params.voucherNo = decodeURIComponent(pathPart.replace('/vouchers/edit/', ''));
      } else if (pathPart === '/settings') {
        this.route = 'settings';
      } else {
        this.route = 'dashboard';
      }

      this.renderNav();
      this.renderChrome();
      this.renderCurrentPage();
    },

    renderNav() {
      const navGroups = [
        {
          title: 'Daily Operations',
          items: [
            { name: 'Dashboard', route: 'dashboard', hash: '#/' },
            { name: 'Global Search', route: 'search', hash: '#/search' },
            { name: 'Daily Income & Exp.', route: 'daily-income-expenses', hash: '#/reports/daily-income-expenses' },
            { name: 'Day Book', route: 'daybook', hash: '#/reports/daybook' },
            { name: 'Cash Book', route: 'cashbook', hash: '#/reports/cashbook' }
          ]
        },
        {
          title: 'Accounts & Ledger',
          items: [
            { name: 'Voucher Entry', route: 'voucher-new', hash: '#/vouchers/new' },
            { name: 'Bank Book', route: 'bankbook', hash: '#/reports/bankbook' },
            { name: 'Ledger', route: 'ledger', hash: '#/reports/ledger' }
          ]
        },
        {
          title: 'System & Finals',
          items: [
            { name: 'Trial Balance', route: 'trial-balance', hash: '#/reports/trial-balance' },
            { name: 'Receipts & Payments', route: 'receipts-payments', hash: '#/reports/receipts-payments' },
            { name: 'Income & Exp. / B.S.', route: 'final-accounts', hash: '#/reports/final-accounts' },
            { name: 'Audit Log & Lock', route: 'audit-log', hash: '#/audit-log' },
            { name: 'Settings', route: 'settings', hash: '#/settings' }
          ]
        }
      ];

      let html = '';
      navGroups.forEach(g => {
        html += '<div class="nav-group"><p class="nav-group-title">' + esc(g.title) + '</p>';
        g.items.forEach(it => {
          const isActive = this.route === it.route || (it.route === 'voucher-new' && this.route === 'voucher-edit');
          html += '<a href="' + esc(it.hash) + '" onclick="if (window.innerWidth <= 768) App.toggleSidebar(false);" class="nav-link ' + (isActive ? 'active' : '') + '">' + esc(it.name) + '</a>';
        });
        html += '</div>';
      });
      document.getElementById('sidebar-nav').innerHTML = html;
    },

    renderChrome() {
      const school = DB.getSchool();
      const fy = DB.getActiveFinancialYear();
      document.getElementById('header-school-name').textContent = school.name || 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL';
      document.getElementById('header-fy-badge').textContent = fy ? fy.name : 'N/A';
      const adminName = (school.accountant_name || 'Accountant').trim();
      const adminParts = adminName.split(/\s+/).filter(Boolean);
      const initials = adminParts.length >= 2 ? (adminParts[0][0] + adminParts[adminParts.length - 1][0]).toUpperCase() : adminName.slice(0, 2).toUpperCase();
      const avEl = document.getElementById('header-admin-avatar');
      const nmEl = document.getElementById('header-admin-name');
      if (avEl) avEl.textContent = initials || 'AD';
      if (nmEl) nmEl.textContent = adminName;
      this.renderOverdraftBanner();
    },

    renderOverdraftBanner() {
      const root = document.getElementById('overdraft-banner-root');
      const res = DB.getOverdrawnAccounts();
      if (!res.hasOverdraft || res.accounts.length === 0) {
        root.innerHTML = '';
        return;
      }

      if (this.state.overdraftMinimized) {
        const totalDeficit = res.accounts.reduce((s, a) => s + a.deficit, 0);
        root.innerHTML = '' +
          '<button type="button" class="overdraft-floating-btn no-print" onclick="App.state.overdraftMinimized=false; App.renderOverdraftBanner();">' +
          iconHtml('alertTriangle') +
          '<span>Warning: Cash in Hand in Deficit (-₹' + totalDeficit.toFixed(2) + ')</span>' +
          '</button>';
        return;
      }

      let rowsHtml = '';
      res.accounts.forEach(acc => {
        rowsHtml += '' +
          '<tr>' +
          '  <td class="font-mono"><strong>' + esc(acc.code) + '</strong></td>' +
          '  <td><strong>' + esc(acc.name) + '</strong> <span class="badge badge-amber">Cash Account</span></td>' +
          '  <td style="font-size:11px;color:#B91C1C;">Cash in Hand cannot be negative (अमान्य नकद शेष)</td>' +
          '  <td class="text-right font-mono text-red"><strong>-₹' + acc.deficit.toFixed(2) + ' (Cr)</strong></td>' +
          '  <td class="text-right font-mono text-red"><strong>₹' + acc.deficit.toFixed(2) + ' Short</strong></td>' +
          '  <td class="text-center"><a href="#/reports/ledger?account=' + acc.id + '" style="color:#1D4ED8;font-weight:700;">View Ledger</a></td>' +
          '</tr>';
      });

      root.innerHTML = '' +
        '<aside class="overdraft-banner no-print">' +
        '  <div class="overdraft-banner-inner">' +
        '    <div style="display:flex;align-items:flex-start;gap:12px;flex:1;">' +
        '      <div style="padding:6px;background:#DC2626;color:#fff;border:1px solid #991B1B;">' + iconHtml('shieldAlert') + '</div>' +
        '      <div>' +
        '        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '          <span class="badge" style="background:#DC2626;color:#fff;">चेतावनी • Negative Cash Balance Warning</span>' +
        '          <strong style="font-size:12px;">कैश इन हैंड (Cash in Hand) माइनस में है!</strong>' +
        '        </div>' +
        '        <p style="margin:4px 0 0 0;font-size:12px;">अकाउंटिंग नियमों के अनुसार नकद (Cash) शेष कभी भी माइनस नहीं हो सकता। जब तक पर्याप्त नकद रसीद (Cash Receipt) दर्ज करके इसे ठीक नहीं किया जाता, यह चेतावनी दिखेगी।</p>' +
        '      </div>' +
        '    </div>' +
        '    <div class="toolbar-actions">' +
        '      <button type="button" class="btn" onclick="App.state.overdraftExpanded=!App.state.overdraftExpanded; App.renderOverdraftBanner();">' +
        '        <span>' + (this.state.overdraftExpanded ? 'Hide Details' : 'View Accounts') + '</span>' +
        '        ' + iconHtml(this.state.overdraftExpanded ? 'chevronUp' : 'chevronDown') +
        '      </button>' +
        '      <a href="#/vouchers/new" class="btn btn-danger" style="text-decoration:none;">Add Voucher ' + iconHtml('arrowRight') + '</a>' +
        '      <button type="button" class="btn" style="padding:7px;" onclick="App.state.overdraftMinimized=true; App.renderOverdraftBanner();">' + iconHtml('x') + '</button>' +
        '    </div>' +
        '  </div>' +
        (this.state.overdraftExpanded
          ? '<div style="margin-top:12px;padding-top:12px;border-top:1px solid #FECACA;overflow:auto;">' +
            '<table class="ledger-table" style="background:#fff;border:1px solid #FCA5A5;">' +
            '<thead><tr><th>Account Code</th><th>Account Name</th><th>Issue Category</th><th class="text-right">Closing Balance</th><th class="text-right">Deficit</th><th class="text-center">Action</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody></table></div>'
          : '') +
        '</aside>';
    },

    registerPrintFooterHtml() {
      const school = DB.getSchool();
      const signState = PrintUtils.getStoredSignState();
      const sigRaw = PrintUtils.buildSignatureHtml(signState);
      const sigHtml = sigRaw ? sigRaw.replace('class="print-signatures-block"', 'class="print-signatures-block print-only-signatures"') : '';
      return sigHtml +
        '<div class="print-footer-credit">' +
        '  <div class="font-mono" style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#6B7280;">Verified Official Register • ' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
        (signState.includeDevCredit
          ? '  <div style="text-align:right;">' +
            '    <span style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#6B7280;">Designed and Developed by : </span>' +
            '    <span class="font-serif" style="font-weight:700;font-size:12px;color:#141414;">Mr. Dalwinder Singh</span>' +
            '  </div>'
          : '') +
        '</div>';
    },

    exportButtonHtml(excelFnCall, csvFnCall) {
      return '' +
        '<div class="dropdown-wrap no-print">' +
        '  <button type="button" class="btn btn-shadow" onclick="this.nextElementSibling.classList.toggle(\'hidden\')">' +
        '    <span class="text-green">' + iconHtml('fileSpreadsheet') + '</span>' +
        '    <span>Export</span>' +
        '    ' + iconHtml('chevronDown') +
        '  </button>' +
        '  <div class="dropdown-menu hidden">' +
        '    <button type="button" class="dropdown-item" onclick="this.closest(\'.dropdown-menu\').classList.add(\'hidden\'); ' + excelFnCall + '">' +
        '      <span class="text-green">' + iconHtml('fileSpreadsheet') + '</span>' +
        '      <div><strong>Excel (.xlsx)</strong><div style="font-size:10px;color:#6B7280;">Formatted Spreadsheet</div></div>' +
        '    </button>' +
        '    <button type="button" class="dropdown-item" onclick="this.closest(\'.dropdown-menu\').classList.add(\'hidden\'); ' + csvFnCall + '">' +
        '      <span class="text-blue">' + iconHtml('fileText') + '</span>' +
        '      <div><strong>CSV (.csv)</strong><div style="font-size:10px;color:#6B7280;">Comma Separated Text</div></div>' +
        '    </button>' +
        '  </div>' +
        '</div>';
    },

    _dateInputSeq: 0,

    dateInputHtml(opts) {
      const uid = 'di_' + (++this._dateInputSeq);
      const textId = opts.textId || (uid + '_txt');
      const hiddenId = opts.id || (uid + '_iso');
      const isoVal = opts.value ? String(opts.value) : '';
      const displayVal = isoVal ? formatDateDDMMYYYY(isoVal) : '';
      const cls = opts.className || 'input font-mono';
      const style = opts.style || '';
      const wrapStyle = opts.wrapStyle || 'position:relative;display:inline-flex;align-items:center;';
      const requiredFlag = opts.required ? 'true' : 'false';
      const onChangeExpr = opts.onChangeExpr || '';

      return '' +
        '<span style="' + esc(wrapStyle) + '">' +
        '  <input id="' + esc(textId) + '" type="text" inputmode="numeric" maxlength="10" placeholder="DD/MM/YYYY" title="Date format: DD/MM/YYYY"' +
        ' class="' + esc(cls) + '" style="' + esc(style) + ';padding-right:28px;" value="' + esc(displayVal) + '"' +
        ' oninput="App.handleDateTextInput(this, \'' + jsStr(hiddenId) + '\', \'' + jsStr(onChangeExpr) + '\', ' + requiredFlag + ')"' +
        ' onblur="App.handleDateTextBlur(this, \'' + jsStr(hiddenId) + '\', \'' + jsStr(onChangeExpr) + '\', ' + requiredFlag + ')" />' +
        '  <input id="' + esc(hiddenId) + '" type="date" tabindex="-1" aria-hidden="true" value="' + esc(isoVal) + '"' +
        ' data-prev="' + esc(isoVal) + '"' +
        ' style="position:absolute;right:0;top:0;width:26px;height:100%;opacity:0;pointer-events:none;"' +
        ' onchange="App.handleNativeDatePick(this, \'' + jsStr(textId) + '\', \'' + jsStr(onChangeExpr) + '\', ' + requiredFlag + ')" />' +
        '  <button type="button" title="Open Calendar (DD/MM/YYYY)" onclick="App.openDatePicker(\'' + jsStr(hiddenId) + '\')"' +
        ' style="position:absolute;right:6px;top:50%;transform:translateY(-50%);background:none;border:none;padding:2px;color:#141414;opacity:0.65;display:inline-flex;align-items:center;">' +
        iconHtml('calendar') +
        '  </button>' +
        '</span>';
    },

    _triggerDateExpr(expr, isoVal) {
      if (!expr) return;
      try {
        const fn = new Function('value', expr);
        fn(isoVal);
      } catch (e) {
        console.error(e);
      }
    },

    handleDateTextInput(textEl, hiddenId, onChangeExpr, required) {
      let raw = textEl.value;
      const digits = raw.replace(/\D/g, '');
      if (/^\d+$/.test(raw) && digits.length <= 8) {
        if (digits.length > 4) {
          raw = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
        } else if (digits.length > 2) {
          raw = digits.slice(0, 2) + '/' + digits.slice(2);
        }
        if (textEl.value !== raw) textEl.value = raw;
      }
      const hiddenEl = document.getElementById(hiddenId);
      if (!raw.trim()) {
        if (!required && hiddenEl && hiddenEl.value !== '') {
          hiddenEl.value = '';
          hiddenEl.setAttribute('data-prev', '');
          this._triggerDateExpr(onChangeExpr, '');
        }
        return;
      }
      const iso = parseDDMMYYYYToIso(raw);
      if (iso && hiddenEl && iso !== hiddenEl.value) {
        hiddenEl.value = iso;
        hiddenEl.setAttribute('data-prev', iso);
        this._triggerDateExpr(onChangeExpr, iso);
      }
    },

    handleDateTextBlur(textEl, hiddenId, onChangeExpr, required) {
      const hiddenEl = document.getElementById(hiddenId);
      const prevIso = hiddenEl ? (hiddenEl.getAttribute('data-prev') || hiddenEl.value || '') : '';
      const raw = textEl.value.trim();
      if (!raw) {
        if (!required) {
          if (hiddenEl) {
            const changed = hiddenEl.value !== '';
            hiddenEl.value = '';
            hiddenEl.setAttribute('data-prev', '');
            if (changed) this._triggerDateExpr(onChangeExpr, '');
          }
          textEl.value = '';
        } else {
          textEl.value = prevIso ? formatDateDDMMYYYY(prevIso) : '';
        }
        return;
      }
      const iso = parseDDMMYYYYToIso(raw);
      if (iso) {
        const changed = hiddenEl ? hiddenEl.value !== iso : true;
        if (hiddenEl) {
          hiddenEl.value = iso;
          hiddenEl.setAttribute('data-prev', iso);
        }
        textEl.value = formatDateDDMMYYYY(iso);
        if (changed) this._triggerDateExpr(onChangeExpr, iso);
      } else {
        textEl.value = prevIso ? formatDateDDMMYYYY(prevIso) : '';
      }
    },

    openDatePicker(hiddenId) {
      const el = document.getElementById(hiddenId);
      if (!el) return;
      try {
        if (typeof el.showPicker === 'function') {
          el.showPicker();
        } else {
          el.focus();
          el.click();
        }
      } catch (e) {
        el.focus();
      }
    },

    handleNativeDatePick(hiddenEl, textId, onChangeExpr, required) {
      const val = hiddenEl.value || '';
      const textEl = document.getElementById(textId);
      if (!val && required) {
        const prev = hiddenEl.getAttribute('data-prev') || '';
        hiddenEl.value = prev;
        if (textEl) textEl.value = prev ? formatDateDDMMYYYY(prev) : '';
        return;
      }
      hiddenEl.setAttribute('data-prev', val);
      if (textEl) textEl.value = val ? formatDateDDMMYYYY(val) : '';
      this._triggerDateExpr(onChangeExpr, val);
    },

    printButtonHtml(title, subtitle, elementId, fileName) {
      return '<button type="button" class="btn btn-primary no-print" onclick="App.openPrintOptions(\'' + jsStr(title) + '\', \'' + jsStr(subtitle) + '\', \'' + jsStr(elementId) + '\', \'' + jsStr(fileName) + '\')">' +
        iconHtml('printer') + ' <span>Print / Preview</span></button>';
    },

    openPrintOptions(title, subtitle, elementId, fileName) {
      PrintUtils.openPrintModal({ title, subtitle, elementId, fileName });
    },

    refreshPrintPreview(elementId, title) {
      PrintUtils.refreshPreview(elementId, title);
    },

    printFromPreview(elementId, title, fileName) {
      const signState = PrintUtils.getSignState();
      PrintUtils.saveSignState(signState);
      const notice = document.getElementById('pm-print-notice');
      let inIframe = false;
      try { inIframe = window.self !== window.top; } catch (e) { inIframe = true; }
      if (inIframe) {
        if (notice) {
          notice.style.display = 'block';
          notice.textContent = 'प्रिंट डायलॉग नई टैब में खोला गया है। अगर ब्लॉक दिखे तो "Save HTML" दबाएं।';
        }
        this.printInNewWindow(elementId || 'print-area', title || 'SmartSchool Accounts Manager', fileName || 'register-report');
        return;
      }
      try {
        const frame = document.getElementById('pm-preview-iframe');
        if (frame && frame.contentWindow) {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          return;
        }
        window.focus();
        window.print();
      } catch (e) {
        try {
          window.focus();
          window.print();
        } catch (err) {
          if (notice) {
            notice.style.display = 'block';
            notice.textContent = 'Direct print is restricted here. Please click "New Tab" or "Save HTML" to print.';
          }
        }
      }
    },

    printInNewWindow(elementId, title, fileName) {
      const layout = PrintUtils.getLayoutState();
      const fullHtml = PrintUtils.buildFullHtml(elementId, title, {
        autoPrint: true,
        hideToolbar: false,
        signatures: PrintUtils.getSignState(),
        orientation: layout.orientation,
        compact: layout.compact,
        reportDate: PrintUtils._currentReportDate || ''
      });
      try {
        const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (e) {
        this.downloadPrintableHtml(elementId, title, fileName);
      }
    },

    downloadPrintableHtml(elementId, title, fileName) {
      const layout = PrintUtils.getLayoutState();
      const fullHtml = PrintUtils.buildFullHtml(elementId, title, {
        autoPrint: false,
        hideToolbar: false,
        signatures: PrintUtils.getSignState(),
        orientation: layout.orientation,
        compact: layout.compact,
        reportDate: PrintUtils._currentReportDate || ''
      });
      const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (fileName || 'register-report') + '.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.closeModal();
    },

    closeModal() {
      document.getElementById('modal-root').innerHTML = '';
    },

    showConfirmModal({ title, message, confirmLabel, danger, onConfirm }) {
      window.__pendingModalConfirm = () => {
        this.closeModal();
        onConfirm();
      };
      document.getElementById('modal-root').innerHTML = '' +
        '<div class="modal-backdrop" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box">' +
        '    <div class="card-header"><h3 class="card-title">' + esc(title) + '</h3></div>' +
        '    <div style="padding:20px;font-size:13px;white-space:pre-line;">' + esc(message) + '</div>' +
        '    <div style="padding:14px 20px;border-top:1px solid #141414;background:#EAE9E4;display:flex;justify-content:flex-end;gap:10px;">' +
        '      <button type="button" class="btn" onclick="App.closeModal()">Cancel</button>' +
        '      <button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" onclick="window.__pendingModalConfirm()">' + esc(confirmLabel || 'Confirm') + '</button>' +
        '    </div>' +
        '  </div>' +
        '</div>';
    },

    renderCurrentPage() {
      const root = document.getElementById('page-root');
      switch (this.route) {
        case 'dashboard': root.innerHTML = this.renderDashboard(); break;
        case 'voucher-new': root.innerHTML = this.renderVoucherEntry(null); break;
        case 'voucher-edit': root.innerHTML = this.renderVoucherEntry(this.params.voucherNo); break;
        case 'daybook': root.innerHTML = this.renderDayBook(); break;
        case 'daily-income-expenses': root.innerHTML = this.renderDailyIncomeExpenses(); break;
        case 'cashbook': root.innerHTML = this.renderCashBook(); break;
        case 'bankbook': root.innerHTML = this.renderBankBook(); break;
        case 'ledger': root.innerHTML = this.renderLedger(); break;
        case 'trial-balance': root.innerHTML = this.renderTrialBalance(); break;
        case 'receipts-payments': root.innerHTML = this.renderReceiptsPayments(); break;
        case 'final-accounts': root.innerHTML = this.renderFinalAccounts(); break;
        case 'audit-log': root.innerHTML = this.renderAuditLog(); break;
        case 'search': root.innerHTML = this.renderSearch(); break;
        case 'settings': root.innerHTML = this.renderSettings(); break;
        default: root.innerHTML = this.renderDashboard();
      }
    },

    /* ----------------------------------------------------------------------
       1. DASHBOARD (Financial Command Center)
       ---------------------------------------------------------------------- */
    _dashHelpers() {
      const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const monthsHi = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
      return {
        getMonthEn: (m) => {
          const p = (m || '').split('-');
          if (p.length < 2) return m || '';
          return (monthsEn[parseInt(p[1], 10) - 1] || p[1]) + " '" + p[0].slice(2);
        },
        getMonthHi: (m) => {
          const p = (m || '').split('-');
          if (p.length < 2) return '';
          return monthsHi[parseInt(p[1], 10) - 1] || '';
        },
        fmtCompact: (amt) => {
          const abs = Math.abs(amt || 0);
          const sign = (amt || 0) < 0 ? '−' : '';
          if (abs >= 10000000) return sign + '₹' + (abs / 10000000).toFixed(1) + 'Cr';
          if (abs >= 100000) return sign + '₹' + (abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 1) + 'L';
          if (abs >= 1000) return sign + '₹' + (abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1) + 'k';
          return sign + '₹' + Math.round(abs);
        }
      };
    },

    getFilteredDashVouchers(recentVouchers) {
      const filter = this.state.dashVoucherFilter || 'ALL';
      const q = (this.state.dashVoucherQuery || '').trim().toLowerCase();
      return (recentVouchers || []).filter(v => {
        if (filter !== 'ALL' && v.type !== filter) return false;
        if (!q) return true;
        return (
          (v.voucher_no || '').toLowerCase().includes(q) ||
          (v.primary_account || '').toLowerCase().includes(q) ||
          (v.particulars || '').toLowerCase().includes(q) ||
          (v.narration || '').toLowerCase().includes(q)
        );
      });
    },

    buildDashRecentTableHtml(filtered, totalRecent) {
      if (!filtered || filtered.length === 0) {
        return '<div style="text-align:center;padding:48px 16px;">' +
          '<div class="font-serif" style="font-size:18px;font-style:italic;opacity:0.8;">' +
          (totalRecent === 0 ? 'No vouchers posted yet' : 'No matching vouchers') + '</div>' +
          '<p style="font-size:12px;opacity:0.55;margin-top:4px;">' +
          (totalRecent === 0
            ? 'Your latest receipts, payments, and bank deposits will appear right here.'
            : 'Try clearing the filter or switching voucher type.') + '</p>' +
          '</div>';
      }
      return '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
        '<thead><tr style="border-bottom:1px solid rgba(20,20,20,0.15);background:#FAF9F5;text-align:left;font-size:11px;color:#555;">' +
        '<th style="padding:10px 16px;font-weight:600;white-space:nowrap;">Date</th>' +
        '<th style="padding:10px 10px;font-weight:600;white-space:nowrap;">Voucher</th>' +
        '<th style="padding:10px 10px;font-weight:600;white-space:nowrap;">Type</th>' +
        '<th style="padding:10px 10px;font-weight:600;">Head & Narration</th>' +
        '<th style="padding:10px 16px;text-align:right;font-weight:600;white-space:nowrap;">Amount</th>' +
        '</tr></thead><tbody>' +
        filtered.slice(0, 7).map(v => {
          const tColor = v.type === 'RECEIPT' ? '#047857' : (v.type === 'PAYMENT' ? '#B45309' : (v.type === 'CONTRA' ? '#1D4ED8' : '#374151'));
          const tLabel = v.type === 'RECEIPT' ? 'Receipt' : (v.type === 'PAYMENT' ? 'Payment' : (v.type === 'CONTRA' ? 'Contra' : 'Journal'));
          const desc = v.primary_account || v.particulars || 'Cash / Bank Transfer';
          const narr = (v.narration || '').trim();
          return '<tr style="border-bottom:1px solid rgba(20,20,20,0.08);cursor:pointer;" onmouseover="this.style.background=\'#F7F6F2\'" onmouseout="this.style.background=\'transparent\'" onclick="App.navigate(\'#/vouchers/edit/' + jsStr(v.voucher_no) + '\')">' +
            '<td class="font-mono" style="padding:11px 16px;font-size:12px;opacity:0.75;white-space:nowrap;">' + esc(formatDateIN(v.date)) + '</td>' +
            '<td class="font-mono" style="padding:11px 10px;font-size:12px;font-weight:600;white-space:nowrap;">' + esc(v.voucher_no) + '</td>' +
            '<td style="padding:11px 10px;font-size:12px;font-weight:600;color:' + tColor + ';white-space:nowrap;">' + tLabel + '</td>' +
            '<td style="padding:11px 10px;max-width:260px;"><div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(desc) + '</div>' + (narr ? '<div style="font-size:11px;opacity:0.55;font-style:italic;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(narr) + '</div>' : '') + '</td>' +
            '<td class="font-mono" style="padding:11px 16px;text-align:right;font-weight:600;white-space:nowrap;">' + esc(formatINR(v.amount, 0)) + '</td></tr>';
        }).join('') +
        '</tbody></table></div>';
    },

    setDashTrendRange(rng) {
      this.state.dashTrendRange = rng;
      this.renderCurrentPage();
    },

    setDashChartMode(mode) {
      this.state.dashChartMode = mode;
      this.renderCurrentPage();
    },

    setDashBreakdownTab(tab) {
      this.state.dashBreakdownTab = tab;
      this.renderCurrentPage();
    },

    setDashVoucherFilter(filter) {
      this.state.dashVoucherFilter = filter;
      this.renderCurrentPage();
    },

    onDashVoucherQuery(val) {
      this.state.dashVoucherQuery = val || '';
      const stats = DB.getDashboard();
      const filtered = this.getFilteredDashVouchers(stats.recentVouchers);
      const bodyEl = document.getElementById('dash-recent-body');
      const countEl = document.getElementById('dash-recent-count');
      if (bodyEl) bodyEl.innerHTML = this.buildDashRecentTableHtml(filtered, stats.recentVouchers.length);
      if (countEl) countEl.textContent = 'Showing ' + Math.min(filtered.length, 7) + ' of ' + filtered.length + ' entries';
    },

    inspectDashMonth(monthKey, receipts, payments) {
      const bar = document.getElementById('dash-hover-bar');
      if (!bar) return;
      const h = this._dashHelpers();
      const net = receipts - payments;
      const netSign = net >= 0 ? '+' : '−';
      const netColor = net >= 0 ? '#141414' : '#B91C1C';
      bar.innerHTML = '' +
        '<span style="font-weight:600;color:#141414;">' + esc(h.getMonthEn(monthKey)) + ' (' + esc(h.getMonthHi(monthKey)) + ')</span>' +
        '<div class="font-mono" style="display:flex;flex-wrap:wrap;gap:14px;font-weight:600;">' +
        '  <span style="color:#047857;">In ' + esc(formatINR(receipts, 0)) + '</span>' +
        '  <span style="color:#B45309;">Out ' + esc(formatINR(payments, 0)) + '</span>' +
        '  <span style="color:' + netColor + ';">Net ' + netSign + esc(formatINR(Math.abs(net), 0)) + '</span>' +
        '</div>';
    },

    clearDashInspect() {
      const bar = document.getElementById('dash-hover-bar');
      if (!bar) return;
      bar.innerHTML = '' +
        '<span style="color:rgba(20,20,20,0.55);">Hover over any month to inspect exact figures.</span>' +
        '<div style="display:flex;align-items:center;gap:14px;font-size:12px;color:rgba(20,20,20,0.8);">' +
        '  <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#047857;display:inline-block;"></span>Receipts</span>' +
        '  <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#D97706;display:inline-block;"></span>Payments</span>' +
        '</div>';
    },

    renderDashboard() {
      const stats = DB.getDashboard();
      const school = DB.getSchool();
      const h = this._dashHelpers();
      const getMonthEn = h.getMonthEn;
      const getMonthHi = h.getMonthHi;
      const fmtCompact = h.fmtCompact;
      const todayLabel = formatDateDDMMYYYY(new Date());
      const isDeficit = stats.cashBalance < -0.005;
      const monthNet = stats.monthReceipts - stats.monthPayments;

      // Range & mode selection
      const trendRange = this.state.dashTrendRange || '6M';
      const chartMode = this.state.dashChartMode || 'bars';
      const breakdownTab = this.state.dashBreakdownTab || 'expenses';
      const voucherFilter = this.state.dashVoucherFilter || 'ALL';
      const voucherQuery = this.state.dashVoucherQuery || '';

      const sliceCount = trendRange === '3M' ? 3 : (trendRange === '12M' ? 12 : 6);
      const visibleTrend = (stats.monthlyTrend || []).slice(-sliceCount);
      const maxRaw = Math.max(...visibleTrend.map(t => Math.max(t.receipts, t.payments)), 0);
      const maxTrendVal = maxRaw > 0 ? Math.ceil(maxRaw / 1000) * 1000 : 5000;
      const totalTrendR = visibleTrend.reduce((s, t) => s + t.receipts, 0);
      const totalTrendP = visibleTrend.reduce((s, t) => s + t.payments, 0);

      // Cash vs Bank Volume Split
      const modes = stats.paymentModes || { cashPayments: 0, bankPayments: 0, cashReceipts: 0, bankReceipts: 0 };
      const totalCashVol = (modes.cashReceipts || 0) + (modes.cashPayments || 0);
      const totalBankVol = (modes.bankReceipts || 0) + (modes.bankPayments || 0);
      const totalModeVol = totalCashVol + totalBankVol;
      const cashSharePct = totalModeVol > 0 ? (totalCashVol / totalModeVol) * 100 : 100;
      const bankSharePct = totalModeVol > 0 ? (totalBankVol / totalModeVol) * 100 : 0;

      // Sparkline SVG for Cash-in-Hand card
      let sparklineHtml = '';
      const sparkSrc = (stats.monthlyTrend || []).slice(-6);
      if (sparkSrc.length > 0) {
        const nets = sparkSrc.map(t => t.receipts - t.payments);
        const sMin = Math.min(...nets, 0);
        const sMax = Math.max(...nets, 1);
        const sSpan = sMax - sMin || 1;
        const sw = 156;
        const sh = 34;
        const sPts = nets.map((val, idx) => ({
          x: sparkSrc.length === 1 ? sw : (idx / (sparkSrc.length - 1)) * sw,
          y: sh - 4 - ((val - sMin) / sSpan) * (sh - 8)
        }));
        const sPath = sPts.map((p, i) => (i === 0 ? 'M' : 'L') + ' ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
        const strokeCol = isDeficit ? '#FCA5A5' : '#6EE7B7';
        const dots = sPts.map((p, i) => '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (i === sPts.length - 1 ? 3.5 : 2) + '" fill="' + strokeCol + '" />').join('');
        sparklineHtml = '' +
          '<div style="display:flex;flex-direction:column;align-items:flex-end;flex-shrink:0;">' +
          '  <svg width="' + sw + '" height="' + sh + '" viewBox="0 0 ' + sw + ' ' + sh + '" style="overflow:visible;">' +
          '    <path d="' + sPath + '" fill="none" stroke="' + strokeCol + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />' +
          dots +
          '  </svg>' +
          '  <span style="font-size:11px;color:rgba(255,255,255,0.45);margin-top:2px;">Net momentum</span>' +
          '</div>';
      }

      // Cash Flow Chart (Bars or SVG Curve)
      let trendHtml = '';
      if (visibleTrend.length === 0) {
        trendHtml = '<div style="text-align:center;padding:52px 16px;">' +
          '<div class="font-serif" style="font-size:20px;font-style:italic;opacity:0.8;">No transactions recorded yet</div>' +
          '<p style="font-size:12px;opacity:0.55;margin:6px 0 18px;">Create your first Receipt or Payment voucher to unlock monthly cash-flow curves and comparisons.</p>' +
          '<a href="#/vouchers/new" class="btn btn-primary" style="text-decoration:none;">+ Create First Voucher</a>' +
          '</div>';
      } else {
        const hoverStrip = '' +
          '<div id="dash-hover-bar" style="min-height:28px;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid rgba(20,20,20,0.1);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;font-size:12px;">' +
          '  <span style="color:rgba(20,20,20,0.55);">Hover over any month to inspect exact figures.</span>' +
          '  <div style="display:flex;align-items:center;gap:14px;font-size:12px;color:rgba(20,20,20,0.8);">' +
          '    <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#047857;display:inline-block;"></span>Receipts</span>' +
          '    <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#D97706;display:inline-block;"></span>Payments</span>' +
          '  </div>' +
          '</div>';

        let chartBody = '';
        if (chartMode === 'bars') {
          let bars = '';
          visibleTrend.forEach(t => {
            const rH = t.receipts > 0 ? Math.max((t.receipts / maxTrendVal) * 100, 3) : 0;
            const pH = t.payments > 0 ? Math.max((t.payments / maxTrendVal) * 100, 3) : 0;
            bars += '' +
              '<div class="bar-group" style="cursor:pointer;" onmouseenter="App.inspectDashMonth(\'' + jsStr(t.month) + '\',' + t.receipts + ',' + t.payments + ')" onmouseleave="App.clearDashInspect()">' +
              '  <div class="bar-pair">' +
              '    <div class="bar-rect" style="height:' + rH + '%;background:#047857;"></div>' +
              '    <div class="bar-rect" style="height:' + pH + '%;background:#D97706;"></div>' +
              '  </div>' +
              '  <div style="margin-top:8px;text-align:center;">' +
              '    <div style="font-size:11px;font-weight:600;white-space:nowrap;">' + esc(getMonthEn(t.month)) + '</div>' +
              '    <div style="font-size:10px;opacity:0.45;white-space:nowrap;">' + esc(getMonthHi(t.month)) + '</div>' +
              '  </div>' +
              '</div>';
          });
          chartBody = '' +
            '<div style="display:flex;align-items:stretch;gap:12px;">' +
            '  <div class="font-mono" style="width:48px;display:flex;flex-direction:column;justify-content:space-between;padding-bottom:38px;text-align:right;font-size:11px;opacity:0.45;flex-shrink:0;">' +
            '    <span>' + esc(fmtCompact(maxTrendVal)) + '</span><span>' + esc(fmtCompact(maxTrendVal / 2)) + '</span><span>₹0</span>' +
            '  </div>' +
            '  <div class="bars-wrap" style="flex:1;height:225px;border-bottom:none;padding-bottom:0;align-items:stretch;">' + bars + '</div>' +
            '</div>';
        } else {
          const cw = 640;
          const ch = 200;
          const padX = 24;
          const padTop = 14;
          const padBot = 14;
          const innerW = cw - padX * 2;
          const innerH = ch - padTop - padBot;
          const baselineY = padTop + innerH;
          const toPts = (vals) => vals.map((v, i) => ({
            x: visibleTrend.length === 1 ? padX + innerW / 2 : padX + (i / (visibleTrend.length - 1)) * innerW,
            y: padTop + innerH - (v / maxTrendVal) * innerH
          }));
          const smooth = (pts) => {
            if (pts.length === 1) return 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
            return pts.reduce((acc, pt, idx) => {
              if (idx === 0) return 'M ' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
              const prev = pts[idx - 1];
              const cx = ((prev.x + pt.x) / 2).toFixed(1);
              return acc + ' C ' + cx + ' ' + prev.y.toFixed(1) + ', ' + cx + ' ' + pt.y.toFixed(1) + ', ' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
            }, '');
          };
          const rPts = toPts(visibleTrend.map(t => t.receipts));
          const pPts = toPts(visibleTrend.map(t => t.payments));
          const rLine = smooth(rPts);
          const pLine = smooth(pPts);
          const rArea = rLine + ' L ' + rPts[rPts.length - 1].x.toFixed(1) + ' ' + baselineY + ' L ' + rPts[0].x.toFixed(1) + ' ' + baselineY + ' Z';
          const nodesSvg = visibleTrend.map((t, i) => {
            const rp = rPts[i];
            const pp = pPts[i];
            return '<g style="cursor:pointer;" onmouseenter="App.inspectDashMonth(\'' + jsStr(t.month) + '\',' + t.receipts + ',' + t.payments + ')" onmouseleave="App.clearDashInspect()">' +
              '<rect x="' + (rp.x - 24).toFixed(1) + '" y="0" width="48" height="' + ch + '" fill="transparent" />' +
              '<circle cx="' + rp.x.toFixed(1) + '" cy="' + rp.y.toFixed(1) + '" r="4" fill="#047857" stroke="#ffffff" stroke-width="1.5" />' +
              '<circle cx="' + pp.x.toFixed(1) + '" cy="' + pp.y.toFixed(1) + '" r="4" fill="#D97706" stroke="#ffffff" stroke-width="1.5" />' +
              '</g>';
          }).join('');
          const xLabels = visibleTrend.map(t => '' +
            '<div style="flex:1;text-align:center;">' +
            '  <div style="font-size:11px;font-weight:600;white-space:nowrap;">' + esc(getMonthEn(t.month)) + '</div>' +
            '  <div style="font-size:10px;opacity:0.45;white-space:nowrap;">' + esc(getMonthHi(t.month)) + '</div>' +
            '</div>').join('');

          chartBody = '' +
            '<div style="display:flex;align-items:stretch;gap:12px;">' +
            '  <div class="font-mono" style="width:48px;display:flex;flex-direction:column;justify-content:space-between;padding-bottom:38px;text-align:right;font-size:11px;opacity:0.45;flex-shrink:0;">' +
            '    <span>' + esc(fmtCompact(maxTrendVal)) + '</span><span>' + esc(fmtCompact(maxTrendVal / 2)) + '</span><span>₹0</span>' +
            '  </div>' +
            '  <div style="flex:1;display:flex;flex-direction:column;">' +
            '    <svg viewBox="0 0 ' + cw + ' ' + ch + '" preserveAspectRatio="none" style="width:100%;height:175px;overflow:visible;">' +
            '      <defs><linearGradient id="saReceiptGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#047857" stop-opacity="0.24" /><stop offset="100%" stop-color="#047857" stop-opacity="0.01" /></linearGradient></defs>' +
            '      <line x1="24" y1="14" x2="' + (cw - 24) + '" y2="14" stroke="#141414" stroke-opacity="0.1" stroke-dasharray="4 4" />' +
            '      <line x1="24" y1="' + (ch / 2) + '" x2="' + (cw - 24) + '" y2="' + (ch / 2) + '" stroke="#141414" stroke-opacity="0.1" stroke-dasharray="4 4" />' +
            '      <line x1="24" y1="' + baselineY + '" x2="' + (cw - 24) + '" y2="' + baselineY + '" stroke="#141414" stroke-opacity="0.25" />' +
            '      <path d="' + rArea + '" fill="url(#saReceiptGrad)" />' +
            '      <path d="' + rLine + '" fill="none" stroke="#047857" stroke-width="2.5" />' +
            '      <path d="' + pLine + '" fill="none" stroke="#D97706" stroke-width="2.5" stroke-dasharray="6 3" />' +
            nodesSvg +
            '    </svg>' +
            '    <div style="display:flex;justify-content:space-around;gap:8px;padding-top:8px;">' + xLabels + '</div>' +
            '  </div>' +
            '</div>';
        }

        trendHtml = hoverStrip + chartBody +
          '<div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(20,20,20,0.1);display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:12px;">' +
          '  <span style="opacity:0.55;">Showing ' + visibleTrend.length + (visibleTrend.length === 1 ? ' month' : ' months') + ' total</span>' +
          '  <span class="font-mono" style="font-weight:600;display:flex;gap:14px;flex-wrap:wrap;">' +
          '    <span style="color:#065F46;">Receipts ' + esc(formatINR(totalTrendR, 0)) + '</span>' +
          '    <span style="color:#92400E;">Payments ' + esc(formatINR(totalTrendP, 0)) + '</span>' +
          '    <span>Net ' + (totalTrendR - totalTrendP >= 0 ? '+' : '−') + esc(formatINR(Math.abs(totalTrendR - totalTrendP), 0)) + '</span>' +
          '  </span>' +
          '</div>';
      }

      // Breakdown Donut + Clickable Head List (Expenses / Income)
      const activeList = breakdownTab === 'income' ? (stats.topIncome || []) : (stats.topExpenses || []);
      const totalBreakdown = activeList.reduce((s, e) => s + e.amount, 0);
      const expColors = ['#141414', '#B45309', '#047857', '#334155', '#A8A29E'];
      let breakdownHtml = '';
      if (activeList.length === 0) {
        breakdownHtml = '<div style="text-align:center;padding:48px 12px;">' +
          '<div class="font-serif" style="font-size:18px;font-style:italic;opacity:0.8;">' + (breakdownTab === 'income' ? 'No income receipts yet' : 'No expenses logged yet') + '</div>' +
          '<p style="font-size:12px;opacity:0.55;margin-top:4px;">' + (breakdownTab === 'income' ? 'Posted fee or grant receipts will rank here by head.' : 'Posted payments will rank here by account head.') + '</p></div>';
      } else {
        const radius = 50;
        const circumference = 2 * Math.PI * radius;
        let offset = 0;
        let segsSvg = '';
        activeList.forEach((item, idx) => {
          const frac = totalBreakdown > 0 ? item.amount / totalBreakdown : 0;
          const len = frac * circumference;
          const col = expColors[idx] || '#78716C';
          segsSvg += '<circle cx="62" cy="62" r="50" fill="none" stroke="' + col + '" stroke-width="14" stroke-dasharray="' + len.toFixed(2) + ' ' + (circumference - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" />';
          offset += len;
        });

        let listRows = '';
        activeList.forEach((item, idx) => {
          const pct = totalBreakdown > 0 ? (item.amount / totalBreakdown) * 100 : 0;
          const col = expColors[idx] || '#78716C';
          const ledgerTarget = item.id ? '#/reports/ledger?account=' + item.id : '#/reports/ledger';
          listRows += '' +
            '<button type="button" onclick="App.navigate(\'' + jsStr(ledgerTarget) + '\')" style="width:100%;text-align:left;background:transparent;border:none;padding:6px;margin:0 -6px 8px;display:block;" onmouseover="this.style.background=\'#FAF9F5\'" onmouseout="this.style.background=\'transparent\'">' +
            '  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:4px;">' +
            '    <span style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;min-width:0;"><span style="width:8px;height:8px;background:' + col + ';flex-shrink:0;display:inline-block;"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(item.name) + '</span></span>' +
            '    <span class="font-mono" style="font-size:13px;font-weight:600;white-space:nowrap;flex-shrink:0;">' + esc(formatINR(item.amount, 0)) + '</span>' +
            '  </div>' +
            '  <div style="display:flex;align-items:center;gap:8px;">' +
            '    <div style="flex:1;height:6px;background:#EAE9E4;overflow:hidden;"><div style="width:' + Math.max(pct, 2).toFixed(1) + '%;height:100%;background:' + col + ';"></div></div>' +
            '    <span class="font-mono" style="font-size:11px;opacity:0.5;width:36px;text-align:right;">' + pct.toFixed(0) + '%</span>' +
            '  </div>' +
            '</button>';
        });

        breakdownHtml = '' +
          '<div style="display:flex;justify-content:center;padding:4px 0 14px;">' +
          '  <div style="position:relative;width:136px;height:136px;display:flex;align-items:center;justify-content:center;">' +
          '    <svg viewBox="0 0 124 124" style="width:100%;height:100%;transform:rotate(-90deg);">' +
          '      <circle cx="62" cy="62" r="50" fill="none" stroke="#EAE9E4" stroke-width="14" />' +
          segsSvg +
          '    </svg>' +
          '    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px;">' +
          '      <span style="font-size:11px;opacity:0.55;">Top ' + activeList.length + '</span>' +
          '      <span class="font-mono" style="font-size:14px;font-weight:700;margin-top:2px;">' + esc(fmtCompact(totalBreakdown)) + '</span>' +
          '    </div>' +
          '  </div>' +
          '</div>' +
          '<div>' + listRows + '</div>';
      }

      // Filterable recent vouchers
      const filteredVouchers = this.getFilteredDashVouchers(stats.recentVouchers);
      const recentHtml = this.buildDashRecentTableHtml(filteredVouchers, (stats.recentVouchers || []).length);

      const segBtnStyle = (active) => 'padding:4px 10px;border:none;font-size:11px;font-weight:600;white-space:nowrap;' + (active ? 'background:#141414;color:#fff;' : 'background:transparent;color:rgba(20,20,20,0.7);');

      return '' +
        '<section style="position:relative;background:#141414;color:#fff;border:1px solid #141414;margin-bottom:22px;overflow:hidden;">' +
        '  <svg aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0.06;" xmlns="http://www.w3.org/2000/svg">' +
        '    <defs><pattern id="sa-ledger-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" stroke-width="1" /></pattern></defs>' +
        '    <rect width="100%" height="100%" fill="url(#sa-ledger-grid)" />' +
        '  </svg>' +
        '  <div style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));">' +
        '    <div style="padding:26px 30px;display:flex;flex-direction:column;justify-content:space-between;gap:20px;">' +
        '      <div>' +
        '        <div style="font-size:12px;color:rgba(255,255,255,0.65);"><span class="font-mono">' + esc(todayLabel) + '</span> / <span style="color:rgba(255,255,255,0.88);font-weight:500;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</span></div>' +
        '        <h2 class="font-serif" style="font-size:32px;font-style:italic;font-weight:400;margin:8px 0 4px;letter-spacing:-0.01em;">Financial Command Center</h2>' +
        '        <p style="font-size:13px;color:rgba(255,255,255,0.7);margin:0;">Live cash-in-hand position, monthly cash-flow curves, head-wise analytics, and instant register access.</p>' +
        '      </div>' +
        '      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">' +
        '        <a href="#/vouchers/new" style="background:#fff;color:#141414;padding:10px 18px;font-size:13px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">+ New Voucher</a>' +
        '        <a href="#/search" style="border:1px solid rgba(255,255,255,0.25);color:rgba(255,255,255,0.92);padding:10px 16px;font-size:13px;font-weight:500;text-decoration:none;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;">' + iconHtml('search') + ' Global Search</a>' +
        '        <span class="font-mono" style="font-size:12px;color:rgba(255,255,255,0.62);white-space:nowrap;">' + (stats.monthVouchers || 0) + ' entries this month · ' + (stats.totalAccounts || 0) + ' heads</span>' +
        '      </div>' +
        '    </div>' +
        '    <div style="padding:26px 30px;border-left:1px solid rgba(255,255,255,0.14);background:' + (isDeficit ? '#3B1212' : '#1B1B19') + ';display:flex;flex-direction:column;justify-content:space-between;gap:18px;">' +
        '      <div style="display:flex;justify-content:space-between;align-items:flex-start;">' +
        '        <div><div style="font-size:12px;color:rgba(255,255,255,0.65);">Cash in Hand · नकद शेष</div><div style="font-size:12px;font-weight:500;margin-top:4px;color:' + (isDeficit ? '#FCA5A5' : '#6EE7B7') + ';">' + (isDeficit ? 'Cash Shortage (माइनस शेष)' : 'Physical Register Balance') + '</div></div>' +
        '        <div style="padding:8px;border:1px solid rgba(255,255,255,0.16);color:' + (isDeficit ? '#FCA5A5' : '#6EE7B7') + ';">' + iconHtml('wallet') + '</div>' +
        '      </div>' +
        '      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;">' +
        '        <div class="font-mono" style="font-size:32px;font-weight:600;color:' + (isDeficit ? '#FECACA' : '#fff') + ';">' + esc(formatINR(stats.cashBalance)) + '</div>' +
        sparklineHtml +
        '      </div>' +
        '      <div style="padding-top:12px;border-top:1px solid rgba(255,255,255,0.12);display:flex;justify-content:space-between;font-size:12px;color:rgba(255,255,255,0.65);">' +
        '        <span>Admin: ' + esc(school.accountant_name || 'Accountant') + '</span>' +
        '        <a href="#/reports/cashbook" style="color:#fff;text-decoration:none;white-space:nowrap;">Open Cash Book →</a>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</section>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px;margin-bottom:22px;">' +
        '  <div class="card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;">' +
        '    <div class="card-header" style="background:#fff;border-bottom:1px solid rgba(20,20,20,0.12);"><div><h3 style="font-size:14px;font-weight:600;margin:0;">Quick Voucher Entry</h3><p style="font-size:11px;opacity:0.55;margin:2px 0 0;">त्वरित वाउचर प्रविष्टि</p></div><a href="#/vouchers/new" style="font-size:12px;font-weight:600;color:#141414;text-decoration:none;white-space:nowrap;">All Vouchers →</a></div>' +
        '    <div style="display:grid;grid-template-columns:1fr 1fr;flex:1;">' +
        '      <a href="#/vouchers/new?type=RECEIPT" style="padding:15px 16px;text-decoration:none;border-right:1px solid rgba(20,20,20,0.1);border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;background:#ECFDF5;color:#047857;flex-shrink:0;">' + iconHtml('arrowUpRight') + '</span><span style="min-width:0;"><strong style="display:block;font-size:13px;color:#065F46;">New Receipt</strong><span style="font-size:11px;opacity:0.55;color:#141414;">प्राप्ति वाउचर</span></span></div><span style="opacity:0.35;color:#141414;">→</span></a>' +
        '      <a href="#/vouchers/new?type=PAYMENT" style="padding:15px 16px;text-decoration:none;border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;background:#FFFBEB;color:#B45309;flex-shrink:0;">' + iconHtml('arrowDownRight') + '</span><span style="min-width:0;"><strong style="display:block;font-size:13px;color:#92400E;">New Payment</strong><span style="font-size:11px;opacity:0.55;color:#141414;">भुगतान वाउचर</span></span></div><span style="opacity:0.35;color:#141414;">→</span></a>' +
        '      <a href="#/vouchers/new?type=CONTRA" style="padding:15px 16px;text-decoration:none;border-right:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;background:#EFF6FF;color:#1D4ED8;flex-shrink:0;">' + iconHtml('arrowRightLeft') + '</span><span style="min-width:0;"><strong style="display:block;font-size:13px;color:#1E40AF;">Bank Deposit</strong><span style="font-size:11px;opacity:0.55;color:#141414;">कॉन्ट्रा ट्रांसफर</span></span></div><span style="opacity:0.35;color:#141414;">→</span></a>' +
        '      <a href="#/vouchers/new?type=JOURNAL" style="padding:15px 16px;text-decoration:none;display:flex;align-items:center;justify-content:space-between;gap:10px;"><div style="display:flex;align-items:center;gap:10px;min-width:0;"><span style="width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;background:#EAE9E4;color:#141414;flex-shrink:0;">' + iconHtml('fileSpreadsheet') + '</span><span style="min-width:0;"><strong style="display:block;font-size:13px;color:#141414;">Journal Entry</strong><span style="font-size:11px;opacity:0.55;color:#141414;">रोजनामचा</span></span></div><span style="opacity:0.35;color:#141414;">→</span></a>' +
        '    </div>' +
        '  </div>' +
        '  <div class="card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;">' +
        '    <div class="card-header" style="background:#fff;border-bottom:1px solid rgba(20,20,20,0.12);"><div><h3 style="font-size:14px;font-weight:600;margin:0;">Registers & Final Accounts</h3><p style="font-size:11px;opacity:0.55;margin:2px 0 0;">मुख्य खाता बही एवं रिपोर्ट्स</p></div><a href="#/audit-log" style="font-size:12px;font-weight:600;color:#141414;opacity:0.75;text-decoration:none;white-space:nowrap;">Audit & Lock →</a></div>' +
        '    <div style="display:grid;grid-template-columns:1fr 1fr;flex:1;">' +
        '      <a href="#/reports/daily-income-expenses" style="padding:12px 16px;text-decoration:none;color:#141414;border-right:1px solid rgba(20,20,20,0.1);border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Daily Income &amp; Exp.</strong><span style="font-size:11px;opacity:0.5;">दैनिक आय-व्यय व नकद शेष</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/daybook" style="padding:12px 16px;text-decoration:none;color:#141414;border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Day Book</strong><span style="font-size:11px;opacity:0.5;">दैनिक खाता बही</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/cashbook" style="padding:12px 16px;text-decoration:none;color:#141414;border-right:1px solid rgba(20,20,20,0.1);border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Cash Book</strong><span style="font-size:11px;opacity:0.5;">नकद बही</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/ledger" style="padding:12px 16px;text-decoration:none;color:#141414;border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">General Ledger</strong><span style="font-size:11px;opacity:0.5;">खाता-वार लेजर</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/trial-balance" style="padding:12px 16px;text-decoration:none;color:#141414;border-right:1px solid rgba(20,20,20,0.1);border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Trial Balance</strong><span style="font-size:11px;opacity:0.5;">तलपट (Dr & Cr)</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/receipts-payments" style="padding:12px 16px;text-decoration:none;color:#141414;border-bottom:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Receipts & Payments</strong><span style="font-size:11px;opacity:0.5;">प्राप्ति एवं भुगतान</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/reports/final-accounts" style="padding:12px 16px;text-decoration:none;color:#141414;border-right:1px solid rgba(20,20,20,0.1);display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Income & Exp. / B.S.</strong><span style="font-size:11px;opacity:0.5;">अंतिम खाते</span></span><span style="opacity:0.35;">→</span></a>' +
        '      <a href="#/search" style="padding:12px 16px;text-decoration:none;color:#141414;display:flex;align-items:center;justify-content:space-between;gap:8px;"><span><strong style="display:block;font-size:13px;">Global Search</strong><span style="font-size:11px;opacity:0.5;">त्वरित वाउचर खोज</span></span><span style="opacity:0.35;">→</span></a>' +
        '    </div>' +
        '  </div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-bottom:22px;">' +
        '  <div class="stat-card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;"><div class="stat-top"><div><p style="font-size:13px;font-weight:600;margin:0;">Today\'s Receipts</p><p style="font-size:11px;opacity:0.5;margin:2px 0 0;">आज की प्राप्तियां</p></div><div class="stat-icon-box text-green" style="border:none;">' + iconHtml('arrowUpRight') + '</div></div><p class="stat-amount" style="color:#065F46;font-size:22px;">' + esc(formatINR(stats.todayReceipts)) + '</p><p style="font-size:11px;opacity:0.55;margin:4px 0 0;">Posted receipts today</p></div>' +
        '  <div class="stat-card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;"><div class="stat-top"><div><p style="font-size:13px;font-weight:600;margin:0;">Today\'s Payments</p><p style="font-size:11px;opacity:0.5;margin:2px 0 0;">आज का भुगतान</p></div><div class="stat-icon-box text-amber" style="border:none;">' + iconHtml('arrowDownRight') + '</div></div><p class="stat-amount" style="color:#92400E;font-size:22px;">' + esc(formatINR(stats.todayPayments)) + '</p><p style="font-size:11px;opacity:0.55;margin:4px 0 0;">Posted expenses today</p></div>' +
        '  <div class="stat-card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;"><div class="stat-top"><div><p style="font-size:13px;font-weight:600;margin:0;">This Month Net Flow</p><p style="font-size:11px;opacity:0.5;margin:2px 0 0;">मासिक शुद्ध प्रवाह</p></div><div class="stat-icon-box" style="border:none;">' + iconHtml('fileText') + '</div></div><p class="stat-amount" style="color:' + (monthNet >= 0 ? '#065F46' : '#B91C1C') + ';font-size:22px;">' + (monthNet >= 0 ? '+' : '−') + esc(formatINR(Math.abs(monthNet), 0)) + '</p><p style="font-size:11px;opacity:0.55;margin:4px 0 0;">In ' + esc(fmtCompact(stats.monthReceipts)) + ' · Out ' + esc(fmtCompact(stats.monthPayments)) + '</p></div>' +
        '  <div class="stat-card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;"><div class="stat-top"><div><p style="font-size:13px;font-weight:600;margin:0;">Cash vs Bank Volume</p><p style="font-size:11px;opacity:0.5;margin:2px 0 0;">नकद बनाम बैंक लेनदेन</p></div><div class="stat-icon-box" style="border:none;">' + iconHtml('landmark') + '</div></div><div style="margin-top:12px;"><div class="font-mono" style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span style="color:#065F46;">Cash ' + cashSharePct.toFixed(0) + '%</span><span style="color:#1E40AF;">Bank ' + bankSharePct.toFixed(0) + '%</span></div><div style="width:100%;height:8px;background:#EAE9E4;margin-top:7px;display:flex;overflow:hidden;"><div style="width:' + cashSharePct.toFixed(1) + '%;background:#047857;height:100%;"></div><div style="width:' + bankSharePct.toFixed(1) + '%;background:#1D4ED8;height:100%;"></div></div><p style="font-size:11px;opacity:0.55;margin:7px 0 0;">' + stats.totalVouchers + ' vouchers · ' + stats.totalAccounts + ' active heads</p></div></div>' +
        '</div>' +
        '<div class="grid-dashboard-charts" style="margin-bottom:22px;">' +
        '  <div class="card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;">' +
        '    <div class="card-header" style="background:#fff;border-bottom:1px solid rgba(20,20,20,0.12);flex-wrap:wrap;">' +
        '      <div><h3 style="font-size:15px;font-weight:600;margin:0;">Cash Flow Analytics</h3><p style="font-size:11px;opacity:0.55;margin:2px 0 0;">Receipts vs Payments · मासिक आय बनाम खर्च विश्लेषण</p></div>' +
        '      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
        '        <div style="display:inline-flex;padding:2px;background:#F2F1ED;border:1px solid rgba(20,20,20,0.15);">' +
        '          <button type="button" onclick="App.setDashTrendRange(\'3M\')" style="' + segBtnStyle(trendRange === '3M') + '">3M</button>' +
        '          <button type="button" onclick="App.setDashTrendRange(\'6M\')" style="' + segBtnStyle(trendRange === '6M') + '">6M</button>' +
        '          <button type="button" onclick="App.setDashTrendRange(\'12M\')" style="' + segBtnStyle(trendRange === '12M') + '">12M</button>' +
        '        </div>' +
        '        <div style="display:inline-flex;padding:2px;background:#F2F1ED;border:1px solid rgba(20,20,20,0.15);">' +
        '          <button type="button" onclick="App.setDashChartMode(\'bars\')" style="' + segBtnStyle(chartMode === 'bars') + '">Bars</button>' +
        '          <button type="button" onclick="App.setDashChartMode(\'curve\')" style="' + segBtnStyle(chartMode === 'curve') + '">Curve</button>' +
        '        </div>' +
        '      </div>' +
        '    </div>' +
        '    <div class="chart-area">' + trendHtml + '</div>' +
        '  </div>' +
        '  <div class="card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;">' +
        '    <div class="card-header" style="background:#fff;border-bottom:1px solid rgba(20,20,20,0.12);">' +
        '      <div><h3 style="font-size:15px;font-weight:600;margin:0;">' + (breakdownTab === 'income' ? 'Top Income Heads' : 'Top Expenses') + '</h3><p style="font-size:11px;opacity:0.55;margin:2px 0 0;">' + (breakdownTab === 'income' ? 'प्रमुख आय स्रोत' : 'प्रमुख स्कूल खर्च मद') + '</p></div>' +
        '      <div style="display:inline-flex;padding:2px;background:#F2F1ED;border:1px solid rgba(20,20,20,0.15);">' +
        '        <button type="button" onclick="App.setDashBreakdownTab(\'expenses\')" style="' + segBtnStyle(breakdownTab === 'expenses') + '">Expenses</button>' +
        '        <button type="button" onclick="App.setDashBreakdownTab(\'income\')" style="' + segBtnStyle(breakdownTab === 'income') + '">Income</button>' +
        '      </div>' +
        '    </div>' +
        '    <div style="padding:20px 22px;display:flex;flex-direction:column;justify-content:space-between;flex:1;">' +
        '      <div>' + breakdownHtml + '</div>' +
        '      <div style="padding-top:12px;border-top:1px solid rgba(20,20,20,0.12);display:flex;justify-content:space-between;align-items:baseline;font-size:12px;">' +
        '        <span style="opacity:0.65;">' + (breakdownTab === 'income' ? 'Total top income' : 'Total top expenses') + '</span>' +
        '        <span class="font-mono" style="font-size:15px;font-weight:600;">' + esc(formatINR(totalBreakdown, 0)) + '</span>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</div>' +
        '<div class="card" style="border-color:rgba(20,20,20,0.2);box-shadow:none;">' +
        '  <div class="card-header" style="background:#fff;border-bottom:1px solid rgba(20,20,20,0.12);flex-wrap:wrap;gap:10px;">' +
        '    <div><h3 style="font-size:15px;font-weight:600;margin:0;">Recent Vouchers</h3><p style="font-size:11px;opacity:0.55;margin:2px 0 0;">Filter or click any row to edit · हाल की प्रविष्टियां</p></div>' +
        '    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' +
        '      <div style="display:inline-flex;padding:2px;background:#F2F1ED;border:1px solid rgba(20,20,20,0.15);">' +
        '        <button type="button" onclick="App.setDashVoucherFilter(\'ALL\')" style="' + segBtnStyle(voucherFilter === 'ALL') + '">All</button>' +
        '        <button type="button" onclick="App.setDashVoucherFilter(\'RECEIPT\')" style="' + segBtnStyle(voucherFilter === 'RECEIPT') + '">Receipt</button>' +
        '        <button type="button" onclick="App.setDashVoucherFilter(\'PAYMENT\')" style="' + segBtnStyle(voucherFilter === 'PAYMENT') + '">Payment</button>' +
        '        <button type="button" onclick="App.setDashVoucherFilter(\'CONTRA\')" style="' + segBtnStyle(voucherFilter === 'CONTRA') + '">Contra</button>' +
        '      </div>' +
        '      <input type="text" id="dash-voucher-query" value="' + esc(voucherQuery) + '" oninput="App.onDashVoucherQuery(this.value)" placeholder="Filter entries..." aria-label="Filter recent vouchers" style="border:1px solid rgba(20,20,20,0.2);background:#FAF9F5;padding:5px 10px;font-size:12px;width:168px;outline:none;" />' +
        '    </div>' +
        '  </div>' +
        '  <div id="dash-recent-body" style="flex:1;">' + recentHtml + '</div>' +
        '  <div style="padding:10px 18px;border-top:1px solid rgba(20,20,20,0.1);background:#FAF9F5;display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
        '    <span id="dash-recent-count" style="opacity:0.55;">Showing ' + Math.min(filteredVouchers.length, 7) + ' of ' + filteredVouchers.length + ' entries</span>' +
        '    <a href="#/reports/daybook" style="font-weight:600;color:#141414;text-decoration:none;">Full Day Book →</a>' +
        '  </div>' +
        '</div>';
    },

    /* ----------------------------------------------------------------------
       2. VOUCHER ENTRY (New & Edit)
       ---------------------------------------------------------------------- */
    voucherFormState: null,

    initVoucherFormState(voucherNo) {
      if (voucherNo) {
        const data = DB.getVoucherByNo(voucherNo);
        if (data) {
          const st = {
            isEdit: true,
            voucherNo,
            type: data.type,
            date: data.date,
            particulars: data.particulars || '',
            narration: data.narration || '',
            mainAccount: '',
            cashBankAccount: '',
            paymentMode: 'CASH',
            amount: '',
            journalEntries: [{ accountId: '', debit: '', credit: '' }, { accountId: '', debit: '', credit: '' }],
            error: ''
          };
          if (data.type === 'RECEIPT') {
            const chequeEntry = data.entries.find(e => e.narration && e.narration.includes('Receipt via cheque'));
            if (chequeEntry) {
              st.paymentMode = 'CHEQUE';
              const main = data.entries.find(e => e.credit > 0);
              const cb = data.entries.find(e => e.debit > 0 && e.narration && e.narration.includes('Contra deposit'));
              if (main) { st.mainAccount = String(main.account_id); st.amount = String(main.credit); }
              if (cb) st.cashBankAccount = String(cb.account_id);
            } else {
              const main = data.entries.find(e => e.credit > 0);
              const cb = data.entries.find(e => e.debit > 0);
              if (main) { st.mainAccount = String(main.account_id); st.amount = String(main.credit); }
              if (cb) st.cashBankAccount = String(cb.account_id);
            }
          } else if (data.type === 'PAYMENT' || data.type === 'CONTRA') {
            const dr = data.entries.find(e => e.debit > 0);
            const cr = data.entries.find(e => e.credit > 0);
            if (dr) { st.mainAccount = String(dr.account_id); st.amount = String(dr.debit); }
            if (cr) {
              st.cashBankAccount = String(cr.account_id);
              const cbAcc = DB.getAccountById(cr.account_id);
              if (cbAcc && cbAcc.is_bank) st.paymentMode = 'CHEQUE';
            }
          } else if (data.type === 'JOURNAL') {
            st.journalEntries = data.entries.map(e => ({
              accountId: String(e.account_id),
              debit: e.debit > 0 ? String(e.debit) : '',
              credit: e.credit > 0 ? String(e.credit) : ''
            }));
            while (st.journalEntries.length < 2) st.journalEntries.push({ accountId: '', debit: '', credit: '' });
          }
          this.voucherFormState = st;
          return;
        }
      }

      const initType = this.params.type || 'RECEIPT';
      this.voucherFormState = {
        isEdit: false,
        voucherNo: null,
        type: ['RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL'].includes(initType) ? initType : 'RECEIPT',
        date: todayISO(),
        particulars: '',
        narration: '',
        mainAccount: '',
        cashBankAccount: '',
        paymentMode: 'CASH',
        amount: '',
        journalEntries: [{ accountId: '', debit: '', credit: '' }, { accountId: '', debit: '', credit: '' }],
        error: ''
      };
    },

    renderVoucherEntry(voucherNo) {
      if (!this.voucherFormState || (voucherNo && this.voucherFormState.voucherNo !== voucherNo) || (!voucherNo && this.voucherFormState.isEdit)) {
        this.initVoucherFormState(voucherNo);
      }
      const st = this.voucherFormState;
      const accounts = DB.getAccounts();
      const cbAccounts = DB.getCashBankAccounts();

      const mainOptions = accounts.filter(a => {
        if (st.type === 'RECEIPT') return a.group_type === 'INCOME';
        if (st.type === 'PAYMENT') return a.group_type === 'EXPENSE';
        return true;
      });

      const cbOptions = cbAccounts.filter(a => {
        if (st.type === 'RECEIPT' || st.type === 'PAYMENT') {
          return st.paymentMode === 'CASH' ? a.is_cash : a.is_bank;
        }
        return true;
      });

      let cbBalHint = '';
      const selCb = cbAccounts.find(a => String(a.id) === st.cashBankAccount);
      if (selCb) {
        const b = selCb.current_balance || 0;
        cbBalHint = selCb.is_cash
          ? '<span class="' + (b < 0 ? 'text-red' : 'text-green') + '">Cash Bal: ₹' + Math.abs(b).toFixed(2) + (b < 0 ? ' Shortage (माइनस)' : ' Dr') + '</span>'
          : '<span style="color:#4B5563;">Bank Bal: ₹' + Math.abs(b).toFixed(2) + (b < 0 ? ' Cr' : ' Dr') + '</span>';
      }

      const deficitAlert = this.buildVoucherDeficitAlertHtml(st, selCb);

      let bodyFields = '';
      if (st.type !== 'JOURNAL') {
        bodyFields = '' +
          '<div class="grid-2" style="background:#F9F9F8;padding:22px;border:1px solid rgba(20,20,20,0.2);margin-bottom:20px;">' +
          '  <div>' +
          '    <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.55;margin-bottom:8px;">' +
          (st.type === 'RECEIPT' ? 'Credit Account (Income/Party)' : st.type === 'PAYMENT' ? 'Debit Account (Expense/Party)' : 'Debit Account (To)') +
          '    </label>' +
          '    <select class="select" style="width:100%;font-weight:700;" onchange="App.voucherFormState.mainAccount=this.value;">' +
          '      <option value="">-- Select Account --</option>' +
          mainOptions.map(a => '<option value="' + a.id + '" ' + (String(a.id) === st.mainAccount ? 'selected' : '') + '>' + esc(a.name) + '</option>').join('') +
          '    </select>' +
          '  </div>' +
          '  <div>' +
          '    <label style="display:flex;justify-content:space-between;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.75;margin-bottom:8px;">' +
          '      <span>' + (st.type === 'RECEIPT' ? 'Debit Account (Cash/Bank)' : st.type === 'PAYMENT' ? 'Credit Account (Cash/Bank Only)' : 'Credit Account (From)') + '</span>' +
          '      <span class="font-mono" style="text-transform:none;">' + cbBalHint + '</span>' +
          '    </label>' +
          '    <select class="select" style="width:100%;font-weight:700;" onchange="App.voucherFormState.cashBankAccount=this.value; App.renderCurrentPage();">' +
          '      <option value="">-- Select Cash/Bank --</option>' +
          cbOptions.map(a => {
            const b = a.current_balance || 0;
            const balStr = a.is_cash ? (b < 0 ? '[CASH SHORTAGE: -₹' + Math.abs(b).toFixed(2) + ']' : '[Cash: ₹' + b.toFixed(2) + ']') : '[Bank: ₹' + Math.abs(b).toFixed(2) + ']';
            return '<option value="' + a.id + '" ' + (String(a.id) === st.cashBankAccount ? 'selected' : '') + '>' + esc(a.name) + ' ' + esc(balStr) + '</option>';
          }).join('') +
          '    </select>' +
          '  </div>' +
          '</div>' +
          '<div id="cash-deficit-alert-slot">' + deficitAlert + '</div>' +
          ((st.type === 'RECEIPT' || st.type === 'PAYMENT')
            ? '<div style="display:flex;gap:18px;margin-bottom:14px;flex-wrap:wrap;">' +
              '  <label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
              '    <input type="radio" name="v_pmode" value="CASH" ' + (st.paymentMode === 'CASH' ? 'checked' : '') + ' onchange="App.voucherFormState.paymentMode=\'CASH\'; App.voucherFormState.cashBankAccount=\'\'; App.renderCurrentPage();" /> Cash (नकद)' +
              '  </label>' +
              '  <label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer;">' +
              '    <input type="radio" name="v_pmode" value="CHEQUE" ' + (st.paymentMode === 'CHEQUE' ? 'checked' : '') + ' onchange="App.voucherFormState.paymentMode=\'CHEQUE\'; App.voucherFormState.cashBankAccount=\'\'; App.renderCurrentPage();" /> ' + (st.type === 'PAYMENT' ? 'Bank / Cheque / Charges (बैंक भुगतान)' : 'Cheque / Bank') +
              '  </label>' +
              '</div>' +
              ((st.type === 'PAYMENT' && st.paymentMode === 'CHEQUE')
                ? '<div style="margin-bottom:18px;padding:10px 14px;border:1px solid #93C5FD;background:#EFF6FF;color:#1E3A8A;font-size:11px;line-height:1.5;">' +
                  '  <strong>Bank Payment Rule:</strong> यह भुगतान Cash Book में दोनों साइड अपने-आप <strong>&ldquo;Paid from Bank&rdquo;</strong> लेबल के साथ दर्ज होगा (Cash बैलेंस पर असर नहीं पड़ेगा), और चुने हुए Head (जैसे Bank Charges, Cheque Payment आदि) का अलग Ledger अपने-आप अपडेट होगा।' +
                  '</div>'
                : '')
            : '') +
          '<div style="margin-bottom:22px;">' +
          '  <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.55;margin-bottom:8px;">Amount (₹)</label>' +
          '  <input type="number" step="0.01" class="input-line font-mono" style="font-size:32px;font-weight:700;" placeholder="0.00" value="' + esc(st.amount) + '" oninput="App.voucherFormState.amount=this.value; App.refreshVoucherDeficitSlot();" />' +
          '</div>';
      } else {
        let jRows = '';
        st.journalEntries.forEach((je, idx) => {
          jRows += '' +
            '<tr>' +
            '  <td><select class="select" style="width:100%;" onchange="App.voucherFormState.journalEntries[' + idx + '].accountId=this.value;">' +
            '    <option value="">-- Select Account --</option>' +
            accounts.map(a => '<option value="' + a.id + '" ' + (String(a.id) === je.accountId ? 'selected' : '') + '>' + esc(a.name) + '</option>').join('') +
            '  </select></td>' +
            '  <td><input type="number" step="0.01" class="input-line font-mono text-right" placeholder="0.00" value="' + esc(je.debit) + '" oninput="App.voucherFormState.journalEntries[' + idx + '].debit=this.value; App.voucherFormState.journalEntries[' + idx + '].credit=\'\';" /></td>' +
            '  <td><input type="number" step="0.01" class="input-line font-mono text-right" placeholder="0.00" value="' + esc(je.credit) + '" oninput="App.voucherFormState.journalEntries[' + idx + '].credit=this.value; App.voucherFormState.journalEntries[' + idx + '].debit=\'\';" /></td>' +
            '</tr>';
        });
        bodyFields = '' +
          '<div style="margin-bottom:22px;">' +
          '  <table class="ledger-table" style="margin-bottom:10px;">' +
          '    <thead><tr><th style="width:50%;">Account</th><th class="text-right">Debit (₹)</th><th class="text-right">Credit (₹)</th></tr></thead>' +
          '    <tbody>' + jRows + '</tbody>' +
          '  </table>' +
          '  <button type="button" class="btn" style="font-size:10px;padding:6px 12px;" onclick="App.voucherFormState.journalEntries.push({accountId:\'\',debit:\'\',credit:\'\'}); App.renderCurrentPage();">+ Add Row</button>' +
          '</div>';
      }

      const savedBanner = this.state.voucherSavedNo
        ? '<div class="alert-box alert-success" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
          '  <span><strong>Voucher Saved:</strong> <span class="font-mono">' + esc(this.state.voucherSavedNo) + '</span></span>' +
          '  <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '    <button type="button" class="btn btn-primary" style="padding:5px 12px;" onclick="App.openVoucherSlip(\'' + jsStr(this.state.voucherSavedNo) + '\')">' + iconHtml('printer') + ' Print Slip (A5)</button>' +
          '    <button type="button" class="btn" style="padding:5px 12px;" onclick="App.state.voucherSavedNo=\'\'; App.initVoucherFormState(null); App.renderCurrentPage();">+ New Voucher</button>' +
          '    <button type="button" class="btn" style="padding:5px 12px;" onclick="App.state.voucherSavedNo=\'\'; App.navigate(\'#/reports/daybook\');">Go to Day Book</button>' +
          '  </div>' +
          '</div>'
        : '';

      return '' +
        '<div style="max-width:860px;width:100%;margin:0 auto;">' +
        savedBanner +
        (st.error ? '<div class="alert-box alert-error" style="display:flex;justify-content:space-between;"><strong>' + esc(st.error) + '</strong><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.voucherFormState.error=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        '  <div class="card">' +
        '    <div class="card-header">' +
        '      <h2 class="card-title">' + (st.isEdit ? 'Edit Voucher (' + esc(st.voucherNo) + ')' : 'Accounting Voucher') + '</h2>' +
        '      <select class="select" style="font-weight:700;text-transform:uppercase;" ' + (st.isEdit ? 'disabled' : '') + ' onchange="App.voucherFormState.type=this.value; App.voucherFormState.mainAccount=\'\'; App.voucherFormState.cashBankAccount=\'\'; App.voucherFormState.error=\'\'; App.renderCurrentPage();">' +
        '        <option value="RECEIPT" ' + (st.type === 'RECEIPT' ? 'selected' : '') + '>Receipt</option>' +
        '        <option value="PAYMENT" ' + (st.type === 'PAYMENT' ? 'selected' : '') + '>Payment</option>' +
        '        <option value="CONTRA" ' + (st.type === 'CONTRA' ? 'selected' : '') + '>Contra</option>' +
        '        <option value="JOURNAL" ' + (st.type === 'JOURNAL' ? 'selected' : '') + '>Journal</option>' +
        '      </select>' +
        '    </div>' +
        '    <div style="padding:28px;">' +
        '      <div class="grid-2" style="padding-bottom:20px;border-bottom:1px solid #141414;margin-bottom:24px;">' +
        '        <div>' +
        '          <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.55;margin-bottom:6px;">Voucher Date (DD/MM/YYYY)</label>' +
        '          ' + this.dateInputHtml({ value: st.date, className: 'input-line font-mono', style: 'font-size:17px;width:100%;', wrapStyle: 'position:relative;display:flex;align-items:center;width:100%;', required: true, onChangeExpr: 'App.voucherFormState.date=value;' }) +
        '        </div>' +
        '        <div>' +
        '          <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.55;margin-bottom:6px;">Particulars / Ref</label>' +
        '          <input type="text" class="input-line" style="font-size:17px;" placeholder="e.g. Bill No. 123" value="' + esc(st.particulars) + '" oninput="App.voucherFormState.particulars=this.value;" />' +
        '        </div>' +
        '      </div>' +
        bodyFields +
        '      <div style="margin-bottom:22px;">' +
        '        <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.55;margin-bottom:6px;">Narration</label>' +
        '        <textarea class="textarea" style="width:100%;height:86px;resize:none;" placeholder="Being the..." oninput="App.voucherFormState.narration=this.value;">' + esc(st.narration) + '</textarea>' +
        '      </div>' +
        '      <div style="padding-top:18px;border-top:1px solid #141414;display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap;">' +
        (st.isEdit ? '        <button type="button" class="btn" onclick="App.openVoucherSlip(\'' + jsStr(st.voucherNo) + '\')">' + iconHtml('printer') + ' Print Slip (A5)</button>' : '') +
        '        <button type="button" class="btn" onclick="App.voucherFormState=null; App.state.voucherSavedNo=\'\'; App.navigate(\'#/\');">Cancel</button>' +
        '        <button type="button" class="btn btn-primary" onclick="App.saveVoucher()">' + (st.isEdit ? 'Update Voucher' : 'Save Voucher') + '</button>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</div>';
    },

    buildVoucherDeficitAlertHtml(st, selCb) {
      if (((st.type === 'PAYMENT' && st.paymentMode === 'CASH') || st.type === 'CONTRA') && selCb && selCb.is_cash && st.amount) {
        const curBal = selCb.current_balance || 0;
        const amt = parseFloat(st.amount) || 0;
        const estClosing = curBal - amt;
        if (estClosing < -0.01) {
          return '' +
            '<div class="alert-box alert-error" style="border-width:2px;display:flex;gap:10px;align-items:flex-start;">' +
            '  <span class="text-red">' + iconHtml('alertTriangle') + '</span>' +
            '  <div style="font-size:12px;">' +
            '    <div style="font-weight:700;text-transform:uppercase;">चेतावनी: इस नकद भुगतान के बाद कैश इन हैंड माइनस (Shortage) हो जाएगा!</div>' +
            '    <div>खाता: <strong>' + esc(selCb.name) + '</strong> | वर्तमान नकद बैलेंस: <strong class="font-mono">₹' + curBal.toFixed(2) + '</strong></div>' +
            '    <div>भुगतान के बाद संभावित नकद बैलेंस: <strong class="font-mono" style="text-decoration:underline;">-₹' + Math.abs(estClosing).toFixed(2) + ' (Deficit)</strong></div>' +
            '  </div>' +
            '</div>';
        }
      }
      return '';
    },

    refreshVoucherDeficitSlot() {
      const slot = document.getElementById('cash-deficit-alert-slot');
      if (!slot || !this.voucherFormState) return;
      const cbAccounts = DB.getCashBankAccounts();
      const selCb = cbAccounts.find(a => String(a.id) === this.voucherFormState.cashBankAccount);
      slot.innerHTML = this.buildVoucherDeficitAlertHtml(this.voucherFormState, selCb);
    },

    saveVoucher() {
      const st = this.voucherFormState;
      const fy = DB.getActiveFinancialYear();
      if (!fy) { st.error = 'No active financial year found'; return this.renderCurrentPage(); }
      if (!st.date) { st.error = 'Date is required'; return this.renderCurrentPage(); }

      const cbAccounts = DB.getCashBankAccounts();
      const amt = parseFloat(st.amount);
      if (st.type !== 'JOURNAL' && (isNaN(amt) || amt <= 0)) {
        st.error = 'Enter a valid amount';
        return this.renderCurrentPage();
      }

      let entries = [];
      let needsCashDeficitConfirm = null;

      if (st.type === 'RECEIPT') {
        if (!st.mainAccount || !st.cashBankAccount) { st.error = 'Select accounts'; return this.renderCurrentPage(); }
        if (st.paymentMode === 'CHEQUE') {
          const cashAcc = cbAccounts.find(a => a.is_cash);
          if (!cashAcc) { st.error = 'Cash account not found for cheque contra entry'; return this.renderCurrentPage(); }
          entries = [
            { accountId: cashAcc.id, debit: amt, credit: 0, narration: 'Receipt via cheque: ' + st.narration },
            { accountId: parseInt(st.mainAccount, 10), debit: 0, credit: amt },
            { accountId: parseInt(st.cashBankAccount, 10), debit: amt, credit: 0, narration: 'Contra deposit to bank for cheque: ' + st.narration },
            { accountId: cashAcc.id, debit: 0, credit: amt }
          ];
        } else {
          entries = [
            { accountId: parseInt(st.cashBankAccount, 10), debit: amt, credit: 0 },
            { accountId: parseInt(st.mainAccount, 10), debit: 0, credit: amt, narration: st.narration }
          ];
        }
      } else if (st.type === 'PAYMENT') {
        if (!st.mainAccount || !st.cashBankAccount) { st.error = 'Select accounts'; return this.renderCurrentPage(); }
        const selAcc = cbAccounts.find(a => String(a.id) === st.cashBankAccount);
        if (selAcc && selAcc.is_cash && st.paymentMode === 'CASH') {
          const curBal = selAcc.current_balance || 0;
          if (curBal - amt < -0.01) {
            needsCashDeficitConfirm =
              'नकद खाता: "' + selAcc.name + '"\n' +
              'वर्तमान नकद शेष: ₹' + curBal.toFixed(2) + '\n' +
              'भुगतान राशि: ₹' + amt.toFixed(2) + '\n' +
              'भुगतान के बाद शेष: -₹' + Math.abs(curBal - amt).toFixed(2) + ' (माइनस Cash Shortage)\n\n' +
              'नकद खाता माइनस में नहीं हो सकता। क्या आप फिर भी यह नकद भुगतान सेव करना चाहते हैं?';
          }
        }
        entries = [
          { accountId: parseInt(st.mainAccount, 10), debit: amt, credit: 0, narration: st.narration },
          { accountId: parseInt(st.cashBankAccount, 10), debit: 0, credit: amt }
        ];
      } else if (st.type === 'CONTRA') {
        if (!st.mainAccount || !st.cashBankAccount) { st.error = 'Select accounts'; return this.renderCurrentPage(); }
        const selAcc = cbAccounts.find(a => String(a.id) === st.cashBankAccount);
        if (selAcc && selAcc.is_cash) {
          const curBal = selAcc.current_balance || 0;
          if (curBal - amt < -0.01) {
            needsCashDeficitConfirm =
              'नकद खाता: "' + selAcc.name + '"\n' +
              'वर्तमान नकद शेष: ₹' + curBal.toFixed(2) + '\n' +
              'ट्रांसफर राशि: ₹' + amt.toFixed(2) + '\n' +
              'ट्रांसफर के बाद शेष: -₹' + Math.abs(curBal - amt).toFixed(2) + ' (माइनस)\n\nक्या आप फिर भी यह कॉन्ट्रा वाउचर सेव करना चाहते हैं?';
          }
        }
        entries = [
          { accountId: parseInt(st.mainAccount, 10), debit: amt, credit: 0 },
          { accountId: parseInt(st.cashBankAccount, 10), debit: 0, credit: amt }
        ];
      } else if (st.type === 'JOURNAL') {
        let totalDr = 0;
        let totalCr = 0;
        for (const e of st.journalEntries) {
          if (!e.accountId) continue;
          const dr = parseFloat(e.debit) || 0;
          const cr = parseFloat(e.credit) || 0;
          totalDr += dr;
          totalCr += cr;
          if (dr > 0 || cr > 0) entries.push({ accountId: parseInt(e.accountId, 10), debit: dr, credit: cr });
        }
        if (entries.length < 2) { st.error = 'Need at least 2 entries'; return this.renderCurrentPage(); }
        if (Math.abs(totalDr - totalCr) > 0.01) { st.error = 'Debit must equal Credit'; return this.renderCurrentPage(); }
      }

      const executeSave = () => {
        const payload = { type: st.type, date: st.date, fyId: fy.id, particulars: st.particulars, narration: st.narration, entries };
        const res = st.isEdit ? DB.updateVoucher(st.voucherNo, payload) : DB.createVoucher(payload);
        if (res.success) {
          this.state.voucherSavedNo = res.voucherNo;
          this.voucherFormState = null;
          this.renderChrome();
          this.renderCurrentPage();
        } else {
          st.error = res.error || 'Failed to save';
          this.renderCurrentPage();
        }
      };

      if (needsCashDeficitConfirm) {
        this.showConfirmModal({
          title: '⚠️ Cash Shortage / Minus Cash Warning',
          message: needsCashDeficitConfirm,
          confirmLabel: 'Save Anyway',
          danger: true,
          onConfirm: executeSave
        });
      } else {
        executeSave();
      }
    },

    /* ----------------------------------------------------------------------
       3. DAY BOOK
       ---------------------------------------------------------------------- */
    renderDayBook() {
      const month = this.state.daybookMonth;
      const raw = DB.getDayBook(month);
      const receipts = [];
      const payments = [];

      const contraGroups = {};
      raw.forEach(e => {
        if (e.type === 'CONTRA') {
          if (!contraGroups[e.voucher_no]) contraGroups[e.voucher_no] = [];
          contraGroups[e.voucher_no].push(e);
        }
      });
      const handledContra = {};

      raw.forEach(e => {
        if (e.type === 'RECEIPT') {
          if (e.credit > 0) receipts.push({ ...e, particulars: e.v_particulars ? cleanParticulars(e.v_particulars) : e.account_name, amount: e.credit });
        } else if (e.type === 'PAYMENT') {
          if (e.debit > 0) payments.push({ ...e, particulars: e.v_particulars ? cleanParticulars(e.v_particulars) : e.account_name, amount: e.debit });
        } else if (e.type === 'CONTRA') {
          if (handledContra[e.voucher_no]) return;
          handledContra[e.voucher_no] = true;
          const group = contraGroups[e.voucher_no] || [e];
          const cashCr = group.find(x => x.is_cash === 1 && x.credit > 0);
          const bankDr = group.find(x => x.is_bank === 1 && x.debit > 0);
          const cashDr = group.find(x => x.is_cash === 1 && x.debit > 0);
          const bankCr = group.find(x => x.is_bank === 1 && x.credit > 0);
          if (cashCr && bankDr) {
            const ref = bankDr.v_particulars ? ' (' + cleanParticulars(bankDr.v_particulars) + ')' : '';
            payments.push({ ...cashCr, particulars: 'Deposited to ' + bankDr.account_name + ref, amount: cashCr.credit });
          } else if (cashDr && bankCr) {
            const ref = bankCr.v_particulars ? ' (' + cleanParticulars(bankCr.v_particulars) + ')' : '';
            receipts.push({ ...cashDr, particulars: 'Withdrawn from ' + bankCr.account_name + ref, amount: cashDr.debit });
          } else {
            group.forEach(x => {
              const xLabel = x.v_particulars ? cleanParticulars(x.v_particulars) : x.account_name;
              if (x.debit > 0) receipts.push({ ...x, particulars: xLabel, amount: x.debit });
              else if (x.credit > 0) payments.push({ ...x, particulars: xLabel, amount: x.credit });
            });
          }
        } else {
          if (e.debit > 0) receipts.push({ ...e, particulars: e.v_particulars ? cleanParticulars(e.v_particulars) : e.account_name, amount: e.debit });
          else if (e.credit > 0) payments.push({ ...e, particulars: e.v_particulars ? cleanParticulars(e.v_particulars) : e.account_name, amount: e.credit });
        }
      });

      this._lastDayBookExport = {
        label: formatMonthLong(month),
        receipts,
        payments,
        summary: {
          totalReceipts: receipts.reduce((s, e) => s + e.amount, 0),
          totalPayments: payments.reduce((s, e) => s + e.amount, 0),
          netBalance: receipts.reduce((s, e) => s + e.amount, 0) - payments.reduce((s, e) => s + e.amount, 0)
        }
      };

      const maxRows = Math.max(receipts.length, payments.length);
      const padR = [...receipts];
      const padP = [...payments];
      while (padR.length < maxRows) padR.push({ isPlaceholder: true });
      while (padP.length < maxRows) padP.push({ isPlaceholder: true });

      const buildSideRows = (list, isReceipt) => list.map(e => {
        if (e.isPlaceholder) {
          return '<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td class="no-print">&nbsp;</td></tr>';
        }
        return '' +
          '<tr>' +
          '  <td class="text-center" style="white-space:nowrap;font-size:11px;">' + esc(formatDateShort(e.date)) + '</td>' +
          '  <td class="text-center font-mono"><strong>' + esc(e.voucher_no) + '</strong></td>' +
          '  <td class="text-center"><span class="badge ' + (isReceipt ? 'badge-green' : 'badge-red') + '">' + esc(e.type) + '</span></td>' +
          '  <td><strong>' + esc(e.particulars) + '</strong>' + (e.narration ? '<div style="font-size:10px;color:#6B7280;font-style:italic;margin-top:2px;">' + esc(e.narration) + '</div>' : '') + '</td>' +
          '  <td class="text-right font-mono ' + (isReceipt ? 'text-green' : 'text-red') + '"><strong>' + (e.amount > 0 ? e.amount.toFixed(2) : '-') + '</strong></td>' +
          '  <td class="no-print text-center" style="white-space:nowrap;">' +
          '    <button type="button" style="border:none;background:none;color:#15803D;font-size:10px;font-weight:700;" onclick="App.openVoucherSlip(\'' + jsStr(e.voucher_no) + '\')">Slip</button>' +
          '    <span style="color:#D1D5DB;">|</span>' +
          '    <button type="button" style="border:none;background:none;color:#2563EB;font-size:10px;font-weight:700;" onclick="App.navigate(\'#/vouchers/edit/' + jsStr(e.voucher_no) + '\')">Edit</button>' +
          '    <span style="color:#D1D5DB;">|</span>' +
          '    <button type="button" style="border:none;background:none;color:#DC2626;font-size:10px;font-weight:700;" onclick="App.confirmDeleteVoucher(\'' + jsStr(e.voucher_no) + '\')">Delete</button>' +
          '  </td>' +
          '</tr>';
      }).join('');

      const school = DB.getSchool();
      const totalR = this._lastDayBookExport.summary.totalReceipts;
      const totalP = this._lastDayBookExport.summary.totalPayments;

      return '' +
        '<div class="page-header">' +
        '  <div>' +
        '    <h2 class="page-title">Day Book</h2>' +
        '    <p class="page-subtitle">Month: ' + esc(formatMonthLong(month)) + '</p>' +
        '  </div>' +
        '  <div class="toolbar-actions">' +
        '    <input type="month" class="input font-mono" value="' + esc(month) + '" onchange="App.state.daybookMonth=this.value; App.state.daybookError=\'\'; App.renderCurrentPage();" />' +
        this.exportButtonHtml("App.runDayBookExport('excel')", "App.runDayBookExport('csv')") +
        this.printButtonHtml('Day Book - ' + formatMonthLong(month), school.name || 'SmartSchool Accounts Manager', 'print-area', 'daybook-' + month) +
        '  </div>' +
        '</div>' +
        (this.state.daybookError ? '<div class="alert-box alert-error" style="display:flex;justify-content:space-between;"><span>' + esc(this.state.daybookError) + '</span><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.state.daybookError=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        '<div id="print-area" class="print-area">' +
        '  <div class="register-header-box">' +
        '    <div style="font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
        '    <div style="font-size:16px;font-weight:700;text-transform:uppercase;margin-top:4px;">Day Book - ' + esc(formatMonthLong(month)) + '</div>' +
        '  </div>' +
        (raw.length === 0
          ? '<div style="padding:64px 20px;text-align:center;opacity:0.5;font-style:italic;">No transactions recorded for this month.</div>' + this.registerPrintFooterHtml()
          : '<div class="register-scroll"><div class="register-min-width">' +
            '  <div class="dual-columns">' +
            '    <div class="dual-column-left">' +
            '      <div class="side-banner">Receipts (Debit Side)</div>' +
            '      <table class="ledger-table"><thead><tr><th style="width:76px;">Date</th><th style="width:82px;">Vch No.</th><th style="width:70px;">Type</th><th>Particular</th><th class="text-right" style="width:96px;">Amount (₹)</th><th class="no-print text-center" style="width:104px;">Action</th></tr></thead><tbody>' + buildSideRows(padR, true) + '</tbody></table>' +
            '    </div>' +
            '    <div class="dual-column-right">' +
            '      <div class="side-banner">Payments (Credit Side)</div>' +
            '      <table class="ledger-table"><thead><tr><th style="width:76px;">Date</th><th style="width:82px;">Vch No.</th><th style="width:70px;">Type</th><th>Particular</th><th class="text-right" style="width:96px;">Amount (₹)</th><th class="no-print text-center" style="width:104px;">Action</th></tr></thead><tbody>' + buildSideRows(padP, false) + '</tbody></table>' +
            '    </div>' +
            '  </div>' +
            '  <div class="totals-bar">' +
            '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Receipts:</span><span class="amount-double text-green">₹' + totalR.toFixed(2) + '</span></div>' +
            '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Payments:</span><span class="amount-double text-red">₹' + totalP.toFixed(2) + '</span></div>' +
            '  </div>' +
            this.registerPrintFooterHtml() +
            '</div></div>') +
        '</div>';
    },

    runDayBookExport(format) {
      const d = this._lastDayBookExport;
      if (!d) return;
      ExportUtils.exportDayBook(d.label, d.receipts, d.payments, d.summary, format);
    },

    confirmDeleteVoucher(voucherNo) {
      this.showConfirmModal({
        title: 'Confirm Delete',
        message: 'Are you sure you want to delete voucher ' + voucherNo + '? This action cannot be undone.',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          const res = DB.deleteVoucher(voucherNo);
          if (res && res.success === false) {
            this.state.daybookError = res.error || 'Failed to delete voucher';
          } else {
            this.state.daybookError = '';
          }
          this.renderChrome();
          this.renderCurrentPage();
        }
      });
    },

    /* ----------------------------------------------------------------------
       4. CASH BOOK (All 3 Tabs + Bank Cheque Dual Entry Logic)
       ---------------------------------------------------------------------- */
    renderCashBook() {
      const cashAccounts = DB.getCashBankAccounts().filter(a => a.is_cash === 1);
      if (!this.state.cashbookAccountId && cashAccounts.length > 0) {
        this.state.cashbookAccountId = String(cashAccounts[0].id);
      }
      const selectedAcc = cashAccounts.find(a => String(a.id) === this.state.cashbookAccountId) || null;
      const entries = selectedAcc ? DB.getLedger(selectedAcc.id) : [];

      const initialOpBal = selectedAcc ? Number(selectedAcc.opening_balance || 0) : 0;
      const initialOpType = selectedAcc ? (selectedAcc.opening_balance_type || 'Dr') : 'Dr';
      const baseBal = initialOpType === 'Dr' ? initialOpBal : -initialOpBal;

      const selectedDate = this.state.cashbookDate || todayISO();
      const selectedMonth = this.state.cashbookMonth || currentMonthISO();
      const activeTab = this.state.cashbookTab || 'daily-register';

      // Daily math
      const prevDr = entries.filter(e => e.date < selectedDate).reduce((s, e) => s + (e.debit || 0), 0);
      const prevCr = entries.filter(e => e.date < selectedDate).reduce((s, e) => s + (e.credit || 0), 0);
      const dayOp = baseBal + prevDr - prevCr;
      const dayRecEntries = entries.filter(e => e.date === selectedDate && e.debit > 0).map(e => ({
        ...e,
        particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
      }));
      const dayPayEntries = entries.filter(e => e.date === selectedDate && e.credit > 0).map(e => ({
        ...e,
        particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
      }));
      const dayRecSum = dayRecEntries.reduce((s, e) => s + e.debit, 0);
      const dayPaySum = dayPayEntries.reduce((s, e) => s + e.credit, 0);
      const dayCl = dayOp + dayRecSum - dayPaySum;

      // Daily summary log
      const uniqueDatesSorted = Array.from(new Set(entries.map(e => e.date))).sort();
      const dailySummaryList = uniqueDatesSorted.map(d => {
        const pDr = entries.filter(e => e.date < d).reduce((s, e) => s + (e.debit || 0), 0);
        const pCr = entries.filter(e => e.date < d).reduce((s, e) => s + (e.credit || 0), 0);
        const op = baseBal + pDr - pCr;
        const recs = entries.filter(e => e.date === d).reduce((s, e) => s + (e.debit || 0), 0);
        const pays = entries.filter(e => e.date === d).reduce((s, e) => s + (e.credit || 0), 0);
        return { date: d, openingBalance: op, totalReceipts: recs, totalPayments: pays, closingBalance: op + recs - pays };
      });

      this._lastCashBookExport = {
        activeTab,
        selectedMonth,
        selectedDate,
        accountName: selectedAcc ? selectedAcc.name : 'Cash',
        dailySummaryList,
        dayRecEntries,
        dayPayEntries,
        dayOp,
        dayRecSum,
        dayPaySum,
        dayCl
      };

      const renderDualCashRows = (list, isReceipt, markClosing) => list.map(e => {
        if (e.isPlaceholder) return '<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>';
        const isSys = e.voucher_no === '-';
        const cls = (markClosing && e.particulars && e.particulars.startsWith('Closing Balance')) ? 'closing-balance-row' : '';
        const targetId = e.is_bank_cheque
          ? (isReceipt ? e.bank_account_id : e.payment_account_id)
          : e.opposing_account_id;
        const labelHtml = (targetId && !isSys)
          ? '<a href="#/reports/ledger?account=' + encodeURIComponent(String(targetId)) + '" style="color:inherit;text-decoration:underline;text-decoration-style:dotted;font-weight:600;" title="Open separate ledger">' + esc(e.particulars) + '</a>'
          : '<span class="' + (isSys ? 'text-blue' : '') + '" style="' + (isSys ? 'font-weight:700;font-style:italic;' : 'font-weight:600;') + '">' + esc(e.particulars) + '</span>';
        const badgeHtml = e.is_bank_cheque
          ? '<span style="display:inline-block;margin-left:6px;padding:1px 6px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;background:#EFF6FF;color:#1D4ED8;border:1px solid #93C5FD;border-radius:3px;">Paid from Bank</span>'
          : '';
        return '' +
          '<tr class="' + cls + '">' +
          '  <td class="text-center" style="white-space:nowrap;opacity:0.7;">' + esc(e.date ? formatDateIN(e.date) : '-') + '</td>' +
          '  <td class="text-center font-mono" style="font-size:11px;opacity:0.75;">' + esc(e.voucher_no) + '</td>' +
          '  <td>' +
          '    <div>' + labelHtml + badgeHtml + '</div>' +
          (e.narration ? '<div style="font-size:11px;color:#4B5563;margin-top:2px;">' + esc(e.narration) + '</div>' : '') +
          '  </td>' +
          '  <td class="text-right font-mono ' + (isSys ? 'text-blue' : (isReceipt ? 'text-green' : 'text-red')) + '"><strong>' + ((isReceipt ? e.debit : e.credit) > 0 ? (isReceipt ? e.debit : e.credit).toFixed(2) : '-') + '</strong></td>' +
          '</tr>';
      }).join('');

      let innerArea = '';
      if (!selectedAcc) {
        innerArea = '<div style="padding:80px 20px;text-align:center;opacity:0.5;font-style:italic;">No Cash Accounts Found.</div>';
      } else if (activeTab === 'daily-register') {
        const rList = [];
        if (dayOp >= 0) rList.push({ date: selectedDate, voucher_no: '-', particulars: 'Opening Balance (Balance b/d)', debit: dayOp, credit: 0 });
        rList.push(...dayRecEntries);
        if (dayCl < 0) rList.push({ date: selectedDate, voucher_no: '-', particulars: 'Closing Balance (Balance c/d) (Overdraft)', debit: Math.abs(dayCl), credit: 0 });

        const pList = [];
        if (dayOp < 0) pList.push({ date: selectedDate, voucher_no: '-', particulars: 'Opening Balance (Balance b/d) (Overdraft)', debit: 0, credit: Math.abs(dayOp) });
        pList.push(...dayPayEntries);
        if (dayCl >= 0) pList.push({ date: selectedDate, voucher_no: '-', particulars: 'Closing Balance (Balance c/d)', debit: 0, credit: dayCl });

        const maxR = Math.max(rList.length, pList.length);
        while (rList.length < maxR) rList.push({ isPlaceholder: true });
        while (pList.length < maxR) pList.push({ isPlaceholder: true });

        this._lastCashBookExport.dayPadR = rList;
        this._lastCashBookExport.dayPadP = pList;

        innerArea = '' +
          '<div class="register-header-box">' +
          '  <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;opacity:0.55;">' + esc(DB.getSchool().name || 'SmartSchool Accounts Manager') + '</div>' +
          '  <div style="font-size:22px;font-weight:700;text-transform:uppercase;margin-top:4px;">Cash Book - ' + esc(selectedAcc.name) + '</div>' +
          '  <div class="font-mono" style="margin-top:6px;font-weight:700;font-size:13px;">DATE: ' + esc(formatDateLongGB(selectedDate)) + '</div>' +
          (dayCl < -0.01 ? '<div class="alert-box alert-error" style="max-width:560px;margin:12px auto 0 auto;border-width:2px;"><strong>⚠️ चेतावनी: इस दिन का क्लोजिंग बैलेंस माइनस (-₹' + Math.abs(dayCl).toFixed(2) + ') है!</strong></div>' : '') +
          '</div>' +
          '<div class="register-scroll"><div class="register-min-width">' +
          '  <div class="dual-columns">' +
          '    <div class="dual-column-left"><div class="side-banner">Receipts (Debit Side)</div><table class="ledger-table"><thead><tr><th style="width:90px;">Date</th><th style="width:86px;">Vch No.</th><th>Particulars</th><th class="text-right" style="width:105px;">Amount (₹)</th></tr></thead><tbody>' + renderDualCashRows(rList, true, false) + '</tbody></table></div>' +
          '    <div class="dual-column-right"><div class="side-banner">Payments (Credit Side)</div><table class="ledger-table"><thead><tr><th style="width:90px;">Date</th><th style="width:86px;">Vch No.</th><th>Particulars</th><th class="text-right" style="width:105px;">Amount (₹)</th></tr></thead><tbody>' + renderDualCashRows(pList, false, false) + '</tbody></table></div>' +
          '  </div>' +
          '  <div class="totals-bar">' +
          '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Receipts (Dr):</span><span class="amount-double text-green">₹' + dayRecSum.toFixed(2) + '</span></div>' +
          '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Payments (Cr):</span><span class="amount-double text-red">₹' + dayPaySum.toFixed(2) + '</span></div>' +
          '  </div>' +
          this.registerPrintFooterHtml() +
          '</div></div>';
      } else if (activeTab === 'monthly-view') {
        const uMonthDates = Array.from(new Set(entries.filter(e => String(e.date).startsWith(selectedMonth)).map(e => e.date))).sort();
        const mRecs = [];
        const mPays = [];
        let mRecSum = 0;
        let mPaySum = 0;

        if (uMonthDates.length === 0) {
          const mStart = selectedMonth + '-01';
          const mPrevDr = entries.filter(e => e.date < mStart).reduce((s, e) => s + (e.debit || 0), 0);
          const mPrevCr = entries.filter(e => e.date < mStart).reduce((s, e) => s + (e.credit || 0), 0);
          const mOp = baseBal + mPrevDr - mPrevCr;
          if (mOp >= 0) {
            mRecs.push({ date: mStart, voucher_no: '-', particulars: 'Opening Balance (Balance b/d)', debit: mOp, credit: 0 });
            mPays.push({ date: mStart, voucher_no: '-', particulars: 'Closing Balance (Balance c/d)', debit: 0, credit: mOp });
          } else {
            mRecs.push({ date: mStart, voucher_no: '-', particulars: 'Closing Balance (Balance c/d) (Overdraft)', debit: Math.abs(mOp), credit: 0 });
            mPays.push({ date: mStart, voucher_no: '-', particulars: 'Opening Balance (Balance b/d) (Overdraft)', debit: 0, credit: Math.abs(mOp) });
          }
        } else {
          uMonthDates.forEach(d => {
            const pDr = entries.filter(e => e.date < d).reduce((s, e) => s + (e.debit || 0), 0);
            const pCr = entries.filter(e => e.date < d).reduce((s, e) => s + (e.credit || 0), 0);
            const dOp = baseBal + pDr - pCr;
            const dRecs = entries.filter(e => e.date === d && e.debit > 0).map(e => ({ ...e, particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type) }));
            const dPays = entries.filter(e => e.date === d && e.credit > 0).map(e => ({ ...e, particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type) }));
            const tR = dRecs.reduce((s, e) => s + e.debit, 0);
            const tP = dPays.reduce((s, e) => s + e.credit, 0);
            const dCl = dOp + tR - tP;
            mRecSum += tR;
            mPaySum += tP;

            const subR = [];
            if (dOp >= 0) subR.push({ date: d, voucher_no: '-', particulars: 'Opening Balance (Balance b/d)', debit: dOp, credit: 0 });
            subR.push(...dRecs);
            if (dCl < 0) subR.push({ date: d, voucher_no: '-', particulars: 'Closing Balance (Balance c/d) (Overdraft)', debit: Math.abs(dCl), credit: 0 });

            const subP = [];
            if (dOp < 0) subP.push({ date: d, voucher_no: '-', particulars: 'Opening Balance (Balance b/d) (Overdraft)', debit: 0, credit: Math.abs(dOp) });
            subP.push(...dPays);
            if (dCl >= 0) subP.push({ date: d, voucher_no: '-', particulars: 'Closing Balance (Balance c/d)', debit: 0, credit: dCl });

            const mMax = Math.max(subR.length, subP.length);
            while (subR.length < mMax) subR.push({ isPlaceholder: true, date: d });
            while (subP.length < mMax) subP.push({ isPlaceholder: true, date: d });
            mRecs.push(...subR);
            mPays.push(...subP);
          });
        }

        this._lastCashBookExport.monthPadR = mRecs;
        this._lastCashBookExport.monthPadP = mPays;
        this._lastCashBookExport.monthRecSum = mRecSum;
        this._lastCashBookExport.monthPaySum = mPaySum;

        innerArea = '' +
          '<div class="register-header-box">' +
          '  <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;opacity:0.55;">' + esc(DB.getSchool().name || 'SmartSchool Accounts Manager') + '</div>' +
          '  <div style="font-size:22px;font-weight:700;text-transform:uppercase;margin-top:4px;">Cash Book - ' + esc(selectedAcc.name) + '</div>' +
          '  <div class="font-mono" style="margin-top:6px;font-weight:700;font-size:13px;">MONTH: ' + esc(formatMonthLong(selectedMonth)) + '</div>' +
          '</div>' +
          '<div class="register-scroll"><div class="register-min-width">' +
          '  <div class="dual-columns">' +
          '    <div class="dual-column-left"><div class="side-banner">Receipts (Debit Side)</div><table class="ledger-table"><thead><tr><th style="width:90px;">Date</th><th style="width:86px;">Vch No.</th><th>Particulars</th><th class="text-right" style="width:105px;">Amount (₹)</th></tr></thead><tbody>' + renderDualCashRows(mRecs, true, true) + '</tbody></table></div>' +
          '    <div class="dual-column-right"><div class="side-banner">Payments (Credit Side)</div><table class="ledger-table"><thead><tr><th style="width:90px;">Date</th><th style="width:86px;">Vch No.</th><th>Particulars</th><th class="text-right" style="width:105px;">Amount (₹)</th></tr></thead><tbody>' + renderDualCashRows(mPays, false, true) + '</tbody></table></div>' +
          '  </div>' +
          '  <div class="totals-bar">' +
          '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Receipts (Dr):</span><span class="amount-double text-green">₹' + mRecSum.toFixed(2) + '</span></div>' +
          '    <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Payments (Cr):</span><span class="amount-double text-red">₹' + mPaySum.toFixed(2) + '</span></div>' +
          '  </div>' +
          this.registerPrintFooterHtml() +
          '</div></div>';
      } else {
        // TAB 3: DAILY SUMMARY LOG
        let sumRows = '';
        if (dailySummaryList.length === 0) {
          sumRows = '<tr><td colspan="6" class="text-center" style="padding:40px;opacity:0.5;font-style:italic;">No transactions found for this account.</td></tr>';
        } else {
          dailySummaryList.forEach(item => {
            sumRows += '' +
              '<tr>' +
              '  <td><strong>' + esc(formatDateMediumGB(item.date)) + '</strong></td>' +
              '  <td class="text-right font-mono"><span class="' + (item.openingBalance < 0 ? 'text-red' : '') + '">₹' + Math.abs(item.openingBalance).toFixed(2) + ' ' + (item.openingBalance >= 0 ? 'Dr' : 'Cr') + '</span></td>' +
              '  <td class="text-right font-mono text-green"><strong>' + (item.totalReceipts > 0 ? '+ ₹' + item.totalReceipts.toFixed(2) : '₹0.00') + '</strong></td>' +
              '  <td class="text-right font-mono text-red"><strong>' + (item.totalPayments > 0 ? '- ₹' + item.totalPayments.toFixed(2) : '₹0.00') + '</strong></td>' +
              '  <td class="text-right font-mono"><strong><span class="' + (item.closingBalance < 0 ? 'text-red' : '') + '">₹' + Math.abs(item.closingBalance).toFixed(2) + ' ' + (item.closingBalance >= 0 ? 'Dr' : 'Cr') + '</span></strong></td>' +
              '  <td class="no-print text-center"><button type="button" class="btn btn-primary" style="padding:5px 10px;" onclick="App.state.cashbookDate=\'' + esc(item.date) + '\'; App.state.cashbookTab=\'daily-register\'; App.renderCurrentPage();">' + iconHtml('eye') + '</button></td>' +
              '</tr>';
          });
        }
        innerArea = '' +
          '<div class="register-header-box">' +
          '  <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;opacity:0.55;">' + esc(DB.getSchool().name || 'SmartSchool Accounts Manager') + '</div>' +
          '  <div style="font-size:22px;font-weight:700;text-transform:uppercase;margin-top:4px;">Daily Opening & Closing Balances Log</div>' +
          '</div>' +
          '<div class="register-scroll">' +
          '  <table class="ledger-table"><thead><tr><th>Date</th><th class="text-right">Opening Balance (₹)</th><th class="text-right">Daily Receipts (₹)</th><th class="text-right">Daily Payments (₹)</th><th class="text-right">Closing Balance (₹)</th><th class="no-print text-center">View Day</th></tr></thead><tbody>' + sumRows + '</tbody></table>' +
          this.registerPrintFooterHtml() +
          '</div>';
      }

      return '' +
        '<div class="page-header">' +
        '  <div>' +
        '    <h2 class="page-title">Cash Book</h2>' +
        '    <p class="page-subtitle">Daily dual-column school register & cash journal</p>' +
        '  </div>' +
        '  <div class="tab-group">' +
        '    <button type="button" class="tab-btn ' + (activeTab === 'daily-register' ? 'active' : '') + '" onclick="App.state.cashbookTab=\'daily-register\'; App.renderCurrentPage();">' + iconHtml('arrowRightLeft') + ' Daily Register</button>' +
        '    <button type="button" class="tab-btn ' + (activeTab === 'monthly-view' ? 'active' : '') + '" onclick="App.state.cashbookTab=\'monthly-view\'; App.renderCurrentPage();">' + iconHtml('fileText') + ' Monthly View</button>' +
        '    <button type="button" class="tab-btn ' + (activeTab === 'summary-ledger' ? 'active' : '') + '" onclick="App.state.cashbookTab=\'summary-ledger\'; App.renderCurrentPage();">' + iconHtml('fileText') + ' Daily Summary Log</button>' +
        '  </div>' +
        '  <div class="toolbar-actions">' +
        '    <select class="select font-mono" onchange="App.state.cashbookAccountId=this.value; App.renderCurrentPage();">' +
        cashAccounts.map(a => '<option value="' + a.id + '" ' + (String(a.id) === String(selectedAcc ? selectedAcc.id : '') ? 'selected' : '') + '>' + esc(a.name) + '</option>').join('') +
        '    </select>' +
        (activeTab === 'daily-register'
          ? this.dateInputHtml({ value: selectedDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.cashbookDate=value; App.renderCurrentPage();' })
          : (activeTab === 'monthly-view'
            ? '<input type="month" class="input font-mono" value="' + esc(selectedMonth) + '" onchange="App.state.cashbookMonth=this.value; App.renderCurrentPage();" />'
            : '')) +
        this.exportButtonHtml("App.runCashBookExport('excel')", "App.runCashBookExport('csv')") +
        this.printButtonHtml('Cash Book - ' + (selectedAcc ? selectedAcc.name : 'Account'), 'SmartSchool Accounts Manager', 'print-area', 'cashbook') +
        '  </div>' +
        '</div>' +
        '<div id="print-area" class="print-area">' + innerArea + '</div>';
    },

    renderDailyIncomeExpenses() {
      const school = DB.getSchool();
      const activeTab = this.state.dailyIncomeTab || 'daily';
      const report = DB.getDailyIncomeExpenses(this.state.dailyIncomeDate || '');
      if (!this.state.dailyIncomeDate) this.state.dailyIncomeDate = report.date;
      this._lastDailyIncomeReport = report;

      const selectedDate = report.date;
      const selectedMonth = this.state.dailyIncomeMonth || currentMonthISO();
      const dateFmt = formatDateDDMMYYYY(selectedDate);
      const dayBilingual = getDayName(selectedDate, true);
      const dayEn = getDayName(selectedDate, false);
      const signedINR = (v) => (v < -0.005 ? '-' + formatINR(Math.abs(v)) : formatINR(v));

      const leftRows = [];
      if (report.openingCashBalance >= 0) {
        leftRows.push({
          isSystem: true,
          voucher_no: '-',
          particulars: report.lastActivityDate ? 'Opening Balance (Last Day Closing • ' + formatDateDDMMYYYY(report.lastActivityDate) + ')' : 'Opening Balance (Initial Cash b/d)',
          amount: report.openingCashBalance
        });
      }
      report.incomeItems.forEach(it => leftRows.push({ voucher_no: it.voucher_no, particulars: it.head_name, narration: it.narration, mode: it.mode, amount: it.amount }));
      if (report.closingCashInHand < -0.005) {
        leftRows.push({ isSystem: true, voucher_no: '-', particulars: 'Closing Cash Shortage (Overdraft c/d)', amount: Math.abs(report.closingCashInHand) });
      }

      const rightRows = [];
      if (report.openingCashBalance < -0.005) {
        rightRows.push({ isSystem: true, voucher_no: '-', particulars: 'Opening Cash Shortage (Overdraft b/d)', amount: Math.abs(report.openingCashBalance) });
      }
      report.expenseItems.forEach(it => rightRows.push({ voucher_no: it.voucher_no, particulars: it.head_name, narration: it.narration, mode: it.mode, amount: it.amount }));
      if (report.closingCashInHand >= -0.005) {
        rightRows.push({ isSystem: true, voucher_no: '-', particulars: 'Daily Cash in Hand (Closing Balance c/d)', amount: report.closingCashInHand });
      }

      const maxRows = Math.max(leftRows.length, rightRows.length, 1);
      while (leftRows.length < maxRows) leftRows.push({ isPlaceholder: true });
      while (rightRows.length < maxRows) rightRows.push({ isPlaceholder: true });

      const sigBlockHtml =
        '<div class="print-signatures-block" style="display:flex;flex-wrap:nowrap;justify-content:space-between;align-items:flex-end;gap:16px;padding:18px 24px 12px 24px;border-top:1px dashed rgba(20,20,20,0.35);background:#fff;">' +
        '  <div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;"><div style="border-top:1px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;">Prepared By</div><div style="font-size:9px;color:#6B7280;margin-top:2px;font-style:italic;">Name &amp; Sign</div></div>' +
        '  <div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;"><div style="border-top:1px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;">Accountant Signature</div>' + (school.accountant_name ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(school.accountant_name) + '</div>' : '') + '</div>' +
        '  <div style="flex:1 1 0;min-width:110px;max-width:210px;text-align:center;"><div style="border-top:1px solid #141414;padding-top:4px;font-weight:700;font-size:10px;text-transform:uppercase;">Principal Signature</div>' + (school.principal_name ? '<div style="font-size:10px;color:#374151;margin-top:2px;font-weight:600;">' + esc(school.principal_name) + '</div>' : '') + '</div>' +
        '</div>' +
        '<div class="print-footer-credit" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;border-top:2px solid #141414;background:#FAF9F5;padding:6px 14px;font-size:10.5px;">' +
        '  <span class="font-mono" style="font-size:9.5px;text-transform:uppercase;color:#374151;">Verified Official Register • ' + esc(school.name || 'SmartSchool Accounts Manager') + ' • Date: ' + esc(dateFmt) + ' (' + esc(dayEn) + ')</span>' +
        '</div>';

      let innerHtml = '';
      if (activeTab === 'daily') {
        const makeRowHtml = (r, side) => {
          if (r.isPlaceholder) return '<tr><td>&nbsp;</td><td>&nbsp;</td></tr>';
          return '<tr>' +
            '<td><span style="' + (r.isSystem ? 'font-weight:700;font-style:italic;color:' + (side === 'in' || report.closingCashInHand < 0 ? '#1D4ED8' : '#065F46') + ';' : 'font-weight:600;') + '">' + esc(r.particulars) + '</span>' +
            (r.mode === 'CONTRA' ? ' <span class="badge-bank">' + (side === 'in' ? 'Bank Withdrawal' : 'Bank Deposit') + '</span>' : '') +
            (r.narration ? '<div style="font-size:11px;color:#6B7280;margin-top:2px;">' + esc(r.narration) + '</div>' : '') + '</td>' +
            '<td class="text-right font-mono ' + (r.isSystem ? 'text-blue' : (side === 'in' ? 'text-green' : 'text-red')) + '" style="font-weight:700;">' + r.amount.toFixed(2) + '</td>' +
            '</tr>';
        };

        innerHtml =
          '<div class="daily-header-compact">' +
          '  <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;opacity:0.75;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
          '  <h3 style="font-size:18px;font-weight:700;margin:2px 0;text-transform:uppercase;">Daily Income &amp; Expenses Statement</h3>' +
          '  <div class="font-mono" style="font-size:11.5px;font-weight:700;margin-top:3px;">DATE: ' + esc(dateFmt) + ' &nbsp;|&nbsp; DAY: ' + esc(dayBilingual) + '</div>' +
          '</div>' +
          '<div class="daily-kpi-strip">' +
          '  <div><div class="kpi-lbl">Opening Balance (Last Day Closing)</div><div class="kpi-val font-mono text-blue">' + esc(signedINR(report.openingCashBalance)) + '</div><div class="kpi-sub">' + (report.lastActivityDate ? 'Prev: ' + esc(formatDateDDMMYYYY(report.lastActivityDate)) : 'Initial Opening') + '</div></div>' +
          '  <div><div class="kpi-lbl" style="color:#065F46;">(+) Today\'s Income</div><div class="kpi-val font-mono text-green">' + esc(formatINR(report.totalCashIncome)) + '</div><div class="kpi-sub">' + report.incomeItems.length + ' cash receipts</div></div>' +
          '  <div><div class="kpi-lbl" style="color:#991B1B;">(-) Today\'s Expenses</div><div class="kpi-val font-mono text-red">' + esc(formatINR(report.totalCashExpense)) + '</div><div class="kpi-sub">' + report.expenseItems.length + ' cash payments</div></div>' +
          '  <div style="background:' + (report.closingCashInHand >= 0 ? '#ECFDF5' : '#FEF2F2') + ';"><div class="kpi-lbl">(=) Daily Cash in Hand</div><div class="kpi-val font-mono" style="color:' + (report.closingCashInHand >= 0 ? '#065F46' : '#B91C1C') + ';">' + esc(signedINR(report.closingCashInHand)) + '</div><div class="kpi-sub">Closing Balance (c/d)</div></div>' +
          '</div>' +
          '<div class="register-scroll"><div class="register-min-width">' +
          '  <div class="dual-columns">' +
          '    <div class="dual-column-left"><div class="side-banner">Daily Income / Receipts (आवक)</div><table class="ledger-table"><thead><tr><th>Income Head / Particulars</th><th style="width:100px;text-align:right;">Amount (₹)</th></tr></thead><tbody>' + leftRows.map(r => makeRowHtml(r, 'in')).join('') + '</tbody></table></div>' +
          '    <div><div class="side-banner">Daily Expenses / Payments (खर्च)</div><table class="ledger-table"><thead><tr><th>Expense Head / Particulars</th><th style="width:100px;text-align:right;">Amount (₹)</th></tr></thead><tbody>' + rightRows.map(r => makeRowHtml(r, 'out')).join('') + '</tbody></table></div>' +
          '  </div>' +
          '  <div class="totals-bar">' +
          '    <div style="display:flex;justify-content:space-between;align-items:center;"><span class="font-serif" style="font-style:italic;">Today\'s Total Income:</span><span class="font-mono text-green">' + esc(formatINR(report.totalCashIncome)) + '</span></div>' +
          '    <div style="display:flex;justify-content:space-between;align-items:center;"><span class="font-serif" style="font-style:italic;">Today\'s Total Expenses:</span><span class="font-mono text-red">' + esc(formatINR(report.totalCashExpense)) + '</span></div>' +
          '  </div>' +
          '</div></div>' +
          ((report.bankExpenseItems && report.bankExpenseItems.length > 0)
            ? '<div style="padding:8px 14px;border-top:1px solid rgba(20,20,20,0.25);background:#FAF9F5;font-size:11.5px;">' +
              '<div style="border:1px solid rgba(20,20,20,0.25);background:#fff;padding:7px 10px;">' +
              '  <div style="display:flex;justify-content:space-between;font-weight:700;text-transform:uppercase;font-size:10px;color:#991B1B;border-bottom:1px solid #E5E7EB;padding-bottom:3px;margin-bottom:4px;">' +
              '    <span>Expenses from Bank (' + esc(dateFmt) + ')</span>' +
              '    <span class="font-mono" style="font-size:11.5px;">' + esc(formatINR(report.totalBankExpense)) + '</span>' +
              '  </div>' +
              report.bankExpenseItems.map(b =>
                '<div style="display:flex;justify-content:space-between;gap:12px;padding:2px 0;border-bottom:1px solid #F3F4F6;">' +
                '  <span><strong style="font-weight:600;color:#141414;">' + esc(b.head_name) + '</strong>' + (b.narration ? ' <span style="font-size:10.5px;color:#6B7280;">(' + esc(b.narration) + ')</span>' : '') + '</span>' +
                '  <span class="font-mono text-red" style="font-weight:700;white-space:nowrap;">' + esc(formatINR(b.amount)) + '</span>' +
                '</div>'
              ).join('') +
              '</div></div>'
            : '') +
          sigBlockHtml;
      } else {
        const mSummary = DB.getDailyIncomeExpensesMonthly(selectedMonth);
        innerHtml =
          '<div class="daily-header-compact">' +
          '  <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;opacity:0.75;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
          '  <h3 style="font-size:18px;font-weight:700;margin:2px 0;text-transform:uppercase;">Monthly Daily Income, Expenses &amp; Cash in Hand</h3>' +
          '  <div class="font-mono" style="font-size:11.5px;font-weight:700;margin-top:3px;">MONTH: ' + esc(formatMonthLong(selectedMonth)) + ' | Opening: ' + esc(signedINR(mSummary.monthOpeningBalance)) + ' | Closing Cash in Hand: ' + esc(signedINR(mSummary.monthClosingBalance)) + '</div>' +
          '</div>' +
          '<div class="table-wrap"><table class="ledger-table"><thead><tr><th>Date</th><th>Day</th><th class="text-right">Opening Balance (₹)</th><th class="text-right">Daily Income (₹)</th><th class="text-right">Daily Expenses (₹)</th><th class="text-right">Cash in Hand (₹)</th><th class="no-print text-center">Open</th></tr></thead><tbody>' +
          (mSummary.days.length === 0
            ? '<tr><td colspan="7" class="text-center" style="padding:36px;opacity:0.55;font-style:italic;">No transactions in this month.</td></tr>'
            : mSummary.days.map(d =>
              '<tr>' +
              '  <td style="font-weight:700;">' + esc(formatDateDDMMYYYY(d.date)) + '</td>' +
              '  <td>' + esc(getDayName(d.date)) + '</td>' +
              '  <td class="text-right font-mono text-blue">' + esc(signedINR(d.openingBalance)) + '</td>' +
              '  <td class="text-right font-mono text-green" style="font-weight:700;">' + esc(formatINR(d.cashIncome)) + '</td>' +
              '  <td class="text-right font-mono text-red" style="font-weight:700;">' + esc(formatINR(d.cashExpense)) + '</td>' +
              '  <td class="text-right font-mono" style="font-weight:700;">' + esc(signedINR(d.closingCashInHand)) + '</td>' +
              '  <td class="no-print text-center"><button type="button" class="btn btn-primary" style="padding:5px 10px;" onclick="App.state.dailyIncomeDate=\'' + esc(d.date) + '\'; App.state.dailyIncomeTab=\'daily\'; App.renderCurrentPage();">' + iconHtml('eye') + '</button></td>' +
              '</tr>'
            ).join('')) +
          '</tbody></table></div>' + sigBlockHtml;
      }

      const printCfgJson = jsStr(JSON.stringify({
        includePreparedBy: true,
        includeAccountant: true,
        includePrincipal: true,
        includeManager: false
      }));

      return '' +
        '<div class="page-head no-print">' +
        '  <div><h2 class="page-title">Daily Income &amp; Expenses</h2><p class="page-subtitle">Opening balance from last day closing, daily income/expenses &amp; Cash in Hand</p></div>' +
        '  <div class="tab-bar">' +
        '    <button type="button" class="tab-btn ' + (activeTab === 'daily' ? 'active' : '') + '" onclick="App.state.dailyIncomeTab=\'daily\'; App.renderCurrentPage();">' + iconHtml('wallet') + ' Daily Sheet</button>' +
        '    <button type="button" class="tab-btn ' + (activeTab === 'monthly' ? 'active' : '') + '" onclick="App.state.dailyIncomeTab=\'monthly\'; App.renderCurrentPage();">' + iconHtml('fileText') + ' Month Day-by-Day</button>' +
        '  </div>' +
        '  <div class="controls-bar">' +
        (activeTab === 'daily'
          ? '<button type="button" class="btn" onclick="App.state.dailyIncomeDate=\'' + esc(shiftISODate(selectedDate, -1)) + '\'; App.renderCurrentPage();">← Prev</button>' +
            this.dateInputHtml({ value: selectedDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.dailyIncomeDate=value; App.renderCurrentPage();' }) +
            '<button type="button" class="btn" onclick="App.state.dailyIncomeDate=\'' + esc(shiftISODate(selectedDate, 1)) + '\'; App.renderCurrentPage();">Next →</button>' +
            '<button type="button" class="btn" onclick="App.state.dailyIncomeDate=\'' + esc(todayISO()) + '\'; App.renderCurrentPage();">Today</button>' +
            this.exportButtonHtml("App.runDailyIncomeExport('excel')", "App.runDailyIncomeExport('csv')")
          : '<input type="month" class="input font-mono" value="' + esc(selectedMonth) + '" onchange="App.state.dailyIncomeMonth=this.value; App.renderCurrentPage();" />') +
        '    <button type="button" class="btn btn-primary no-print" onclick="PrintUtils.openPrintModal({ title: \'Daily Income & Expenses (' + jsStr(dateFmt + ' - ' + dayEn) + ')\', subtitle: \'Date: ' + jsStr(dateFmt + ' (' + dayEn + ')') + '\', elementId: \'print-area\', fileName: \'daily-income-expenses-' + jsStr(selectedDate) + '\', reportDate: \'' + jsStr(selectedDate) + '\', defaultSignatures: JSON.parse(\'' + printCfgJson + '\') })">' + iconHtml('printer') + ' <span>Print / Preview</span></button>' +
        '  </div>' +
        '</div>' +
        '<div id="print-area" class="print-area">' + innerHtml + '</div>';
    },

    runDailyIncomeExport(format) {
      if (!this._lastDailyIncomeReport) return;
      ExportUtils.exportDailyIncomeExpenses(this._lastDailyIncomeReport, format);
    },

    runCashBookExport(format) {
      const d = this._lastCashBookExport;
      if (!d) return;
      const fmtPart = (e) => {
        const base = e.narration ? e.particulars + '\n' + e.narration : e.particulars;
        return e.is_bank_cheque ? '[Paid from Bank] ' + base : base;
      };
      const mapSide = (list, isRec) => (list || []).map(e => e.isPlaceholder
        ? { isPlaceholder: true }
        : { date: e.date, voucher_no: e.voucher_no, particulars: fmtPart(e), amount: isRec ? e.debit : e.credit }
      );

      if (d.activeTab === 'monthly-view') {
        ExportUtils.exportCashBook(
          d.selectedMonth,
          mapSide(d.monthPadR, true),
          mapSide(d.monthPadP, false),
          { openingBalance: d.dayOp, totalReceipts: d.monthRecSum || 0, totalPayments: d.monthPaySum || 0, closingBalance: d.dayCl },
          format,
          d.accountName,
          'MONTH: ' + formatMonthLong(d.selectedMonth)
        );
      } else if (d.activeTab === 'summary-ledger') {
        ExportUtils.exportCashBookSummaryLog(d.accountName, d.dailySummaryList, format, d.selectedMonth);
      } else {
        ExportUtils.exportCashBook(
          d.selectedDate || 'Register',
          mapSide(d.dayPadR || d.dayRecEntries, true),
          mapSide(d.dayPadP || d.dayPayEntries, false),
          { openingBalance: d.dayOp, totalReceipts: d.dayRecSum, totalPayments: d.dayPaySum, closingBalance: d.dayCl },
          format,
          d.accountName,
          'DATE: ' + formatDateLongGB(d.selectedDate)
        );
      }
    },

    /* ----------------------------------------------------------------------
       5. BANK BOOK & 6. GENERAL LEDGER
       ---------------------------------------------------------------------- */
    renderBankBook() {
      const bankAccounts = DB.getCashBankAccounts().filter(a => a.is_bank === 1);
      if (!this.state.bankbookAccountId && bankAccounts.length > 0) {
        this.state.bankbookAccountId = String(bankAccounts[0].id);
      }
      return this.renderLedgerView({
        pageTitle: 'Bank Book',
        accounts: bankAccounts,
        selectedId: this.state.bankbookAccountId,
        onSelectExpr: 'App.state.bankbookAccountId=this.value; App.renderCurrentPage();',
        emptyMsg: 'No Bank Accounts Found.'
      });
    },

    renderLedger() {
      const accounts = DB.getAccounts().filter(a => DB.isAccountActiveForActiveFY(a));
      return this.renderLedgerView({
        pageTitle: 'General Ledger',
        accounts,
        selectedId: this.state.ledgerAccountId,
        onSelectExpr: 'App.state.ledgerAccountId=this.value; App.renderCurrentPage();',
        emptyMsg: 'Please select an active ledger to view its ledger.',
        showEmptyOption: true
      });
    },

    renderLedgerView(cfg) {
      const selectedAcc = cfg.accounts.find(a => String(a.id) === String(cfg.selectedId)) || null;
      const entries = selectedAcc ? DB.getLedger(selectedAcc.id) : [];
      const opBal = selectedAcc ? Number(selectedAcc.opening_balance || 0) : 0;
      const opType = selectedAcc ? (selectedAcc.opening_balance_type || 'Dr') : 'Dr';
      let running = opType === 'Dr' ? opBal : -opBal;
      const entriesWithBal = entries.map(e => {
        running += (e.debit || 0) - (e.credit || 0);
        return { ...e, balance: running };
      });
      this._lastLedgerExport = { selectedAcc, pageTitle: cfg.pageTitle, opBal: opType === 'Dr' ? opBal : -opBal, closingBal: running, entriesWithBal };

      const totalDr = entries.reduce((s, e) => s + (e.debit || 0), 0);
      const totalCr = entries.reduce((s, e) => s + (e.credit || 0), 0);

      let tableRows = '' +
        '<tr style="background:#F9F9F8;">' +
        '  <td class="text-center" style="opacity:0.4;">-</td>' +
        '  <td style="font-weight:700;font-style:italic;text-transform:uppercase;font-size:11px;">Opening Balance</td>' +
        '  <td class="text-center" style="opacity:0.4;">-</td>' +
        '  <td class="text-right" style="opacity:0.35;">-</td>' +
        '  <td class="text-right" style="opacity:0.35;">-</td>' +
        '  <td class="text-right font-mono"><strong>' + opBal.toFixed(2) + ' ' + opType + '</strong></td>' +
        '</tr>';

      if (entriesWithBal.length === 0) {
        tableRows += '<tr><td colspan="6" class="text-center" style="padding:36px;opacity:0.5;font-style:italic;">No transactions found for this account.</td></tr>';
      } else {
        entriesWithBal.forEach(e => {
          let modeBadge = '';
          if (selectedAcc && !selectedAcc.is_cash && !selectedAcc.is_bank && e.type === 'PAYMENT') {
            if (e.opposing_is_bank === 1) {
              modeBadge = '<span style="display:inline-block;margin-left:6px;padding:1px 6px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;background:#EFF6FF;color:#1D4ED8;border:1px solid #93C5FD;border-radius:3px;">Paid from Bank' + (e.opposing_account_name ? ' (' + esc(e.opposing_account_name) + ')' : '') + '</span>';
            } else if (e.opposing_is_cash === 1) {
              modeBadge = '<span style="display:inline-block;margin-left:6px;padding:1px 6px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;background:#ECFDF5;color:#047857;border:1px solid #6EE7B7;border-radius:3px;">Paid in Cash</span>';
            }
          }
          tableRows += '' +
            '<tr>' +
            '  <td class="font-mono" style="white-space:nowrap;">' + esc(formatDateIN(e.date)) + '</td>' +
            '  <td><strong>' + esc(e.type) + '</strong>' + modeBadge +
            (e.particulars ? '<div style="font-size:11px;color:#141414;opacity:0.8;font-weight:500;margin-top:3px;">' + esc(e.particulars) + '</div>' : '') +
            ((e.narration || e.voucher_narration) ? '<div style="font-size:11px;color:#374151;font-style:italic;margin-top:2px;"><strong style="font-style:normal;text-transform:uppercase;font-size:9px;letter-spacing:0.05em;color:#6B7280;">Narration: </strong>' + esc(e.narration || e.voucher_narration) + '</div>' : '') +
            '</td>' +
            '  <td class="text-center font-mono">' + esc(e.voucher_no) + '</td>' +
            '  <td class="text-right font-mono">' + (e.debit > 0 ? e.debit.toFixed(2) : '-') + '</td>' +
            '  <td class="text-right font-mono">' + (e.credit > 0 ? e.credit.toFixed(2) : '-') + '</td>' +
            '  <td class="text-right font-mono"><strong>' + Math.abs(e.balance).toFixed(2) + ' ' + (e.balance >= 0 ? 'Dr' : 'Cr') + '</strong></td>' +
            '</tr>';
        });
        tableRows += '' +
          '<tr style="border-top:2px solid #141414;background:#F2F1ED;font-weight:700;">' +
          '  <td colspan="3" class="text-right font-serif" style="font-style:italic;text-transform:uppercase;">Total:</td>' +
          '  <td class="text-right font-mono">' + totalDr.toFixed(2) + '</td>' +
          '  <td class="text-right font-mono">' + totalCr.toFixed(2) + '</td>' +
          '  <td class="text-right font-mono amount-double">' + Math.abs(running).toFixed(2) + ' ' + (running >= 0 ? 'Dr' : 'Cr') + '</td>' +
          '</tr>';
      }

      const activeLedgersListHtml = cfg.pageTitle === 'General Ledger' ? (() => {
        const activeFy = DB.getActiveFinancialYear();
        const fyTitle = activeFy && activeFy.name ? ' (' + activeFy.name + ')' : ' (FY)';
        let items = '';
        cfg.accounts.forEach(a => {
          const isSel = String(a.id) === String(cfg.selectedId);
          items += '' +
            '<button type="button" onclick="App.state.ledgerAccountId=\'' + a.id + '\'; App.renderCurrentPage();" style="width:100%;text-align:left;padding:8px 10px;margin-bottom:4px;border:1px solid ' + (isSel ? '#141414' : 'rgba(20,20,20,0.2)') + ';background:' + (isSel ? '#141414' : '#FCFBF7') + ';color:' + (isSel ? '#fff' : '#141414') + ';cursor:pointer;font-size:11px;">' +
            '  <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-family:monospace;font-size:9px;opacity:0.8;">' + esc(a.code) + '</span><span style="font-size:8px;text-transform:uppercase;padding:1px 4px;background:' + (isSel ? 'rgba(255,255,255,0.2)' : '#EAE9E4') + ';">' + esc(a.group_name || '') + '</span></div>' +
            '  <div style="font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(a.name) + '</div>' +
            '</button>';
        });
        return '' +
          '<div style="width:260px;background:#fff;border:1px solid #141414;padding:12px;margin-right:14px;max-height:500px;overflow-y:auto;box-shadow:4px 4px 0px rgba(20,20,20,0.1);">' +
          '  <div style="font-weight:700;font-size:11px;text-transform:uppercase;border-bottom:1px solid rgba(20,20,20,0.2);padding-bottom:6px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">' +
          '    <span>Active Ledgers' + esc(fyTitle) + '</span><span style="background:#141414;color:#fff;font-family:monospace;padding:1px 5px;font-size:9px;">' + cfg.accounts.length + '</span>' +
          '  </div>' +
          (cfg.accounts.length === 0 ? '<div style="font-size:11px;opacity:0.5;font-style:italic;padding:12px;text-align:center;">No active ledgers with entries in this FY.</div>' : items) +
          '</div>';
      })() : '';

      return '' +
        '<div class="page-header">' +
        '  <div><h2 class="page-title">' + esc(cfg.pageTitle) + '</h2></div>' +
        '  <div class="toolbar-actions">' +
        '    <select class="select font-mono" style="min-width:220px;" onchange="' + cfg.onSelectExpr + '">' +
        (cfg.showEmptyOption ? '<option value="">-- Select Account --</option>' : '') +
        cfg.accounts.map(a => '<option value="' + a.id + '" ' + (String(a.id) === String(cfg.selectedId) ? 'selected' : '') + '>' + esc(a.code + ' - ' + a.name) + '</option>').join('') +
        '    </select>' +
        (selectedAcc ? this.exportButtonHtml("App.runLedgerExport('excel')", "App.runLedgerExport('csv')") : '') +
        (cfg.pageTitle === 'General Ledger' && cfg.accounts.length > 0
          ? '<button type="button" class="btn btn-primary" style="background:#141414;color:#fff;" onclick="App.runAllLedgersExport()" title="Export all active ledgers together into one Excel file (separate sheet per ledger)">' + iconHtml('fileSpreadsheet') + ' All Ledgers (Excel)</button>'
          : '') +
        this.printButtonHtml(cfg.pageTitle + ' - ' + (selectedAcc ? selectedAcc.name : 'Account'), selectedAcc ? 'Account Code: ' + selectedAcc.code : 'SmartSchool Accounts Manager', 'print-area', 'ledger') +
        '  </div>' +
        '</div>' +
        '<div style="display:flex;align-items:flex-start;width:100%;">' +
        activeLedgersListHtml +
        '<div id="print-area" class="print-area" style="flex:1;">' +
        (!selectedAcc
          ? '<div style="padding:100px 20px;text-align:center;opacity:0.5;font-style:italic;">' + esc(cfg.emptyMsg) + '</div>'
          : '<div class="register-header-box">' +
            '  <div style="font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">' + esc(DB.getSchool().name || 'SmartSchool Accounts Manager') + '</div>' +
            '  <div style="font-size:22px;font-weight:700;text-transform:uppercase;margin-top:6px;">' + esc(selectedAcc.name) + '</div>' +
            '  <div style="font-size:11px;opacity:0.6;text-transform:uppercase;letter-spacing:0.1em;margin-top:4px;">Account Code: ' + esc(selectedAcc.code) + '</div>' +
            '</div>' +
            '<div class="register-scroll">' +
            '  <table class="ledger-table"><thead><tr><th style="width:110px;">Date</th><th>Particulars</th><th style="width:95px;">Vch No.</th><th class="text-right" style="width:120px;">Debit (₹)</th><th class="text-right" style="width:120px;">Credit (₹)</th><th class="text-right" style="width:130px;">Balance (₹)</th></tr></thead><tbody>' + tableRows + '</tbody></table>' +
            '</div>' +
            this.registerPrintFooterHtml()) +
        '</div></div>';
    },

    runLedgerExport(format) {
      const d = this._lastLedgerExport;
      if (!d || !d.selectedAcc) return;
      const list = d.entriesWithBal;
      const variant = d.pageTitle === 'Bank Book' ? 'bankbook' : 'ledger';
      ExportUtils.exportLedger(
        d.selectedAcc.name,
        d.selectedAcc.code,
        d.selectedAcc.group_name || 'Account',
        list.length > 0 ? list[0].date : 'Start',
        list.length > 0 ? list[list.length - 1].date : 'Current',
        d.opBal,
        d.closingBal,
        list,
        format,
        variant,
        { is_cash: d.selectedAcc.is_cash, is_bank: d.selectedAcc.is_bank }
      );
    },

    runAllLedgersExport() {
      const accounts = DB.getAccounts().filter(a => DB.isAccountActiveForActiveFY(a));
      if (!accounts || accounts.length === 0) return;
      const payload = accounts.map(acc => ({
        account: acc,
        entries: DB.getLedger(acc.id)
      }));
      ExportUtils.exportAllLedgers(payload);
    },

    /* ----------------------------------------------------------------------
       7. TRIAL BALANCE
       ---------------------------------------------------------------------- */
    renderTrialBalance() {
      const balances = DB.getTrialBalance();
      const totalDebit = balances.reduce((s, b) => b.net_balance > 0 ? s + b.net_balance : s, 0);
      const totalCredit = balances.reduce((s, b) => b.net_balance < 0 ? s + Math.abs(b.net_balance) : s, 0);
      const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;
      const diffAmount = Math.abs(totalDebit - totalCredit);
      const adjDr = Math.max(totalDebit, totalCredit);
      const adjCr = Math.max(totalDebit, totalCredit);

      this._lastTrialBalanceExport = { balances, totalDebit, totalCredit };

      const grouped = {};
      balances.forEach(b => {
        if (!grouped[b.group_name]) grouped[b.group_name] = [];
        grouped[b.group_name].push(b);
      });

      let rowsHtml = '';
      if (Object.keys(grouped).length === 0) {
        rowsHtml = '<tr><td colspan="4" class="text-center" style="padding:36px;opacity:0.5;font-style:italic;">No balances to report.</td></tr>';
      } else {
        Object.keys(grouped).forEach(gName => {
          rowsHtml += '<tr style="background:rgba(234,233,228,0.6);"><td colspan="4" style="font-weight:700;text-transform:uppercase;font-size:10px;letter-spacing:0.1em;">' + esc(gName) + '</td></tr>';
          grouped[gName].forEach(b => {
            rowsHtml += '' +
              '<tr>' +
              '  <td class="font-mono" style="opacity:0.65;">' + esc(b.code) + '</td>' +
              '  <td><strong>' + esc(b.name) + '</strong></td>' +
              '  <td class="text-right font-mono">' + (b.net_balance > 0 ? b.net_balance.toFixed(2) : '-') + '</td>' +
              '  <td class="text-right font-mono">' + (b.net_balance < 0 ? Math.abs(b.net_balance).toFixed(2) : '-') + '</td>' +
              '</tr>';
          });
        });
      }

      if (!isBalanced) {
        rowsHtml += '' +
          '<tr style="background:#FFFBEB;font-style:italic;border-top:1px solid #141414;">' +
          '  <td class="font-mono" style="opacity:0.6;">-</td>' +
          '  <td class="text-amber"><strong>Difference in Opening Balances (प्रारंभिक शेष में अंतर)</strong></td>' +
          '  <td class="text-right font-mono text-amber">' + (totalDebit < totalCredit ? diffAmount.toFixed(2) : '-') + '</td>' +
          '  <td class="text-right font-mono text-amber">' + (totalDebit > totalCredit ? diffAmount.toFixed(2) : '-') + '</td>' +
          '</tr>';
      }

      rowsHtml += '' +
        '<tr style="border-top:2px solid #141414;background:#F2F1ED;font-weight:700;">' +
        '  <td colspan="2" class="text-right font-serif" style="font-style:italic;text-transform:uppercase;">Grand Total</td>' +
        '  <td class="text-right font-mono">' + adjDr.toFixed(2) + '</td>' +
        '  <td class="text-right font-mono amount-double">' + adjCr.toFixed(2) + '</td>' +
        '</tr>';

      return '' +
        '<div class="page-header">' +
        '  <div><h2 class="page-title">Trial Balance</h2><p class="page-subtitle">As of: ' + esc(formatDateDDMMYYYY(new Date())) + '</p></div>' +
        '  <div class="toolbar-actions">' +
        this.exportButtonHtml("App.runTrialBalanceExport('excel')", "App.runTrialBalanceExport('csv')") +
        this.printButtonHtml('Trial Balance', 'As of: ' + formatDateDDMMYYYY(new Date()), 'print-area', 'trial-balance') +
        '  </div>' +
        '</div>' +
        (!isBalanced
          ? '<div class="alert-box alert-warn no-print">' +
            '  <div style="font-weight:700;text-transform:uppercase;margin-bottom:6px;">⚠️ Trial Balance Balancing Guide (ट्रायल बैलेंस मिलान गाइड)</div>' +
            '  <p style="margin:0 0 8px 0;">आपके खातों का ट्रायल बैलेंस अभी मिलान (match) नहीं हो रहा है (अंतर: <strong>₹' + diffAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 }) + '</strong>)।</p>' +
            '  <p style="margin:0;padding:8px;background:rgba(254,243,199,0.7);border-left:3px solid #D97706;">💡 <strong>समाधान:</strong> <strong>Settings</strong> में जाकर <strong>School Fund</strong> खाते का Opening Balance <strong>₹' + diffAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 }) + ' (Cr)</strong> दर्ज करें।</p>' +
            '</div>'
          : '') +
        '<div id="print-area" class="print-area">' +
        '  <div class="register-header-box">' +
        '    <div style="font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">' + esc(DB.getSchool().name || 'SmartSchool Accounts Manager') + '</div>' +
        '    <div style="font-size:22px;font-weight:700;text-transform:uppercase;margin-top:6px;">Trial Balance</div>' +
        '  </div>' +
        '  <div class="register-scroll"><table class="ledger-table"><thead><tr><th style="width:90px;">Code</th><th>Account Name</th><th class="text-right" style="width:160px;">Debit Balance (₹)</th><th class="text-right" style="width:160px;">Credit Balance (₹)</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
        '  <div style="padding:10px;text-align:center;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;border-top:1px solid #141414;background:' + (isBalanced ? '#DCFCE7;color:#166534;' : '#FEF3C7;color:#92400E;') + '">' +
        (isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE') +
        '  </div>' +
        this.registerPrintFooterHtml() +
        '</div>';
    },

    runTrialBalanceExport(format) {
      const d = this._lastTrialBalanceExport;
      if (!d) return;
      const rowsData = d.balances.map(b => ({
        code: b.code,
        name: b.name,
        group_name: b.group_name,
        debit: b.net_balance > 0 ? b.net_balance : 0,
        credit: b.net_balance < 0 ? Math.abs(b.net_balance) : 0
      }));
      ExportUtils.exportTrialBalance(rowsData, d.totalDebit, d.totalCredit, formatDateDDMMYYYY(new Date()), format);
    },

    /* ----------------------------------------------------------------------
       8. GLOBAL SEARCH
       ---------------------------------------------------------------------- */
    renderSearch() {
      const q = this.state.searchQuery;
      const results = this.state.searchExecuted ? DB.searchVouchers(q) : [];

      const typeBadge = (t) => {
        if (t === 'RECEIPT') return '<span class="badge badge-green">RECEIPT (प्राप्ति वाउचर)</span>';
        if (t === 'PAYMENT') return '<span class="badge badge-amber">PAYMENT (भुगतान वाउचर)</span>';
        if (t === 'CONTRA') return '<span class="badge badge-blue">CONTRA (बैंक ट्रांसफर)</span>';
        return '<span class="badge badge-stone">JOURNAL (एडजस्टमेंट)</span>';
      };

      let resultsHtml = '';
      if (!this.state.searchExecuted) {
        resultsHtml = '<div class="card" style="padding:70px 20px;text-align:center;"><div style="font-size:32px;">📚</div><h3 class="font-serif" style="font-style:italic;">Ready to Search school ledger...</h3><p style="font-size:12px;opacity:0.6;">खोजने के लिए ऊपर सर्च बॉक्स में नाम, वाउचर नंबर, विवरण या राशि डालकर "Search" पर क्लिक करें।</p></div>';
      } else if (results.length === 0) {
        resultsHtml = '<div class="card" style="padding:60px 20px;text-align:center;"><div style="font-size:32px;">🔍</div><h3 class="font-serif" style="font-style:italic;">No Matching Vouchers Found</h3><p style="font-size:12px;opacity:0.6;">हम आपकी खोज "' + esc(q) + '" से मेल खाता कोई रिकॉर्ड नहीं पा सके।</p></div>';
      } else {
        resultsHtml = '<div style="font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:12px;">Search Results (' + results.length + ' Vouchers Found)</div>';
        results.forEach(v => {
          resultsHtml += '' +
            '<div class="card" style="margin-bottom:20px;">' +
            '  <div class="card-header" style="flex-wrap:wrap;">' +
            '    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
            '      <span class="font-mono" style="background:#141414;color:#fff;padding:3px 9px;font-size:12px;font-weight:700;">' + esc(v.voucher_no) + '</span>' +
            typeBadge(v.type) +
            (v.fy_name ? '<span class="badge badge-stone">FY ' + esc(v.fy_name) + '</span>' : '') +
            '    </div>' +
            '    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '      <span class="font-mono" style="font-size:12px;">' + esc(formatDateMediumGB(v.date)) + '</span>' +
            '      <button type="button" class="btn" style="padding:5px 10px;" onclick="App.openVoucherSlip(\'' + jsStr(v.voucher_no) + '\')">' + iconHtml('printer') + ' Print Slip</button>' +
            '      <a href="#/vouchers/edit/' + esc(v.voucher_no) + '" class="btn" style="padding:5px 10px;text-decoration:none;">' + iconHtml('edit') + ' Edit Voucher</a>' +
            '    </div>' +
            '  </div>' +
            '  <div class="grid-2" style="padding:16px 24px;border-bottom:1px solid rgba(20,20,20,0.12);font-size:12px;">' +
            '    <div><div style="font-size:9px;font-weight:800;text-transform:uppercase;opacity:0.45;">Particulars (विवरण)</div><div style="margin-top:3px;font-weight:600;">' + esc(v.particulars || 'N/A') + '</div></div>' +
            '    <div><div style="font-size:9px;font-weight:800;text-transform:uppercase;opacity:0.45;">Narration (टिप्पणी)</div><div style="margin-top:3px;font-style:italic;opacity:0.8;">' + esc(v.narration || 'N/A') + '</div></div>' +
            '  </div>' +
            '  <div style="overflow:auto;">' +
            '    <table class="ledger-table"><thead><tr><th style="width:90px;">Code</th><th>Account Title (खाता)</th><th class="text-right" style="width:130px;">Debit (Dr - ₹)</th><th class="text-right" style="width:130px;">Credit (Cr - ₹)</th></tr></thead><tbody>' +
            v.entries.map(e => '' +
              '<tr>' +
              '  <td class="font-mono" style="opacity:0.7;">' + esc(e.account_code) + '</td>' +
              '  <td><strong>' + esc(e.account_name) + '</strong>' + (e.narration ? '<div style="font-size:10px;opacity:0.6;font-style:italic;">↳ ' + esc(e.narration) + '</div>' : '') + '</td>' +
              '  <td class="text-right font-mono text-green"><strong>' + (e.debit > 0 ? '₹' + Number(e.debit).toFixed(2) : '-') + '</strong></td>' +
              '  <td class="text-right font-mono text-blue"><strong>' + (e.credit > 0 ? '₹' + Number(e.credit).toFixed(2) : '-') + '</strong></td>' +
              '</tr>').join('') +
            '    </tbody></table>' +
            '  </div>' +
            '</div>';
        });
      }

      return '' +
        '<div class="page-header"><div><h2 class="page-title">Global Search</h2><p class="page-subtitle">खोजें - पूरे रजिस्टर में किसी भी छात्र का नाम, वाउचर नं, विवरण या राशि</p></div></div>' +
        '<div class="card" style="padding:22px;margin-bottom:24px;">' +
        '  <form onsubmit="event.preventDefault(); App.state.searchExecuted=true; App.renderCurrentPage();" style="display:flex;gap:10px;">' +
        '    <input type="text" class="input" style="flex:1;padding:11px 14px;" placeholder="e.g. Gurpreet, PMT-0002, School Bus, 1500..." value="' + esc(q) + '" oninput="App.state.searchQuery=this.value;" />' +
        '    <button type="submit" class="btn btn-primary" style="padding:11px 26px;">' + iconHtml('search') + ' Search</button>' +
        '  </form>' +
        '</div>' +
        resultsHtml;
    },

    /* ----------------------------------------------------------------------
       9. SETTINGS (Backups, School Profile, FYs, Accounts, Opening Balances)
       ---------------------------------------------------------------------- */
    renderSettings() {
      const stats = DB.getBackupStats();
      const fys = DB.getFinancialYears();
      const expIncAccounts = DB.getExpenseIncomeAccounts();
      const allAccounts = DB.getAccounts();
      const school = DB.getSchool();

      return '' +
        '<div class="page-header"><div><h2 class="page-title">System Settings</h2><p class="page-subtitle">Manage offline backups, school profile, accounts, and financial years</p></div></div>' +
        (this.state.settingsMsg ? '<div class="alert-box alert-success" style="display:flex;justify-content:space-between;"><span>' + esc(this.state.settingsMsg) + '</span><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.state.settingsMsg=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        (this.state.settingsErr ? '<div class="alert-box alert-error" style="display:flex;justify-content:space-between;"><span>' + esc(this.state.settingsErr) + '</span><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.state.settingsErr=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        '<div class="grid-2" style="margin-bottom:28px;">' +
        '  <div class="card">' +
        '    <div class="card-header">' +
        '      <h2 class="card-title">' + iconHtml('shieldCheck') + ' Offline Database Backup & Restore</h2>' +
        '      <span class="badge badge-green">Healthy • ' + (stats.fileSize / 1024).toFixed(1) + ' KB</span>' +
        '    </div>' +
        '    <div style="padding:22px;display:flex;flex-direction:column;gap:18px;flex:1;justify-content:space-between;">' +
        '      <div class="grid-3" style="background:#FCFBF7;border:1px solid rgba(20,20,20,0.15);padding:12px;text-align:center;gap:8px;">' +
        '        <div><div style="font-size:10px;font-weight:700;opacity:0.55;text-transform:uppercase;">Vouchers</div><div class="font-mono" style="font-size:17px;font-weight:700;">' + stats.vouchers + '</div></div>' +
        '        <div><div style="font-size:10px;font-weight:700;opacity:0.55;text-transform:uppercase;">Accounts</div><div class="font-mono" style="font-size:17px;font-weight:700;">' + stats.accounts + '</div></div>' +
        '        <div><div style="font-size:10px;font-weight:700;opacity:0.55;text-transform:uppercase;">Sessions</div><div class="font-mono" style="font-size:17px;font-weight:700;">' + stats.financialYears + '</div></div>' +
        '      </div>' +
        '      <div>' +
        '        <div style="font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:8px;">Create & Download Backup (बैकअप डाउनलोड करें):</div>' +
        '        <button type="button" class="btn btn-shadow" style="width:100%;padding:12px;" onclick="DB.exportJsonBackup(); App.state.settingsMsg=\'Portable JSON backup downloaded!\'; App.renderCurrentPage();">' +
        '          <span class="text-amber">' + iconHtml('fileCode') + '</span> <span>Download Complete JSON Backup (.json)</span>' +
        '        </button>' +
        '      </div>' +
        '      <div style="padding-top:14px;border-top:1px solid rgba(20,20,20,0.15);">' +
        '        <div style="font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:6px;">Restore Database (.json Backup File):</div>' +
        '        <input type="file" id="offline-restore-input" accept=".json" class="hidden" onchange="App.handleRestoreJsonFile(this)" />' +
        '        <button type="button" class="btn btn-shadow" style="width:100%;padding:11px;" onclick="document.getElementById(\'offline-restore-input\').click()">' +
        '          <span class="text-blue">' + iconHtml('upload') + '</span> <span>Choose .json Backup File to Restore</span>' +
        '        </button>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="card">' +
        '    <div class="card-header"><h2 class="card-title">Institution & Administrator Profile (स्कूल एवं एडमिन विवरण)</h2></div>' +
        '    <form onsubmit="event.preventDefault(); App.saveSchoolProfile(this);" style="padding:22px;display:flex;flex-direction:column;gap:12px;flex:1;">' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">School Name (प्रिंट हेडर पर दिखेगा)</label><input type="text" name="name" class="input" style="width:100%;font-weight:700;" value="' + esc(school.name) + '" required /></div>' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">Role: Administrator Display Name (एडमिन / अकाउंटेंट नाम)</label><input type="text" name="accountant_name" class="input" style="width:100%;font-weight:700;" value="' + esc(school.accountant_name || 'Accountant') + '" placeholder="Accountant" /></div>' +
        '      <div class="grid-2" style="gap:12px;">' +
        '        <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">Principal Name (हस्ताक्षर के लिए)</label><input type="text" name="principal_name" class="input" style="width:100%;" value="' + esc(school.principal_name || '') + '" /></div>' +
        '        <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">Manager Name (हस्ताक्षर के लिए)</label><input type="text" name="manager_name" class="input" style="width:100%;" value="' + esc(school.manager_name || '') + '" /></div>' +
        '      </div>' +
        '      <div class="grid-2" style="gap:12px;">' +
        '        <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">City / Address</label><input type="text" name="address" class="input" style="width:100%;" value="' + esc(school.address || '') + '" /></div>' +
        '        <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">Phone</label><input type="text" name="phone" class="input" style="width:100%;" value="' + esc(school.phone || '') + '" /></div>' +
        '      </div>' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;opacity:0.6;margin-bottom:4px;">Email</label><input type="email" name="email" class="input" style="width:100%;" value="' + esc(school.email || '') + '" /></div>' +
        '      <label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;background:#FAF9F5;border:1px solid rgba(20,20,20,0.2);cursor:pointer;">' +
        '        <input type="checkbox" name="include_dev_credit" ' + (PrintUtils.getStoredSignState().includeDevCredit ? 'checked' : '') + ' onchange="App.toggleDevCreditInPrint(this.checked)" style="margin-top:2px;width:16px;height:16px;accent-color:#141414;cursor:pointer;" />' +
        '        <div><div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#141414;">Show &ldquo;Designed and Developed by : Mr. Dalwinder Singh&rdquo; in Print &amp; Preview</div><div style="font-size:11px;color:#4B5563;margin-top:2px;">प्रिंट व प्रिंट प्रीव्यू में यह लाइन दिखाएं (डिफ़ॉल्ट रूप से बंद है)</div></div>' +
        '      </label>' +
        '      <button type="submit" class="btn btn-primary" style="margin-top:auto;">Save School & Admin Profile</button>' +
        '    </form>' +
        '  </div>' +
        '</div>' +

        '<!-- Financial Years -->' +
        '<div class="card" style="margin-bottom:28px;">' +
        '  <div class="card-header"><h2 class="card-title">Financial Years</h2><button type="button" class="btn" style="padding:5px 10px;font-size:10px;" onclick="App.openNewSessionModal()">+ New Financial Year</button></div>' +
        '  <div style="overflow:auto;"><table class="ledger-table"><thead><tr><th>Name</th><th>Period</th><th>Status</th><th class="text-right">Actions</th></tr></thead><tbody>' +
        fys.map(fy => '' +
          '<tr>' +
          '  <td><strong>' + esc(fy.name) + '</strong></td>' +
          '  <td>' + esc(formatDateMediumGB(fy.start_date)) + ' - ' + esc(formatDateMediumGB(fy.end_date)) + '</td>' +
          '  <td>' + (fy.is_active ? '<span class="badge badge-green">Active</span>' : '<span class="badge" style="background:#141414;color:#fff;">Closed</span>') + '</td>' +
          '  <td class="text-right">' + (fy.is_active ? '<span style="font-size:10px;font-weight:700;opacity:0.6;text-transform:uppercase;">Current Session</span>' : '<button type="button" style="border:none;background:none;color:#2563EB;font-size:10px;font-weight:700;text-transform:uppercase;" onclick="App.activateFy(' + fy.id + ')">Activate / View Data</button>') + '</td>' +
          '</tr>').join('') +
        '  </tbody></table></div>' +
        '</div>' +

        '<!-- Manage All Accounts & Heads -->' +
        '<div class="card" style="margin-bottom:28px;">' +
        '  <div class="card-header"><div><h2 class="card-title">Manage All Accounts & Heads (सभी खाते और हेड्स)</h2><p class="card-sub">Edit code, name, or group of any account including Cash, Bank, Capital, Income & Expense heads</p></div><button type="button" class="btn" style="padding:5px 10px;font-size:10px;" onclick="App.openAccountModal(null)">+ New Account</button></div>' +
        '  <div style="overflow:auto;"><table class="ledger-table"><thead><tr><th style="width:100px;">Code</th><th>Account / Head Name</th><th>Group</th><th>Type</th><th class="text-right">Actions</th></tr></thead><tbody>' +
        allAccounts.map(acc => {
          const isProt = acc.is_cash === 1 || acc.is_bank === 1;
          const bCls = acc.group_type === 'INCOME' ? 'badge-green' : (acc.group_type === 'EXPENSE' ? 'badge-red' : (acc.group_type === 'ASSET' ? 'badge-blue' : 'badge-amber'));
          return '' +
            '<tr>' +
            '  <td class="font-mono" style="opacity:0.7;">' + esc(acc.code) + '</td>' +
            '  <td><strong>' + esc(acc.name) + '</strong></td>' +
            '  <td style="font-size:12px;opacity:0.8;">' + esc(acc.group_name) + '</td>' +
            '  <td><span class="badge ' + bCls + '">' + esc(acc.group_type) + '</span></td>' +
            '  <td class="text-right" style="white-space:nowrap;">' +
            '    <button type="button" style="border:none;background:none;font-size:10px;font-weight:700;text-transform:uppercase;margin-right:10px;" onclick="App.openAccountModal(' + acc.id + ')">Edit</button>' +
            (!isProt ? '<button type="button" style="border:none;background:none;color:#DC2626;font-size:10px;font-weight:700;text-transform:uppercase;" onclick="App.deleteAccountPrompt(' + acc.id + ')">Delete</button>' : '') +
            '  </td>' +
            '</tr>';
        }).join('') +
        '  </tbody></table></div>' +
        '</div>' +

        '<!-- Opening Balances -->' +
        '<div class="card">' +
        '  <div class="card-header"><div><h2 class="card-title">Opening Balances (Session Start)</h2><p class="card-sub">Set starting balance of Cash, Bank, Capital, and other accounts</p></div></div>' +
        '  <div style="overflow:auto;"><table class="ledger-table"><thead><tr><th style="width:110px;">Code</th><th>Account Name</th><th>Account Group</th><th class="text-right" style="width:180px;">Opening Balance (₹)</th><th class="text-right" style="width:140px;">Actions</th></tr></thead><tbody>' +
        allAccounts.map(acc => '' +
          '<tr>' +
          '  <td class="font-mono" style="opacity:0.7;">' + esc(acc.code) + '</td>' +
          '  <td><strong>' + esc(acc.name) + '</strong></td>' +
          '  <td style="opacity:0.8;">' + esc(acc.group_name) + '</td>' +
          '  <td class="text-right font-mono"><strong>' + (acc.opening_balance > 0 ? '<span class="' + (acc.opening_balance_type === 'Dr' ? 'text-green' : 'text-blue') + '">₹' + Number(acc.opening_balance).toFixed(2) + ' ' + esc(acc.opening_balance_type) + '</span>' : '<span style="opacity:0.4;">₹0.00</span>') + '</strong></td>' +
          '  <td class="text-right"><button type="button" style="border:none;background:none;color:#2563EB;font-size:10px;font-weight:700;text-transform:uppercase;" onclick="App.openOpeningBalModal(' + acc.id + ')">Edit Balance</button></td>' +
          '</tr>').join('') +
        '  </tbody></table></div>' +
        '</div>';
    },

    saveSchoolProfile(form) {
      DB.updateSchool({
        name: form.name.value.trim(),
        accountant_name: (form.accountant_name.value || '').trim() || 'Accountant',
        principal_name: (form.principal_name.value || '').trim(),
        manager_name: (form.manager_name.value || '').trim(),
        address: form.address.value.trim(),
        phone: form.phone.value.trim(),
        email: form.email.value.trim()
      });
      const signState = PrintUtils.getStoredSignState();
      signState.includeDevCredit = Boolean(form.include_dev_credit && form.include_dev_credit.checked);
      PrintUtils.saveSignState(signState);
      this.state.settingsMsg = 'School Name, Administrator Name, Principal & Manager profile updated!';
      this.renderChrome();
      this.renderCurrentPage();
    },

    toggleDevCreditInPrint(checked) {
      const signState = PrintUtils.getStoredSignState();
      signState.includeDevCredit = Boolean(checked);
      PrintUtils.saveSignState(signState);
      this.state.settingsMsg = checked
        ? 'Print & Preview में "Designed and Developed by : Mr. Dalwinder Singh" चालू कर दिया गया है।'
        : 'Print & Preview से "Designed and Developed by : Mr. Dalwinder Singh" हटा दिया गया है।';
      this.renderCurrentPage();
    },

    handleRestoreJsonFile(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      if (!file.name.endsWith('.json')) {
        this.state.settingsErr = 'कृपया केवल .json बैकअप फाइल चुनें। (Please select a valid .json backup file.)';
        input.value = '';
        return this.renderCurrentPage();
      }
      file.text().then(text => {
        try {
          const parsed = JSON.parse(text);
          const vCount = (parsed.summary && parsed.summary.vouchers) || (parsed.data && parsed.data.vouchers && parsed.data.vouchers.length) || 0;
          const aCount = (parsed.summary && parsed.summary.accounts) || (parsed.data && parsed.data.accounts && parsed.data.accounts.length) || 0;
          this.showConfirmModal({
            title: 'Restore Database Backup',
            message: 'क्या आप "' + file.name + '" से डेटाबेस रिस्टोर करना चाहते हैं?\n\nDetected: ' + aCount + ' Accounts, ' + vCount + ' Vouchers.\nयह वर्तमान ऑफलाइन डेटा को बदल देगा।',
            confirmLabel: 'Restore Now',
            danger: true,
            onConfirm: () => {
              const res = DB.restoreJsonBackup(parsed);
              if (res.success) {
                this.state.settingsMsg = 'डेटाबेस सफलतापूर्वक रिस्टोर हो गया! (' + res.message + ')';
                this.state.settingsErr = '';
              } else {
                this.state.settingsErr = res.error;
              }
              this.renderChrome();
              this.renderCurrentPage();
            }
          });
        } catch (e) {
          this.state.settingsErr = 'Invalid JSON file: ' + e.message;
          this.renderCurrentPage();
        }
        input.value = '';
      });
    },

    activateFy(fyId) {
      DB.activateFinancialYear(fyId);
      this.state.settingsMsg = 'सत्र सफलतापूर्वक बदल दिया गया है! (Financial year activated!)';
      this.renderChrome();
      this.renderCurrentPage();
    },

    openNewSessionModal() {
      document.getElementById('modal-root').innerHTML = '' +
        '<div class="modal-backdrop" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box">' +
        '    <div class="card-header"><h3 class="card-title">New Financial Year</h3></div>' +
        '    <form onsubmit="event.preventDefault(); App.submitNewSession(this);" style="padding:20px;display:flex;flex-direction:column;gap:14px;">' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Session Name</label><input name="name" class="input" style="width:100%;" placeholder="e.g. 2027-28" required /></div>' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Start Year</label><input type="number" name="startYear" class="input" style="width:100%;" placeholder="e.g. 2027" required /></div>' +
        '      <label style="display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;cursor:pointer;"><input type="checkbox" name="carry" checked /> Carry forward closing balances (बैलेंस ट्रांसफर करें)</label>' +
        '      <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:10px;"><button type="button" class="btn" onclick="App.closeModal()">Cancel</button><button type="submit" class="btn btn-primary">Create</button></div>' +
        '    </form>' +
        '  </div>' +
        '</div>';
    },

    submitNewSession(form) {
      const name = form.name.value.trim();
      const y = parseInt(form.startYear.value, 10);
      if (!name || isNaN(y)) return;
      const payload = { name, startDate: y + '-04-01', endDate: (y + 1) + '-03-31' };
      const res = form.carry.checked ? DB.transferFinancialYear(payload) : DB.createFinancialYear(payload);
      this.closeModal();
      if (res.success) {
        this.state.settingsMsg = form.carry.checked ? 'Session transferred & closing balances carried forward!' : 'New financial year created!';
      } else {
        this.state.settingsErr = res.error;
      }
      this.renderChrome();
      this.renderCurrentPage();
    },

    openAccountModal(accountId) {
      const acc = accountId ? DB.getAccountById(accountId) : null;
      const isProt = acc && (acc.is_cash === 1 || acc.is_bank === 1);
      const groups = DB.getAccountGroups(true).filter(g => !isProt || g.type === 'ASSET');
      document.getElementById('modal-root').innerHTML = '' +
        '<div class="modal-backdrop" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box">' +
        '    <div class="card-header"><h3 class="card-title">' + (acc ? 'Edit Account / Head' : 'New Account') + '</h3></div>' +
        '    <form onsubmit="event.preventDefault(); App.saveAccountModal(this, ' + (acc ? acc.id : 'null') + ');" style="padding:20px;display:flex;flex-direction:column;gap:14px;">' +
        (acc ? '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Account Code</label><input name="code" class="input font-mono" style="width:100%;text-transform:uppercase;" value="' + esc(acc.code || '') + '" required /></div>' : '') +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Account / Head Name</label><input name="name" class="input" style="width:100%;" value="' + esc(acc ? acc.name : '') + '" placeholder="e.g. Stationery Expenses" required /></div>' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Account Group</label><select name="group_id" class="select" style="width:100%;" required><option value="">Select Group...</option>' +
        groups.map(g => '<option value="' + g.id + '" ' + (acc && Number(acc.group_id) === Number(g.id) ? 'selected' : '') + '>' + esc(g.name + ' (' + g.type + ')') + '</option>').join('') +
        '      </select></div>' +
        '      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="btn" onclick="App.closeModal()">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>' +
        '    </form>' +
        '  </div>' +
        '</div>';
    },

    saveAccountModal(form, accountId) {
      const payload = {
        name: form.name.value,
        group_id: form.group_id.value,
        ...(accountId && form.code ? { code: form.code.value } : {})
      };
      const res = accountId ? DB.updateAccount(accountId, payload) : DB.createAccount(payload);
      this.closeModal();
      if (res.success) this.state.settingsMsg = 'Account saved successfully!';
      else this.state.settingsErr = res.error;
      this.renderCurrentPage();
    },

    deleteAccountPrompt(accountId) {
      const acc = DB.getAccountById(accountId);
      if (!acc) return;
      this.showConfirmModal({
        title: 'Confirm Deletion',
        message: 'Are you sure you want to delete the account "' + acc.name + '"?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          const res = DB.deleteAccount(accountId);
          if (res.success) this.state.settingsMsg = 'Account deleted.';
          else this.state.settingsErr = res.error;
          this.renderCurrentPage();
        }
      });
    },

    openOpeningBalModal(accountId) {
      const acc = DB.getAccountById(accountId);
      if (!acc) return;
      document.getElementById('modal-root').innerHTML = '' +
        '<div class="modal-backdrop" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box">' +
        '    <div class="card-header"><div><h3 class="card-title">Set Opening Balance</h3><p class="card-sub">' + esc(acc.code + ' - ' + acc.name) + '</p></div></div>' +
        '    <form onsubmit="event.preventDefault(); App.saveOpeningBalModal(this, ' + acc.id + ');" style="padding:20px;display:flex;flex-direction:column;gap:14px;">' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px;">Opening Balance (₹)</label><input type="number" step="0.01" min="0" name="amount" class="input font-mono" style="width:100%;" value="' + esc(acc.opening_balance || 0) + '" required /></div>' +
        '      <div><label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:6px;">Balance Type</label>' +
        '        <label style="display:block;font-size:12px;margin-bottom:6px;"><input type="radio" name="btype" value="Dr" ' + ((acc.opening_balance_type || 'Dr') === 'Dr' ? 'checked' : '') + ' /> Debit (Dr) - Cash/Bank/Assets</label>' +
        '        <label style="display:block;font-size:12px;"><input type="radio" name="btype" value="Cr" ' + (acc.opening_balance_type === 'Cr' ? 'checked' : '') + ' /> Credit (Cr) - Capital/Liabilities</label>' +
        '      </div>' +
        '      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="btn" onclick="App.closeModal()">Cancel</button><button type="submit" class="btn btn-primary">Update Balance</button></div>' +
        '    </form>' +
        '  </div>' +
        '</div>';
    },

    saveOpeningBalModal(form, accountId) {
      DB.updateOpeningBalance(accountId, {
        opening_balance: form.amount.value,
        opening_balance_type: form.btype.value
      });
      this.closeModal();
      this.state.settingsMsg = 'Opening balance updated!';
      this.renderChrome();
      this.renderCurrentPage();
    },

    /* ----------------------------------------------------------------------
       10. A5 PRINTABLE VOUCHER & FEE RECEIPT SLIP
       ---------------------------------------------------------------------- */
    buildVoucherSlipHtml(slip) {
      const school = DB.getSchool();
      const totalAmt = slip.entries.reduce((s, e) => s + Number(e.debit || 0), 0);
      const titleMap = {
        RECEIPT: 'FEE / CASH RECEIPT (रसीद)',
        PAYMENT: 'PAYMENT VOUCHER (भुगतान वाउचर)',
        CONTRA: 'CONTRA VOUCHER (बैंक ट्रांसफर)',
        JOURNAL: 'JOURNAL VOUCHER (जर्नल वाउचर)'
      };
      const slipTitle = titleMap[slip.type] || 'ACCOUNTING VOUCHER';
      const rows = slip.entries.map((e, i) =>
        '<tr>' +
        '  <td class="text-center font-mono">' + (i + 1) + '</td>' +
        '  <td><strong>' + esc(e.account_name) + '</strong>' + (e.account_code ? ' <span class="font-mono" style="font-size:10px;color:#6B7280;">(' + esc(e.account_code) + ')</span>' : '') + (e.narration ? '<div style="font-size:10px;font-style:italic;color:#6B7280;">' + esc(e.narration) + '</div>' : '') + '</td>' +
        '  <td class="text-right font-mono">' + (Number(e.debit || 0) > 0 ? Number(e.debit).toFixed(2) : '-') + '</td>' +
        '  <td class="text-right font-mono">' + (Number(e.credit || 0) > 0 ? Number(e.credit).toFixed(2) : '-') + '</td>' +
        '</tr>'
      ).join('');

      return '' +
        '<div style="border:2px solid #141414;background:#fff;padding:16px 20px;font-family:\'Segoe UI\',sans-serif;color:#141414;">' +
        '  <div style="text-align:center;border-bottom:1.5px solid #141414;padding-bottom:8px;margin-bottom:10px;">' +
        '    <div style="font-family:Georgia,serif;font-size:16px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
        (school.address ? '<div style="font-size:10px;color:#4B5563;">' + esc(school.address) + '</div>' : '') +
        ((school.phone || school.email) ? '<div style="font-size:10px;color:#4B5563;">' + [school.phone ? 'Ph: ' + school.phone : '', school.email || ''].filter(Boolean).map(esc).join(' • ') + '</div>' : '') +
        '    <div style="display:inline-block;margin-top:6px;padding:2px 12px;border:1px solid #141414;background:#EAE9E4;font-size:10.5px;font-weight:700;letter-spacing:0.08em;">' + esc(slipTitle) + '</div>' +
        '  </div>' +
        '  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:10px;gap:12px;">' +
        '    <div><strong>Voucher No.:</strong> <span class="font-mono" style="font-weight:700;">' + esc(slip.voucher_no) + '</span>' + (slip.fy_name ? ' <span style="font-size:10px;color:#6B7280;">(FY ' + esc(slip.fy_name) + ')</span>' : '') + '</div>' +
        '    <div><strong>Date:</strong> <span class="font-mono">' + esc(formatDateMediumGB(slip.date)) + '</span></div>' +
        '  </div>' +
        (slip.particulars ? '<div style="font-size:12px;margin-bottom:8px;"><strong>Particulars / Paid To / Received From:</strong> ' + esc(slip.particulars) + '</div>' : '') +
        '  <table class="ledger-table" style="margin-bottom:10px;border:1px solid #141414;">' +
        '    <thead><tr><th style="width:42px;" class="text-center">#</th><th>Account Head</th><th class="text-right" style="width:110px;">Debit (₹)</th><th class="text-right" style="width:110px;">Credit (₹)</th></tr></thead>' +
        '    <tbody>' + rows +
        '      <tr style="background:#F2F1ED;font-weight:700;"><td colspan="2" class="text-right" style="text-transform:uppercase;">Total Amount (₹)</td><td class="text-right font-mono">₹' + totalAmt.toFixed(2) + '</td><td class="text-right font-mono">₹' + totalAmt.toFixed(2) + '</td></tr>' +
        '    </tbody>' +
        '  </table>' +
        '  <div style="border:1px dashed #141414;background:#FCFBF7;padding:7px 10px;font-size:11.5px;margin-bottom:8px;"><strong>Amount in Words:</strong> ' + esc(numberToWordsINR(totalAmt)) + '</div>' +
        (slip.narration ? '<div style="font-size:11px;font-style:italic;margin-bottom:10px;"><strong>Narration:</strong> ' + esc(slip.narration) + '</div>' : '') +
        '  <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:34px;font-size:10px;font-weight:700;text-transform:uppercase;text-align:center;gap:20px;">' +
        '    <div style="flex:1;border-top:1px solid #141414;padding-top:4px;">Prepared By</div>' +
        '    <div style="flex:1;border-top:1px solid #141414;padding-top:4px;">Receiver\'s Signature</div>' +
        '    <div style="flex:1;border-top:1px solid #141414;padding-top:4px;">Principal / Manager' + (school.principal_name ? '<div style="font-weight:600;text-transform:none;font-size:10px;color:#4B5563;">' + esc(school.principal_name) + '</div>' : '') + '</div>' +
        '  </div>' +
        '  <div style="margin-top:10px;padding-top:6px;border-top:1px solid rgba(20,20,20,0.2);display:flex;justify-content:space-between;font-size:9px;color:#6B7280;">' +
        '    <span>Official Computer Generated Slip</span>' +
        (PrintUtils.getStoredSignState().includeDevCredit ? '    <span>Designed and Developed by : <strong style="color:#141414;">Mr. Dalwinder Singh</strong></span>' : '') +
        '  </div>' +
        '</div>';
    },

    toggleVoucherSlipCredit(checked, voucherNo) {
      const cur = PrintUtils.getStoredSignState();
      PrintUtils.saveSignState({ ...cur, includeDevCredit: Boolean(checked) });
      const slip = DB.getVoucherSlipData(voucherNo);
      const wrap = document.getElementById('vsm-slip-body');
      if (slip && wrap) wrap.innerHTML = this.buildVoucherSlipHtml(slip);
    },

    openVoucherSlip(voucherNo) {
      const slip = DB.getVoucherSlipData(voucherNo);
      if (!slip) return;
      const showCred = PrintUtils.getStoredSignState().includeDevCredit === true;
      document.getElementById('modal-root').innerHTML = '' +
        '<div class="modal-backdrop" onclick="if(event.target===this) App.closeModal()">' +
        '  <div class="modal-box" style="max-width:760px;width:95%;">' +
        '    <div class="card-header" style="flex-wrap:wrap;">' +
        '      <h3 class="card-title">' + iconHtml('printer') + ' Printable Voucher Slip (A5 Half-Page) — ' + esc(voucherNo) + '</h3>' +
        '      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
        '        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;cursor:pointer;">' +
        '          <input type="checkbox" ' + (showCred ? 'checked' : '') + ' onchange="App.toggleVoucherSlipCredit(this.checked, \'' + jsStr(voucherNo) + '\')" /> Designed &amp; Developed by Mr. Dalwinder Singh' +
        '        </label>' +
        '        <button type="button" class="btn btn-primary" onclick="App.printVoucherSlipA5(\'' + jsStr(voucherNo) + '\')">' + iconHtml('printer') + ' Print A5 Slip</button>' +
        '        <button type="button" class="btn" onclick="App.closeModal()">Close</button>' +
        '      </div>' +
        '    </div>' +
        '    <div id="vsm-slip-body" style="padding:18px;background:#EAE9E4;overflow:auto;">' + this.buildVoucherSlipHtml(slip) + '</div>' +
        '  </div>' +
        '</div>';
    },

    printVoucherSlipA5(voucherNo) {
      const slip = DB.getVoucherSlipData(voucherNo);
      if (!slip) return;
      const html = '<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8"><title>Slip ' + esc(voucherNo) + '</title>' +
        '<style>' +
        '@page { size: A5 landscape; margin: 6mm; }' +
        '* { box-sizing: border-box; }' +
        'body { margin:0; padding:10px; font-family:"Segoe UI",sans-serif; color:#141414; background:#fff; }' +
        '.font-mono { font-family:"Segoe UI",Roboto,Arial,sans-serif; font-variant-numeric:tabular-nums; font-weight:800; letter-spacing:0.015em; } td.text-right { font-weight:800; -webkit-text-stroke:0.25px currentColor; } .text-right { text-align:right; } .text-center { text-align:center; }' +
        'table { width:100%; border-collapse:collapse; font-size:11px; }' +
        'th, td { padding:5px 8px; border:1px solid #141414; }' +
        'thead th { background:#F2F1ED; text-transform:uppercase; font-size:10px; }' +
        '.slip-toolbar { margin-bottom:10px; display:flex; gap:8px; }' +
        '.slip-toolbar button { padding:6px 14px; font-weight:700; cursor:pointer; border:1px solid #141414; background:#141414; color:#fff; }' +
        '.slip-toolbar button.sec { background:#fff; color:#141414; }' +
        '@media print { .slip-toolbar { display:none !important; } body { padding:0; } }' +
        '</style></head><body>' +
        '<div class="slip-toolbar"><button onclick="window.print()">Print A5 Slip (प्रिंट करें)</button><button class="sec" onclick="window.close()">Close</button></div>' +
        this.buildVoucherSlipHtml(slip) +
        '<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},350);};</script>' +
        '</body></html>';
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },

    /* ----------------------------------------------------------------------
       11. RECEIPTS & PAYMENTS ACCOUNT
       ---------------------------------------------------------------------- */
    applyRpPreset(preset) {
      const fy = DB.getActiveFinancialYear();
      const fyStart = fy ? fy.start_date : (todayISO().slice(0, 4) + '-04-01');
      const fyYear = parseInt(fyStart.slice(0, 4), 10);
      if (preset === 'FY') {
        this.state.rpFrom = fyStart;
        this.state.rpTo = fy ? fy.end_date : ((fyYear + 1) + '-03-31');
      } else if (preset === 'Q1') {
        this.state.rpFrom = fyYear + '-04-01'; this.state.rpTo = fyYear + '-06-30';
      } else if (preset === 'Q2') {
        this.state.rpFrom = fyYear + '-07-01'; this.state.rpTo = fyYear + '-09-30';
      } else if (preset === 'Q3') {
        this.state.rpFrom = fyYear + '-10-01'; this.state.rpTo = fyYear + '-12-31';
      } else if (preset === 'Q4') {
        this.state.rpFrom = (fyYear + 1) + '-01-01'; this.state.rpTo = (fyYear + 1) + '-03-31';
      } else if (preset === 'MONTH') {
        const ym = currentMonthISO();
        const y = parseInt(ym.slice(0, 4), 10);
        const m = parseInt(ym.slice(5, 7), 10);
        const last = new Date(y, m, 0).getDate();
        this.state.rpFrom = ym + '-01';
        this.state.rpTo = ym + '-' + String(last).padStart(2, '0');
      }
      this.renderCurrentPage();
    },

    renderReceiptsPayments() {
      const fy = DB.getActiveFinancialYear();
      if (!this.state.rpFrom) this.state.rpFrom = fy ? fy.start_date : (todayISO().slice(0, 4) + '-04-01');
      if (!this.state.rpTo) this.state.rpTo = fy ? fy.end_date : todayISO();
      const d = DB.getReceiptsPayments(this.state.rpFrom, this.state.rpTo);
      this._lastRpExport = d;
      const school = DB.getSchool();

      const leftRows = [
        { label: 'OPENING BALANCES', isGroup: true },
        { label: 'Cash in Hand', amount: d.openingCash, indent: 1 },
        { label: 'Cash at Bank (Total)', amount: d.openingBank, indent: 1 },
        ...d.bankOpeningDetails.map(b => ({ label: '• ' + b.name, amount: b.amount, indent: 2 })),
        { label: 'RECEIPTS DURING PERIOD', isGroup: true },
        ...d.receipts.map(r => ({ label: r.name, amount: r.amount, indent: 1, cls: 'text-green' }))
      ];
      const rightRows = [
        { label: 'PAYMENTS DURING PERIOD', isGroup: true },
        ...d.payments.map(p => ({ label: p.name, amount: p.amount, indent: 1, cls: 'text-red' })),
        { label: 'CLOSING BALANCES', isGroup: true },
        { label: 'Cash in Hand', amount: d.closingCash, indent: 1, bold: true },
        { label: 'Cash at Bank (Total)', amount: d.closingBank, indent: 1, bold: true },
        ...d.bankClosingDetails.map(b => ({ label: '• ' + b.name, amount: b.amount, indent: 2 }))
      ];
      const maxLen = Math.max(leftRows.length, rightRows.length, 1);
      const buildRows = (arr) => {
        let html = '';
        for (let i = 0; i < maxLen; i++) {
          const r = arr[i];
          if (!r) { html += '<tr><td>&nbsp;</td><td>&nbsp;</td></tr>'; continue; }
          if (r.isGroup) {
            html += '<tr style="background:#FAF9F5;"><td colspan="2" style="font-size:10px;font-weight:700;text-transform:uppercase;color:#4B5563;">' + esc(r.label) + '</td></tr>';
          } else {
            const padL = (r.indent || 0) * 14;
            html += '<tr><td style="padding-left:' + (10 + padL) + 'px;' + (r.bold ? 'font-weight:700;' : '') + '">' + esc(r.label) + '</td>' +
              '<td class="text-right font-mono ' + (r.cls || '') + '" style="' + (r.bold ? 'font-weight:700;' : '') + '">' + Number(r.amount || 0).toFixed(2) + '</td></tr>';
          }
        }
        return html;
      };

      return '' +
        '<div class="page-header">' +
        '  <div><h2 class="page-title">Receipts & Payments</h2><p class="page-subtitle">प्राप्ति एवं भुगतान खाता (Annual / Quarterly Cash & Bank Summary)</p></div>' +
        '  <div class="toolbar-actions">' +
        this.exportButtonHtml("App.runReceiptsPaymentsExport('excel')", "App.runReceiptsPaymentsExport('csv')") +
        this.printButtonHtml('Receipts & Payments', school.name || 'SmartSchool Accounts Manager', 'print-area', 'receipts-payments-' + d.fromDate) +
        '  </div>' +
        '</div>' +
        '<div class="card no-print" style="padding:14px 18px;margin-bottom:18px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;">' +
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;">' +
        ['FY', 'Q1', 'Q2', 'Q3', 'Q4', 'MONTH'].map(p => '<button type="button" class="btn" style="padding:5px 10px;font-size:11px;" onclick="App.applyRpPreset(\'' + p + '\')">' + (p === 'MONTH' ? 'This Month' : p === 'FY' ? 'Full FY' : p) + '</button>').join('') +
        '  </div>' +
        '  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
        '    ' + this.dateInputHtml({ value: d.fromDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.rpFrom=value; App.renderCurrentPage();' }) +
        '    <span style="font-size:11px;font-weight:700;">to</span>' +
        '    ' + this.dateInputHtml({ value: d.toDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.rpTo=value; App.renderCurrentPage();' }) +
        '  </div>' +
        '</div>' +
        '<div id="print-area" class="print-area">' +
        '  <div class="register-header-box">' +
        '    <div style="font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
        '    <div style="font-size:15px;font-weight:700;text-transform:uppercase;margin-top:4px;">Receipts & Payments Account</div>' +
        '    <div class="font-mono" style="font-size:11px;color:#4B5563;margin-top:2px;">PERIOD: ' + esc(formatDateDDMMYYYY(d.fromDate)) + ' TO ' + esc(formatDateDDMMYYYY(d.toDate)) + '</div>' +
        '  </div>' +
        '  <div class="register-scroll"><div class="register-min-width">' +
        '    <div class="dual-columns">' +
        '      <div class="dual-column-left"><div class="side-banner">Receipts (Dr)</div><table class="ledger-table"><thead><tr><th>Particulars</th><th class="text-right" style="width:130px;">Amount (₹)</th></tr></thead><tbody>' + buildRows(leftRows) + '</tbody></table></div>' +
        '      <div class="dual-column-right"><div class="side-banner">Payments (Cr)</div><table class="ledger-table"><thead><tr><th>Particulars</th><th class="text-right" style="width:130px;">Amount (₹)</th></tr></thead><tbody>' + buildRows(rightRows) + '</tbody></table></div>' +
        '    </div>' +
        '    <div class="totals-bar">' +
        '      <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Receipts:</span><span class="amount-double text-green">₹' + d.grandTotalReceipts.toFixed(2) + '</span></div>' +
        '      <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">Total Payments:</span><span class="amount-double text-red">₹' + d.grandTotalPayments.toFixed(2) + '</span></div>' +
        '    </div>' +
        '    <div style="padding:8px 16px;text-align:center;font-size:11px;font-weight:700;border-top:1px solid #141414;background:' + (d.isBalanced ? '#DCFCE7;color:#166534;' : '#FEF3C7;color:#92400E;') + '">' +
        (d.isBalanced ? '● RECEIPTS & PAYMENTS RECONCILED' : '▲ DIFFERENCE: ₹' + Math.abs(d.difference).toFixed(2)) +
        '    </div>' +
        this.registerPrintFooterHtml() +
        '  </div></div>' +
        '</div>';
    },

    runReceiptsPaymentsExport(format) {
      if (!this._lastRpExport) return;
      ExportUtils.exportReceiptsPayments(this._lastRpExport, format);
    },

    /* ----------------------------------------------------------------------
       12. FINAL ACCOUNTS (INCOME & EXPENDITURE + BALANCE SHEET)
       ---------------------------------------------------------------------- */
    renderFinalAccounts() {
      const fy = DB.getActiveFinancialYear();
      if (!this.state.faFrom) this.state.faFrom = fy ? fy.start_date : (todayISO().slice(0, 4) + '-04-01');
      if (!this.state.faTo) this.state.faTo = fy ? fy.end_date : todayISO();
      const d = DB.getFinalAccounts(this.state.faFrom, this.state.faTo);
      this._lastFaExport = d;
      const school = DB.getSchool();
      const tab = this.state.faTab || 'ie';

      const ie = d.incomeExpenditure;
      const bs = d.balanceSheet;

      const ieExp = ie.expenses.map(x => ({ label: x.name, amount: x.amount, cls: 'text-red' }));
      const ieInc = ie.incomes.map(x => ({ label: x.name, amount: x.amount, cls: 'text-green' }));
      if (ie.surplus > 0.005) ieExp.push({ label: 'Excess of Income over Expenditure (Surplus)', amount: ie.surplus, bold: true, cls: 'text-green' });
      else if (ie.surplus < -0.005) ieInc.push({ label: 'Excess of Expenditure over Income (Deficit)', amount: Math.abs(ie.surplus), bold: true, cls: 'text-red' });

      const buildPair = (left, right) => {
        const m = Math.max(left.length, right.length, 1);
        let lHtml = '', rHtml = '';
        for (let i = 0; i < m; i++) {
          const l = left[i], r = right[i];
          lHtml += l ? '<tr><td style="' + (l.bold ? 'font-weight:700;' : '') + '">' + esc(l.label) + '</td><td class="text-right font-mono ' + (l.cls || '') + '" style="' + (l.bold ? 'font-weight:700;' : '') + '">' + Number(l.amount).toFixed(2) + '</td></tr>' : '<tr><td>&nbsp;</td><td>&nbsp;</td></tr>';
          rHtml += r ? '<tr><td style="' + (r.bold ? 'font-weight:700;' : '') + '">' + esc(r.label) + '</td><td class="text-right font-mono ' + (r.cls || '') + '" style="' + (r.bold ? 'font-weight:700;' : '') + '">' + Number(r.amount).toFixed(2) + '</td></tr>' : '<tr><td>&nbsp;</td><td>&nbsp;</td></tr>';
        }
        return { lHtml, rHtml };
      };

      const isIE = tab === 'ie';
      const pair = isIE
        ? buildPair(ieExp, ieInc)
        : buildPair(bs.liabilities.map(x => ({ label: x.name, amount: x.amount, bold: x.id < 0 })), bs.assets.map(x => ({ label: x.name, amount: x.amount, bold: x.id < 0 })));

      return '' +
        '<div class="page-header">' +
        '  <div><h2 class="page-title">Income & Exp. / Balance Sheet</h2><p class="page-subtitle">अंतिम खाते — Audit-Ready Final Accounts</p></div>' +
        '  <div class="toolbar-actions">' +
        this.exportButtonHtml("App.runFinalAccountsExport('excel')", "App.runFinalAccountsExport('csv')") +
        this.printButtonHtml(isIE ? 'Income & Expenditure Account' : 'Balance Sheet', school.name || 'SmartSchool Accounts Manager', 'print-area', (isIE ? 'income-exp-' : 'balance-sheet-') + d.toDate) +
        '  </div>' +
        '</div>' +
        '<div class="card no-print" style="padding:14px 18px;margin-bottom:18px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;">' +
        '  <div style="display:flex;gap:8px;">' +
        '    <button type="button" class="btn ' + (isIE ? 'btn-primary' : '') + '" onclick="App.state.faTab=\'ie\'; App.renderCurrentPage();">Income & Expenditure A/c</button>' +
        '    <button type="button" class="btn ' + (!isIE ? 'btn-primary' : '') + '" onclick="App.state.faTab=\'bs\'; App.renderCurrentPage();">Balance Sheet</button>' +
        '  </div>' +
        '  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
        '    <span style="font-size:11px;font-weight:700;">From</span>' + this.dateInputHtml({ value: d.fromDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.faFrom=value; App.renderCurrentPage();' }) +
        '    <span style="font-size:11px;font-weight:700;">To / As on</span>' + this.dateInputHtml({ value: d.toDate, className: 'input font-mono', style: 'width:138px;', required: true, onChangeExpr: 'App.state.faTo=value; App.renderCurrentPage();' }) +
        '  </div>' +
        '</div>' +
        (Math.abs(bs.openingBalanceDiff) > 0.01 ? '<div class="alert-box alert-error no-print" style="background:#FEF3C7;border-color:#D97706;color:#92400E;">Note: Opening balances have a difference of ₹' + Math.abs(bs.openingBalanceDiff).toFixed(2) + ' (' + (bs.openingBalanceDiff > 0 ? 'Excess Dr' : 'Excess Cr') + '), shown under "Difference in Opening Balances" in the Balance Sheet.</div>' : '') +
        '<div id="print-area" class="print-area">' +
        '  <div class="register-header-box">' +
        '    <div style="font-size:18px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">' + esc(school.name || 'SmartSchool Accounts Manager') + '</div>' +
        '    <div style="font-size:15px;font-weight:700;text-transform:uppercase;margin-top:4px;">' + (isIE ? 'Income & Expenditure Account' : 'Balance Sheet') + '</div>' +
        '    <div class="font-mono" style="font-size:11px;color:#4B5563;margin-top:2px;">' + (isIE ? 'FOR THE PERIOD: ' + esc(formatDateDDMMYYYY(d.fromDate)) + ' TO ' + esc(formatDateDDMMYYYY(d.toDate)) : 'AS ON: ' + esc(formatDateDDMMYYYY(d.toDate))) + '</div>' +
        '  </div>' +
        '  <div class="register-scroll"><div class="register-min-width">' +
        '    <div class="dual-columns">' +
        '      <div class="dual-column-left"><div class="side-banner">' + (isIE ? 'Expenditure (Dr)' : 'Capital & Liabilities') + '</div><table class="ledger-table"><thead><tr><th>Particulars</th><th class="text-right" style="width:130px;">Amount (₹)</th></tr></thead><tbody>' + pair.lHtml + '</tbody></table></div>' +
        '      <div class="dual-column-right"><div class="side-banner">' + (isIE ? 'Income (Cr)' : 'Assets') + '</div><table class="ledger-table"><thead><tr><th>Particulars</th><th class="text-right" style="width:130px;">Amount (₹)</th></tr></thead><tbody>' + pair.rHtml + '</tbody></table></div>' +
        '    </div>' +
        '    <div class="totals-bar">' +
        '      <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">' + (isIE ? 'Total Expenditure:' : 'Total Liabilities:') + '</span><span class="amount-double">₹' + (isIE ? ie.grandTotal : bs.totalLiabilities).toFixed(2) + '</span></div>' +
        '      <div><span class="font-serif" style="font-style:italic;text-transform:uppercase;">' + (isIE ? 'Total Income:' : 'Total Assets:') + '</span><span class="amount-double">₹' + (isIE ? ie.grandTotal : bs.totalAssets).toFixed(2) + '</span></div>' +
        '    </div>' +
        '    <div style="padding:8px 16px;text-align:center;font-size:11px;font-weight:700;border-top:1px solid #141414;background:' + ((isIE ? ie.surplus >= 0 : bs.isBalanced) ? '#DCFCE7;color:#166534;' : '#FEF3C7;color:#92400E;') + '">' +
        (isIE ? (ie.surplus >= 0 ? '● NET SURPLUS: ₹' + ie.surplus.toFixed(2) : '▲ NET DEFICIT: ₹' + Math.abs(ie.surplus).toFixed(2)) : (bs.isBalanced ? '● BALANCE SHEET TALLIED' : '▲ CHECK DIFFERENCE IN OPENING BALANCES')) +
        '    </div>' +
        this.registerPrintFooterHtml() +
        '  </div></div>' +
        '</div>';
    },

    runFinalAccountsExport(format) {
      if (!this._lastFaExport) return;
      ExportUtils.exportFinalAccounts(this._lastFaExport, format);
    },

    /* ----------------------------------------------------------------------
       13. AUDIT LOG & DATE-LOCK SECURITY
       ---------------------------------------------------------------------- */
    lockMonth(monthKey) {
      const res = DB.lockMonth(monthKey);
      if (res.success) {
        this.state.auditMsg = '🔒 Month ' + monthKey + ' को सफलतापूर्वक लॉक कर दिया गया है।';
        this.state.auditErr = '';
      } else {
        this.state.auditErr = res.error;
      }
      this.renderCurrentPage();
    },

    unlockMonth(monthKey) {
      const res = DB.unlockMonth(monthKey);
      if (res.success) {
        const remaining = res.locked_months.length;
        const activeCutoff = DB.getLockDate();
        const coveredByCutoff = Boolean(activeCutoff && (monthKey + '-01') <= activeCutoff);
        this.state.auditMsg = coveredByCutoff
          ? '🔓 केवल Month ' + monthKey + ' का मासिक लॉक हटाया गया है! बाकी सभी ' + remaining + ' माह सुरक्षित (Locked) हैं। (नोट: Date Cutoff Lock ' + formatDateDDMMYYYY(activeCutoff) + ' अभी सक्रिय है।)'
          : '🔓 केवल Month ' + monthKey + ' का लॉक हटाया गया है! बाकी सभी ' + remaining + ' माह अभी भी सुरक्षित (Locked) हैं।';
        this.state.auditErr = '';
      } else {
        this.state.auditErr = res.error;
      }
      this.renderCurrentPage();
    },

    saveLockDate() {
      const inp = document.getElementById('lock-date-input');
      const val = inp ? inp.value : '';
      const res = DB.setLockDate(val);
      if (res.success) {
        this.state.auditMsg = val ? 'Date-Lock updated! Entries on or before ' + formatDateDDMMYYYY(val) + ' are now protected.' : 'Date-Lock cleared.';
        this.state.auditErr = '';
      } else {
        this.state.auditErr = res.error;
      }
      this.renderCurrentPage();
    },

    clearLockDate() {
      const res = DB.setLockDate('');
      if (res.success) {
        this.state.auditMsg = 'Date-Lock cleared. All dates are unlocked.';
        this.state.auditErr = '';
      }
      this.renderCurrentPage();
    },

    renderAuditLog() {
      const lockDate = DB.getLockDate();
      const lockedMonths = DB.getLockedMonths();
      const fy = DB.getActiveFinancialYear();
      const logs = DB.getAuditLogs({ action: this.state.auditAction, search: this.state.auditSearch, limit: 250 });
      const actions = ['', 'MONTH_LOCKED', 'MONTH_UNLOCKED', 'CREATE_VOUCHER', 'UPDATE_VOUCHER', 'DELETE_VOUCHER', 'CREATE_ACCOUNT', 'UPDATE_ACCOUNT', 'UPDATE_OPENING_BALANCE', 'DELETE_ACCOUNT', 'UPDATE_SCHOOL_PROFILE', 'ACTIVATE_FINANCIAL_YEAR', 'CREATE_FINANCIAL_YEAR', 'TRANSFER_FINANCIAL_YEAR', 'LOCK_DATE_UPDATED'];

      // Build session months list (12 months from start of FY)
      const fyStart = fy ? fy.start_date : (todayISO().slice(0, 4) + '-04-01');
      const startYear = parseInt(fyStart.slice(0, 4), 10) || new Date().getFullYear();
      const startMonth = parseInt(fyStart.slice(5, 7), 10) || 4;
      const mNamesEn = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mNamesHi = ['', 'जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

      const monthCards = [];
      for (let i = 0; i < 12; i++) {
        let m = startMonth + i;
        let y = startYear;
        if (m > 12) { m -= 12; y += 1; }
        const mKey = y + '-' + String(m).padStart(2, '0');
        monthCards.push({
          key: mKey,
          labelEn: (mNamesEn[m] || m) + ' ' + y,
          labelHi: (mNamesHi[m] || m) + ' ' + y,
          isLocked: lockedMonths.includes(mKey)
        });
      }
      // Include any other locked month outside session
      lockedMonths.forEach(lm => {
        if (!monthCards.some(x => x.key === lm)) {
          const parts = lm.split('-');
          const mNum = parseInt(parts[1], 10);
          monthCards.push({
            key: lm,
            labelEn: (mNamesEn[mNum] || parts[1]) + ' ' + parts[0],
            labelHi: (mNamesHi[mNum] || parts[1]) + ' ' + parts[0],
            isLocked: true
          });
        }
      });

      const monthGridHtml = monthCards.map(m => {
        const coveredByCutoff = Boolean(lockDate && (m.key + '-01') <= lockDate);
        const cardStyle = m.isLocked
          ? '#DC2626;background:#FEF2F2;'
          : (coveredByCutoff ? '#D97706;background:#FFFBEB;' : '#141414;background:#fff;');
        const badgeHtml = m.isLocked
          ? '<span class="badge badge-red" style="font-size:9px;">🔒 LOCKED</span>'
          : (coveredByCutoff
            ? '<span class="badge badge-amber" style="font-size:9px;">🔒 CUTOFF</span>'
            : '<span class="badge badge-green" style="font-size:9px;">🔓 OPEN</span>');
        return '<div style="border:1px solid ' + cardStyle + 'padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">' +
          '  <div style="display:flex;justify-content:space-between;align-items:flex-start;">' +
          '    <div>' +
          '      <strong style="font-size:12px;color:#141414;">' + esc(m.labelEn) + '</strong>' +
          '      <div style="font-size:10px;color:#6B7280;">' + esc(m.labelHi) + ' (' + esc(m.key) + ')</div>' +
          (coveredByCutoff ? '<div style="font-size:9px;color:#92400E;font-weight:700;margin-top:2px;">Cutoff till ' + esc(formatDateDDMMYYYY(lockDate)) + '</div>' : '') +
          '    </div>' +
          badgeHtml +
          '  </div>' +
          '  <div>' +
          (m.isLocked
            ? '<button type="button" class="btn" style="width:100%;font-size:10px;padding:4px 6px;border-color:#DC2626;color:#B91C1C;font-weight:700;" onclick="App.unlockMonth(\'' + jsStr(m.key) + '\')">🔓 Unlock (केवल यह माह खोलें)</button>'
            : '<button type="button" class="btn btn-primary" style="width:100%;font-size:10px;padding:4px 6px;" onclick="App.lockMonth(\'' + jsStr(m.key) + '\')">🔒 Lock (यह माह लॉक करें)</button>') +
          '  </div>' +
          '</div>';
      }).join('');

      const rowsHtml = logs.length === 0
        ? '<tr><td colspan="5" style="padding:36px;text-align:center;opacity:0.5;font-style:italic;">No activity logs found.</td></tr>'
        : logs.map(l => {
          const isOpen = this.state.auditExpandedId === l.id;
          const hasDiff = l.old_value || l.new_value;
          return '<tr>' +
            '  <td class="font-mono" style="font-size:11px;white-space:nowrap;">' + esc(formatDateTimeDDMMYYYY(l.timestamp)) + '</td>' +
            '  <td><span class="badge ' + (l.action === 'MONTH_LOCKED' ? 'badge-red' : l.action === 'MONTH_UNLOCKED' ? 'badge-green' : 'badge-stone') + '">' + esc(l.action) + '</span></td>' +
            '  <td style="font-size:11px;opacity:0.75;">' + esc(l.entity_type || '-') + '</td>' +
            '  <td style="font-size:12px;">' + esc(l.summary || l.new_value || l.old_value || '-') + '</td>' +
            '  <td class="text-center">' + (hasDiff ? '<button type="button" class="btn" style="padding:3px 8px;font-size:10px;" onclick="App.state.auditExpandedId=' + (isOpen ? 'null' : l.id) + '; App.renderCurrentPage();">' + (isOpen ? 'Hide' : 'Details') + '</button>' : '-') + '</td>' +
            '</tr>' +
            (isOpen ? '<tr style="background:#FAF9F5;"><td colspan="5" style="padding:12px 18px;"><div class="grid-2" style="gap:12px;font-size:11px;">' +
              '<div><strong>Previous Value:</strong><pre class="font-mono" style="margin:4px 0 0;white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid rgba(20,20,20,0.2);padding:8px;">' + esc(l.old_value || '(none)') + '</pre></div>' +
              '<div><strong>New Value:</strong><pre class="font-mono" style="margin:4px 0 0;white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid rgba(20,20,20,0.2);padding:8px;">' + esc(l.new_value || '(none)') + '</pre></div>' +
              '</div></td></tr>' : '');
        }).join('');

      return '' +
        '<div class="page-header"><div><h2 class="page-title">Audit Log & Month Lock</h2><p class="page-subtitle">माह अनुसार एंट्री लॉक — किसी माह का लॉक हटाने पर केवल वही माह खुलेगा, बाकी सब सुरक्षित रहेंगे</p></div></div>' +
        (this.state.auditMsg ? '<div class="alert-box alert-success" style="display:flex;justify-content:space-between;"><span>' + esc(this.state.auditMsg) + '</span><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.state.auditMsg=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        (this.state.auditErr ? '<div class="alert-box alert-error" style="display:flex;justify-content:space-between;"><span>' + esc(this.state.auditErr) + '</span><button type="button" style="border:none;background:none;font-weight:700;" onclick="App.state.auditErr=\'\'; App.renderCurrentPage();">✕</button></div>' : '') +
        '<div class="card" style="margin-bottom:22px;">' +
        '  <div class="card-header" style="flex-wrap:wrap;gap:10px;">' +
        '    <h3 class="card-title">' + iconHtml('shieldCheck') + ' Month-Wise Entry Lock (माह अनुसार एंट्री लॉक)</h3>' +
        '    <span class="badge ' + (lockedMonths.length > 0 ? 'badge-red' : 'badge-green') + '">' +
        (lockedMonths.length > 0 ? lockedMonths.length + ' Months Locked' : 'All Months Open') + '</span>' +
        '  </div>' +
        '  <div style="padding:18px;">' +
        '    <p style="font-size:12px;margin:0 0 14px 0;opacity:0.85;">प्रत्येक माह को अलग-अलग लॉक या अनलॉक किया जा सकता है। <strong>लॉक हटाने पर केवल वही एक माह खुलेगा</strong> जिसकी क्लोजिंग आप एडिट करना चाहते हैं, बाकी सभी लॉक किए गए महीने पूरी तरह सुरक्षित (Locked) रहेंगे।</p>' +
        '    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(210px, 1fr));gap:10px;margin-bottom:16px;">' +
        monthGridHtml +
        '    </div>' +
        '    <div style="border-top:1px dashed #141414;padding-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
        '      <span style="font-size:11px;font-weight:700;">Date Cutoff Lock (पुरानी तारीख लॉक): ' + (lockDate ? '<strong class="font-mono text-red">' + esc(formatDateDDMMYYYY(lockDate)) + '</strong>' : '<span style="color:#059669;">Inactive</span>') + '</span>' +
        '      <div style="display:flex;gap:6px;align-items:center;">' +
        '        ' + this.dateInputHtml({ id: 'lock-date-input', value: lockDate, className: 'input font-mono', style: 'padding:4px 8px;font-size:11px;width:130px;', required: false }) +
        '        <button type="button" class="btn btn-primary" style="padding:5px 10px;font-size:10px;" onclick="App.saveLockDate()">Set Date Lock</button>' +
        (lockDate ? '<button type="button" class="btn" style="padding:5px 10px;font-size:10px;" onclick="App.clearLockDate()">Clear</button>' : '') +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</div>' +
        '<div class="card">' +
        '  <div class="card-header" style="flex-wrap:wrap;gap:10px;">' +
        '    <h3 class="card-title">Activity History (' + logs.length + ')</h3>' +
        '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '      <select class="select" onchange="App.state.auditAction=this.value; App.renderCurrentPage();">' +
        actions.map(a => '<option value="' + esc(a) + '" ' + (this.state.auditAction === a ? 'selected' : '') + '>' + (a || 'All Actions') + '</option>').join('') +
        '      </select>' +
        '      <input type="text" class="input" placeholder="Search logs..." value="' + esc(this.state.auditSearch) + '" onchange="App.state.auditSearch=this.value; App.renderCurrentPage();" />' +
        '    </div>' +
        '  </div>' +
        '  <div style="overflow:auto;"><table class="ledger-table"><thead><tr><th style="width:165px;">Timestamp</th><th style="width:160px;">Action</th><th style="width:110px;">Entity</th><th>Summary</th><th class="text-center" style="width:90px;">Diff</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
        '</div>';
    }
  };

  window.numberToWordsINR = numberToWordsINR;
  window.DB = DB;
  window.App = App;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})();
