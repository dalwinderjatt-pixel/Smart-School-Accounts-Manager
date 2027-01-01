import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, AlertCircle, ArrowRight, X, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';

export interface OverdrawnAccount {
  id: number;
  code: string;
  name: string;
  is_cash: boolean;
  is_bank: boolean;
  group_name: string;
  balance: number;
  deficit: number;
  issueType: 'CASH_DEFICIT' | 'BANK_OVERDRAFT' | 'NEGATIVE_ASSET';
}

export default function OverdraftWarningBanner() {
  const [data, setData] = useState<{
    hasOverdraft: boolean;
    count: number;
    accounts: OverdrawnAccount[];
  }>({
    hasOverdraft: false,
    count: 0,
    accounts: []
  });

  const [isExpanded, setIsExpanded] = useState(false);
  const [isDismissedTemporarily, setIsDismissedTemporarily] = useState(false);
  const location = useLocation();

  const fetchOverdraftStatus = async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/accounts/overdrawn', { signal });
      if (!res.ok) return;
      const result = await res.json();
      if (result && typeof result.hasOverdraft === 'boolean') {
        setData(result);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      // Gracefully log warning instead of crashing or polluting console.error on transient network hiccups
      console.warn('Notice loading overdraft status:', err?.message || err);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchOverdraftStatus(controller.signal);
    // Re-check periodically every 30 seconds
    const interval = setInterval(() => {
      fetchOverdraftStatus();
    }, 30000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [location.pathname]);

  // If no negative balance / overdraft exists, don't show anything
  if (!data.hasOverdraft || data.accounts.length === 0) {
    return null;
  }

  // If user minimized the pop-up banner temporarily, show a persistent floating critical badge
  if (isDismissedTemporarily) {
    return (
      <aside aria-label="Overdraft Warning" className="fixed bottom-4 right-4 z-50 animate-bounce">
        <button
          type="button"
          onClick={() => setIsDismissedTemporarily(false)}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2.5 rounded-none border-2 border-[#141414] shadow-[4px_4px_0px_#141414] text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors cursor-pointer"
        >
          <AlertTriangle className="w-4 h-4 text-amber-300" />
          <span>Warning: Cash in Hand in Deficit (-₹{data.accounts.reduce((s, a) => s + a.deficit, 0).toFixed(2)})</span>
        </button>
      </aside>
    );
  }

  return (
    <aside aria-label="Overdraft Alert" className="w-full bg-red-50 border-b-2 border-red-600 text-red-900 transition-all duration-200 no-print z-40 sticky top-0 shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          
          {/* Main message */}
          <div className="flex items-start gap-3 flex-1">
            <div className="p-1.5 bg-red-600 text-white rounded-none border border-red-800 shrink-0 mt-0.5 animate-pulse">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold font-mono tracking-widest bg-red-600 text-white px-2 py-0.5 uppercase">
                  चेतावनी • Negative Cash Balance Warning
                </span>
                <span className="text-xs font-bold text-red-700">
                  कैश इन हैंड (Cash in Hand) माइनस में है!
                </span>
              </div>
              <p className="text-xs text-red-800 mt-1 font-medium">
                अकाउंटिंग नियमों के अनुसार नकद (Cash) शेष कभी भी माइनस नहीं हो सकता। जब तक पर्याप्त नकद रसीद (Cash Receipt) दर्ज करके इसे ठीक नहीं किया जाता, यह चेतावनी दिखेगी।
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 self-end md:self-center shrink-0">
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="flex items-center gap-1 text-xs font-bold font-mono px-3 py-1.5 bg-white text-red-700 border border-red-600 hover:bg-red-100 shadow-[2px_2px_0px_#991b1b] transition-all cursor-pointer"
            >
              <span>{isExpanded ? 'Hide Details' : 'View Accounts'}</span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <Link
              to="/vouchers/new"
              className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-3 py-1.5 bg-red-600 text-white border border-red-800 hover:bg-red-700 shadow-[2px_2px_0px_#141414] transition-all cursor-pointer"
            >
              <span>Add Voucher</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => setIsDismissedTemporarily(true)}
              title="Minimize banner (Warning stays in corner until resolved)"
              className="p-1.5 text-red-700 hover:bg-red-200 border border-red-300 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expanded Details Section */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-red-200 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs border border-red-300 bg-white">
              <thead className="bg-red-100 text-red-900 border-b border-red-300">
                <tr>
                  <th className="p-2 border-r border-red-200">Account Code</th>
                  <th className="p-2 border-r border-red-200">Account Name (खाते का नाम)</th>
                  <th className="p-2 border-r border-red-200">Issue Category</th>
                  <th className="p-2 border-r border-red-200 text-right">Closing Balance</th>
                  <th className="p-2 border-r border-red-200 text-right">Overdrawn Deficit (कमी)</th>
                  <th className="p-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100">
                {data.accounts.map(acc => (
                  <tr key={acc.id} className="hover:bg-red-50/70">
                    <td className="p-2 font-bold text-[#141414] border-r border-red-200">{acc.code}</td>
                    <td className="p-2 font-bold text-red-900 border-r border-red-200">
                      {acc.name}
                      {acc.is_cash && <span className="ml-2 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 border border-amber-300">Cash Account</span>}
                      {acc.is_bank && <span className="ml-2 text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 border border-blue-300">Bank Overdraft</span>}
                    </td>
                    <td className="p-2 text-red-700 border-r border-red-200 text-[11px]">
                      {acc.is_cash 
                        ? 'Cash in Hand cannot be negative (अमान्य नकद शेष)' 
                        : (acc.is_bank ? 'Bank Account Overdraft (ओवरड्राफ्ट)' : 'Negative Asset')}
                    </td>
                    <td className="p-2 text-right font-bold text-red-600 border-r border-red-200">
                      -₹{acc.deficit.toFixed(2)} (Cr)
                    </td>
                    <td className="p-2 text-right font-bold text-red-700 border-r border-red-200">
                      ₹{acc.deficit.toFixed(2)} Short
                    </td>
                    <td className="p-2 text-center">
                      <Link
                        to={`/reports/ledger?account=${acc.id}`}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-700 underline hover:text-blue-900 font-bold"
                      >
                        View Ledger
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
}
