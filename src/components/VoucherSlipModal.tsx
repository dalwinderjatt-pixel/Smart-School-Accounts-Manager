import React, { useEffect, useState } from 'react';
import { Printer, X, Loader2 } from 'lucide-react';
import { Account } from '../types';
import {
  fetchSchoolProfile,
  getCachedSchoolProfile,
  getPrintSignPrefs,
  savePrintSignPrefs,
  SchoolProfile,
} from '../utils/schoolProfile';
import { numberToWordsINR } from '../utils/numberToWords';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

interface VoucherSlipModalProps {
  voucherNo: string | null;
  onClose: () => void;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function VoucherSlipModal({ voucherNo, onClose }: VoucherSlipModalProps) {
  const [loading, setLoading] = useState(false);
  const [voucher, setVoucher] = useState<any>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [school, setSchool] = useState<SchoolProfile>(() => getCachedSchoolProfile());
  const [showDevCredit, setShowDevCredit] = useState(() => Boolean(getPrintSignPrefs().includeDevCredit));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!voucherNo) return;
    setShowDevCredit(Boolean(getPrintSignPrefs().includeDevCredit));
    setLoading(true);
    setError('');
    Promise.all([
      fetch(`/api/vouchers/${encodeURIComponent(voucherNo)}`).then(r => r.json()),
      fetch('/api/accounts').then(r => r.json()),
      fetchSchoolProfile(),
    ])
      .then(([vData, accList, sch]) => {
        if (vData?.error) {
          setError(vData.error);
          setVoucher(null);
        } else {
          setVoucher(vData);
        }
        if (Array.isArray(accList)) setAccounts(accList);
        if (sch) setSchool(sch);
      })
      .catch(err => setError(err?.message || 'Failed to load voucher'))
      .finally(() => setLoading(false));
  }, [voucherNo]);

  if (!voucherNo) return null;

  const getAccount = (id: number) => accounts.find(a => a.id === id);

  let slipTitle = 'JOURNAL VOUCHER';
  let partyLabel = 'Particulars';
  let modeLabel = 'Journal / Adjustment';
  let amount = 0;
  let primaryAccountName = '-';
  let entriesRows: { accountName: string; code: string; debit: number; credit: number }[] = [];

  if (voucher && Array.isArray(voucher.entries)) {
    const entries: any[] = voucher.entries;
    if (voucher.type === 'RECEIPT') {
      slipTitle = 'RECEIPT SLIP (रसीद)';
      partyLabel = 'Received From / Head';
      const isCheque = entries.some(e => e.narration && e.narration.includes('Receipt via cheque'));
      const crEntry = entries.find(e => e.credit > 0 && !getAccount(e.account_id)?.is_cash && !getAccount(e.account_id)?.is_bank) || entries.find(e => e.credit > 0);
      const bankAcc = entries.find(e => getAccount(e.account_id)?.is_bank);
      modeLabel = isCheque || bankAcc ? `Bank / Cheque${bankAcc ? ` (${getAccount(bankAcc.account_id)?.name})` : ''}` : 'Cash (नकद)';
      if (crEntry) {
        amount = Number(crEntry.credit || 0);
        primaryAccountName = getAccount(crEntry.account_id)?.name || '-';
      }
    } else if (voucher.type === 'PAYMENT') {
      slipTitle = 'PAYMENT VOUCHER (भुगतान वाउचर)';
      partyLabel = 'Paid To / Expense Head';
      const drEntry = entries.find(e => e.debit > 0);
      const crEntry = entries.find(e => e.credit > 0);
      const paidAcc = crEntry ? getAccount(crEntry.account_id) : undefined;
      modeLabel = paidAcc?.is_bank ? `Bank / Cheque (${paidAcc.name})` : paidAcc?.is_cash ? 'Cash (नकद)' : paidAcc?.name || '-';
      if (drEntry) {
        amount = Number(drEntry.debit || 0);
        primaryAccountName = getAccount(drEntry.account_id)?.name || '-';
      }
    } else if (voucher.type === 'CONTRA') {
      slipTitle = 'CONTRA VOUCHER (बैंक ट्रांसफर)';
      partyLabel = 'Transfer To';
      const drEntry = entries.find(e => e.debit > 0);
      const crEntry = entries.find(e => e.credit > 0);
      modeLabel = `${crEntry ? getAccount(crEntry.account_id)?.name || '-' : '-'} → ${drEntry ? getAccount(drEntry.account_id)?.name || '-' : '-'}`;
      if (drEntry) {
        amount = Number(drEntry.debit || 0);
        primaryAccountName = getAccount(drEntry.account_id)?.name || '-';
      }
    } else {
      slipTitle = 'JOURNAL VOUCHER';
      partyLabel = 'Adjustment Entry';
      amount = entries.reduce((s, e) => s + Number(e.debit || 0), 0);
      primaryAccountName = voucher.particulars || 'Journal Adjustment';
    }

    entriesRows = entries.map(e => {
      const a = getAccount(e.account_id);
      return {
        accountName: a?.name || `Account #${e.account_id}`,
        code: a?.code || '-',
        debit: Number(e.debit || 0),
        credit: Number(e.credit || 0),
      };
    });
  }

  const formattedDate = voucher?.date ? formatDateDDMMYYYY(voucher.date) : '-';

  const handlePrintA5 = () => {
    if (!voucher) return;
    const rowsHtml = entriesRows
      .map(
        r => `
        <tr>
          <td style="padding:5px 8px;border:1px solid #bbb;font-family:monospace;font-size:10px;">${escapeHtml(r.code)}</td>
          <td style="padding:5px 8px;border:1px solid #bbb;font-weight:600;">${escapeHtml(r.accountName)}</td>
          <td style="padding:5px 8px;border:1px solid #bbb;text-align:right;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-variant-numeric:tabular-nums;font-weight:800;letter-spacing:0.02em;-webkit-text-stroke:0.25px currentColor;">${r.debit > 0 ? r.debit.toFixed(2) : '-'}</td>
          <td style="padding:5px 8px;border:1px solid #bbb;text-align:right;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-variant-numeric:tabular-nums;font-weight:800;letter-spacing:0.02em;-webkit-text-stroke:0.25px currentColor;">${r.credit > 0 ? r.credit.toFixed(2) : '-'}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(voucher.voucher_no)} - ${escapeHtml(slipTitle)}</title>
  <style>
    @page { size: A5 landscape; margin: 6mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 10px; font-family: "Segoe UI", Arial, sans-serif; color: #141414; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .toolbar { margin-bottom: 12px; padding: 8px 12px; background: #EAE9E4; border: 1px solid #141414; display: flex; justify-content: space-between; align-items: center; }
    .toolbar button { background: #141414; color: #fff; border: 1px solid #141414; padding: 6px 14px; font-size: 11px; font-weight: bold; text-transform: uppercase; cursor: pointer; margin-right: 6px; }
    .toolbar button.sec { background: #fff; color: #141414; }
    .slip { border: 2px solid #141414; background: #fff; padding: 14px 18px; }
    .header { text-align: center; border-bottom: 1.5px solid #141414; padding-bottom: 8px; margin-bottom: 10px; }
    .school { font-family: Georgia, serif; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
    .addr { font-size: 10px; color: #555; margin-top: 2px; }
    .badge { display: inline-block; margin-top: 6px; padding: 2px 12px; background: #141414; color: #fff; font-size: 10px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
    .meta { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 8px; border-bottom: 1px dashed #999; padding-bottom: 6px; }
    .kv { display: flex; justify-content: space-between; gap: 16px; font-size: 11px; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 11px; }
    th { background: #EAE9E4; border: 1px solid #141414; padding: 5px 8px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; text-align: left; }
    .amt-box { border: 1.5px solid #141414; background: #FCFBF7; padding: 6px 10px; display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
    .signs { display: flex; justify-content: space-between; margin-top: 28px; padding-top: 6px; text-align: center; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    .signs > div { width: 28%; border-top: 1px solid #141414; padding-top: 4px; }
    .footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #ccc; display: flex; justify-content: space-between; font-size: 9px; color: #555; }
    @media print { .toolbar { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <button onclick="window.print()">Print A5 Slip</button>
      <button class="sec" onclick="window.close()">Close</button>
    </div>
    <span style="font-size:11px;">Paper Size: <b>A5 Landscape (Half Page)</b></span>
  </div>
  <div class="slip">
    <div class="header">
      <div class="school">${escapeHtml(school.name || 'SmartSchool Accounts Manager')}</div>
      ${school.address || school.phone ? `<div class="addr">${escapeHtml([school.address, school.phone ? 'Ph: ' + school.phone : ''].filter(Boolean).join(' • '))}</div>` : ''}
      <div class="badge">${escapeHtml(slipTitle)}</div>
    </div>
    <div class="meta">
      <div><strong>Voucher No.:</strong> <span style="font-family:monospace;">${escapeHtml(voucher.voucher_no)}</span></div>
      <div><strong>Date:</strong> <span style="font-family:monospace;">${escapeHtml(formattedDate)}</span></div>
      <div><strong>Mode:</strong> ${escapeHtml(modeLabel)}</div>
    </div>
    <div class="kv">
      <div><strong>${escapeHtml(partyLabel)}:</strong> ${escapeHtml(primaryAccountName)}${voucher.particulars ? ' — ' + escapeHtml(voucher.particulars) : ''}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:70px;">Code</th>
          <th>Account Head</th>
          <th style="width:95px;text-align:right;">Debit (₹)</th>
          <th style="width:95px;text-align:right;">Credit (₹)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="amt-box">
      <div style="font-size:10px;"><strong>Amount in Words:</strong> <em>${escapeHtml(numberToWordsINR(amount))}</em></div>
      <div style="font-family:'Segoe UI',Roboto,Arial,sans-serif;font-variant-numeric:tabular-nums;font-size:15px;font-weight:800;letter-spacing:0.02em;-webkit-text-stroke:0.3px currentColor;white-space:nowrap;">₹ ${amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
    </div>
    ${voucher.narration ? `<div style="font-size:10px;margin-top:6px;"><strong>Narration:</strong> ${escapeHtml(voucher.narration)}</div>` : ''}
    <div class="signs">
      <div>Prepared By<br/><span style="font-weight:400;font-size:9px;text-transform:none;">${escapeHtml(school.accountant_name || '')}</span></div>
      <div>Receiver&apos;s Signature</div>
      <div>Principal / Manager<br/><span style="font-weight:400;font-size:9px;text-transform:none;">${escapeHtml(school.principal_name || school.manager_name || '')}</span></div>
    </div>
    <div class="footer">
      <span>Verified Official Voucher • ${escapeHtml(school.name || '')}</span>
      ${showDevCredit ? '<span>Designed and Developed by : <b>Mr. Dalwinder Singh</b></span>' : ''}
    </div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.focus(); window.print(); }, 350); };</script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 no-print"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white border-2 border-[#141414] shadow-[10px_10px_0px_rgba(20,20,20,0.2)] w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="bg-[#EAE9E4] border-b border-[#141414] px-5 py-3 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#141414]">
              Printable Voucher / Receipt Slip (A5 Half-Page)
            </h3>
            <p className="text-[11px] font-mono opacity-60">{voucherNo}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#141414] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDevCredit}
                onChange={e => {
                  const checked = e.target.checked;
                  setShowDevCredit(checked);
                  const prev = getPrintSignPrefs();
                  savePrintSignPrefs({ ...prev, includeDevCredit: checked });
                }}
                className="w-3.5 h-3.5 accent-[#141414] cursor-pointer"
              />
              <span>Designed &amp; Developed by Mr. Dalwinder Singh</span>
            </label>
            {voucher && (
              <button
                type="button"
                onClick={handlePrintA5}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-[#141414] text-white text-xs font-bold uppercase tracking-wider hover:opacity-90 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Slip (A5)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 border border-[#141414] bg-white hover:bg-[#141414] hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-auto bg-[#F2F1ED]">
          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin mx-auto opacity-50" />
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 border border-red-400 text-red-800 text-xs">{error}</div>
          ) : voucher ? (
            <div className="bg-white border-2 border-[#141414] p-5 text-[#141414]">
              <div className="text-center border-b border-[#141414] pb-3 mb-3">
                <div className="font-serif text-lg font-bold uppercase tracking-wider">
                  {school.name || 'SmartSchool Accounts Manager'}
                </div>
                {(school.address || school.phone) && (
                  <div className="text-[10px] text-gray-500 mt-0.5">
                    {[school.address, school.phone ? `Ph: ${school.phone}` : ''].filter(Boolean).join(' • ')}
                  </div>
                )}
                <span className="inline-block mt-2 bg-[#141414] text-white text-[10px] font-bold uppercase tracking-widest px-3 py-0.5">
                  {slipTitle}
                </span>
              </div>

              <div className="flex flex-wrap justify-between gap-2 text-xs border-b border-dashed border-gray-400 pb-2 mb-3">
                <div><strong>Voucher No.:</strong> <span className="font-mono font-bold">{voucher.voucher_no}</span></div>
                <div><strong>Date:</strong> <span className="font-mono">{formattedDate}</span></div>
                <div><strong>Mode:</strong> {modeLabel}</div>
              </div>

              <div className="text-xs mb-3">
                <strong>{partyLabel}:</strong> {primaryAccountName}
                {voucher.particulars && <span className="text-gray-600"> — {voucher.particulars}</span>}
              </div>

              <table className="w-full text-xs border-collapse mb-3">
                <thead>
                  <tr className="bg-[#EAE9E4]">
                    <th className="py-1.5 px-2.5 border border-[#141414] text-left w-20 text-[9px] uppercase">Code</th>
                    <th className="py-1.5 px-2.5 border border-[#141414] text-left text-[9px] uppercase">Account Head</th>
                    <th className="py-1.5 px-2.5 border border-[#141414] text-right w-24 text-[9px] uppercase">Debit (₹)</th>
                    <th className="py-1.5 px-2.5 border border-[#141414] text-right w-24 text-[9px] uppercase">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {entriesRows.map((r, i) => (
                    <tr key={i}>
                      <td className="py-1.5 px-2.5 border border-gray-300 font-mono text-[11px]">{r.code}</td>
                      <td className="py-1.5 px-2.5 border border-gray-300 font-semibold">{r.accountName}</td>
                      <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{r.debit > 0 ? r.debit.toFixed(2) : '-'}</td>
                      <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{r.credit > 0 ? r.credit.toFixed(2) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border border-[#141414] bg-[#FCFBF7] px-3 py-2 flex flex-wrap justify-between items-center gap-2">
                <div className="text-[11px]">
                  <strong>Amount in Words:</strong> <em className="text-gray-700">{numberToWordsINR(amount)}</em>
                </div>
                <div className="font-mono text-lg font-bold">
                  ₹ {amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              {voucher.narration && (
                <div className="text-[11px] mt-2 text-gray-700">
                  <strong>Narration:</strong> {voucher.narration}
                </div>
              )}

              <div className="grid grid-cols-3 gap-6 mt-9 text-center text-[10px] font-bold uppercase tracking-wider">
                <div className="border-t border-[#141414] pt-1">
                  Prepared By
                  {school.accountant_name && <div className="text-[9px] font-normal normal-case text-gray-600">{school.accountant_name}</div>}
                </div>
                <div className="border-t border-[#141414] pt-1">Receiver&apos;s Sign</div>
                <div className="border-t border-[#141414] pt-1">
                  Principal / Manager
                  {(school.principal_name || school.manager_name) && (
                    <div className="text-[9px] font-normal normal-case text-gray-600">{school.principal_name || school.manager_name}</div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-2 border-t border-gray-300 flex justify-between text-[9px] text-gray-500">
                <span>Verified Official Voucher • {school.name || ''}</span>
                {showDevCredit && (
                  <span>Designed and Developed by : <strong className="text-[#141414]">Mr. Dalwinder Singh</strong></span>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
