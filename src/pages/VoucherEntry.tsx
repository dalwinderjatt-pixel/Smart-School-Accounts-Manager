import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, AlertCircle, Printer, CheckCircle2 } from 'lucide-react';
import { Account, FinancialYear } from '../types';
import VoucherSlipModal from '../components/VoucherSlipModal';
import DateInput from '../components/DateInput';
import { notifyLocalDataChanged } from '../lib/drive';

type VoucherType = 'RECEIPT' | 'PAYMENT' | 'CONTRA' | 'JOURNAL';

export default function VoucherEntry() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { voucherNo } = useParams();
  const isEditMode = !!voucherNo;
  const initialType = (searchParams.get('type') as VoucherType) || 'RECEIPT';

  const [type, setType] = useState<VoucherType>(initialType);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [particulars, setParticulars] = useState('');
  const [narration, setNarration] = useState('');
  
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [activeFy, setActiveFy] = useState<FinancialYear | null>(null);

  // Form states based on type
  const [mainAccount, setMainAccount] = useState('');
  const [cashBankAccount, setCashBankAccount] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'CHEQUE'>('CASH');
  const [amount, setAmount] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [savedVoucherNo, setSavedVoucherNo] = useState<string | null>(null);
  const [slipVoucherNo, setSlipVoucherNo] = useState<string | null>(null);

  // Journal specific
  const [journalEntries, setJournalEntries] = useState([{ accountId: '', debit: '', credit: '' }, { accountId: '', debit: '', credit: '' }]);

  useEffect(() => {
    fetch('/api/accounts').then(r => r.json()).then(setAccounts);
    fetch('/api/accounts/cash-bank').then(r => r.json()).then(setCashBankAccounts);
    fetch('/api/financial-years/active').then(r => r.json()).then(setActiveFy);
  }, []);

  useEffect(() => {
    if (voucherNo) {
      fetch(`/api/vouchers/${voucherNo}`)
        .then(r => r.json())
        .then(data => {
          if (data && !data.error) {
            setType(data.type);
            setDate(data.date);
            setParticulars(data.particulars || '');
            setNarration(data.narration || '');
            
            // Reconstruct the form state based on type
            if (data.type === 'RECEIPT') {
              const chequeEntry = data.entries.find((e: any) => e.narration && e.narration.includes('Receipt via cheque'));
              if (chequeEntry) {
                setPaymentMode('CHEQUE');
                const main = data.entries.find((e: any) => e.credit > 0);
                const cb = data.entries.find((e: any) => e.debit > 0 && e.narration && e.narration.includes('Contra deposit'));
                if (main) setMainAccount(main.account_id.toString());
                if (cb) setCashBankAccount(cb.account_id.toString());
                const firstCredit = main ? main.credit : 0;
                setAmount(firstCredit.toString());
              } else {
                setPaymentMode('CASH');
                const main = data.entries.find((e: any) => e.credit > 0);
                const cb = data.entries.find((e: any) => e.debit > 0);
                if (main) setMainAccount(main.account_id.toString());
                if (cb) setCashBankAccount(cb.account_id.toString());
                if (main) setAmount(main.credit.toString());
              }
            } else if (data.type === 'PAYMENT' || data.type === 'CONTRA') {
              const debitEntry = data.entries.find((e: any) => e.debit > 0);
              const creditEntry = data.entries.find((e: any) => e.credit > 0);
              if (debitEntry) setMainAccount(debitEntry.account_id.toString());
              if (creditEntry) setCashBankAccount(creditEntry.account_id.toString());
              if (debitEntry) setAmount(debitEntry.debit.toString());
            } else if (data.type === 'JOURNAL') {
              const jEntries = data.entries.map((e: any) => ({
                accountId: e.account_id.toString(),
                debit: e.debit > 0 ? e.debit.toString() : '',
                credit: e.credit > 0 ? e.credit.toString() : ''
              }));
              while (jEntries.length < 2) {
                jEntries.push({ accountId: '', debit: '', credit: '' });
              }
              setJournalEntries(jEntries);
            }
          }
        })
        .catch(err => console.error('Error fetching voucher for edit', err));
    }
  }, [voucherNo]);

  // Ensure edit mode switches paymentMode accurately once cash/bank accounts load
  useEffect(() => {
    if (!isEditMode || type !== 'PAYMENT' || !cashBankAccount || cashBankAccounts.length === 0) return;
    const acc = cashBankAccounts.find(a => a.id.toString() === cashBankAccount);
    if (acc) {
      setPaymentMode(acc.is_bank ? 'CHEQUE' : 'CASH');
    }
  }, [isEditMode, type, cashBankAccount, cashBankAccounts]);

  const handleSave = async () => {
    setErrorMessage('');
    if (!activeFy) return setErrorMessage('No active financial year found');
    if (!date) return setErrorMessage('Date is required');

    let entries: any[] = [];

    const amt = parseFloat(amount);
    if (type !== 'JOURNAL' && (isNaN(amt) || amt <= 0)) {
      return setErrorMessage('Enter a valid amount');
    }

    if (type === 'RECEIPT') {
      if (!mainAccount || !cashBankAccount) return setErrorMessage('Select accounts');
      
      if (paymentMode === 'CHEQUE') {
        const cashAcc = cashBankAccounts.find(a => a.is_cash);
        if (!cashAcc) return setErrorMessage('Cash account not found for cheque contra entry');
        
        entries = [
          // Receipt into cash from party
          { accountId: cashAcc.id, debit: amt, credit: 0, narration: `Receipt via cheque: ${narration}` },
          { accountId: parseInt(mainAccount), debit: 0, credit: amt },
          // Deposit cash into bank (contra)
          { accountId: parseInt(cashBankAccount), debit: amt, credit: 0, narration: `Contra deposit to bank for cheque: ${narration}` },
          { accountId: cashAcc.id, debit: 0, credit: amt }
        ];
      } else {
        entries = [
          { accountId: parseInt(cashBankAccount), debit: amt, credit: 0 },
          { accountId: parseInt(mainAccount), debit: 0, credit: amt, narration }
        ];
      }
    } else if (type === 'PAYMENT') {
      if (!mainAccount || !cashBankAccount) return setErrorMessage('Select accounts');
      
      // Check if cash payment will cause overdraft / negative balance
      // Note: User explicitly requested: "Bank cheque wale transaction mein warning nhi ani chahiye kyunki hme kewal cash ka hisab rkhna hai"
      const selectedAcc = cashBankAccounts.find(a => a.id.toString() === cashBankAccount);
      if (selectedAcc && selectedAcc.is_cash && paymentMode === 'CASH') {
        const curBal = selectedAcc.current_balance || 0;
        if (curBal - amt < -0.01) {
          const proceed = window.confirm(
            `⚠️ चेतावनी (Cash Shortage / Minus Cash Warning):\n\n` +
            `नकद खाता: "${selectedAcc.name}"\n` +
            `वर्तमान नकद शेष: ₹${curBal.toFixed(2)}\n` +
            `भुगतान राशि: ₹${amt.toFixed(2)}\n` +
            `भुगतान के बाद शेष: -₹${Math.abs(curBal - amt).toFixed(2)} (माइनस Cash Shortage)\n\n` +
            `नकद खाता माइनस में नहीं हो सकता। जब तक यह ठीक नहीं होगा, चेतावनी बैनर स्क्रीन पर दिखता रहेगा।\n\nक्या आप फिर भी यह नकद भुगतान सेव करना चाहते हैं?`
          );
          if (!proceed) return;
        }
      }

      // Save all bank payments (including cheque) as a clean 2-entry payment.
      // The Cash Book will automatically generate and display the dual virtual entries
      // dynamically to maintain a clean double-entry cash book, with zero duplicates.
      entries = [
        { accountId: parseInt(mainAccount), debit: amt, credit: 0, narration },
        { accountId: parseInt(cashBankAccount), debit: 0, credit: amt }
      ];
    } else if (type === 'CONTRA') {
      if (!mainAccount || !cashBankAccount) return setErrorMessage('Select accounts');

      const selectedAcc = cashBankAccounts.find(a => a.id.toString() === cashBankAccount);
      if (selectedAcc && selectedAcc.is_cash) {
        const curBal = selectedAcc.current_balance || 0;
        if (curBal - amt < -0.01) {
          const proceed = window.confirm(
            `⚠️ चेतावनी (Cash Shortage / Minus Cash Warning):\n\n` +
            `नकद खाता: "${selectedAcc.name}"\n` +
            `वर्तमान नकद शेष: ₹${curBal.toFixed(2)}\n` +
            `ट्रांसफर राशि: ₹${amt.toFixed(2)}\n` +
            `ट्रांसफर के बाद नकद शेष: -₹${Math.abs(curBal - amt).toFixed(2)} (माइनस)\n\nक्या आप फिर भी यह कॉन्ट्रा वाउचर सेव करना चाहते हैं?`
          );
          if (!proceed) return;
        }
      }

      entries = [
        { accountId: parseInt(mainAccount), debit: amt, credit: 0 },
        { accountId: parseInt(cashBankAccount), debit: 0, credit: amt }
      ];
    } else if (type === 'JOURNAL') {
      let totalDr = 0;
      let totalCr = 0;
      for (const e of journalEntries) {
        if (!e.accountId) continue;
        const dr = parseFloat(e.debit) || 0;
        const cr = parseFloat(e.credit) || 0;
        totalDr += dr;
        totalCr += cr;
        if (dr > 0 || cr > 0) {
          entries.push({ accountId: parseInt(e.accountId), debit: dr, credit: cr });
        }
      }
      if (entries.length < 2) return setErrorMessage('Need at least 2 entries');
      if (Math.abs(totalDr - totalCr) > 0.01) return setErrorMessage('Debit must equal Credit');
    }

    const payload = {
      type,
      date,
      fyId: activeFy.id,
      particulars,
      narration,
      entries
    };

    try {
      const url = isEditMode ? `/api/vouchers/${voucherNo}` : '/api/vouchers';
      const method = isEditMode ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setErrorMessage('');
        setSavedVoucherNo(data.voucherNo || voucherNo || null);
        notifyLocalDataChanged();
      } else {
        setErrorMessage(data.error || 'Failed to save');
      }
    } catch (err) {
      console.error(err);
      setErrorMessage('Error saving voucher');
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full max-w-4xl mx-auto w-full py-8">
      {savedVoucherNo && (
        <div className="mb-4 bg-emerald-50 border-2 border-emerald-700 text-emerald-950 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Voucher <span className="font-mono underline">{savedVoucherNo}</span> saved successfully!</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSlipVoucherNo(savedVoucherNo)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#141414] text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:opacity-90"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Slip (A5)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSavedVoucherNo(null);
                setParticulars('');
                setNarration('');
                setAmount('');
                if (isEditMode) navigate('/vouchers/new');
              }}
              className="px-3 py-1.5 border border-[#141414] bg-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
            >
              + New Voucher
            </button>
            <button
              type="button"
              onClick={() => navigate('/reports/daybook')}
              className="px-3 py-1.5 border border-emerald-700 text-emerald-900 bg-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
            >
              Go to Day Book
            </button>
          </div>
        </div>
      )}
      {errorMessage && (
        <div className="mb-4 bg-red-100 border border-[#141414] text-[#141414] px-4 py-3 text-xs font-bold uppercase tracking-widest flex justify-between">
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage('')}>X</button>
        </div>
      )}
      <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.1)] flex flex-col">
        <div className="bg-[#EAE9E4] border-b border-[#141414] p-4 flex justify-between items-center">
          <h2 className="text-xs font-bold tracking-widest uppercase text-[#141414]">
            {isEditMode ? `Edit Voucher (${voucherNo})` : 'Accounting Voucher'}
          </h2>
          <select 
            value={type} 
            disabled={isEditMode}
            onChange={e => {
              setType(e.target.value as VoucherType);
              setMainAccount('');
              setCashBankAccount('');
              setErrorMessage('');
            }}
            className="bg-white border border-[#141414] text-[#141414] text-xs uppercase tracking-wider font-bold px-3 py-1 outline-none disabled:opacity-60"
          >
            <option value="RECEIPT">Receipt</option>
            <option value="PAYMENT">Payment</option>
            <option value="CONTRA">Contra</option>
            <option value="JOURNAL">Journal</option>
          </select>
        </div>
        
        <div className="p-8 space-y-8">
          {/* Header Info */}
          <div className="grid grid-cols-2 gap-8 border-b border-[#141414] pb-6">
            <div>
              <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50">Voucher Date (DD/MM/YYYY)</label>
              <DateInput
                value={date}
                onChange={setDate}
                required
                wrapperClassName="relative flex items-center w-full"
                className="w-full border-b border-[#141414] border-opacity-20 pb-1 text-lg font-mono text-[#141414] focus:outline-none focus:border-opacity-100 bg-transparent transition-colors"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50">Particulars / Ref</label>
              <input 
                type="text" 
                value={particulars}
                onChange={e => setParticulars(e.target.value)}
                placeholder="e.g. Bill No. 123"
                className="w-full border-b border-[#141414] border-opacity-20 pb-1 text-lg font-sans text-[#141414] focus:outline-none focus:border-opacity-100 bg-transparent transition-colors placeholder-[#141414] placeholder-opacity-20"
              />
            </div>
          </div>

          {/* Type Specific Fields */}
          {type !== 'JOURNAL' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-8 bg-[#F9F9F8] p-6 border border-[#141414] border-opacity-20">
                <div>
                  <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50">
                    {type === 'RECEIPT' ? 'Credit Account (Income/Party)' : 
                     type === 'PAYMENT' ? 'Debit Account (Expense/Party)' : 
                     'Debit Account (To)'}
                  </label>
                  <select 
                    value={mainAccount} 
                    onChange={e => setMainAccount(e.target.value)}
                    className="w-full border border-[#141414] border-opacity-20 p-2 text-xs font-bold font-sans text-[#141414] focus:outline-none focus:border-opacity-100 bg-white"
                  >
                    <option value="">-- Select Account --</option>
                    {accounts
                      .filter(a => {
                        if (type === 'RECEIPT') return a.group_type === 'INCOME';
                        if (type === 'PAYMENT') return a.group_type === 'EXPENSE';
                        return true;
                      })
                      .map(a => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50 flex items-center justify-between">
                    <span>
                      {type === 'RECEIPT' ? 'Debit Account (Cash/Bank)' : 
                       type === 'PAYMENT' ? 'Credit Account (Cash/Bank Only)' : 
                       'Credit Account (From)'}
                    </span>
                    {cashBankAccount && (
                      <span className="text-[10px] font-mono lowercase tracking-normal font-bold">
                        {(() => {
                          const selectedAcc = cashBankAccounts.find(a => a.id.toString() === cashBankAccount);
                          if (!selectedAcc) return null;
                          const bal = selectedAcc.current_balance || 0;
                          if (selectedAcc.is_cash) {
                            return (
                              <span className={bal < 0 ? 'text-red-600' : 'text-emerald-700'}>
                                Cash Bal: ₹{Math.abs(bal).toFixed(2)} {bal < 0 ? 'Shortage (माइनस)' : 'Dr'}
                              </span>
                            );
                          }
                          return (
                            <span className="text-gray-600">
                              Bank Bal: ₹{Math.abs(bal).toFixed(2)} {bal < 0 ? 'Cr' : 'Dr'}
                            </span>
                          );
                        })()}
                      </span>
                    )}
                  </label>
                  <select 
                    value={cashBankAccount} 
                    onChange={e => setCashBankAccount(e.target.value)}
                    className="w-full border border-[#141414] border-opacity-20 p-2 text-xs font-bold font-sans text-[#141414] focus:outline-none focus:border-opacity-100 bg-white"
                  >
                    <option value="">-- Select Cash/Bank --</option>
                    {cashBankAccounts
                      .filter(a => ((type === 'RECEIPT' || type === 'PAYMENT') ? (paymentMode === 'CASH' ? a.is_cash : (paymentMode === 'CHEQUE' ? a.is_bank : true)) : true))
                      .map(a => {
                        const bal = a.current_balance || 0;
                        const balStr = a.is_cash 
                          ? (bal < 0 ? `[CASH SHORTAGE: -₹${Math.abs(bal).toFixed(2)}]` : `[Cash: ₹${bal.toFixed(2)}]`)
                          : `[Bank: ₹${Math.abs(bal).toFixed(2)}]`;
                        return (
                          <option key={a.id} value={a.id}>
                            {a.name} {balStr}
                          </option>
                        );
                      })}
                  </select>
                </div>
              </div>

              {/* Real-time Cash Deficit Warning Alert (Bank/Cheque transactions excluded) */}
              {(() => {
                if (((type === 'PAYMENT' && paymentMode === 'CASH') || type === 'CONTRA') && cashBankAccount && amount) {
                  const selectedAcc = cashBankAccounts.find(a => a.id.toString() === cashBankAccount);
                  if (selectedAcc && selectedAcc.is_cash) {
                    const currentBal = selectedAcc.current_balance || 0;
                    const payAmt = parseFloat(amount) || 0;
                    const estimatedClosing = currentBal - payAmt;
                    if (estimatedClosing < -0.01) {
                      return (
                        <div className="bg-red-50 border-2 border-red-600 p-3.5 flex items-start gap-2.5 text-red-900 animate-pulse">
                          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                          <div className="text-xs space-y-1">
                            <div className="font-bold uppercase tracking-wider text-red-700">
                              चेतावनी: इस नकद भुगतान के बाद कैश इन हैंड माइनस (Shortage) हो जाएगा!
                            </div>
                            <div>
                              खाता: <span className="font-bold">{selectedAcc.name}</span> | वर्तमान नकद बैलेंस: <span className="font-mono font-bold">₹{currentBal.toFixed(2)}</span>
                            </div>
                            <div className="font-bold text-red-800">
                              भुगतान के बाद संभावित नकद बैलेंस: <span className="font-mono text-sm underline">-₹{Math.abs(estimatedClosing).toFixed(2)} (Deficit)</span>
                            </div>
                            <p className="text-[11px] text-red-700 font-sans italic">
                              नकद खाते में नकारात्मक शेष (Shortage) से बचने के लिए कृपया पहले पर्याप्त नकद रसीद (Cash Receipt) दर्ज करें।
                            </p>
                          </div>
                        </div>
                      );
                    }
                  }
                }
                return null;
              })()}

              {(type === 'RECEIPT' || type === 'PAYMENT') && (
                <div className="space-y-3 mb-4">
                  <div className="flex flex-wrap gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="paymentMode" 
                        value="CASH"
                        checked={paymentMode === 'CASH'}
                        onChange={() => {
                          setPaymentMode('CASH');
                          setCashBankAccount('');
                        }}
                        className="accent-[#141414]"
                      />
                      <span className="text-xs font-bold text-[#141414] uppercase tracking-widest">Cash (नकद)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="paymentMode" 
                        value="CHEQUE"
                        checked={paymentMode === 'CHEQUE'}
                        onChange={() => {
                          setPaymentMode('CHEQUE');
                          setCashBankAccount('');
                        }}
                        className="accent-[#141414]"
                      />
                      <span className="text-xs font-bold text-[#141414] uppercase tracking-widest">
                        {type === 'PAYMENT' ? 'Bank / Cheque / Charges (बैंक भुगतान)' : 'Cheque / Bank'}
                      </span>
                    </label>
                  </div>
                  {type === 'PAYMENT' && paymentMode === 'CHEQUE' && (
                    <div className="bg-blue-50 border border-blue-300 px-3.5 py-2.5 text-[11px] text-blue-900 leading-relaxed">
                      <strong>Paid from Bank (स्वतः दोहरी एंट्री):</strong> यह भुगतान (चेक, बैंक चार्ज या ऑनलाइन) केवल <strong>Bank</strong> से कटेगा, <strong>Cash Book</strong> की दोनों साइड स्वतः <strong>"Paid from Bank"</strong> लिखकर दिखेगा (कैश बैलेंस नहीं बदलेगा), और चुने गए हेड के <strong>Ledger</strong> में अलग से दर्ज होगा।
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50">Amount (₹)</label>
                <input 
                  type="number" 
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full text-4xl font-bold font-mono border-b border-[#141414] border-opacity-20 pb-2 text-[#141414] focus:outline-none focus:border-opacity-100 bg-transparent placeholder-[#141414] placeholder-opacity-20"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#141414]">
                    <th className="pb-2 text-[10px] font-bold text-[#141414] opacity-50 uppercase tracking-widest w-1/2">Account</th>
                    <th className="pb-2 text-[10px] font-bold text-[#141414] opacity-50 uppercase tracking-widest text-right">Debit (₹)</th>
                    <th className="pb-2 text-[10px] font-bold text-[#141414] opacity-50 uppercase tracking-widest text-right">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {journalEntries.map((entry, idx) => (
                    <tr key={idx} className="border-b border-[#141414] border-opacity-20">
                      <td className="py-3 pr-4">
                        <select 
                          value={entry.accountId}
                          onChange={e => {
                            const newE = [...journalEntries];
                            newE[idx].accountId = e.target.value;
                            setJournalEntries(newE);
                          }}
                          className="w-full border border-[#141414] border-opacity-20 p-2 text-xs font-bold font-sans text-[#141414] bg-white focus:outline-none focus:border-opacity-100"
                        >
                          <option value="">-- Select Account --</option>
                          {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                      </td>
                      <td className="py-3 px-2">
                        <input 
                          type="number" 
                          value={entry.debit}
                          onChange={e => {
                            const newE = [...journalEntries];
                            newE[idx].debit = e.target.value;
                            newE[idx].credit = '';
                            setJournalEntries(newE);
                          }}
                          className="w-full border-b border-[#141414] border-opacity-20 p-1 text-right font-mono text-sm outline-none focus:border-opacity-100 bg-transparent placeholder-[#141414] placeholder-opacity-20"
                          placeholder="0.00"
                        />
                      </td>
                      <td className="py-3 pl-2">
                        <input 
                          type="number" 
                          value={entry.credit}
                          onChange={e => {
                            const newE = [...journalEntries];
                            newE[idx].credit = e.target.value;
                            newE[idx].debit = '';
                            setJournalEntries(newE);
                          }}
                          className="w-full border-b border-[#141414] border-opacity-20 p-1 text-right font-mono text-sm outline-none focus:border-opacity-100 bg-transparent placeholder-[#141414] placeholder-opacity-20"
                          placeholder="0.00"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button 
                onClick={() => setJournalEntries([...journalEntries, { accountId: '', debit: '', credit: '' }])}
                className="text-[10px] font-bold text-[#141414] uppercase tracking-widest hover:opacity-70 transition-opacity"
              >
                + Add Row
              </button>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold text-[#141414] uppercase tracking-widest mb-2 opacity-50">Narration</label>
            <textarea 
              value={narration}
              onChange={e => setNarration(e.target.value)}
              className="w-full border border-[#141414] border-opacity-20 p-3 text-sm font-sans text-[#141414] focus:outline-none focus:border-opacity-100 resize-none h-24 bg-transparent placeholder-[#141414] placeholder-opacity-20"
              placeholder="Being the..."
            />
          </div>

          <div className="pt-6 border-t border-[#141414] flex justify-end space-x-4">
            {isEditMode && voucherNo && (
              <button
                type="button"
                onClick={() => setSlipVoucherNo(voucherNo)}
                className="flex items-center gap-1.5 px-5 py-3 border border-[#141414] bg-[#FCFBF7] text-[#141414] font-bold uppercase tracking-widest text-xs hover:bg-[#EAE9E4] transition-colors cursor-pointer mr-auto"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip (A5)</span>
              </button>
            )}
            <button onClick={() => navigate('/')} className="px-6 py-3 font-bold text-[#141414] hover:opacity-70 uppercase tracking-widest text-xs transition-opacity">
              Cancel
            </button>
            <button onClick={handleSave} className="px-8 py-3 bg-[#141414] text-white font-bold uppercase tracking-widest text-xs hover:opacity-90 transition-opacity">
              {isEditMode ? 'Update Voucher' : 'Save Voucher'}
            </button>
          </div>
        </div>
      </div>

      <VoucherSlipModal voucherNo={slipVoucherNo} onClose={() => setSlipVoucherNo(null)} />
    </div>
  );
}
