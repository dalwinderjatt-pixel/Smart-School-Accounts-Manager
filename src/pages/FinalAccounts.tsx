import React, { useState, useEffect } from 'react';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { exportFinalAccounts } from '../utils/exportUtils';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import DateInput from '../components/DateInput';

interface StatementItem {
  id: number;
  code: string;
  name: string;
  group_name: string;
  amount: number;
}

interface FinalAccountsData {
  fromDate: string;
  toDate: string;
  incomeExpenditure: {
    expenses: StatementItem[];
    incomes: StatementItem[];
    totalExpenses: number;
    totalIncomes: number;
    surplus: number;
    grandTotal: number;
  };
  balanceSheet: {
    liabilities: StatementItem[];
    assets: StatementItem[];
    totalLiabilities: number;
    totalAssets: number;
    cumulativeSurplus: number;
    openingBalanceDiff: number;
    isBalanced: boolean;
  };
}

export default function FinalAccounts() {
  const [activeTab, setActiveTab] = useState<'ie' | 'bs'>('ie');
  const [activeFy, setActiveFy] = useState<{ start_date: string; end_date: string; name: string } | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [data, setData] = useState<FinalAccountsData | null>(null);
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
          const s = new Date().getMonth() >= 3 ? yr : yr - 1;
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
    fetch(`/api/reports/final-accounts?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`)
      .then(r => r.json())
      .then(res => {
        if (res && !res.error) setData(res);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [fromDate, toDate]);

  const fmt = (n: number) =>
    Math.abs(Number(n || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (d: string) => (d ? formatDateDDMMYYYY(d) : '-');

  const leftRows: Array<{ label: string; sub?: string; amount: number; bold?: boolean; tone?: string }> = [];
  const rightRows: Array<{ label: string; sub?: string; amount: number; bold?: boolean; tone?: string }> = [];

  if (data) {
    if (activeTab === 'ie') {
      const ie = data.incomeExpenditure;
      ie.expenses.forEach(x => leftRows.push({ label: x.name, sub: x.code, amount: x.amount, tone: 'red' }));
      ie.incomes.forEach(x => rightRows.push({ label: x.name, sub: x.code, amount: x.amount, tone: 'green' }));
      if (ie.surplus > 0.005) {
        leftRows.push({
          label: 'Excess of Income over Expenditure (Surplus)',
          amount: ie.surplus,
          bold: true,
          tone: 'surplus',
        });
      } else if (ie.surplus < -0.005) {
        rightRows.push({
          label: 'Excess of Expenditure over Income (Deficit)',
          amount: Math.abs(ie.surplus),
          bold: true,
          tone: 'deficit',
        });
      }
    } else {
      const bs = data.balanceSheet;
      bs.liabilities.forEach(x =>
        leftRows.push({
          label: x.name,
          sub: x.group_name,
          amount: x.amount,
          bold: x.id < 0,
          tone: x.id === -201 ? 'amber' : x.id === -101 ? 'surplus' : 'ink',
        })
      );
      bs.assets.forEach(x =>
        rightRows.push({
          label: x.name,
          sub: x.group_name,
          amount: x.amount,
          bold: x.id < 0,
          tone: x.id === -202 ? 'amber' : x.id === -102 ? 'deficit' : 'blue',
        })
      );
    }
  }

  const maxRows = Math.max(leftRows.length, rightRows.length, 1);
  const leftTotal = data
    ? activeTab === 'ie'
      ? data.incomeExpenditure.grandTotal
      : data.balanceSheet.totalLiabilities
    : 0;
  const rightTotal = data
    ? activeTab === 'ie'
      ? data.incomeExpenditure.grandTotal
      : data.balanceSheet.totalAssets
    : 0;

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 shrink-0 no-print">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">
            {activeTab === 'ie' ? 'Income & Expenditure A/c' : 'Balance Sheet'}
          </h2>
          <p className="text-sm opacity-60 italic text-[#141414]">
            Audit-Ready Final Accounts (School Trust / Society Format)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-[#141414] bg-white">
            <button
              type="button"
              onClick={() => setActiveTab('ie')}
              className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                activeTab === 'ie' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#EAE9E4]'
              }`}
            >
              Income &amp; Exp.
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bs')}
              className={`px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border-l border-[#141414] cursor-pointer transition-colors ${
                activeTab === 'bs' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#EAE9E4]'
              }`}
            >
              Balance Sheet
            </button>
          </div>

          {activeTab === 'ie' && (
            <>
              <DateInput
                value={fromDate}
                onChange={setFromDate}
                required
                className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none w-32"
              />
              <span className="text-xs font-bold opacity-50">to</span>
            </>
          )}
          <DateInput
            value={toDate}
            onChange={setToDate}
            required
            className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none w-32"
          />
          {activeFy && (
            <button
              type="button"
              onClick={() => {
                setFromDate(activeFy.start_date);
                setToDate(activeFy.end_date);
              }}
              className="px-2.5 py-1.5 border border-[#141414] bg-white text-[10px] font-bold uppercase tracking-wider hover:bg-[#EAE9E4] cursor-pointer"
            >
              FY {activeFy.name}
            </button>
          )}
          {data && (
            <ExportButton
              onExportExcel={() => exportFinalAccounts(data, 'excel', activeTab)}
              onExportCsv={() => exportFinalAccounts(data, 'csv', activeTab)}
              title="Export"
            />
          )}
          <PrintButton
            title={activeTab === 'ie' ? 'Income & Expenditure Account' : 'Balance Sheet'}
            subtitle={activeTab === 'ie' ? `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}` : `As on ${formatDateDDMMYYYY(toDate)}`}
            elementId="print-area"
            fileName={activeTab === 'ie' ? `income-expenditure-${toDate}` : `balance-sheet-${toDate}`}
          />
        </div>
      </div>

      {data && activeTab === 'bs' && Math.abs(data.balanceSheet.openingBalanceDiff) > 0.01 && (
        <div className="no-print mb-4 bg-amber-50 border border-amber-500/60 p-3.5 text-xs text-amber-950">
          <strong>Opening Balance Note:</strong> Balance Sheet में{' '}
          <span className="font-mono font-bold">₹{fmt(data.balanceSheet.openingBalanceDiff)}</span> का Difference in
          Opening Balances दिख रहा है। इसे ठीक करने के लिए Settings में <strong>School Fund</strong> का Opening Balance
          सेट करें।
        </div>
      )}

      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        <div className="text-center py-6 border-b border-[#141414] bg-[#FCFBF7]">
          <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
          <h3 className="text-2xl font-bold mt-1.5 uppercase text-[#141414]">
            {activeTab === 'ie' ? 'Income & Expenditure Account' : 'Balance Sheet'}
          </h3>
          <p className="text-xs font-mono opacity-70 mt-1 uppercase tracking-widest text-[#141414]">
            {activeTab === 'ie'
              ? `For the Period: ${fmtDate(fromDate)} to ${fmtDate(toDate)}`
              : `As on: ${fmtDate(toDate)}`}
          </p>
        </div>

        <div className="flex-1 overflow-auto">
          {loading || !data ? (
            <div className="py-20 text-center text-sm italic opacity-50">Loading statement...</div>
          ) : (
            <div className="min-w-[900px] flex flex-col">
              <div className="grid grid-cols-2 divide-x-2 divide-[#141414]">
                {/* LEFT SIDE */}
                <div className="flex flex-col">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    {activeTab === 'ie' ? 'Expenditure (Debit Side)' : 'Capital & Liabilities'}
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
                        const row = leftRows[idx];
                        if (!row) {
                          return (
                            <tr key={idx} className="h-9">
                              <td className="px-4 border-r border-[#141414]/15">&nbsp;</td>
                              <td className="px-4">&nbsp;</td>
                            </tr>
                          );
                        }
                        const bg =
                          row.tone === 'surplus'
                            ? 'bg-emerald-50'
                            : row.tone === 'amber'
                            ? 'bg-amber-50'
                            : 'hover:bg-[#F9F9F8]';
                        return (
                          <tr key={idx} className={`h-9 ${bg}`}>
                            <td className={`px-4 border-r border-[#141414]/15 ${row.bold ? 'font-bold' : 'font-medium'} ${row.tone === 'surplus' ? 'text-emerald-900' : row.tone === 'amber' ? 'text-amber-900' : 'text-[#141414]'}`}>
                              {row.label}
                              {row.sub && <span className="ml-2 text-[10px] font-mono opacity-45">{row.sub}</span>}
                            </td>
                            <td className={`px-4 text-right font-mono ${row.bold ? 'font-bold' : 'font-semibold'} ${row.tone === 'surplus' ? 'text-emerald-800' : row.tone === 'amber' ? 'text-amber-900' : row.tone === 'red' ? 'text-red-800' : 'text-[#141414]'}`}>
                              ₹{fmt(row.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* RIGHT SIDE */}
                <div className="flex flex-col">
                  <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                    {activeTab === 'ie' ? 'Income (Credit Side)' : 'Assets'}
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
                        const row = rightRows[idx];
                        if (!row) {
                          return (
                            <tr key={idx} className="h-9">
                              <td className="px-4 border-r border-[#141414]/15">&nbsp;</td>
                              <td className="px-4">&nbsp;</td>
                            </tr>
                          );
                        }
                        const bg =
                          row.tone === 'deficit'
                            ? 'bg-red-50'
                            : row.tone === 'amber'
                            ? 'bg-amber-50'
                            : 'hover:bg-[#F9F9F8]';
                        return (
                          <tr key={idx} className={`h-9 ${bg}`}>
                            <td className={`px-4 border-r border-[#141414]/15 ${row.bold ? 'font-bold' : 'font-medium'} ${row.tone === 'deficit' ? 'text-red-900' : row.tone === 'amber' ? 'text-amber-900' : 'text-[#141414]'}`}>
                              {row.label}
                              {row.sub && <span className="ml-2 text-[10px] font-mono opacity-45">{row.sub}</span>}
                            </td>
                            <td className={`px-4 text-right font-mono ${row.bold ? 'font-bold' : 'font-semibold'} ${row.tone === 'deficit' ? 'text-red-800' : row.tone === 'amber' ? 'text-amber-900' : row.tone === 'green' ? 'text-emerald-800' : 'text-blue-900'}`}>
                              ₹{fmt(row.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-t-2 border-[#141414] bg-[#EAE9E4] font-bold text-xs">
                <div className="flex justify-between items-center py-3 px-4">
                  <span className="uppercase tracking-wider font-serif italic">
                    {activeTab === 'ie' ? 'Total Expenditure:' : 'Total Liabilities:'}
                  </span>
                  <span className="font-mono text-sm underline decoration-double underline-offset-4">
                    ₹{fmt(leftTotal)}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 px-4">
                  <span className="uppercase tracking-wider font-serif italic">
                    {activeTab === 'ie' ? 'Total Income:' : 'Total Assets:'}
                  </span>
                  <span className="font-mono text-sm underline decoration-double underline-offset-4">
                    ₹{fmt(rightTotal)}
                  </span>
                </div>
              </div>

              {activeTab === 'ie' ? (
                <div className={`py-2.5 text-[10px] text-center font-bold tracking-widest uppercase border-t border-[#141414] ${data.incomeExpenditure.surplus >= 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {data.incomeExpenditure.surplus >= 0
                    ? `● NET SURPLUS (EXCESS OF INCOME): ₹${fmt(data.incomeExpenditure.surplus)}`
                    : `▲ NET DEFICIT (EXCESS OF EXPENDITURE): ₹${fmt(data.incomeExpenditure.surplus)}`}
                </div>
              ) : (
                <div className={`py-2.5 text-[10px] text-center font-bold tracking-widest uppercase border-t border-[#141414] ${data.balanceSheet.isBalanced ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                  {data.balanceSheet.isBalanced
                    ? '● BALANCE SHEET IS MATCHED'
                    : '▲ BALANCED WITH OPENING DIFFERENCE'}
                </div>
              )}
            </div>
          )}
        </div>

        <RegisterPrintFooter />
      </div>
    </div>
  );
}
