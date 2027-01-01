import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Wallet,
} from 'lucide-react';
import DateInput from '../components/DateInput';
import ExportButton from '../components/ExportButton';
import PrintButton from '../components/PrintButton';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { formatDateDDMMYYYY, getDayName, shiftISODate } from '../utils/dateUtils';
import { exportDailyIncomeExpenses } from '../utils/exportUtils';

interface DailyLineItem {
  voucher_no: string;
  type: string;
  account_id: number | null;
  account_code: string;
  head_name: string;
  group_name: string;
  narration: string;
  amount: number;
  mode: string;
}

interface DailyReportData {
  date: string;
  latestVoucherDate: string;
  lastActivityDate: string | null;
  openingCashBalance: number;
  totalCashIncome: number;
  totalCashExpense: number;
  closingCashInHand: number;
  openingBankBalance: number;
  closingBankBalance: number;
  totalBankIncome: number;
  totalBankExpense: number;
  incomeItems: DailyLineItem[];
  expenseItems: DailyLineItem[];
  bankIncomeItems: DailyLineItem[];
  bankExpenseItems: DailyLineItem[];
}

interface MonthlyDayRow {
  date: string;
  openingBalance: number;
  cashIncome: number;
  cashExpense: number;
  closingCashInHand: number;
  voucherCount: number;
}

const fmtINR = (val: number) =>
  `₹${Math.abs(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtSignedINR = (val: number) =>
  val < -0.005 ? `-${fmtINR(val)}` : fmtINR(val);

export default function DailyIncomeExpenses() {
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState<DailyReportData | null>(null);
  const [monthlyDays, setMonthlyDays] = useState<MonthlyDayRow[]>([]);
  const [monthSummary, setMonthSummary] = useState({ opening: 0, closing: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDailyReport = (dateParam?: string) => {
    setLoading(true);
    setError('');
    const qs = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
    fetch(`/api/reports/daily-income-expenses${qs}`)
      .then(r => r.json())
      .then(data => {
        if (data && !data.error) {
          setReport(data);
          if (!dateParam && data.date) {
            setSelectedDate(data.date);
          }
        } else {
          setError(data?.error || 'Failed to load Daily Income & Expenses');
        }
      })
      .catch(() => setError('Daily Income & Expenses data load nahi ho saka.'))
      .finally(() => setLoading(false));
  };

  const loadMonthlyReport = (monthParam: string) => {
    setLoading(true);
    setError('');
    fetch(`/api/reports/daily-income-expenses/monthly?month=${encodeURIComponent(monthParam)}`)
      .then(r => r.json())
      .then(data => {
        if (data && !data.error) {
          setMonthlyDays(data.days || []);
          setMonthSummary({
            opening: data.monthOpeningBalance || 0,
            closing: data.monthClosingBalance || 0,
          });
        } else {
          setError(data?.error || 'Failed to load monthly summary');
        }
      })
      .catch(() => setError('Monthly summary load nahi ho saka.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (activeTab === 'daily') {
      loadDailyReport(selectedDate || undefined);
    } else {
      loadMonthlyReport(selectedMonth);
    }
  }, [activeTab, selectedDate, selectedMonth]);

  const effectiveDate = report?.date || selectedDate || new Date().toISOString().split('T')[0];
  const dateFormatted = formatDateDDMMYYYY(effectiveDate);
  const dayEnglish = getDayName(effectiveDate, false);
  const dayBilingual = getDayName(effectiveDate, true);

  const openingBal = report?.openingCashBalance ?? 0;
  const totalIncome = report?.totalCashIncome ?? 0;
  const totalExpense = report?.totalCashExpense ?? 0;
  const closingCash = report?.closingCashInHand ?? 0;

  // Build balanced dual-column register rows
  const leftRegisterRows: Array<{
    isPlaceholder?: boolean;
    isSystem?: boolean;
    voucher_no?: string;
    particulars?: string;
    narration?: string;
    mode?: string;
    account_id?: number | null;
    amount?: number;
  }> = [];

  if (openingBal >= 0) {
    leftRegisterRows.push({
      isSystem: true,
      voucher_no: '-',
      particulars: report?.lastActivityDate
        ? `Opening Balance (Last Day Closing • ${formatDateDDMMYYYY(report.lastActivityDate)})`
        : 'Opening Balance (Initial Cash b/d)',
      amount: openingBal,
    });
  }
  (report?.incomeItems || []).forEach(item => {
    leftRegisterRows.push({
      voucher_no: item.voucher_no,
      particulars: item.head_name,
      narration: item.narration,
      mode: item.mode,
      account_id: item.account_id,
      amount: item.amount,
    });
  });
  if (closingCash < -0.005) {
    leftRegisterRows.push({
      isSystem: true,
      voucher_no: '-',
      particulars: 'Closing Cash Shortage (Overdraft c/d)',
      amount: Math.abs(closingCash),
    });
  }

  const rightRegisterRows: Array<{
    isPlaceholder?: boolean;
    isSystem?: boolean;
    voucher_no?: string;
    particulars?: string;
    narration?: string;
    mode?: string;
    account_id?: number | null;
    amount?: number;
  }> = [];

  if (openingBal < -0.005) {
    rightRegisterRows.push({
      isSystem: true,
      voucher_no: '-',
      particulars: 'Opening Cash Shortage (Overdraft b/d)',
      amount: Math.abs(openingBal),
    });
  }
  (report?.expenseItems || []).forEach(item => {
    rightRegisterRows.push({
      voucher_no: item.voucher_no,
      particulars: item.head_name,
      narration: item.narration,
      mode: item.mode,
      account_id: item.account_id,
      amount: item.amount,
    });
  });
  if (closingCash >= -0.005) {
    rightRegisterRows.push({
      isSystem: true,
      voucher_no: '-',
      particulars: 'Daily Cash in Hand (Closing Balance c/d)',
      amount: closingCash,
    });
  }

  const maxRows = Math.max(leftRegisterRows.length, rightRegisterRows.length, 1);
  const paddedLeft = [...leftRegisterRows];
  const paddedRight = [...rightRegisterRows];
  while (paddedLeft.length < maxRows) paddedLeft.push({ isPlaceholder: true });
  while (paddedRight.length < maxRows) paddedRight.push({ isPlaceholder: true });

  const monthTotalIncome = monthlyDays.reduce((s, d) => s + d.cashIncome, 0);
  const monthTotalExpense = monthlyDays.reduce((s, d) => s + d.cashExpense, 0);

  return (
    <div className="flex flex-1 flex-col">
      {/* Header & Controls */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4 shrink-0 no-print">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Daily Income &amp; Expenses</h2>
          <p className="text-xs opacity-65 italic text-[#141414] mt-1">
            Last day closing as opening balance, daily income/expenses &amp; Cash in Hand register
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center border border-[#141414] bg-white p-0.5 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors cursor-pointer ${
              activeTab === 'daily' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#F2F1ED]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Daily Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monthly')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors cursor-pointer ${
              activeTab === 'monthly' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#F2F1ED]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Month Day-by-Day</span>
          </button>
        </div>

        {/* Date / Month & Actions */}
        <div className="flex flex-wrap items-end gap-2.5">
          {activeTab === 'daily' ? (
            <>
              <div className="flex flex-col">
                <label className="text-[9px] font-bold uppercase tracking-wider opacity-60 mb-1">
                  Date (DD/MM/YYYY) • {dayEnglish}
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftISODate(effectiveDate, -1))}
                    className="border border-[#141414] bg-white p-1.5 hover:bg-[#EAE9E4] cursor-pointer"
                    title="Previous Day"
                  >
                    <ChevronLeft className="w-4 h-4 text-[#141414]" />
                  </button>
                  <DateInput
                    value={effectiveDate}
                    onChange={setSelectedDate}
                    required
                    className="border border-[#141414] bg-white pl-2.5 py-1.5 text-xs font-mono focus:outline-none w-36"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate(shiftISODate(effectiveDate, 1))}
                    className="border border-[#141414] bg-white p-1.5 hover:bg-[#EAE9E4] cursor-pointer"
                    title="Next Day"
                  >
                    <ChevronRight className="w-4 h-4 text-[#141414]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
                    className="border border-[#141414] bg-white px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider hover:bg-[#EAE9E4] cursor-pointer"
                  >
                    Today
                  </button>
                </div>
              </div>

              {report && (
                <ExportButton
                  onExportExcel={() => exportDailyIncomeExpenses(report, 'excel')}
                  onExportCsv={() => exportDailyIncomeExpenses(report, 'csv')}
                  title="Export"
                />
              )}

              <PrintButton
                title={`Daily Income & Expenses (${dateFormatted} - ${dayEnglish})`}
                subtitle={`Date: ${dateFormatted} (${dayEnglish})`}
                elementId="print-area"
                fileName={`daily-income-expenses-${effectiveDate}`}
                reportDate={effectiveDate}
                defaultSignatures={{
                  includePreparedBy: true,
                  includeAccountant: true,
                  includePrincipal: true,
                  includeManager: false,
                }}
              />
            </>
          ) : (
            <>
              <div className="flex flex-col">
                <label className="text-[9px] font-bold uppercase tracking-wider opacity-60 mb-1">
                  Select Month
                </label>
                <div className="relative flex items-center">
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="border border-[#141414] bg-white pl-2 pr-8 py-1.5 text-xs font-mono focus:outline-none"
                  />
                  <Calendar className="w-4 h-4 absolute right-2.5 text-[#141414] pointer-events-none opacity-60" />
                </div>
              </div>

              <PrintButton
                title={`Monthly Daily Income & Expenses (${selectedMonth})`}
                subtitle={`Month: ${new Date(selectedMonth + '-02').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`}
                elementId="print-area"
                fileName={`monthly-daily-income-expenses-${selectedMonth}`}
                defaultSignatures={{
                  includePreparedBy: true,
                  includeAccountant: true,
                  includePrincipal: true,
                  includeManager: false,
                }}
              />
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 border border-red-400 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 no-print">
          {error}
        </div>
      )}

      {/* Printable Register Frame */}
      <div
        id="print-area"
        className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col"
      >
        {loading ? (
          <div className="p-16 text-center text-sm italic text-[#141414]/60">
            Loading Daily Income &amp; Expenses register...
          </div>
        ) : activeTab === 'daily' ? (
          <>
            {/* Register Official Header with Date & Day (Compact for A4 Print) */}
            <div className="daily-header-compact text-center py-2.5 px-4 border-b border-[#141414] bg-[#FCFBF7] shrink-0">
              <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#141414] opacity-75">
                <SchoolNameLabel />
              </h2>
              <h3 className="text-lg md:text-xl font-bold mt-0.5 uppercase text-[#141414] leading-tight">
                Daily Income &amp; Expenses Statement
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 mt-1 font-mono text-xs font-bold text-[#141414]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-800" />
                  DATE: {dateFormatted}
                </span>
                <span className="text-[#141414]/40">|</span>
                <span>DAY: {dayBilingual}</span>
              </div>
            </div>

            {/* 4-Part Cash Reconciliation Equation Strip */}
            <div className="daily-kpi-strip divide-y md:divide-y-0 md:divide-x divide-[#141414] border-b-2 border-[#141414] bg-[#FAF9F5] shrink-0">
              <div className="px-3 py-2">
                <div className="text-[9px] font-bold uppercase tracking-wider text-[#141414]/65">
                  Opening Balance (Last Day Closing)
                </div>
                <div
                  className={`font-mono tabular-nums text-sm md:text-base font-bold mt-0.5 ${
                    openingBal >= 0 ? 'text-blue-800' : 'text-red-700'
                  }`}
                >
                  {fmtSignedINR(openingBal)}
                </div>
                <div className="text-[9px] text-[#141414]/55">
                  {report?.lastActivityDate
                    ? `Prev: ${formatDateDDMMYYYY(report.lastActivityDate)}`
                    : 'Initial Opening Balance'}
                </div>
              </div>

              <div className="px-3 py-2">
                <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" />
                  <span>(+) Today&apos;s Income</span>
                </div>
                <div className="font-mono tabular-nums text-sm md:text-base font-bold text-emerald-700 mt-0.5">
                  {fmtINR(totalIncome)}
                </div>
                <div className="text-[9px] text-[#141414]/55">
                  {(report?.incomeItems || []).length} cash receipt{(report?.incomeItems || []).length === 1 ? '' : 's'}
                </div>
              </div>

              <div className="px-3 py-2">
                <div className="text-[9px] font-bold uppercase tracking-wider text-red-800 flex items-center gap-1">
                  <ArrowDownRight className="w-3 h-3" />
                  <span>(−) Today&apos;s Expenses</span>
                </div>
                <div className="font-mono tabular-nums text-sm md:text-base font-bold text-red-700 mt-0.5">
                  {fmtINR(totalExpense)}
                </div>
                <div className="text-[9px] text-[#141414]/55">
                  {(report?.expenseItems || []).length} cash payment{(report?.expenseItems || []).length === 1 ? '' : 's'}
                </div>
              </div>

              <div className={`px-3 py-2 ${closingCash >= 0 ? 'bg-emerald-50/70' : 'bg-red-50/80'}`}>
                <div className="text-[9px] font-bold uppercase tracking-wider text-[#141414]">
                  (=) Daily Cash in Hand
                </div>
                <div
                  className={`font-mono tabular-nums text-base md:text-lg font-bold mt-0.5 ${
                    closingCash >= 0 ? 'text-emerald-900' : 'text-red-700'
                  }`}
                >
                  {fmtSignedINR(closingCash)}
                </div>
                <div className="text-[9px] text-[#141414]/65">
                  Closing Balance (Carry Forward)
                </div>
              </div>
            </div>

            {/* Dual-Column Daily Income (Left) & Expenses (Right) Register */}
            <div className="flex-1 overflow-auto">
              <div className="min-w-[820px] flex flex-col daily-register-body">
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-b border-[#141414]">
                  {/* LEFT SIDE: DAILY INCOME / RECEIPTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-1.5 border-b border-[#141414] font-bold text-[11px] uppercase tracking-widest">
                      Daily Income / Receipts (आवक)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-[#141414]">
                          <th className="py-1.5 px-2.5 border-r border-[#141414]/15">Income Head / Particulars</th>
                          <th className="py-1.5 px-2.5 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414]/10 font-mono text-xs">
                        {paddedLeft.map((row, idx) => (
                          <tr key={idx} className="h-9 hover:bg-[#F2F1ED]/50">
                            {row.isPlaceholder ? (
                              <>
                                <td className="py-1.5 px-2.5 border-r border-[#141414]/15">&nbsp;</td>
                                <td className="py-1.5 px-2.5 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414]/15 font-sans font-medium text-[#141414]">
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    {row.account_id && !row.isSystem ? (
                                      <Link
                                        to={`/reports/ledger?account=${row.account_id}`}
                                        className="hover:underline text-[#141414] print:no-underline"
                                      >
                                        {row.particulars}
                                      </Link>
                                    ) : (
                                      <span className={row.isSystem ? 'font-bold italic text-blue-800' : ''}>
                                        {row.particulars}
                                      </span>
                                    )}
                                    {row.mode === 'CONTRA' && (
                                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-blue-100 text-blue-800 border border-blue-300 leading-none">
                                        Bank Withdrawal
                                      </span>
                                    )}
                                  </div>
                                  {row.narration && (
                                    <div className="text-[11px] text-gray-600 font-normal mt-0.5">
                                      {row.narration}
                                    </div>
                                  )}
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-bold tabular-nums ${
                                    row.isSystem ? 'text-blue-800' : 'text-emerald-700'
                                  }`}
                                >
                                  {row.amount !== undefined ? row.amount.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* RIGHT SIDE: DAILY EXPENSES / PAYMENTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-1.5 border-b border-[#141414] font-bold text-[11px] uppercase tracking-widest">
                      Daily Expenses / Payments (खर्च)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-[#141414]">
                          <th className="py-1.5 px-2.5 border-r border-[#141414]/15">Expense Head / Particulars</th>
                          <th className="py-1.5 px-2.5 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414]/10 font-mono text-xs">
                        {paddedRight.map((row, idx) => (
                          <tr key={idx} className="h-9 hover:bg-[#F2F1ED]/50">
                            {row.isPlaceholder ? (
                              <>
                                <td className="py-1.5 px-2.5 border-r border-[#141414]/15">&nbsp;</td>
                                <td className="py-1.5 px-2.5 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-1.5 px-2.5 border-r border-[#141414]/15 font-sans font-medium text-[#141414]">
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    {row.account_id && !row.isSystem ? (
                                      <Link
                                        to={`/reports/ledger?account=${row.account_id}`}
                                        className="hover:underline text-[#141414] print:no-underline"
                                      >
                                        {row.particulars}
                                      </Link>
                                    ) : (
                                      <span
                                        className={
                                          row.isSystem
                                            ? closingCash >= 0
                                              ? 'font-bold italic text-emerald-800'
                                              : 'font-bold italic text-red-700'
                                            : ''
                                        }
                                      >
                                        {row.particulars}
                                      </span>
                                    )}
                                    {row.mode === 'CONTRA' && (
                                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-blue-100 text-blue-800 border border-blue-300 leading-none">
                                        Bank Deposit
                                      </span>
                                    )}
                                  </div>
                                  {row.narration && (
                                    <div className="text-[11px] text-gray-600 font-normal mt-0.5">
                                      {row.narration}
                                    </div>
                                  )}
                                </td>
                                <td
                                  className={`py-1.5 px-2.5 text-right font-bold tabular-nums ${
                                    row.isSystem
                                      ? closingCash >= 0
                                        ? 'text-emerald-800'
                                        : 'text-red-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {row.amount !== undefined ? row.amount.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totals Bar */}
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] bg-[#EAE9E4] font-bold text-xs border-b border-[#141414] shrink-0">
                  <div className="flex justify-between items-center py-2 px-4">
                    <span className="uppercase tracking-wider font-serif italic text-xs md:text-sm text-[#141414]">
                      Today&apos;s Total Income:
                    </span>
                    <span className="font-mono tabular-nums text-sm md:text-base text-emerald-800">
                      {fmtINR(totalIncome)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-2 px-4">
                    <span className="uppercase tracking-wider font-serif italic text-xs md:text-sm text-[#141414]">
                      Today&apos;s Total Expenses:
                    </span>
                    <span className="font-mono tabular-nums text-sm md:text-base text-red-800">
                      {fmtINR(totalExpense)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Expenses from Bank (only if bank expenses exist on this date — no bank balance or bank income shown) */}
            {(report?.bankExpenseItems?.length || 0) > 0 && (
              <div className="bg-[#FAF9F5] border-b border-[#141414] px-4 py-2.5 shrink-0">
                <div className="border border-[#141414]/25 bg-white px-3 py-2 text-xs">
                  <div className="flex items-center justify-between font-bold text-[10px] uppercase tracking-wider text-red-800 border-b border-gray-200 pb-1 mb-1">
                    <span>Expenses from Bank ({dateFormatted})</span>
                    <span className="font-mono text-xs">{fmtINR(report?.totalBankExpense || 0)}</span>
                  </div>
                  {(report?.bankExpenseItems || []).map((b, i) => (
                    <div key={i} className="flex justify-between items-start gap-4 py-0.5 border-b border-gray-100 last:border-0">
                      <div>
                        <span className="font-medium text-[#141414]">{b.head_name}</span>
                        {b.narration && <span className="text-[11px] text-gray-500 ml-1.5">({b.narration})</span>}
                      </div>
                      <span className="font-mono font-bold text-red-700 shrink-0">{fmtINR(b.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Official Print Footer with Prepared By, Accountant Sign, Principal Sign & Date/Day */}
            <RegisterPrintFooter
              forcePreparedBy
              forceAccountant
              forcePrincipal
              reportDate={effectiveDate}
            />
          </>
        ) : (
          /* TAB 2: MONTH DAY-BY-DAY INCOME, EXPENSE & CASH-IN-HAND LOG */
          <div className="flex-1 overflow-auto flex flex-col">
            <div className="daily-header-compact text-center py-3 px-4 border-b border-[#141414] bg-[#FCFBF7] shrink-0">
              <h2 className="text-[11px] font-bold uppercase tracking-widest text-[#141414] opacity-75">
                <SchoolNameLabel />
              </h2>
              <h3 className="text-lg md:text-xl font-bold mt-0.5 uppercase text-[#141414]">
                Monthly Daily Income, Expenses &amp; Cash in Hand Register
              </h3>
              <p className="text-xs font-mono font-bold mt-1 text-[#141414]">
                MONTH: {new Date(selectedMonth + '-02').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
                &nbsp;|&nbsp; Month Opening: {fmtSignedINR(monthSummary.opening)}
                &nbsp;|&nbsp; Month Closing Cash in Hand: {fmtSignedINR(monthSummary.closing)}
              </p>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#EAE9E4] border-b border-[#141414] z-10">
                  <tr className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                    <th className="py-3 px-5 text-left border-r border-[#141414]/20">Date</th>
                    <th className="py-3 px-5 text-left border-r border-[#141414]/20">Day</th>
                    <th className="py-3 px-5 text-right border-r border-[#141414]/20">Opening Balance (₹)</th>
                    <th className="py-3 px-5 text-right border-r border-[#141414]/20">Daily Income (₹)</th>
                    <th className="py-3 px-5 text-right border-r border-[#141414]/20">Daily Expenses (₹)</th>
                    <th className="py-3 px-5 text-right border-r border-[#141414]/20">Cash in Hand (₹)</th>
                    <th className="no-print py-3 px-4 text-center w-28">Open Sheet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141414]/15 font-mono text-[13px] text-[#141414]">
                  {monthlyDays.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center font-sans opacity-55 italic">
                        No transactions recorded in this month.
                      </td>
                    </tr>
                  ) : (
                    monthlyDays.map(item => (
                      <tr key={item.date} className="hover:bg-[#F2F1ED] h-11">
                        <td className="py-2.5 px-5 font-bold font-sans border-r border-[#141414]/15">
                          {formatDateDDMMYYYY(item.date)}
                        </td>
                        <td className="py-2.5 px-5 font-sans border-r border-[#141414]/15 opacity-80">
                          {getDayName(item.date)}
                        </td>
                        <td className="py-2.5 px-5 text-right border-r border-[#141414]/15 tabular-nums text-blue-800">
                          {fmtSignedINR(item.openingBalance)}
                        </td>
                        <td className="py-2.5 px-5 text-right border-r border-[#141414]/15 tabular-nums text-emerald-700 font-bold">
                          {fmtINR(item.cashIncome)}
                        </td>
                        <td className="py-2.5 px-5 text-right border-r border-[#141414]/15 tabular-nums text-red-700 font-bold">
                          {fmtINR(item.cashExpense)}
                        </td>
                        <td className="py-2.5 px-5 text-right border-r border-[#141414]/15 tabular-nums font-bold">
                          <span className={item.closingCashInHand >= 0 ? 'text-emerald-900' : 'text-red-700'}>
                            {fmtSignedINR(item.closingCashInHand)}
                          </span>
                        </td>
                        <td className="no-print py-2.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(item.date);
                              setActiveTab('daily');
                            }}
                            className="bg-[#141414] text-white p-1.5 rounded hover:opacity-85 transition-opacity cursor-pointer"
                            title="Open Daily Sheet"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {monthlyDays.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#EAE9E4] border-t-2 border-[#141414] font-bold font-mono text-xs">
                      <td colSpan={2} className="py-3 px-5 font-sans uppercase tracking-wider border-r border-[#141414]/20">
                        Month Totals ({monthlyDays.length} active days)
                      </td>
                      <td className="py-3 px-5 text-right border-r border-[#141414]/20 text-blue-800">
                        Open: {fmtSignedINR(monthSummary.opening)}
                      </td>
                      <td className="py-3 px-5 text-right border-r border-[#141414]/20 text-emerald-800">
                        {fmtINR(monthTotalIncome)}
                      </td>
                      <td className="py-3 px-5 text-right border-r border-[#141414]/20 text-red-800">
                        {fmtINR(monthTotalExpense)}
                      </td>
                      <td className="py-3 px-5 text-right border-r border-[#141414]/20 text-emerald-900">
                        Close: {fmtSignedINR(monthSummary.closing)}
                      </td>
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <RegisterPrintFooter
              forcePreparedBy
              forceAccountant
              forcePrincipal
            />
          </div>
        )}
      </div>
    </div>
  );
}
