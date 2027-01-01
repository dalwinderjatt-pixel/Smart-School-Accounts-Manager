import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Download, ExternalLink, X, Eye, CheckCircle2 } from 'lucide-react';
import { buildFullPrintableHtml, openPrintWindow, downloadPrintableHtml } from '../utils/printUtils';
import {
  fetchSchoolProfile,
  getCachedSchoolProfile,
  getPrintSignPrefs,
  savePrintSignPrefs,
  SchoolProfile,
} from '../utils/schoolProfile';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  elementId: string;
  fileName?: string;
  reportDate?: string;
  defaultSignatures?: {
    includePreparedBy?: boolean;
    includeAccountant?: boolean;
    includePrincipal?: boolean;
    includeManager?: boolean;
  };
}

export default function PrintModal({
  isOpen,
  onClose,
  title,
  subtitle,
  elementId,
  fileName = 'register-report',
  reportDate,
  defaultSignatures,
}: PrintModalProps) {
  const [downloaded, setDownloaded] = useState(false);
  const [printNotice, setPrintNotice] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [school, setSchool] = useState<SchoolProfile>(() => getCachedSchoolProfile());
  const [includePreparedBy, setIncludePreparedBy] = useState(() =>
    defaultSignatures?.includePreparedBy ?? Boolean(getPrintSignPrefs().includePreparedBy)
  );
  const [includeAccountant, setIncludeAccountant] = useState(() =>
    defaultSignatures?.includeAccountant ?? Boolean(getPrintSignPrefs().includeAccountant)
  );
  const [includePrincipal, setIncludePrincipal] = useState(() =>
    defaultSignatures?.includePrincipal ?? getPrintSignPrefs().includePrincipal
  );
  const [includeManager, setIncludeManager] = useState(() =>
    defaultSignatures?.includeManager ?? getPrintSignPrefs().includeManager
  );
  const [preparedByName, setPreparedByName] = useState('');
  const [accountantName, setAccountantName] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [managerName, setManagerName] = useState('');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [compact, setCompact] = useState(false);
  const [includeDevCredit, setIncludeDevCredit] = useState(() => Boolean(getPrintSignPrefs().includeDevCredit));
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const isInIframe = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setDownloaded(false);
      setPrintNotice('');
      return;
    }
    setShowPreview(true);
    setPrintNotice('');
    const prefs = getPrintSignPrefs();
    const effPrepared = defaultSignatures?.includePreparedBy ?? Boolean(prefs.includePreparedBy);
    const effAccountant = defaultSignatures?.includeAccountant ?? Boolean(prefs.includeAccountant);
    const effPrincipal = defaultSignatures?.includePrincipal ?? prefs.includePrincipal;
    const effManager = defaultSignatures?.includeManager ?? prefs.includeManager;
    setIncludePreparedBy(effPrepared);
    setIncludeAccountant(effAccountant);
    setIncludePrincipal(effPrincipal);
    setIncludeManager(effManager);
    setIncludeDevCredit(Boolean(prefs.includeDevCredit));
    fetchSchoolProfile().then(profile => {
      setSchool(profile);
      const nextPrep = prefs.preparedByName !== undefined ? prefs.preparedByName : '';
      const nextAcc = prefs.accountantName !== undefined ? prefs.accountantName : (profile.accountant_name || '');
      const nextP = prefs.principalName !== undefined ? prefs.principalName : (profile.principal_name || '');
      const nextM = prefs.managerName !== undefined ? prefs.managerName : (profile.manager_name || '');
      setPreparedByName(nextPrep);
      setAccountantName(nextAcc);
      setPrincipalName(nextP);
      setManagerName(nextM);
      savePrintSignPrefs({
        includePreparedBy: effPrepared,
        includeAccountant: effAccountant,
        includePrincipal: effPrincipal,
        includeManager: effManager,
        preparedByName: nextPrep,
        accountantName: nextAcc,
        principalName: nextP,
        managerName: nextM,
        includeDevCredit: Boolean(prefs.includeDevCredit),
      });
    });
  }, [isOpen, defaultSignatures]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const syncSignPrefs = (next: {
    includePreparedBy: boolean;
    includeAccountant: boolean;
    includePrincipal: boolean;
    includeManager: boolean;
    preparedByName: string;
    accountantName: string;
    principalName: string;
    managerName: string;
  }) => {
    setIncludePreparedBy(next.includePreparedBy);
    setIncludeAccountant(next.includeAccountant);
    setIncludePrincipal(next.includePrincipal);
    setIncludeManager(next.includeManager);
    setPreparedByName(next.preparedByName);
    setAccountantName(next.accountantName);
    setPrincipalName(next.principalName);
    setManagerName(next.managerName);
    savePrintSignPrefs({ ...next, includeDevCredit });
  };

  const signOptions = useMemo(
    () => ({
      includePreparedBy,
      includeAccountant,
      includePrincipal,
      includeManager,
      preparedByName: preparedByName.trim(),
      accountantName: accountantName.trim(),
      principalName: principalName.trim(),
      managerName: managerName.trim(),
      includeDevCredit,
    }),
    [
      includePreparedBy,
      includeAccountant,
      includePrincipal,
      includeManager,
      preparedByName,
      accountantName,
      principalName,
      managerName,
      includeDevCredit,
    ]
  );

  const previewHtml = useMemo(() => {
    if (!isOpen || !showPreview) return '';
    return buildFullPrintableHtml(elementId, title, {
      autoPrint: false,
      hideToolbar: true,
      schoolName: school.name,
      signatures: signOptions,
      orientation,
      compact,
      includeDevCredit,
      reportDate,
    });
  }, [isOpen, showPreview, elementId, title, school.name, signOptions, orientation, compact, includeDevCredit, reportDate]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleDirectPrint = () => {
    setPrintNotice('');
    // Ensure live #print-area footer reflects exact selected signatures & names before printing
    savePrintSignPrefs(signOptions);

    // Inside an embedded iframe (like mobile/preview frame), window.print() is often silently blocked.
    // Opening the printable document in a top-level tab synchronously on click triggers the native print dialog reliably.
    if (isInIframe) {
      const ok = openPrintWindow(elementId, title, {
        schoolName: school.name,
        signatures: signOptions,
        orientation,
        compact,
        includeDevCredit,
        reportDate,
      });
      if (ok) {
        setPrintNotice(
          'प्रिंट डायलॉग नई टैब में खोला गया है। अगर ब्राउज़र पॉपअप ब्लॉक करे तो "Save HTML" बटन दबाएं।'
        );
      } else {
        handleDownload();
        setPrintNotice('प्रिंट फाइल डाउनलोड कर दी गई है — उसे खोलकर प्रिंट/PDF करें।');
      }
      return;
    }

    // Top-level browser or Electron desktop app: invoke print synchronously within user click gesture
    try {
      const frameWin = showPreview ? previewIframeRef.current?.contentWindow : null;
      if (frameWin) {
        frameWin.focus();
        frameWin.print();
      } else {
        window.focus();
        window.print();
      }
    } catch {
      try {
        window.focus();
        window.print();
      } catch {
        setPrintNotice(
          'ब्राउज़र ने डायरेक्ट प्रिंट ब्लॉक किया है। कृपया "New Tab" या "Save HTML" बटन का उपयोग करें।'
        );
      }
    }
  };

  const handleOpenWindow = () => {
    const ok = openPrintWindow(elementId, title, {
      schoolName: school.name,
      signatures: signOptions,
      orientation,
      compact,
      includeDevCredit,
      reportDate,
    });
    if (!ok) {
      handleDownload();
      setPrintNotice('Popup ब्लॉक था, इसलिए प्रिंट फाइल डाउनलोड कर दी गई है — उसे खोलकर Ctrl+P दबाएं।');
    } else if (isInIframe) {
      setPrintNotice('नई टैब में प्रिंट पेज खोला गया है। अगर टैब ब्लॉक हो तो "Save HTML" दबाएं।');
    }
  };

  const handleDownload = () => {
    downloadPrintableHtml(elementId, title, fileName, {
      schoolName: school.name,
      signatures: signOptions,
      orientation,
      compact,
      includeDevCredit,
      reportDate,
    });
    setDownloaded(true);
    setPrintNotice('प्रिंट फाइल (.html) डाउनलोड हो गई है — इसे डबल-क्लिक करके खोलें और Ctrl+P से प्रिंट/PDF सेव करें।');
    setTimeout(() => setDownloaded(false), 3000);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 md:p-6 no-print"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border-2 border-[#141414] shadow-[12px_12px_0px_rgba(20,20,20,1)] w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-[#EAE9E4] border-b-2 border-[#141414] px-5 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-[#141414] text-white p-1.5 rounded-xs shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-base font-bold uppercase tracking-wider text-[#141414] truncate">
                Print Preview & Export ({title})
              </h3>
              <p className="text-[10px] uppercase tracking-widest text-[#141414] opacity-60 truncate">
                {school.name}{subtitle ? ` • ${subtitle}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-[#141414] hover:text-white transition-colors border border-transparent hover:border-[#141414] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Bar: Signatures + Actions */}
        <div className="bg-[#FAF9F5] border-b border-[#141414] px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePreparedBy}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy: e.target.checked,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName,
                  })
                }
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Prepared By</span>
            </label>
            {includePreparedBy && (
              <input
                type="text"
                value={preparedByName}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName: e.target.value,
                    accountantName,
                    principalName,
                    managerName,
                  })
                }
                placeholder="Prepared By Name"
                className="border border-[#141414]/30 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#141414] w-32"
              />
            )}

            <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAccountant}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant: e.target.checked,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName,
                  })
                }
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Accountant Sign</span>
            </label>
            {includeAccountant && (
              <input
                type="text"
                value={accountantName}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName: e.target.value,
                    principalName,
                    managerName,
                  })
                }
                placeholder="Accountant Name"
                className="border border-[#141414]/30 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#141414] w-32"
              />
            )}

            <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePrincipal}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal: e.target.checked,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName,
                  })
                }
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Principal Sign</span>
            </label>
            {includePrincipal && (
              <input
                type="text"
                value={principalName}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName: e.target.value,
                    managerName,
                  })
                }
                placeholder="Principal Name"
                className="border border-[#141414]/30 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#141414] w-32"
              />
            )}

            <label className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeManager}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager: e.target.checked,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName,
                  })
                }
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Manager Sign</span>
            </label>
            {includeManager && (
              <input
                type="text"
                value={managerName}
                onChange={e =>
                  syncSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName: e.target.value,
                  })
                }
                placeholder="Manager Name"
                className="border border-[#141414]/30 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#141414] w-32"
              />
            )}
            <label className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#141414] cursor-pointer select-none border-l border-[#141414]/20 pl-3">
              <input
                type="checkbox"
                checked={compact}
                onChange={e => setCompact(e.target.checked)}
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Compact Fit (अधिक एंट्री)</span>
            </label>

            <label
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141414] cursor-pointer select-none border-l border-[#141414]/20 pl-3"
              title="Include 'Designed and Developed by : Mr. Dalwinder Singh' on this print"
            >
              <input
                type="checkbox"
                checked={includeDevCredit}
                onChange={e => {
                  const checked = e.target.checked;
                  setIncludeDevCredit(checked);
                  savePrintSignPrefs({
                    includePreparedBy,
                    includeAccountant,
                    includePrincipal,
                    includeManager,
                    preparedByName,
                    accountantName,
                    principalName,
                    managerName,
                    includeDevCredit: checked,
                  });
                }}
                className="w-4 h-4 accent-[#141414] cursor-pointer"
              />
              <span>Designed &amp; Developed by Mr. Dalwinder Singh</span>
            </label>

            <select
              value={orientation}
              onChange={e => setOrientation(e.target.value === 'portrait' ? 'portrait' : 'landscape')}
              className="border border-[#141414]/40 bg-white px-2 py-1 text-xs font-bold uppercase tracking-wider cursor-pointer"
              title="Page Orientation"
            >
              <option value="landscape">Landscape (A4)</option>
              <option value="portrait">Portrait (A4)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPreview(p => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border border-[#141414] text-xs font-bold uppercase tracking-wider cursor-pointer ${
                showPreview ? 'bg-[#EAE9E4] text-[#141414]' : 'bg-white text-[#141414] hover:bg-[#F2F1ED]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showPreview ? 'Hide Preview' : 'Show Preview'}</span>
            </button>
            <button
              type="button"
              onClick={handleDirectPrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-wider hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Now</span>
            </button>
            <button
              type="button"
              onClick={handleOpenWindow}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-blue-800 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>New Tab</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-green-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-green-800 cursor-pointer"
            >
              {downloaded ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloaded ? 'Saved!' : 'Save HTML'}</span>
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="bg-amber-50 border-b border-amber-300 px-5 py-2 text-xs text-amber-900 font-medium shrink-0">
            {printNotice}
          </div>
        )}

        {/* Live Print Preview Pane */}
        <div className="flex-1 bg-[#D7D5CC] overflow-auto p-4 min-h-[420px]">
          {showPreview ? (
            <div className="bg-white shadow-lg border border-[#141414] w-full h-full min-h-[520px] flex flex-col">
              <div className="bg-[#141414] text-white px-3 py-1 text-[10px] font-mono uppercase tracking-widest flex flex-wrap justify-between items-center gap-2">
                <span>
                  Live Print Preview (A4 {orientation === 'portrait' ? 'Portrait' : 'Landscape'}{compact ? ' • Compact' : ''}) — Multi-Page Auto Header
                </span>
                <span>
                  {includePreparedBy ? '✓ Prepared By' : '— Prepared By'} &nbsp;|&nbsp;{' '}
                  {includeAccountant ? '✓ Accountant' : '— Accountant'} &nbsp;|&nbsp;{' '}
                  {includePrincipal ? '✓ Principal' : '— Principal'} &nbsp;|&nbsp;{' '}
                  {includeManager ? '✓ Manager' : '— Manager'}
                </span>
              </div>
              <iframe
                ref={previewIframeRef}
                title="Print Preview"
                srcDoc={previewHtml}
                className="w-full flex-1 min-h-[500px] border-0 bg-white"
              />
            </div>
          ) : (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center bg-white border border-[#141414] p-8">
              <Eye className="w-10 h-10 text-[#141414]/40 mb-3" />
              <p className="font-serif text-lg italic text-[#141414]">Print Preview Hidden</p>
              <button
                type="button"
                onClick={() => setShowPreview(true)}
                className="mt-4 px-5 py-2 bg-[#141414] text-white text-xs font-bold uppercase tracking-widest cursor-pointer"
              >
                Show Live Preview
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
