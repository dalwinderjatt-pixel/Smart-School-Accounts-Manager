import React, { useState, useEffect } from 'react';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { exportReceiptsPayments } from '../utils/exportUtils';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import DateInput from '../components/DateInput';

interface AccountRow {
  id: number;
  code: string;
  name: string;
  group_name: string;
  amount: number;
}

interface RpReport {
  fromDate: string;
  toDate: string;
  openingCash: number;
  openingBank: number;
  bankOpeningDetails: { id: number; code: string; name: string; amount: number }[];
  receipts: AccountRow[];
  payments: AccountRow[];
  closingCash: number;
  closingBank: number;
  bankClosingDetails: { id: number; code: string; name: string; amount: number }[];
  totalReceiptHeads: number;
  totalPaymentHeads: number;
  grandTotalReceipts: number;
  grandTotalPayments: number;
  isBalanced: boolean;
  difference: number;
}

export default function ReceiptsPayments() {
  const [activeFy, setActiveFy] = useState<{ start_date: string; end_date: string; name: string } | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [report, setReport] = useState<RpReport | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/financial-years/active')
      .then(r => r.json())
      .then(fy => {
        if (fy && fy.start_date && fy.end_date) {
          setActiveFy(fy);
          setFromDate(fy.start_date);
          setToDate(fy.end_date);
        } else {
          const yr = new Date().getFullYear();
          const m = new Date().getMonth();
          const s = m >= 3 ? yr : yr - 1;
          setFromDate(`${s}-04-01`);
          setToDate(`${s + 1}-03-31`);
        }
      })
      .catch(() => {
        const yr = new Date().getFullYear();
        setFromDate(`${yr}-04-01`);
        setToDate(`${yr + 1}-03-31`);
      });
  }, []);

  useEffect(() => {
    if (!fromDate || !toDate) return;
    setLoading(true);
    fetch(`/api/reports/receipts-payments?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`)
      .then(r => r.json())
      .then(data => {
        if (data && !data.error) setReport(data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [fromDate, toDate]);

  const applyPreset = (preset: 'FY' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'MONTH') => {
    if (preset === 'MONTH') {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const lastDay = new Date(y, m + 1, 0).getDate();
      const mm = String(m + 1).padStart(2, '0');
      setFromDate(`${y}-${mm}-01`);
      setToDate(`${y}-${mm}-${String(lastDay).padStart(2, '0')}`);
      return;
    }
    const baseYear = activeFy
      ? parseInt(activeFy.start_date.slice(0, 4), 10)
      : new Date().getMonth() >= 3
      ? new Date().getFullYear()
      : new Date().getFullYear() - 1;

    if (preset === 'FY') {
      setFromDate(`${baseYear}-04-01`);
      setToDate(`${baseYear + 1}-03-31`);
    } else if (preset === 'Q1') {
      setFromDate(`${baseYear}-04-01`);
      setToDate(`${baseYear}-06-30`);
    } else if (preset === 'Q2') {
      setFromDate(`${baseYear}-07-01`);
      setToDate(`${baseYear}-09-30`);
    } else if (preset === 'Q3') {
      setFromDate(`${baseYear}-10-01`);
      setToDate(`${baseYear}-12-31`);
    } else if (preset === 'Q4') {
      setFromDate(`${baseYear + 1}-01-01`);
      setToDate(`${baseYear + 1}-03-31`);
    }
  };

  const fmt = (n: number) =>
    Math.abs(Number(n || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtSigned = (n: number) => (n < -0.005 ? `-₹${fmt(n)}` : `₹${fmt(n)}`);
  const fmtDate = (d: string) => (d ? formatDateDDMMYYYY(d) : '-');

  const leftItems: Array<{ label: string; sub?: string; amount?: number; isSection?: boolean; tone?: string }> = [];
  const rightItems: Array<{ label: string; sub?: string; amount?: number; isSection?: boolean; tone?: string }> = [];

  if (report) {
    leftItems.push({ label: 'Opening Balances (प्रारंभिक शेष)', isSection: true });
    leftItems.push({ label: 'Cash in Hand', amount: report.openingCash, tone: 'blue' });
    leftItems.push({ label: 'Bank Balance (Total)', amount: report.openingBank, tone: 'blue' });
    leftItems.push({ label: 'Receipts During Period (प्राप्तियां)', isSection: true });
    if (report.receipts.length === 0) {
      leftItems.push({ label: 'No receipts recorded in this period.', amount: 0, tone: 'muted' });
    } else {
      report.receipts.forEach(r => leftItems.push({ label: r.name, sub: r.code, amount: r.amount, tone: 'green' }));
    }

    rightItems.push({ label: 'Payments During Period (भुगतान)', isSection: true });
    if (report.payments.length === 0) {
      rightItems.push({ label: 'No payments recorded in this period.', amount: 0, tone: 'muted' });
    } else {
      report.payments.forEach(p => rightItems.push({ label: p.name, sub: p.code, amount: p.amount, tone: 'red' }));
    }
    rightItems.push({ label: 'Closing Balances (अंतिम शेष)', isSection: true });
    rightItems.push({ label: 'Cash in Hand', amount: report.closingCash, tone: 'blue' });
    rightItems.push({ label: 'Bank Balance (Total)', amount: report.closingBank, tone: 'blue' });
  }

  const maxRows = Math.max(leftItems.length, rightItems.length, 1);

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 shrink-0 no-print">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Receipts &amp; Payments Account</h2>
          <p className="text-sm opacity-60 italic text-[#141414]">
            Annual / Quarterly Cash &amp; Bank Summary (Audit Register)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white border border-[#141414] px-2 py-1">
            {(['FY', 'Q1', 'Q2', 'Q3', 'Q4', 'MONTH'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => applyPreset(p)}
                className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider hover:bg-[#141414] hover:text-white transition-colors cursor-pointer"
              >
                {p === 'MONTH' ? 'This Month' : p === 'FY' ? 'Full FY' : p}
              </button>
            ))}
          </div>
          <DateInput
            value={fromDate}
            onChange={setFromDate}
            required
            className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none w-32"
          />
          <span className="text-xs font-bold opacity-50">to</span>
          <DateInput
            value={toDate}
            onChange={setToDate}
            required
            className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none w-32"
          />
          {report && (
            <ExportButton
              onExportExcel={() => exportReceiptsPayments(report, 'excel')}
              onExportCsv={() => exportReceiptsPayments(report, 'csv')}
              title="Export"
            />
          )}
          <PrintButton
            title={`Receipts & Payments (${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)})`}
            subtitle="Annual / Quarterly Summary"
            elementId="print-area"
            fileName={`receipts-payments-${fromDate}-to-${toDate}`}
          />
        </div>
      </div>

      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        <div className="text-center py-6 border-b border-[#141414] bg-[#FCFBF7]">
          <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
          <h3 className="text-2xl font-bold mt-1.5 uppercase text-[#141414]">Receipts &amp; Payments Account</h3>
          <p className="text-xs font-mono opacity-70 mt-1 uppercase tracking-widest text-[#141414]">
            For the Period: {fmtDate(fromDate)} to {fmtDate(toDate)}
          </p>
        </div>

        <div className="flex-1 overflow-auto">
          {loading || !report ? (
            <div className="py-20 text-center text-sm italic opacity-50">Loading Receipts &amp; Payments statement...</div>
          ) : (
            <div className="min-w-[900px] flex flex-col">
              <div className="grid grid-cols-2 divide-x-2 divide-[#141414]">
                {/* LEFT: RECEIPTS */}
                <div className="flex flex-col">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    Receipts (Debit Side)
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-2 px-4 text-left border-r border-[#141414]/15">Particulars</th>
                        <th className="py-2 px-4 text-right w-36">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141414]/10">
                      {Array.from({ length: maxRows }).map((_, idx) => {
                        const item = leftItems[idx];
                        if (!item) {
                          return (
                            <tr key={idx} className="h-9">
                              <td className="px-4 border-r border-[#141414]/15">&nbsp;</td>
                              <td className="px-4">&nbsp;</td>
                            </tr>
                          );
                        }
                        if (item.isSection) {
                          return (
                            <tr key={idx} className="bg-[#F7F6F1] h-9">
                              <td colSpan={2} className="px-4 font-bold uppercase tracking-widest text-[10px] text-[#141414]">
                                {item.label}
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={idx} className="h-9 hover:bg-[#F9F9F8]">
                            <td className={`px-4 border-r border-[#141414]/15 ${item.tone === 'blue' ? 'font-bold text-blue-900' : item.tone === 'muted' ? 'italic opacity-50' : 'font-medium text-[#141414]'}`}>
                              {item.label}
                              {item.sub && <span className="ml-2 text-[10px] font-mono opacity-45">{item.sub}</span>}
                            </td>
                            <td className={`px-4 text-right font-mono font-semibold ${item.tone === 'blue' ? 'text-blue-900 font-bold' : item.tone === 'green' ? 'text-emerald-800' : 'text-gray-500'}`}>
                              {item.tone === 'muted' ? '-' : fmtSigned(item.amount || 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* RIGHT: PAYMENTS */}
                <div className="flex flex-col">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    Payments (Credit Side)
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-2 px-4 text-left border-r border-[#141414]/15">Particulars</th>
                        <th className="py-2 px-4 text-right w-36">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141414]/10">
                      {Array.from({ length: maxRows }).map((_, idx) => {
                        const item = rightItems[idx];
                        if (!item) {
                          return (
                            <tr key={idx} className="h-9">
                              <td className="px-4 border-r border-[#141414]/15">&nbsp;</td>
                              <td className="px-4">&nbsp;</td>
                            </tr>
                          );
                        }
                        if (item.isSection) {
                          return (
                            <tr key={idx} className="bg-[#F7F6F1] h-9">
                              <td colSpan={2} className="px-4 font-bold uppercase tracking-widest text-[10px] text-[#141414]">
                                {item.label}
                              </td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={idx} className="h-9 hover:bg-[#F9F9F8]">
                            <td className={`px-4 border-r border-[#141414]/15 ${item.tone === 'blue' ? 'font-bold text-blue-900' : item.tone === 'muted' ? 'italic opacity-50' : 'font-medium text-[#141414]'}`}>
                              {item.label}
                              {item.sub && <span className="ml-2 text-[10px] font-mono opacity-45">{item.sub}</span>}
                            </td>
                            <td className={`px-4 text-right font-mono font-semibold ${item.tone === 'blue' ? 'text-blue-900 font-bold' : item.tone === 'red' ? 'text-red-800' : 'text-gray-500'}`}>
                              {item.tone === 'muted' ? '-' : fmtSigned(item.amount || 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* GRAND TOTALS */}
              <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-t-2 border-[#141414] bg-[#EAE9E4] font-bold text-xs">
                <div className="flex justify-between items-center py-3 px-4">
                  <span className="uppercase tracking-wider font-serif italic">Total Receipts:</span>
                  <span className="font-mono text-sm underline decoration-double underline-offset-4">
                    {fmtSigned(report.grandTotalReceipts)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 px-4">
                  <span className="uppercase tracking-wider font-serif italic">Total Payments:</span>
                  <span className="font-mono text-sm underline decoration-double underline-offset-4">
                    {fmtSigned(report.grandTotalPayments)}
                  </span>
                </div>
              </div>

              <div className={`py-2.5 text-[10px] text-center font-bold tracking-widest uppercase border-t border-[#141414] ${report.isBalanced ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                {report.isBalanced
                  ? '● RECEIPTS & PAYMENTS ACCOUNT IS MATCHED'
                  : `▲ DIFFERENCE DETECTED: ${fmtSigned(report.difference)}`}
              </div>
            </div>
          )}
        </div>

        <RegisterPrintFooter />
      </div>
    </div>
  );
}
