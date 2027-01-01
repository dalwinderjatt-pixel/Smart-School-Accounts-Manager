import React, { useState, useEffect } from 'react';
import { Lock, Unlock, ShieldCheck, RefreshCw, Search, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../utils/dateUtils';
import DateInput from '../components/DateInput';
import { notifyLocalDataChanged } from '../lib/drive';

interface AuditRow {
  id: number;
  action: string;
  entity_type: string | null;
  record_id: number | null;
  summary: string | null;
  old_value: string | null;
  new_value: string | null;
  timestamp: string;
}

interface MonthItem {
  key: string; // YYYY-MM
  nameEn: string;
  nameHi: string;
  year: number;
}

const HINDI_MONTHS: Record<string, string> = {
  '01': 'जनवरी',
  '02': 'फरवरी',
  '03': 'मार्च',
  '04': 'अप्रैल',
  '05': 'मई',
  '06': 'जून',
  '07': 'जुलाई',
  '08': 'अगस्त',
  '09': 'सितंबर',
  '10': 'अक्टूबर',
  '11': 'नवंबर',
  '12': 'दिसंबर',
};

const ENGLISH_MONTHS: Record<string, string> = {
  '01': 'January',
  '02': 'February',
  '03': 'March',
  '04': 'April',
  '05': 'May',
  '06': 'June',
  '07': 'July',
  '08': 'August',
  '09': 'September',
  '10': 'October',
  '11': 'November',
  '12': 'December',
};

export default function AuditLog() {
  const [lockedMonths, setLockedMonths] = useState<string[]>([]);
  const [lockDate, setLockDate] = useState('');
  const [customMonth, setCustomMonth] = useState('');
  const [lockInput, setLockInput] = useState('');
  const [lockMsg, setLockMsg] = useState('');
  const [savingLock, setSavingLock] = useState(false);
  const [showDateLockAdv, setShowDateLockAdv] = useState(false);

  const [activeFy, setActiveFy] = useState<{ id: number; name: string; start_date: string; end_date: string } | null>(null);

  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadLocks = () => {
    fetch('/api/security/locks')
      .then(r => r.json())
      .then(d => {
        setLockedMonths(Array.isArray(d?.locked_months) ? d.locked_months : []);
        const dVal = d?.locked_before_date || '';
        setLockDate(dVal);
        setLockInput(dVal);
      })
      .catch(() => {
        // Fallback to legacy endpoint if /api/security/locks fails
        fetch('/api/security/lock-date')
          .then(r => r.json())
          .then(d => {
            const val = d?.locked_before_date || '';
            setLockDate(val);
            setLockInput(val);
          })
          .catch(console.error);
      });
  };

  const loadActiveFy = () => {
    fetch('/api/financial-years/active')
      .then(r => r.json())
      .then(data => {
        if (data && data.start_date) setActiveFy(data);
      })
      .catch(console.error);
  };

  const loadLogs = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (actionFilter) params.set('action', actionFilter);
    if (search.trim()) params.set('search', search.trim());
    params.set('limit', '250');
    fetch(`/api/audit-logs?${params.toString()}`)
      .then(r => r.json())
      .then(rows => {
        if (Array.isArray(rows)) setLogs(rows);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLocks();
    loadActiveFy();
    loadLogs();
  }, []);

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  // Generate 12 months for active session (e.g. 2026-04 to 2027-03)
  const getSessionMonths = (): MonthItem[] => {
    const list: MonthItem[] = [];
    const fyStart = activeFy?.start_date || `${new Date().getFullYear()}-04-01`;
    const startYear = parseInt(fyStart.slice(0, 4), 10) || new Date().getFullYear();
    const startMonth = parseInt(fyStart.slice(5, 7), 10) || 4;

    for (let i = 0; i < 12; i++) {
      let m = startMonth + i;
      let y = startYear;
      if (m > 12) {
        m -= 12;
        y += 1;
      }
      const mStr = String(m).padStart(2, '0');
      const key = `${y}-${mStr}`;
      list.push({
        key,
        year: y,
        nameEn: `${ENGLISH_MONTHS[mStr]} ${y}`,
        nameHi: `${HINDI_MONTHS[mStr]} ${y}`,
      });
    }

    // Also include any locked months that might be outside this 12-month span
    lockedMonths.forEach(lm => {
      if (!list.some(x => x.key === lm) && /^\d{4}-\d{2}$/.test(lm)) {
        const [yStr, mStr] = lm.split('-');
        const y = parseInt(yStr, 10);
        list.push({
          key: lm,
          year: y,
          nameEn: `${ENGLISH_MONTHS[mStr] || mStr} ${y}`,
          nameHi: `${HINDI_MONTHS[mStr] || mStr} ${y}`,
        });
      }
    });

    return list;
  };

  // Lock a single month
  const handleLockMonth = async (monthKey: string) => {
    setSavingLock(true);
    setLockMsg('');
    try {
      const res = await fetch('/api/security/lock-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: monthKey }),
      });
      const data = await res.json();
      if (data.success) {
        setLockedMonths(data.locked_months || []);
        const [y, m] = monthKey.split('-');
        const mLabel = `${ENGLISH_MONTHS[m] || m} ${y} (${HINDI_MONTHS[m] || ''})`;
        setLockMsg(`🔒 ${mLabel} को सफलतापूर्वक लॉक (Lock) कर दिया गया है। इस माह में अब कोई बदलाव नहीं हो सकेगा।`);
        loadLogs();
        notifyLocalDataChanged();
      } else {
        setLockMsg(data.error || 'Failed to lock month');
      }
    } catch {
      setLockMsg('Error locking month');
    } finally {
      setSavingLock(false);
    }
  };

  // Unlock ONLY this single month — preserving all other locked months!
  const handleUnlockMonth = async (monthKey: string) => {
    setSavingLock(true);
    setLockMsg('');
    try {
      const res = await fetch('/api/security/unlock-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: monthKey }),
      });
      const data = await res.json();
      if (data.success) {
        setLockedMonths(data.locked_months || []);
        const [y, m] = monthKey.split('-');
        const mLabel = `${ENGLISH_MONTHS[m] || m} ${y} (${HINDI_MONTHS[m] || ''})`;
        const remainingCount = (data.locked_months || []).length;
        const activeCutoff = data.locked_before_date ?? lockDate;
        const monthEndCovered = Boolean(activeCutoff && `${monthKey}-01` <= activeCutoff);
        setLockMsg(
          monthEndCovered
            ? `🔓 केवल ${mLabel} का मासिक लॉक हटाया गया है! अन्य सभी ${remainingCount} माह अभी भी सुरक्षित (Locked) हैं। (नोट: Advanced Date Cutoff Lock ${formatDateDDMMYYYY(activeCutoff)} अभी सक्रिय है जो इस माह की कुछ/सभी तारीखों को लॉक रख सकता है।)`
            : `🔓 केवल ${mLabel} का लॉक हटाया गया है! अन्य सभी ${remainingCount} माह अभी भी सुरक्षित (Locked) हैं।`
        );
        loadLogs();
        notifyLocalDataChanged();
      } else {
        setLockMsg(data.error || 'Failed to unlock month');
      }
    } catch {
      setLockMsg('Error unlocking month');
    } finally {
      setSavingLock(false);
    }
  };

  const saveLockDate = async (newDate: string) => {
    setSavingLock(true);
    setLockMsg('');
    try {
      const res = await fetch('/api/security/lock-date', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locked_before_date: newDate }),
      });
      const data = await res.json();
      if (data.success) {
        setLockDate(data.locked_before_date || '');
        setLockInput(data.locked_before_date || '');
        setLockMsg(
          data.locked_before_date
            ? `Date-Lock enabled: ${formatDateDDMMYYYY(data.locked_before_date)} तक की सभी एंट्री अब सुरक्षित (Lock) हैं।`
            : 'Date-Lock हटा दिया गया है — अब सभी तारीखों में बदलाव संभव है।'
        );
        loadLogs();
        notifyLocalDataChanged();
      } else {
        setLockMsg(data.error || 'Failed to update lock date');
      }
    } catch {
      setLockMsg('Error saving lock date');
    } finally {
      setSavingLock(false);
    }
  };

  const getBadge = (action: string) => {
    if (action.includes('DELETE')) return 'bg-red-100 text-red-800 border-red-300';
    if (action.includes('CREATE')) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    if (action.includes('MONTH_LOCKED')) return 'bg-red-100 text-red-900 border-red-400 font-bold';
    if (action.includes('MONTH_UNLOCKED')) return 'bg-emerald-100 text-emerald-900 border-emerald-400 font-bold';
    if (action.includes('LOCK')) return 'bg-amber-100 text-amber-900 border-amber-400';
    if (action.includes('FY_')) return 'bg-purple-100 text-purple-800 border-purple-300';
    return 'bg-blue-100 text-blue-800 border-blue-300';
  };

  const fmtDateTime = (iso: string) => {
    return formatDateTimeDDMMYYYY(iso);
  };

  const sessionMonths = getSessionMonths();

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Audit Log &amp; Month Lock</h2>
          <p className="text-sm opacity-60 italic text-[#141414]">
            माह अनुसार एंट्री लॉक करें — किसी माह का लॉक हटाने पर केवल वही माह खुलेगा, बाकी सब सुरक्षित रहेंगे
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadLocks();
            loadLogs();
          }}
          className="flex items-center gap-1.5 px-4 py-2 border border-[#141414] bg-white text-xs font-bold uppercase tracking-wider hover:bg-[#EAE9E4] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* MONTH-WISE ENTRY LOCK PANEL */}
      <div className="bg-white border-2 border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#141414]/15">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#141414]" />
              <h3 className="text-sm font-bold uppercase tracking-widest text-[#141414]">
                Month-Wise Entry Lock (माह अनुसार एंट्री लॉक)
              </h3>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 border ${lockedMonths.length > 0 ? 'bg-red-100 text-red-900 border-red-300' : 'bg-emerald-100 text-emerald-900 border-emerald-300'}`}>
                {lockedMonths.length > 0 ? `${lockedMonths.length} Months Locked` : 'All Months Unlocked'}
              </span>
            </div>
            <p className="text-xs text-gray-700 max-w-3xl leading-relaxed">
              प्रत्येक माह को अलग-अलग लॉक या अनलॉक किया जा सकता है। <strong>लॉक हटाने पर केवल वही एक माह खुलेगा</strong> जिसकी क्लोजिंग आप एडिट करना चाहते हैं, बाकी सभी लॉक किए गए महीने पूरी तरह सुरक्षित (Locked) रहेंगे।
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              type="month"
              value={customMonth}
              onChange={e => setCustomMonth(e.target.value)}
              className="border border-[#141414] px-3 py-1.5 text-xs font-mono bg-[#FCFBF7]"
              title="Select custom month to lock/unlock"
            />
            {customMonth && (
              lockedMonths.includes(customMonth) ? (
                <button
                  type="button"
                  disabled={savingLock}
                  onClick={() => handleUnlockMonth(customMonth)}
                  className="flex items-center gap-1 px-3 py-1.5 border border-emerald-700 bg-emerald-50 text-emerald-800 text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 hover:text-white transition-colors cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock {customMonth}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingLock}
                  onClick={() => handleLockMonth(customMonth)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-[#141414] text-white text-xs font-bold uppercase tracking-wider hover:opacity-90 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock {customMonth}</span>
                </button>
              )
            )}
          </div>
        </div>

        {lockMsg && (
          <div className="mt-4 bg-[#FAF9F5] border-l-4 border-[#141414] px-4 py-2.5 text-xs font-bold text-[#141414]">
            {lockMsg}
          </div>
        )}

        {/* MONTHS GRID */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {sessionMonths.map(m => {
            const isLocked = lockedMonths.includes(m.key);
            const coveredByCutoff = Boolean(lockDate && `${m.key}-01` <= lockDate);
            return (
              <div
                key={m.key}
                className={`border p-3 flex flex-col justify-between transition-all ${
                  isLocked
                    ? 'border-red-500 bg-red-50/50 shadow-[3px_3px_0px_#EF4444]'
                    : coveredByCutoff
                      ? 'border-amber-500 bg-amber-50/40'
                      : 'border-[#141414]/20 bg-[#FAF9F5] hover:border-[#141414]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#141414]">{m.nameEn}</div>
                      <div className="text-[11px] text-gray-500 font-medium">{m.nameHi}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 border ${
                        isLocked
                          ? 'bg-red-600 text-white border-red-700'
                          : coveredByCutoff
                            ? 'bg-amber-100 text-amber-900 border-amber-400'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>LOCKED</span>
                        </>
                      ) : coveredByCutoff ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>CUTOFF</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-2.5 h-2.5" />
                          <span>OPEN</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-gray-400 mt-1">{m.key}</div>
                  {coveredByCutoff && (
                    <div className="text-[10px] text-amber-800 font-medium mt-1">
                      Cutoff lock active till {formatDateDDMMYYYY(lockDate)}
                    </div>
                  )}
                </div>

                <div className="mt-3 pt-2 border-t border-[#141414]/10">
                  {isLocked ? (
                    <button
                      type="button"
                      disabled={savingLock}
                      onClick={() => handleUnlockMonth(m.key)}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white border border-red-600 text-red-700 hover:bg-red-600 hover:text-white text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-[2px_2px_0px_rgba(220,38,38,0.2)]"
                      title={`केवल ${m.nameEn} का लॉक हटाएं`}
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Unlock Month (केवल यह माह खोलें)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingLock}
                      onClick={() => handleLockMonth(m.key)}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-[#141414] text-white hover:bg-black text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                      title={`${m.nameEn} को लॉक करें`}
                    >
                      <Lock className="w-3 h-3" />
                      <span>Lock Month (यह माह लॉक करें)</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ADVANCED DATE-CUTOFF LOCK ACCORDION */}
        <div className="mt-6 pt-4 border-t border-[#141414]/10">
          <button
            type="button"
            onClick={() => setShowDateLockAdv(!showDateLockAdv)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-700 hover:text-black cursor-pointer"
          >
            <span>Advanced: Continuous Date Cutoff Lock ({lockDate ? `Active: ${formatDateDDMMYYYY(lockDate)}` : 'Inactive'})</span>
            {showDateLockAdv ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showDateLockAdv && (
            <div className="mt-3 p-4 bg-[#FCFBF7] border border-[#141414]/20 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold">Cutoff Date Lock (पुरानी तारीख सुरक्षा):</div>
                <div className="text-gray-600 text-[11px]">
                  यदि आप किसी विशेष तारीख तक की सभी एंट्रियां एक साथ लॉक करना चाहते हैं तो यहाँ तारीख दर्ज करें।
                </div>
              </div>
              <div className="flex items-center gap-2">
                <DateInput
                  value={lockInput}
                  onChange={setLockInput}
                  className="border border-[#141414] px-3 py-1.5 text-xs font-mono bg-white w-36"
                />
                <button
                  type="button"
                  disabled={savingLock || !lockInput}
                  onClick={() => saveLockDate(lockInput)}
                  className="px-3 py-1.5 bg-[#141414] text-white font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Set Date Lock
                </button>
                {lockDate && (
                  <button
                    type="button"
                    disabled={savingLock}
                    onClick={() => saveLockDate('')}
                    className="px-3 py-1.5 border border-red-600 text-red-700 bg-white font-bold uppercase tracking-wider hover:bg-red-600 hover:text-white cursor-pointer"
                  >
                    Clear Date Lock
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AUDIT LOG TABLE */}
      <div className="flex-1 bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] flex flex-col overflow-hidden">
        <div className="bg-[#EAE9E4] border-b border-[#141414] px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
            <ShieldCheck className="w-4 h-4" />
            <span>Activity History ({logs.length} Events)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={actionFilter}
              onChange={e => setActionFilter(e.target.value)}
              className="border border-[#141414] bg-white px-2.5 py-1.5 text-xs font-mono"
            >
              <option value="">All Actions</option>
              <option value="MONTH_LOCKED">Month Locked</option>
              <option value="MONTH_UNLOCKED">Month Unlocked</option>
              <option value="VOUCHER_CREATED">Voucher Created</option>
              <option value="VOUCHER_UPDATED">Voucher Updated</option>
              <option value="VOUCHER_DELETED">Voucher Deleted</option>
              <option value="ACCOUNT_CREATED">Account Created</option>
              <option value="ACCOUNT_UPDATED">Account Updated</option>
              <option value="OPENING_BALANCE_UPDATED">Opening Balance</option>
              <option value="ACCOUNT_DELETED">Account Deleted</option>
              <option value="LOCKED_MONTHS_UPDATED">Locked Months Updated</option>
              <option value="LOCK_DATE_UPDATED">Date Lock Changed</option>
              <option value="SCHOOL_PROFILE_UPDATED">School Profile</option>
              <option value="FY_ACTIVATED">FY Activated</option>
              <option value="FY_TRANSFERRED">FY Transferred</option>
            </select>
            <div className="flex items-center border border-[#141414] bg-white px-2">
              <Search className="w-3.5 h-3.5 opacity-50" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') loadLogs(); }}
                placeholder="Search voucher/account..."
                className="px-2 py-1.5 text-xs focus:outline-none w-48"
              />
            </div>
            <button
              type="button"
              onClick={loadLogs}
              className="px-3 py-1.5 bg-[#141414] text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
            >
              Go
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-[#F2F1ED]">
              <tr className="border-b border-[#141414] text-[10px] font-bold uppercase tracking-widest">
                <th className="py-2.5 px-4 text-left border-r border-[#141414]/10 w-44">Date &amp; Time</th>
                <th className="py-2.5 px-4 text-left border-r border-[#141414]/10 w-44">Action</th>
                <th className="py-2.5 px-4 text-left border-r border-[#141414]/10">Summary</th>
                <th className="py-2.5 px-4 text-center w-24">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414]/10">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center italic opacity-50">Loading audit logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center italic opacity-50">
                    No activity recorded yet. New entries, edits, deletions, and lock changes will appear here automatically.
                  </td>
                </tr>
              ) : (
                logs.map(row => (
                  <React.Fragment key={row.id}>
                    <tr className="hover:bg-[#FAF9F5]">
                      <td className="py-2.5 px-4 border-r border-[#141414]/10 font-mono text-[11px] whitespace-nowrap">
                        {fmtDateTime(row.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 border-r border-[#141414]/10">
                        <span className={`inline-block px-2 py-0.5 border text-[9px] font-bold uppercase tracking-wider ${getBadge(row.action)}`}>
                          {row.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 border-r border-[#141414]/10 font-medium text-[#141414]">
                        {row.summary || `${row.action}${row.record_id ? ` #${row.record_id}` : ''}`}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {(row.old_value || row.new_value) ? (
                          <button
                            type="button"
                            onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                            className="text-[10px] font-bold uppercase tracking-wider text-blue-700 hover:underline cursor-pointer"
                          >
                            {expandedId === row.id ? 'Hide' : 'View'}
                          </button>
                        ) : (
                          <span className="opacity-30">-</span>
                        )}
                      </td>
                    </tr>
                    {expandedId === row.id && (
                      <tr className="bg-[#F9F9F8]">
                        <td colSpan={4} className="px-6 py-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px]">
                            {row.old_value && (
                              <div>
                                <div className="font-bold uppercase tracking-wider text-[9px] text-red-700 mb-1">Previous Value</div>
                                <pre className="bg-white border border-gray-300 p-2 overflow-auto max-h-40 font-mono text-[10px] whitespace-pre-wrap">{row.old_value}</pre>
                              </div>
                            )}
                            {row.new_value && (
                              <div>
                                <div className="font-bold uppercase tracking-wider text-[9px] text-emerald-700 mb-1">New Value</div>
                                <pre className="bg-white border border-gray-300 p-2 overflow-auto max-h-40 font-mono text-[10px] whitespace-pre-wrap">{row.new_value}</pre>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
