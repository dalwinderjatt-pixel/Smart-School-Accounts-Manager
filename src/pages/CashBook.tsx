import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Account } from '../types';
import { Calendar, Eye, FileText, ArrowRightLeft, AlertTriangle } from 'lucide-react';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import { exportCashBook, exportCashBookSummaryLog } from '../utils/exportUtils';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import DateInput from '../components/DateInput';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

export default function CashBook() {
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [entries, setEntries] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [activeTab, setActiveTab] = useState<'daily-register' | 'summary-ledger' | 'monthly-view'>('daily-register');

  useEffect(() => {
    fetch('/api/accounts/cash-bank')
      .then(r => r.json())
      .then(data => {
        const cashOnly = data.filter((a: any) => a.is_cash === 1);
        setCashAccounts(cashOnly);
        if (cashOnly.length > 0) setSelectedAccountId(cashOnly[0].id.toString());
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedAccountId) return;
    fetch(`/api/reports/ledger/${selectedAccountId}`)
      .then(r => r.json())
      .then(data => {
        setEntries(data);
        if (data.length > 0) {
          // Default to the latest date in the entries
          const dates = data.map((e: any) => e.date);
          const uniqueDates = Array.from(new Set(dates)).sort();
          if (uniqueDates.length > 0) {
            setSelectedDate(uniqueDates[uniqueDates.length - 1] as string);
          } else {
            setSelectedDate(new Date().toISOString().split('T')[0]);
          }
        } else {
          setSelectedDate(new Date().toISOString().split('T')[0]);
        }
      })
      .catch(console.error);
  }, [selectedAccountId]);

  const selectedAccount = cashAccounts.find(a => a.id.toString() === selectedAccountId);

  // Group and format entries for physical register layout
  const cleanParticulars = (val: string) => {
    if (!val) return '';
    if (val.startsWith('To ')) return val.slice(3);
    if (val.startsWith('By ')) return val.slice(3);
    return val;
  };

  const formatExportParticulars = (e: any) => {
    const modePrefix = e.is_bank_cheque ? '[Paid from Bank] ' : '';
    const base = e.narration ? `${e.particulars} ${e.narration}` : e.particulars;
    return `${modePrefix}${base || ''}`.trim();
  };

  const renderParticularsCell = (e: any, side: 'receipt' | 'payment') => {
    const isSystemRow = e.voucher_no === '-';
    const targetLedgerId = e.is_bank_cheque
      ? (side === 'payment' ? e.payment_account_id : e.bank_account_id)
      : e.opposing_account_id;

    return (
      <>
        <div className="flex items-center flex-wrap gap-1.5">
          {targetLedgerId && !isSystemRow ? (
            <Link
              to={`/reports/ledger?account=${targetLedgerId}`}
              className="hover:underline text-[#141414] print:no-underline"
              title="Open separate Ledger for this account"
            >
              {e.particulars}
            </Link>
          ) : (
            <span className={isSystemRow ? 'font-bold italic text-blue-800' : ''}>
              {e.particulars}
            </span>
          )}
          {e.is_bank_cheque && (
            <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-blue-100 text-blue-800 border border-blue-300 leading-none">
              Paid from Bank
            </span>
          )}
        </div>
        {e.narration && (
          <div className="text-[11px] text-gray-600 font-normal mt-0.5">{e.narration}</div>
        )}
      </>
    );
  };

  // Base Opening Balance from the account setup
  const initialOpBal = selectedAccount ? selectedAccount.opening_balance || 0 : 0;
  const initialOpType = selectedAccount ? selectedAccount.opening_balance_type || 'Dr' : 'Dr';
  const baseBal = initialOpType === 'Dr' ? initialOpBal : -initialOpBal;

  // --- MATH FOR DAILY CALCULATIONS ---
  // 1. Calculate cumulative balance before the selected date
  const previousDebits = entries.filter(e => e.date < selectedDate).reduce((sum, e) => sum + (e.debit || 0), 0);
  const previousCredits = entries.filter(e => e.date < selectedDate).reduce((sum, e) => sum + (e.credit || 0), 0);
  const dayOpeningBalance = baseBal + previousDebits - previousCredits;

  // 2. Day's receipts & payments
  const dayReceiptEntries = entries.filter(e => e.date === selectedDate && e.debit > 0).map(e => ({
    ...e,
    particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
  }));

  const dayPaymentEntries = entries.filter(e => e.date === selectedDate && e.credit > 0).map(e => ({
    ...e,
    particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
  }));

  const dayTotalReceiptsSum = dayReceiptEntries.reduce((sum, e) => sum + e.debit, 0);
  const dayTotalPaymentsSum = dayPaymentEntries.reduce((sum, e) => sum + e.credit, 0);

  // 3. Closing Balance for the day
  const dayClosingBalance = dayOpeningBalance + dayTotalReceiptsSum - dayTotalPaymentsSum;

  // --- MATH FOR MONTHLY CALCULATIONS ---
  const uniqueMonthDates = Array.from(new Set(
    entries.filter(e => e.date.startsWith(selectedMonth)).map(e => e.date)
  )).sort();

  const monthReceiptsList: any[] = [];
  const monthPaymentsList: any[] = [];
  let monthTotalReceiptsSum = 0;
  let monthTotalPaymentsSum = 0;

  if (uniqueMonthDates.length === 0) {
    const monthStartLimit = `${selectedMonth}-01`;
    const monthPreviousDebits = entries.filter(e => e.date < monthStartLimit).reduce((sum, e) => sum + (e.debit || 0), 0);
    const monthPreviousCredits = entries.filter(e => e.date < monthStartLimit).reduce((sum, e) => sum + (e.credit || 0), 0);
    const monthOpeningBalance = baseBal + monthPreviousDebits - monthPreviousCredits;

    if (monthOpeningBalance >= 0) {
      monthReceiptsList.push({
        date: monthStartLimit,
        voucher_no: '-',
        particulars: 'Opening Balance (Balance b/d)',
        debit: monthOpeningBalance,
        credit: 0
      });
      monthPaymentsList.push({
        date: monthStartLimit,
        voucher_no: '-',
        particulars: 'Closing Balance (Balance c/d)',
        debit: 0,
        credit: monthOpeningBalance
      });
    } else {
      monthReceiptsList.push({
        date: monthStartLimit,
        voucher_no: '-',
        particulars: 'Closing Balance (Balance c/d) (Overdraft)',
        debit: Math.abs(monthOpeningBalance),
        credit: 0
      });
      monthPaymentsList.push({
        date: monthStartLimit,
        voucher_no: '-',
        particulars: 'Opening Balance (Balance b/d) (Overdraft)',
        debit: 0,
        credit: Math.abs(monthOpeningBalance)
      });
    }
  } else {
    uniqueMonthDates.forEach(d => {
      const priorDebits = entries.filter(e => e.date < d).reduce((sum, e) => sum + (e.debit || 0), 0);
      const priorCredits = entries.filter(e => e.date < d).reduce((sum, e) => sum + (e.credit || 0), 0);
      const dayOp = baseBal + priorDebits - priorCredits;

      const dayRecs = entries.filter(e => e.date === d && e.debit > 0).map(e => ({
        ...e,
        particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
      }));

      const dayPays = entries.filter(e => e.date === d && e.credit > 0).map(e => ({
        ...e,
        particulars: e.opposing_account_name || (e.particulars ? cleanParticulars(e.particulars) : e.type)
      }));

      const dayTotalRecs = dayRecs.reduce((sum, e) => sum + e.debit, 0);
      const dayTotalPays = dayPays.reduce((sum, e) => sum + e.credit, 0);
      const dayCl = dayOp + dayTotalRecs - dayTotalPays;

      monthTotalReceiptsSum += dayTotalRecs;
      monthTotalPaymentsSum += dayTotalPays;

      const dayReceiptsSubList: any[] = [];
      if (dayOp >= 0) {
        dayReceiptsSubList.push({
          date: d,
          voucher_no: '-',
          particulars: 'Opening Balance (Balance b/d)',
          debit: dayOp,
          credit: 0
        });
      }
      dayReceiptsSubList.push(...dayRecs);
      if (dayCl < 0) {
        dayReceiptsSubList.push({
          date: d,
          voucher_no: '-',
          particulars: 'Closing Balance (Balance c/d) (Overdraft)',
          debit: Math.abs(dayCl),
          credit: 0
        });
      }

      const dayPaymentsSubList: any[] = [];
      if (dayOp < 0) {
        dayPaymentsSubList.push({
          date: d,
          voucher_no: '-',
          particulars: 'Opening Balance (Balance b/d) (Overdraft)',
          debit: 0,
          credit: Math.abs(dayOp)
        });
      }
      dayPaymentsSubList.push(...dayPays);
      if (dayCl >= 0) {
        dayPaymentsSubList.push({
          date: d,
          voucher_no: '-',
          particulars: 'Closing Balance (Balance c/d)',
          debit: 0,
          credit: dayCl
        });
      }

      const maxDayRows = Math.max(dayReceiptsSubList.length, dayPaymentsSubList.length);
      while (dayReceiptsSubList.length < maxDayRows) {
        dayReceiptsSubList.push({ isPlaceholder: true, date: d });
      }
      while (dayPaymentsSubList.length < maxDayRows) {
        dayPaymentsSubList.push({ isPlaceholder: true, date: d });
      }

      monthReceiptsList.push(...dayReceiptsSubList);
      monthPaymentsList.push(...dayPaymentsSubList);
    });
  }

  const paddedMonthReceipts = monthReceiptsList;
  const paddedMonthPayments = monthPaymentsList;

  // --- REGISTER LISTS ---
  const receiptsList: any[] = [];
  if (dayOpeningBalance >= 0) {
    receiptsList.push({
      date: selectedDate,
      voucher_no: '-',
      particulars: 'Opening Balance (Balance b/d)',
      debit: dayOpeningBalance,
      credit: 0
    });
  }
  receiptsList.push(...dayReceiptEntries);
  if (dayClosingBalance < 0) {
    receiptsList.push({
      date: selectedDate,
      voucher_no: '-',
      particulars: 'Closing Balance (Balance c/d) (Overdraft)',
      debit: Math.abs(dayClosingBalance),
      credit: 0
    });
  }

  const paymentsList: any[] = [];
  if (dayOpeningBalance < 0) {
    paymentsList.push({
      date: selectedDate,
      voucher_no: '-',
      particulars: 'Opening Balance (Balance b/d) (Overdraft)',
      debit: 0,
      credit: Math.abs(dayOpeningBalance)
    });
  }
  paymentsList.push(...dayPaymentEntries);
  if (dayClosingBalance >= 0) {
    paymentsList.push({
      date: selectedDate,
      voucher_no: '-',
      particulars: 'Closing Balance (Balance c/d)',
      debit: 0,
      credit: dayClosingBalance
    });
  }

  // Padded rows to balance visual heights of both columns
  const maxRows = Math.max(receiptsList.length, paymentsList.length);
  const paddedReceipts: any[] = [...receiptsList];
  const paddedPayments: any[] = [...paymentsList];

  while (paddedReceipts.length < maxRows) {
    paddedReceipts.push({ isPlaceholder: true });
  }
  while (paddedPayments.length < maxRows) {
    paddedPayments.push({ isPlaceholder: true });
  }

  // Balanced totals at the bottom
  const dayGrandTotal = Math.max(
    dayTotalReceiptsSum + (dayOpeningBalance >= 0 ? dayOpeningBalance : 0) + (dayClosingBalance < 0 ? Math.abs(dayClosingBalance) : 0),
    dayTotalPaymentsSum + (dayOpeningBalance < 0 ? Math.abs(dayOpeningBalance) : 0) + (dayClosingBalance >= 0 ? dayClosingBalance : 0)
  );

  // --- DAILY SUMMARY LOG CALCULATIONS ---
  const uniqueDatesSorted = Array.from(new Set(entries.map(e => e.date))).sort();
  const dailySummaryList = uniqueDatesSorted.map(d => {
    const priorDebits = entries.filter(e => e.date < d).reduce((sum, e) => sum + (e.debit || 0), 0);
    const priorCredits = entries.filter(e => e.date < d).reduce((sum, e) => sum + (e.credit || 0), 0);
    const op = baseBal + priorDebits - priorCredits;

    const receipts = entries.filter(e => e.date === d).reduce((sum, e) => sum + (e.debit || 0), 0);
    const payments = entries.filter(e => e.date === d).reduce((sum, e) => sum + (e.credit || 0), 0);
    const cl = op + receipts - payments;

    return {
      date: d,
      openingBalance: op,
      totalReceipts: receipts,
      totalPayments: payments,
      closingBalance: cl
    };
  });

  return (
    <div className="flex flex-1 flex-col">
      {/* Header and Controls */}
      <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shrink-0">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Cash Book</h2>
          <p className="text-xs opacity-60 italic text-[#141414] mt-1">Daily dual-column school register & cash journal</p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center border border-[#141414] bg-white p-0.5 self-start">
          <button 
            onClick={() => setActiveTab('daily-register')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors ${activeTab === 'daily-register' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#F2F1ED]'}`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Daily Register</span>
          </button>
          <button 
            onClick={() => setActiveTab('monthly-view')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors ${activeTab === 'monthly-view' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#F2F1ED]'}`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Monthly View</span>
          </button>
          <button 
            onClick={() => setActiveTab('summary-ledger')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors ${activeTab === 'summary-ledger' ? 'bg-[#141414] text-white' : 'text-[#141414] hover:bg-[#F2F1ED]'}`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Daily Summary Log</span>
          </button>
        </div>

        {/* Account and Date Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col">
            <label className="text-[9px] font-bold uppercase tracking-wider opacity-60 mb-1">Select Account</label>
            <select 
              value={selectedAccountId}
              onChange={e => setSelectedAccountId(e.target.value)}
              className="border border-[#141414] bg-white px-2 py-1.5 text-xs font-mono focus:outline-none min-w-[180px]"
            >
              {cashAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>

          {activeTab === 'daily-register' && (
            <div className="flex flex-col">
              <label className="text-[9px] font-bold uppercase tracking-wider opacity-60 mb-1">Select Register Date (DD/MM/YYYY)</label>
              <DateInput
                value={selectedDate}
                onChange={setSelectedDate}
                required
                className="border border-[#141414] bg-white pl-2.5 py-1.5 text-xs font-mono focus:outline-none w-36"
              />
            </div>
          )}

          {activeTab === 'monthly-view' && (
            <div className="flex flex-col">
              <label className="text-[9px] font-bold uppercase tracking-wider opacity-60 mb-1">Select Month</label>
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
          )}

          <ExportButton
            onExportExcel={() => {
              const mapExportRow = (e: any, isReceipt: boolean) =>
                e.isPlaceholder
                  ? { isPlaceholder: true }
                  : {
                      date: e.date,
                      voucher_no: e.voucher_no,
                      particulars: formatExportParticulars(e),
                      amount: isReceipt ? e.debit : e.credit,
                    };

              if (activeTab === 'monthly-view') {
                const monthTitle = new Date(selectedMonth + '-02').toLocaleDateString('en-GB', {
                  month: 'long',
                  year: 'numeric',
                });
                exportCashBook(
                  selectedMonth,
                  paddedMonthReceipts.map(e => mapExportRow(e, true)),
                  paddedMonthPayments.map(e => mapExportRow(e, false)),
                  {
                    openingBalance: dayOpeningBalance,
                    totalReceipts: monthTotalReceiptsSum,
                    totalPayments: monthTotalPaymentsSum,
                    closingBalance: dayClosingBalance,
                  },
                  'excel',
                  undefined,
                  selectedAccount?.name || 'Cash',
                  `MONTH: ${monthTitle}`
                );
              } else if (activeTab === 'summary-ledger') {
                exportCashBookSummaryLog(
                  selectedAccount?.name || 'Cash',
                  dailySummaryList,
                  'excel',
                  undefined,
                  selectedMonth
                );
              } else {
                const dateHeading = formatDateDDMMYYYY(selectedDate || new Date());
                exportCashBook(
                  selectedDate || 'Register',
                  paddedReceipts.map(e => mapExportRow(e, true)),
                  paddedPayments.map(e => mapExportRow(e, false)),
                  {
                    openingBalance: dayOpeningBalance,
                    totalReceipts: dayTotalReceiptsSum,
                    totalPayments: dayTotalPaymentsSum,
                    closingBalance: dayClosingBalance,
                  },
                  'excel',
                  undefined,
                  selectedAccount?.name || 'Cash',
                  `DATE: ${dateHeading}`
                );
              }
            }}
            onExportCsv={() => {
              const mapExportRow = (e: any, isReceipt: boolean) =>
                e.isPlaceholder
                  ? { isPlaceholder: true }
                  : {
                      date: e.date,
                      voucher_no: e.voucher_no,
                      particulars: formatExportParticulars(e),
                      amount: isReceipt ? e.debit : e.credit,
                    };

              if (activeTab === 'monthly-view') {
                const monthTitle = new Date(selectedMonth + '-02').toLocaleDateString('en-GB', {
                  month: 'long',
                  year: 'numeric',
                });
                exportCashBook(
                  selectedMonth,
                  paddedMonthReceipts.map(e => mapExportRow(e, true)),
                  paddedMonthPayments.map(e => mapExportRow(e, false)),
                  {
                    openingBalance: dayOpeningBalance,
                    totalReceipts: monthTotalReceiptsSum,
                    totalPayments: monthTotalPaymentsSum,
                    closingBalance: dayClosingBalance,
                  },
                  'csv',
                  undefined,
                  selectedAccount?.name || 'Cash',
                  `MONTH: ${monthTitle}`
                );
              } else if (activeTab === 'summary-ledger') {
                exportCashBookSummaryLog(
                  selectedAccount?.name || 'Cash',
                  dailySummaryList,
                  'csv',
                  undefined,
                  selectedMonth
                );
              } else {
                const dateHeading = formatDateDDMMYYYY(selectedDate || new Date());
                exportCashBook(
                  selectedDate || 'Register',
                  paddedReceipts.map(e => mapExportRow(e, true)),
                  paddedPayments.map(e => mapExportRow(e, false)),
                  {
                    openingBalance: dayOpeningBalance,
                    totalReceipts: dayTotalReceiptsSum,
                    totalPayments: dayTotalPaymentsSum,
                    closingBalance: dayClosingBalance,
                  },
                  'csv',
                  undefined,
                  selectedAccount?.name || 'Cash',
                  `DATE: ${dateHeading}`
                );
              }
            }}
            title="Export"
          />

          <PrintButton 
            title={`Cash Book - ${selectedAccount?.name || 'Account'}`} 
            subtitle="SmartSchool Accounts Manager"
            elementId="print-area" 
            fileName={`cashbook-${selectedAccount?.name || 'report'}`} 
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        {!selectedAccount ? (
          <div className="flex items-center justify-center h-full pt-32 text-[#141414] font-sans opacity-50 italic">
            No Cash Accounts Found.
          </div>
        ) : activeTab === 'daily-register' ? (
          /* TAB 1: DAILY SPLIT REGISTER VIEW */
          <>
            {/* Header info */}
            <div className="text-center py-6 border-b border-[#141414] bg-[#FCFBF7] shrink-0">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#141414] opacity-70"><SchoolNameLabel /></h2>
              <h3 className="text-2xl font-bold mt-1 uppercase text-[#141414]">Cash Book - {selectedAccount.name}</h3>
              <div className="flex items-center justify-center gap-1.5 mt-2 font-mono text-sm font-bold text-[#141414]">
                <Calendar className="w-4 h-4 text-blue-800" />
                <span>DATE: {formatDateDDMMYYYY(selectedDate || new Date())}</span>
              </div>
              {dayClosingBalance < -0.01 && (
                <div className="mt-3 mx-auto max-w-lg bg-red-100 border-2 border-red-600 px-4 py-2.5 text-red-900 flex items-center justify-center gap-2 font-bold text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-600 animate-bounce" />
                  <span>⚠️ चेतावनी: इस दिन का क्लोजिंग बैलेंस माइनस (-₹{Math.abs(dayClosingBalance).toFixed(2)}) है! कृपया रसीद (Receipts) दर्ज करके इसे ठीक करें।</span>
                </div>
              )}
            </div>

            {/* Split Register Ledger */}
            <div className="flex-1 overflow-auto">
              <div className="min-w-[1000px] flex flex-col h-full">
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-b border-[#141414] flex-1">
                  
                  {/* LEFT SIDE: RECEIPTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                      Receipts (Debit Side)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Date</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10">Particulars</th>
                          <th className="py-2.5 px-3 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                        {paddedReceipts.map((e, idx) => (
                          <tr key={idx} className="h-11 hover:bg-[#F2F1ED] hover:bg-opacity-50">
                            {e.isPlaceholder ? (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap opacity-65">
                                  {formatDateDDMMYYYY(e.date)}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center text-[11px] opacity-70">
                                  {e.voucher_no}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                  {renderParticularsCell(e, 'receipt')}
                                </td>
                                <td className={`py-2 px-3 text-right font-bold ${e.voucher_no === '-' ? 'text-blue-800' : 'text-green-700'}`}>
                                  {e.debit > 0 ? e.debit.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* RIGHT SIDE: PAYMENTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                      Payments (Credit Side)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Date</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10">Particulars</th>
                          <th className="py-2.5 px-3 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                        {paddedPayments.map((e, idx) => (
                          <tr key={idx} className="h-11 hover:bg-[#F2F1ED] hover:bg-opacity-50">
                            {e.isPlaceholder ? (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap opacity-65">
                                  {formatDateDDMMYYYY(e.date)}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center text-[11px] opacity-70">
                                  {e.voucher_no}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                  {renderParticularsCell(e, 'payment')}
                                </td>
                                <td className={`py-2 px-3 text-right font-bold ${e.voucher_no === '-' ? 'text-blue-800' : 'text-red-700'}`}>
                                  {e.credit > 0 ? e.credit.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                </div>

                {/* Balanced Totals Bar */}
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] bg-[#EAE9E4] font-bold text-xs border-b border-[#141414] shrink-0">
                  <div className="flex justify-between items-center py-3.5 px-6">
                    <span className="uppercase tracking-wider font-serif italic text-sm text-[#141414]">Total Receipts (Dr):</span>
                    <span className="font-mono text-base text-green-800 underline decoration-double decoration-2 underline-offset-4">
                      ₹{dayTotalReceiptsSum.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-3.5 px-6">
                    <span className="uppercase tracking-wider font-serif italic text-sm text-[#141414]">Total Payments (Cr):</span>
                    <span className="font-mono text-base text-red-800 underline decoration-double decoration-2 underline-offset-4">
                      ₹{dayTotalPaymentsSum.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Print & View Footer */}
                <RegisterPrintFooter />
              </div>
            </div>
          </>
        ) : activeTab === 'monthly-view' ? (
          /* TAB 2: MONTHLY VIEW */
          <>
            {/* Header info */}
            <div className="text-center py-6 border-b border-[#141414] bg-[#FCFBF7] shrink-0">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#141414] opacity-70"><SchoolNameLabel /></h2>
              <h3 className="text-2xl font-bold mt-1 uppercase text-[#141414]">Cash Book - {selectedAccount.name}</h3>
              <div className="flex items-center justify-center gap-1.5 mt-2 font-mono text-sm font-bold text-[#141414]">
                <Calendar className="w-4 h-4 text-blue-800" />
                <span>MONTH: {new Date(selectedMonth + '-02').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
              </div>
            </div>

            {/* Split Register Ledger */}
            <div className="flex-1 overflow-auto">
              <div className="min-w-[1000px] flex flex-col h-full">
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] border-b border-[#141414] flex-1">
                  
                  {/* LEFT SIDE: RECEIPTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                      Receipts (Debit Side)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Date</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10">Particulars</th>
                          <th className="py-2.5 px-3 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                        {paddedMonthReceipts.map((e, idx) => (
                          <tr 
                            key={idx} 
                            className={`h-11 hover:bg-[#F2F1ED] hover:bg-opacity-50 ${
                              e.particulars && e.particulars.startsWith('Closing Balance') 
                                ? 'border-b-2 border-solid border-[#141414]' 
                                : ''
                            }`}
                          >
                            {e.isPlaceholder ? (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap opacity-65">
                                  {e.date ? formatDateDDMMYYYY(e.date) : '-'}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center text-[11px] opacity-70">
                                  {e.voucher_no}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                  {renderParticularsCell(e, 'receipt')}
                                </td>
                                <td className={`py-2 px-3 text-right font-bold ${e.voucher_no === '-' ? 'text-blue-800' : 'text-green-700'}`}>
                                  {e.debit > 0 ? e.debit.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* RIGHT SIDE: PAYMENTS */}
                  <div className="flex flex-col bg-[#FCFBF7]">
                    <div className="bg-[#EAE9E4] text-center py-2 border-b border-[#141414] font-bold text-xs uppercase tracking-widest">
                      Payments (Credit Side)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] text-[10px] uppercase font-bold tracking-wider text-opacity-70 text-[#141414]">
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Date</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10 w-24">Vch No.</th>
                          <th className="py-2.5 px-3 border-r border-[#141414] border-opacity-10">Particulars</th>
                          <th className="py-2.5 px-3 text-right w-28">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono text-xs">
                        {paddedMonthPayments.map((e, idx) => (
                          <tr 
                            key={idx} 
                            className={`h-11 hover:bg-[#F2F1ED] hover:bg-opacity-50 ${
                              e.particulars && e.particulars.startsWith('Closing Balance') 
                                ? 'border-b-2 border-solid border-[#141414]' 
                                : ''
                            }`}
                          >
                            {e.isPlaceholder ? (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10">&nbsp;</td>
                                <td className="py-2 px-3 text-right">&nbsp;</td>
                              </>
                            ) : (
                              <>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center whitespace-nowrap opacity-65">
                                  {e.date ? formatDateDDMMYYYY(e.date) : '-'}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 text-center text-[11px] opacity-70">
                                  {e.voucher_no}
                                </td>
                                <td className="py-2 px-3 border-r border-[#141414] border-opacity-10 font-sans font-medium text-[#141414]">
                                  {renderParticularsCell(e, 'payment')}
                                </td>
                                <td className={`py-2 px-3 text-right font-bold ${e.voucher_no === '-' ? 'text-blue-800' : 'text-red-700'}`}>
                                  {e.credit > 0 ? e.credit.toFixed(2) : '-'}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                </div>

                {/* Balanced Totals Bar */}
                <div className="grid grid-cols-2 divide-x-2 divide-[#141414] bg-[#EAE9E4] font-bold text-xs border-b border-[#141414] shrink-0">
                  <div className="flex justify-between items-center py-3.5 px-6">
                    <span className="uppercase tracking-wider font-serif italic text-sm text-[#141414]">Total Receipts (Dr):</span>
                    <span className="font-mono text-base text-green-800 underline decoration-double decoration-2 underline-offset-4">
                      ₹{monthTotalReceiptsSum.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-3.5 px-6">
                    <span className="uppercase tracking-wider font-serif italic text-sm text-[#141414]">Total Payments (Cr):</span>
                    <span className="font-mono text-base text-red-800 underline decoration-double decoration-2 underline-offset-4">
                      ₹{monthTotalPaymentsSum.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Print & View Footer */}
                <RegisterPrintFooter />
              </div>
            </div>
          </>
        ) : (
          /* TAB 3: DAILY SUMMARY LEDGER */
          <div className="flex-1 overflow-auto flex flex-col">
            <div className="text-center py-6 border-b border-[#141414] bg-[#FCFBF7] shrink-0">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#141414] opacity-70"><SchoolNameLabel /></h2>
              <h3 className="text-2xl font-bold mt-1 uppercase text-[#141414]">Daily Opening & Closing Balances Log</h3>
              <p className="text-xs opacity-60 italic mt-1 text-[#141414]">Chronological list of daily starting cash balances and transactions</p>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#EAE9E4] border-b border-[#141414] z-10">
                  <tr className="text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                    <th className="py-3 px-6 text-left border-r border-[#141414] border-opacity-20">Date</th>
                    <th className="py-3 px-6 text-right border-r border-[#141414] border-opacity-20">Opening Balance (₹)</th>
                    <th className="py-3 px-6 text-right border-r border-[#141414] border-opacity-20">Daily Receipts (₹)</th>
                    <th className="py-3 px-6 text-right border-r border-[#141414] border-opacity-20">Daily Payments (₹)</th>
                    <th className="py-3 px-6 text-right border-r border-[#141414] border-opacity-20">Closing Balance (₹)</th>
                    <th className="no-print py-3 px-6 text-center w-36">View Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141414] divide-opacity-20 font-mono text-[13px] text-[#141414]">
                  {dailySummaryList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center font-sans opacity-50 italic">
                        No transactions found for this account.
                      </td>
                    </tr>
                  ) : (
                    dailySummaryList.map(item => (
                      <tr key={item.date} className="hover:bg-[#F2F1ED] h-12">
                        <td className="py-2.5 px-6 font-bold font-sans border-r border-[#141414] border-opacity-20">
                          {formatDateDDMMYYYY(item.date)}
                        </td>
                        <td className="py-2.5 px-6 text-right border-r border-[#141414] border-opacity-20">
                          <span className={item.openingBalance >= 0 ? 'text-[#141414]' : 'text-red-700 font-bold'}>
                            ₹{Math.abs(item.openingBalance).toFixed(2)} {item.openingBalance >= 0 ? 'Dr' : 'Cr'}
                          </span>
                        </td>
                        <td className="py-2.5 px-6 text-right border-r border-[#141414] border-opacity-20 text-green-700 font-bold">
                          {item.totalReceipts > 0 ? `+ ₹${item.totalReceipts.toFixed(2)}` : '₹0.00'}
                        </td>
                        <td className="py-2.5 px-6 text-right border-r border-[#141414] border-opacity-20 text-red-700 font-bold">
                          {item.totalPayments > 0 ? `- ₹${item.totalPayments.toFixed(2)}` : '₹0.00'}
                        </td>
                        <td className="py-2.5 px-6 text-right border-r border-[#141414] border-opacity-20 font-bold">
                          <span className={item.closingBalance >= 0 ? 'text-[#141414]' : 'text-red-700 font-bold'}>
                            ₹{Math.abs(item.closingBalance).toFixed(2)} {item.closingBalance >= 0 ? 'Dr' : 'Cr'}
                          </span>
                        </td>
                        <td className="no-print py-2.5 px-6 text-center">
                          <button
                            onClick={() => {
                              setSelectedDate(item.date);
                              setActiveTab('daily-register');
                            }}
                            className="bg-[#141414] text-white p-1.5 rounded hover:opacity-85 transition-opacity"
                            title="Open Detailed Daily Register"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Print & View Footer */}
            <RegisterPrintFooter />
          </div>
        )}
      </div>
    </div>
  );
}
