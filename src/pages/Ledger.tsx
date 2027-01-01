import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Account } from '../types';
import { FileSpreadsheet } from 'lucide-react';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import { exportLedger, exportAllLedgersExcel } from '../utils/exportUtils';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

export default function Ledger() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [fallbackAccount, setFallbackAccount] = useState<Account | null>(null);
  const [activeFyName, setActiveFyName] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(searchParams.get('account') || '');
  const [entries, setEntries] = useState<any[]>([]);
  const [exportingAll, setExportingAll] = useState(false);

  useEffect(() => {
    const paramAcc = searchParams.get('account') || '';
    if (paramAcc && paramAcc !== selectedAccountId) {
      setSelectedAccountId(paramAcc);
    }
  }, [searchParams]);

  useEffect(() => {
    fetch('/api/accounts?active_fy=true')
      .then(r => r.json())
      .then((data: Account[]) => {
        const activeOnly = Array.isArray(data) ? data : [];
        setAccounts(activeOnly);
      })
      .catch(console.error);

    fetch('/api/financial-years/active')
      .then(r => r.json())
      .then(fy => {
        if (fy && fy.name) setActiveFyName(fy.name);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedAccountId) {
      setEntries([]);
      setFallbackAccount(null);
      return;
    }
    fetch(`/api/reports/ledger/${selectedAccountId}`)
      .then(r => r.json())
      .then(setEntries)
      .catch(console.error);

    const foundInActive = accounts.find(a => a.id.toString() === selectedAccountId);
    if (foundInActive) {
      setFallbackAccount(null);
    } else {
      fetch('/api/accounts')
        .then(r => r.json())
        .then((all: Account[]) => {
          const match = Array.isArray(all) ? all.find(a => a.id.toString() === selectedAccountId) : null;
          setFallbackAccount(match || null);
        })
        .catch(() => setFallbackAccount(null));
    }
  }, [selectedAccountId, accounts]);

  const selectedAccount = accounts.find(a => a.id.toString() === selectedAccountId) || fallbackAccount;

  // Calculate running balance using opening balance
  const opBal = selectedAccount ? selectedAccount.opening_balance || 0 : 0;
  const opType = selectedAccount ? selectedAccount.opening_balance_type || 'Dr' : 'Dr';
  let runningBalance = opType === 'Dr' ? opBal : -opBal;

  const entriesWithBalance = entries.map(e => {
    runningBalance += (e.debit || 0) - (e.credit || 0);
    return { ...e, balance: runningBalance };
  });

  const handleExportAllLedgers = async () => {
    if (accounts.length === 0 || exportingAll) return;
    setExportingAll(true);
    try {
      const results = await Promise.all(
        accounts.map(async acc => {
          const r = await fetch(`/api/reports/ledger/${acc.id}`);
          const accEntries = r.ok ? await r.json() : [];
          return { account: acc, entries: Array.isArray(accEntries) ? accEntries : [] };
        })
      );
      await exportAllLedgersExcel(results);
    } catch (err) {
      console.error('Failed to export all ledgers:', err);
    } finally {
      setExportingAll(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex items-end justify-between shrink-0 flex-wrap gap-4">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">General Ledger</h2>
          <p className="text-xs text-gray-600 mt-0.5">Active ledgers with transactions in the current financial year</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selectedAccount && (
            <ExportButton
              onExportExcel={() => exportLedger(
                selectedAccount.name,
                selectedAccount.code,
                selectedAccount.group_name || 'Account',
                entriesWithBalance.length > 0 ? entriesWithBalance[0].date : 'Start',
                entriesWithBalance.length > 0 ? entriesWithBalance[entriesWithBalance.length - 1].date : 'Current',
                opType === 'Dr' ? opBal : -opBal,
                runningBalance,
                entriesWithBalance,
                'excel',
                undefined,
                'ledger',
                { is_cash: selectedAccount.is_cash, is_bank: selectedAccount.is_bank }
              )}
              onExportCsv={() => exportLedger(
                selectedAccount.name,
                selectedAccount.code,
                selectedAccount.group_name || 'Account',
                entriesWithBalance.length > 0 ? entriesWithBalance[0].date : 'Start',
                entriesWithBalance.length > 0 ? entriesWithBalance[entriesWithBalance.length - 1].date : 'Current',
                opType === 'Dr' ? opBal : -opBal,
                runningBalance,
                entriesWithBalance,
                'csv',
                undefined,
                'ledger',
                { is_cash: selectedAccount.is_cash, is_bank: selectedAccount.is_bank }
              )}
              title="Export"
            />
          )}
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={handleExportAllLedgers}
              disabled={exportingAll}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#141414] text-white border border-[#141414] text-xs font-bold uppercase tracking-wider hover:bg-emerald-800 transition-colors shadow-[2px_2px_0px_#141414] cursor-pointer disabled:opacity-50 no-print"
              title="Export all active ledgers together into one Excel workbook (separate sheet for each ledger)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              <span>{exportingAll ? 'Exporting...' : 'All Ledgers (Excel)'}</span>
            </button>
          )}
          <PrintButton 
            title={`Ledger - ${selectedAccount?.name || 'Account'}`} 
            subtitle={selectedAccount ? `Account Code: ${selectedAccount.code}` : 'SmartSchool Accounts Manager'}
            elementId="print-area" 
            fileName={`ledger-${selectedAccount?.code || 'report'}`} 
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 items-start">
        {/* Left Column: Active Ledgers List Column */}
        <div className="bg-white border border-[#141414] shadow-[4px_4px_0px_rgba(20,20,20,0.1)] p-3 lg:col-span-1 max-h-[calc(100vh-220px)] overflow-y-auto no-print">
          <h3 className="font-bold text-xs uppercase tracking-wider text-[#141414] mb-2.5 pb-2 border-b border-[#141414]/20 flex items-center justify-between">
            <span>Active Ledgers{activeFyName ? ` (${activeFyName})` : ' (FY)'}</span>
            <span className="font-mono bg-[#141414] text-white px-1.5 py-0.5 text-[10px]">{accounts.length}</span>
          </h3>
          <div className="space-y-1">
            {accounts.length === 0 ? (
              <div className="text-xs text-gray-500 italic py-4 text-center">No active ledgers with entries in this FY.</div>
            ) : (
              accounts.map(a => {
                const isSel = a.id.toString() === selectedAccountId;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedAccountId(a.id.toString());
                      setSearchParams({ account: a.id.toString() });
                    }}
                    className={`w-full text-left px-2.5 py-2 text-xs border transition-colors flex flex-col gap-0.5 cursor-pointer ${
                      isSel 
                        ? 'bg-[#141414] text-white border-[#141414] font-bold' 
                        : 'bg-[#FCFBF7] text-[#141414] border-[#141414]/20 hover:bg-[#F2F1ED]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] opacity-80">{a.code}</span>
                      {a.group_name && <span className={`text-[9px] uppercase px-1 py-0.5 leading-none ${isSel ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'}`}>{a.group_name}</span>}
                    </div>
                    <div className="font-semibold truncate">{a.name}</div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Ledger Statement View */}
        <div id="print-area" className="print-area border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col lg:col-span-3 min-h-[500px]">
          {!selectedAccount ? (
            <div className="flex items-center justify-center h-full pt-32 text-[#141414] font-sans opacity-50 italic">
              Please select an active ledger from the list on the left.
            </div>
          ) : (
            <>
              <div className="text-center py-6 border-b border-[#141414]">
                <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
                <h3 className="text-2xl font-bold mt-2 uppercase text-[#141414]">{selectedAccount.name}</h3>
                <p className="text-xs opacity-60 mt-1 uppercase tracking-widest text-[#141414]">Account Code: {selectedAccount.code}</p>
              </div>

              <div className="flex-1 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[#EAE9E4]">
                    <tr className="border-b border-[#141414] text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                      <th className="py-3 px-4 text-left border-r border-[#141414] w-32">Date</th>
                      <th className="py-3 px-4 text-left border-r border-[#141414]">Particulars</th>
                      <th className="py-3 px-4 text-left border-r border-[#141414] w-24">Vch No.</th>
                      <th className="py-3 px-4 text-right border-r border-[#141414] w-32">Debit (₹)</th>
                      <th className="py-3 px-4 text-right border-r border-[#141414] w-32">Credit (₹)</th>
                      <th className="py-3 px-4 text-right w-32">Balance (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141414] divide-opacity-20 font-mono text-[13px] text-[#141414]">
                    {/* Opening Balance Row */}
                    <tr className="bg-[#F9F9F8]">
                      <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-40 text-center">-</td>
                      <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 font-bold uppercase tracking-wider font-sans text-xs italic">Opening Balance</td>
                      <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-40 text-center">-</td>
                      <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right opacity-30">-</td>
                      <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right opacity-30">-</td>
                      <td className="py-2 px-4 text-right font-bold">
                        {opBal.toFixed(2)} {opType}
                      </td>
                    </tr>

                    {entriesWithBalance.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center opacity-50 font-sans italic">
                          No transactions found for this account.
                        </td>
                      </tr>
                    ) : (
                      entriesWithBalance.map((e, idx) => (
                        <tr key={idx} className="hover:bg-[#F2F1ED]">
                          <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 whitespace-nowrap">
                            {formatDateDDMMYYYY(e.date)}
                          </td>
                          <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 font-sans">
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="font-bold">{e.type}</span>
                              {e.opposing_is_bank === 1 && e.type === 'PAYMENT' && !selectedAccount.is_cash && !selectedAccount.is_bank && (
                                <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-blue-100 text-blue-800 border border-blue-300 leading-none">
                                  Paid from Bank{e.opposing_account_name ? ` (${e.opposing_account_name})` : ''}
                                </span>
                              )}
                              {e.opposing_is_cash === 1 && e.type === 'PAYMENT' && !selectedAccount.is_cash && !selectedAccount.is_bank && (
                                <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-green-100 text-green-800 border border-green-300 leading-none">
                                  Paid in Cash
                                </span>
                              )}
                            </div>
                            {e.particulars && (
                              <div className="text-xs text-[#141414]/80 mt-1 font-medium">
                                {e.particulars}
                              </div>
                            )}
                            {(e.narration || e.voucher_narration) && (
                              <div className="text-xs text-[#141414]/75 mt-0.5 italic">
                                <span className="font-semibold not-italic uppercase text-[10px] tracking-wider text-[#141414]/60">Narration: </span>
                                {e.narration || e.voucher_narration}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 text-center">
                            {e.voucher_no}
                          </td>
                          <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 text-right">
                            {e.debit > 0 ? e.debit.toFixed(2) : '-'}
                          </td>
                          <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 text-right">
                            {e.credit > 0 ? e.credit.toFixed(2) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-bold">
                            {Math.abs(e.balance).toFixed(2)} {e.balance >= 0 ? 'Dr' : 'Cr'}
                          </td>
                        </tr>
                      ))
                    )}
                    
                    {entriesWithBalance.length > 0 && (
                      <tr className="border-t border-[#141414] bg-[#F2F1ED] font-bold">
                        <td colSpan={3} className="py-4 px-4 text-right font-serif italic uppercase text-xs tracking-widest border-r border-[#141414] border-opacity-10">Total:</td>
                        <td className="py-4 px-4 text-right border-r border-[#141414] border-opacity-10 font-mono">
                          {entries.reduce((sum, e) => sum + (e.debit || 0), 0).toFixed(2)}
                        </td>
                        <td className="py-4 px-4 text-right border-r border-[#141414] border-opacity-10 font-mono">
                          {entries.reduce((sum, e) => sum + (e.credit || 0), 0).toFixed(2)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono underline decoration-double underline-offset-4">
                          {Math.abs(runningBalance).toFixed(2)} {runningBalance >= 0 ? 'Dr' : 'Cr'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Print & View Footer */}
              <RegisterPrintFooter />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
