import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import { exportDayBook } from '../utils/exportUtils';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import VoucherSlipModal from '../components/VoucherSlipModal';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { notifyLocalDataChanged } from '../lib/drive';

export default function DayBook() {
  const navigate = useNavigate();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7)); // e.g., "2026-09"
  const [entries, setEntries] = useState<any[]>([]);
  const [deletingVoucher, setDeletingVoucher] = useState<string | null>(null);
  const [slipVoucherNo, setSlipVoucherNo] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string>('');

  const loadEntries = () => {
    fetch(`/api/reports/daybook?month=${month}`)
      .then(r => r.json())
      .then(setEntries)
      .catch(console.error);
  };

  useEffect(() => {
    loadEntries();
  }, [month]);

  const confirmDelete = async () => {
    if (!deletingVoucher) return;
    
    try {
      const res = await fetch(`/api/vouchers/${deletingVoucher}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setDeletingVoucher(null);
        setActionError('');
        loadEntries();
        notifyLocalDataChanged();
      } else {
        setActionError(data.error || 'Failed to delete');
        setDeletingVoucher(null);
      }
    } catch (e) {
      setActionError('Error deleting voucher');
      setDeletingVoucher(null);
    }
  };

  // Split and group entries for physical register layout
  const receiptEntries: any[] = [];
  const paymentEntries: any[] = [];

  const cleanParticulars = (val: string) => {
    if (!val) return '';
    if (val.startsWith('To ')) return val.slice(3);
    if (val.startsWith('By ')) return val.slice(3);
    return val;
  };

  // Group CONTRA vouchers so Bank Deposit shows ONLY on Payments (Cash out)
  // and Bank Withdrawal shows ONLY on Receipts (Cash in)
  const contraGroups = new Map<string, any[]>();
  entries.forEach(e => {
    if (e.type === 'CONTRA') {
      const list = contraGroups.get(e.voucher_no) || [];
      list.push(e);
      contraGroups.set(e.voucher_no, list);
    }
  });
  const handledContra = new Set<string>();

  entries.forEach(e => {
    const label = e.v_particulars ? cleanParticulars(e.v_particulars) : e.account_name;
    if (e.type === 'RECEIPT') {
      if (e.credit > 0) {
        receiptEntries.push({
          ...e,
          particulars: label || e.account_name,
          amount: e.credit
        });
      }
    } else if (e.type === 'PAYMENT') {
      if (e.debit > 0) {
        paymentEntries.push({
          ...e,
          particulars: label || e.account_name,
          amount: e.debit
        });
      }
    } else if (e.type === 'CONTRA') {
      if (handledContra.has(e.voucher_no)) return;
      handledContra.add(e.voucher_no);
      const group = contraGroups.get(e.voucher_no) || [e];
      const cashCr = group.find(x => x.is_cash === 1 && x.credit > 0);
      const bankDr = group.find(x => x.is_bank === 1 && x.debit > 0);
      const cashDr = group.find(x => x.is_cash === 1 && x.debit > 0);
      const bankCr = group.find(x => x.is_bank === 1 && x.credit > 0);

      if (cashCr && bankDr) {
        // Bank Deposit: Cash goes out -> show ONLY on Payments side
        const ref = bankDr.v_particulars ? ` (${cleanParticulars(bankDr.v_particulars)})` : '';
        paymentEntries.push({
          ...cashCr,
          particulars: `Deposited to ${bankDr.account_name}${ref}`,
          amount: cashCr.credit
        });
      } else if (cashDr && bankCr) {
        // Bank Withdrawal: Cash comes in -> show ONLY on Receipts side
        const ref = bankCr.v_particulars ? ` (${cleanParticulars(bankCr.v_particulars)})` : '';
        receiptEntries.push({
          ...cashDr,
          particulars: `Withdrawn from ${bankCr.account_name}${ref}`,
          amount: cashDr.debit
        });
      } else {
        // Fallback for Cash-to-Cash or Bank-to-Bank transfers
        group.forEach(x => {
          const xLabel = x.v_particulars ? cleanParticulars(x.v_particulars) : x.account_name;
          if (x.debit > 0) {
            receiptEntries.push({ ...x, particulars: xLabel, amount: x.debit });
          } else if (x.credit > 0) {
            paymentEntries.push({ ...x, particulars: xLabel, amount: x.credit });
          }
        });
      }
    } else {
      // JOURNAL split
      if (e.debit > 0) {
        receiptEntries.push({
          ...e,
          particulars: label || e.account_name,
          amount: e.debit
        });
      } else if (e.credit > 0) {
        paymentEntries.push({
          ...e,
          particulars: label || e.account_name,
          amount: e.credit
        });
      }
    }
  });

  const maxRows = Math.max(receiptEntries.length, paymentEntries.length);
  const paddedReceipts: any[] = [...receiptEntries];
  const paddedPayments: any[] = [...paymentEntries];

  while (paddedReceipts.length < maxRows) {
    paddedReceipts.push({ isPlaceholder: true });
  }
  while (paddedPayments.length < maxRows) {
    paddedPayments.push({ isPlaceholder: true });
  }

  const totalReceipts = receiptEntries.reduce((sum, e) => sum + e.amount, 0);
  const totalPayments = paymentEntries.reduce((sum, e) => sum + e.amount, 0);
  const grandTotal = Math.max(totalReceipts, totalPayments);

  const formatMonthLong = (mStr: string) => {
    try {
      return new Date(mStr + '-02').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    } catch (e) {
      return mStr;
    }
  };

  return (
    <div className="flex flex-1 flex-col relative">
      {actionError && (
        <div className="no-print mb-4 bg-red-50 border border-red-600 text-red-900 px-4 py-2.5 text-xs font-bold flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="ml-4 underline cursor-pointer">Dismiss</button>
        </div>
      )}
      {deletingVoucher && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] p-6 max-w-sm w-full">
            <h3 className="font-bold text-[#141414] uppercase tracking-widest text-xs mb-4">Confirm Delete</h3>
            <p className="text-xs mb-6">Are you sure you want to delete voucher {deletingVoucher}? This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeletingVoucher(null)} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[#141414] border border-[#141414]">Cancel</button>
              <button onClick={confirmDelete} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white bg-red-600">Delete</button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-6 flex items-end justify-between shrink-0">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Day Book</h2>
          <p className="text-sm opacity-60 italic text-[#141414]">Month: {formatMonthLong(month)}</p>
        </div>
        <div className="flex gap-2 items-center">
          <input 
            type="month" 
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none"
          />
          <ExportButton
            onExportExcel={() => exportDayBook(
              formatMonthLong(month),
              receiptEntries,
              paymentEntries,
              { totalReceipts, totalPayments, netBalance: totalReceipts - totalPayments },
              'excel'
            )}
            onExportCsv={() => exportDayBook(
              formatMonthLong(month),
              receiptEntries,
              paymentEntries,
              { totalReceipts, totalPayments, netBalance: totalReceipts - totalPayments },
              'csv'
            )}
            title="Export"
          />
          <PrintButton 
            title={`Day Book - ${formatMonthLong(month)}`}
            subtitle="SmartSchool Accounts Manager"
            elementId="print-area"
            fileName={`daybook-${month}`}
          />
        </div>
      </div>

      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        <div className="text-center py-6 border-b border-[#141414]">
          <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
          <h3 className="text-lg font-bold mt-1 uppercase text-[#141414]">Day Book - {formatMonthLong(month)}</h3>
        </div>

        <div className="flex-1 overflow-auto">
          {entries.length === 0 ? (
            <div className="py-16 text-center text-[#141414] font-sans opacity-50 italic">
              No transactions recorded for this month.
            </div>
          ) : (
            <div className="min-w-[1100px] flex flex-col h-full">
              {/* Dual Column Register Split Layout */}
              <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-b border-[#141414] flex-1">
                {/* LEFT SIDE: RECEIPTS / DEBITS */}
                <div className="flex flex-col bg-[#FCFBF7]">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    Receipts (Debit Side)
                  </div>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-20">Date</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-20">Type</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10">Particular</th>
                        <th className="py-2 px-3 text-right w-28 border-r border-[#141414] border-opacity-10">Amount (₹)</th>
                        <th className="no-print py-2 px-3 text-center w-16">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                      {paddedReceipts.map((e, idx) => (
                        <tr key={idx} className="h-12 hover:bg-[#F2F1ED] hover:bg-opacity-50">
                          {e.isPlaceholder ? (
                            <>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="no-print py-2 px-3">&nbsp;</td>
                            </>
                          ) : (
                            <>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap text-[11px] font-sans">
                                {formatDateDDMMYYYY(e.date)}
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center font-bold">
                                {e.voucher_no}
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center font-sans">
                                <span className="bg-green-50 border border-green-200 px-1.5 py-0.5 text-[9px] uppercase font-bold text-green-800">
                                  {e.type}
                                </span>
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                <div>{e.particulars}</div>
                                {e.narration && <div className="text-[10px] text-gray-500 italic mt-0.5">{e.narration}</div>}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-green-700 border-r border-[#141414] border-opacity-10">
                                {e.amount > 0 ? e.amount.toFixed(2) : '-'}
                              </td>
                              <td className="no-print py-2 px-3 text-center">
                                <div className="flex justify-center items-center gap-1 font-sans font-bold">
                                  <button 
                                    onClick={() => setSlipVoucherNo(e.voucher_no)}
                                    className="text-[10px] uppercase tracking-wider text-[#141414] hover:underline"
                                    title="Print A5 Receipt/Voucher Slip"
                                  >
                                    Slip
                                  </button>
                                  <span className="text-gray-300">|</span>
                                  <button 
                                    onClick={() => navigate(`/vouchers/edit/${e.voucher_no}`)}
                                    className="text-[10px] uppercase tracking-widest text-blue-600 hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <span className="text-gray-300">|</span>
                                  <button 
                                    onClick={() => setDeletingVoucher(e.voucher_no)}
                                    className="text-[10px] uppercase tracking-widest text-red-600 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* RIGHT SIDE: PAYMENTS / CREDITS */}
                <div className="flex flex-col bg-[#FCFBF7]">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    Payments (Credit Side)
                  </div>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-20">Date</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10 w-20">Type</th>
                        <th className="py-2 px-3 border-r border-[#141414] border-opacity-10">Particular</th>
                        <th className="py-2 px-3 text-right w-28 border-r border-[#141414] border-opacity-10">Amount (₹)</th>
                        <th className="no-print py-2 px-3 text-center w-16">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                      {paddedPayments.map((e, idx) => (
                        <tr key={idx} className="h-12 hover:bg-[#F2F1ED] hover:bg-opacity-50">
                          {e.isPlaceholder ? (
                            <>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                              <td className="no-print py-2 px-3">&nbsp;</td>
                            </>
                          ) : (
                            <>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap text-[11px] font-sans">
                                {formatDateDDMMYYYY(e.date)}
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center font-bold">
                                {e.voucher_no}
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center font-sans">
                                <span className="bg-red-50 border border-red-200 px-1.5 py-0.5 text-[9px] uppercase font-bold text-red-800">
                                  {e.type}
                                </span>
                              </td>
                              <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                <div>{e.particulars}</div>
                                {e.narration && <div className="text-[10px] text-gray-500 italic mt-0.5">{e.narration}</div>}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-red-700 border-r border-[#141414] border-opacity-10">
                                {e.amount > 0 ? e.amount.toFixed(2) : '-'}
                              </td>
                              <td className="no-print py-2 px-3 text-center">
                                <div className="flex justify-center items-center gap-1 font-sans font-bold">
                                  <button 
                                    onClick={() => setSlipVoucherNo(e.voucher_no)}
                                    className="text-[10px] uppercase tracking-wider text-[#141414] hover:underline"
                                    title="Print A5 Receipt/Voucher Slip"
                                  >
                                    Slip
                                  </button>
                                  <span className="text-gray-300">|</span>
                                  <button 
                                    onClick={() => navigate(`/vouchers/edit/${e.voucher_no}`)}
                                    className="text-[10px] uppercase tracking-widest text-blue-600 hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <span className="text-gray-300">|</span>
                                  <button 
                                    onClick={() => setDeletingVoucher(e.voucher_no)}
                                    className="text-[10px] uppercase tracking-widest text-red-600 hover:underline"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* GRAND TOTALS */}
              <div className="grid grid-cols-2 divide-x-2 divide-[#141414] bg-[#EAE9E4] font-bold text-xs shrink-0">
                <div className="flex justify-between items-center py-3 px-6">
                  <span className="uppercase tracking-wider font-serif italic">Total Receipts:</span>
                  <span className="font-mono text-sm text-green-800 underline decoration-double decoration-2 underline-offset-4">
                    ₹{totalReceipts.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 px-6">
                  <span className="uppercase tracking-wider font-serif italic">Total Payments:</span>
                  <span className="font-mono text-sm text-red-800 underline decoration-double decoration-2 underline-offset-4">
                    ₹{totalPayments.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Verified Register Footer */}
              <RegisterPrintFooter />
            </div>
          )}
        </div>
      </div>

      <VoucherSlipModal voucherNo={slipVoucherNo} onClose={() => setSlipVoucherNo(null)} />
    </div>
  );
}
