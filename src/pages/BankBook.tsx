import React, { useState, useEffect } from 'react';
import { Account } from '../types';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import { exportLedger } from '../utils/exportUtils';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

export default function BankBook() {
  const [bankAccounts, setBankAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [entries, setEntries] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/accounts/cash-bank')
      .then(r => r.json())
      .then(data => {
        const bankOnly = data.filter((a: any) => a.is_bank === 1);
        setBankAccounts(bankOnly);
        if (bankOnly.length > 0) setSelectedAccountId(bankOnly[0].id.toString());
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/reports/ledger/${selectedAccountId}`)
      .then(r => r.json())
      .then(setEntries)
      .catch(console.error);
  }, [selectedAccountId]);

  const selectedAccount = bankAccounts.find(a => a.id.toString() === selectedAccountId);

  let runningBalance = 0;
  const entriesWithBalance = entries.map(e => {
    runningBalance += (e.debit || 0) - (e.credit || 0);
    return { ...e, balance: runningBalance };
  });

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex items-end justify-between shrink-0">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Bank Book</h2>
        </div>
        <div className="flex items-center gap-2">
          <select 
            value={selectedAccountId}
            onChange={e => setSelectedAccountId(e.target.value)}
            className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none min-w-[200px]"
          >
            {bankAccounts.map(a => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          {selectedAccount && (
            <ExportButton
              onExportExcel={() => exportLedger(
                selectedAccount.name,
                selectedAccount.code || 'BANK',
                'Bank Accounts',
                entriesWithBalance.length > 0 ? entriesWithBalance[0].date : 'Start',
                entriesWithBalance.length > 0 ? entriesWithBalance[entriesWithBalance.length - 1].date : 'Current',
                0,
                runningBalance,
                entriesWithBalance,
                'excel',
                undefined,
                'bankbook'
              )}
              onExportCsv={() => exportLedger(
                selectedAccount.name,
                selectedAccount.code || 'BANK',
                'Bank Accounts',
                entriesWithBalance.length > 0 ? entriesWithBalance[0].date : 'Start',
                entriesWithBalance.length > 0 ? entriesWithBalance[entriesWithBalance.length - 1].date : 'Current',
                0,
                runningBalance,
                entriesWithBalance,
                'csv',
                undefined,
                'bankbook'
              )}
              title="Export"
            />
          )}
          <PrintButton 
            title={`Bank Book - ${selectedAccount?.name || 'Account'}`} 
            subtitle="SmartSchool Accounts Manager"
            elementId="print-area" 
            fileName={`bank-book-${selectedAccount?.name || 'report'}`} 
          />
        </div>
      </div>

      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        {!selectedAccount ? (
          <div className="flex items-center justify-center h-full pt-32 text-[#141414] font-sans opacity-50 italic">
            No Bank Accounts Found.
          </div>
        ) : (
          <>
            <div className="text-center py-6 border-b border-[#141414]">
              <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
              <h3 className="text-2xl font-bold mt-2 uppercase text-[#141414]">Bank Book - {selectedAccount.name}</h3>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#EAE9E4]">
                  <tr className="border-b border-[#141414] text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                    <th className="py-3 px-4 text-left border-r border-[#141414] w-32">Date</th>
                    <th className="py-3 px-4 text-left border-r border-[#141414] w-24">Vch No.</th>
                    <th className="py-3 px-4 text-left border-r border-[#141414]">Particulars</th>
                    <th className="py-3 px-4 text-right border-r border-[#141414] w-32">Receipt (₹)</th>
                    <th className="py-3 px-4 text-right border-r border-[#141414] w-32">Payment (₹)</th>
                    <th className="py-3 px-4 text-right w-32">Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141414] divide-opacity-20 font-mono text-[13px] text-[#141414]">
                  <tr className="bg-[#F9F9F8]">
                    <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-40 text-center">-</td>
                    <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-40 text-center">-</td>
                    <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 font-bold uppercase tracking-wider font-sans text-xs italic">Opening Balance</td>
                    <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right opacity-30">-</td>
                    <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right opacity-30">-</td>
                    <td className="py-2 px-4 text-right font-bold">0.00</td>
                  </tr>

                  {entriesWithBalance.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center opacity-50 font-sans italic">
                        No bank transactions found.
                      </td>
                    </tr>
                  ) : (
                    entriesWithBalance.map((e, idx) => (
                      <tr key={idx} className="hover:bg-[#F2F1ED]">
                        <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 whitespace-nowrap">
                          {formatDateDDMMYYYY(e.date)}
                        </td>
                        <td className="py-3 px-4 border-r border-[#141414] border-opacity-10">
                          {e.voucher_no}
                        </td>
                        <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 font-sans">
                          <div className="font-bold">{e.type}</div>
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
                        <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 text-right">
                          {e.debit > 0 ? e.debit.toFixed(2) : '-'}
                        </td>
                        <td className="py-3 px-4 border-r border-[#141414] border-opacity-10 text-right">
                          {e.credit > 0 ? e.credit.toFixed(2) : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
                          {e.balance.toFixed(2)}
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
                        {runningBalance.toFixed(2)}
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
  );
}
