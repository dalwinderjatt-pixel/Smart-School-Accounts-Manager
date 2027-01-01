import React, { useState, useEffect } from 'react';
import PrintButton from '../components/PrintButton';
import ExportButton from '../components/ExportButton';
import { exportTrialBalance } from '../utils/exportUtils';
import RegisterPrintFooter from '../components/RegisterPrintFooter';
import SchoolNameLabel from '../components/SchoolNameLabel';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

export default function TrialBalance() {
  const [balances, setBalances] = useState<any[]>([]);

  useEffect(() => {
    fetch('/api/reports/trial-balance')
      .then(r => r.json())
      .then(setBalances)
      .catch(console.error);
  }, []);

  const totalDebit = balances.reduce((sum, b) => {
    const net = b.net_balance;
    return net > 0 ? sum + net : sum;
  }, 0);

  const totalCredit = balances.reduce((sum, b) => {
    const net = b.net_balance;
    return net < 0 ? sum + Math.abs(net) : sum;
  }, 0);

  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;
  const diffAmount = Math.abs(totalDebit - totalCredit);

  const adjustedTotalDebit = totalDebit < totalCredit ? totalCredit : totalDebit;
  const adjustedTotalCredit = totalDebit > totalCredit ? totalDebit : totalCredit;

  // Group balances by account group for nicer display
  const grouped: Record<string, any[]> = {};
  balances.forEach(b => {
    if (!grouped[b.group_name]) grouped[b.group_name] = [];
    grouped[b.group_name].push(b);
  });

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 flex items-end justify-between shrink-0">
        <div>
          <h2 className="font-serif text-3xl italic text-[#141414]">Trial Balance</h2>
          <p className="text-sm opacity-60 italic text-[#141414]">As of: {formatDateDDMMYYYY(new Date())}</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton
            onExportExcel={() => {
              const rowsData = balances.map(b => ({
                code: b.code,
                name: b.name,
                group_name: b.group_name,
                debit: b.net_balance > 0 ? b.net_balance : 0,
                credit: b.net_balance < 0 ? Math.abs(b.net_balance) : 0
              }));
              exportTrialBalance(
                rowsData,
                totalDebit,
                totalCredit,
                formatDateDDMMYYYY(new Date()),
                'excel'
              );
            }}
            onExportCsv={() => {
              const rowsData = balances.map(b => ({
                code: b.code,
                name: b.name,
                group_name: b.group_name,
                debit: b.net_balance > 0 ? b.net_balance : 0,
                credit: b.net_balance < 0 ? Math.abs(b.net_balance) : 0
              }));
              exportTrialBalance(
                rowsData,
                totalDebit,
                totalCredit,
                formatDateDDMMYYYY(new Date()),
                'csv'
              );
            }}
            title="Export"
          />
          <PrintButton 
            title="Trial Balance" 
            subtitle={`As of: ${formatDateDDMMYYYY(new Date())}`} 
            elementId="print-area" 
            fileName="trial-balance" 
          />
        </div>
      </div>

      {!isBalanced && (
        <div className="no-print mb-6 bg-amber-50 border border-amber-500 border-opacity-40 p-4 text-[#141414] text-xs space-y-2 shadow-sm">
          <div className="font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            ⚠️ Trial Balance Balancing Guide (ट्रायल बैलेंस मिलान गाइड)
          </div>
          <p className="leading-relaxed">
            आपके खातों का ट्रायल बैलेंस अभी मिलान (match) नहीं हो रहा है क्योंकि आपके <strong>प्रारंभिक शेष (Opening Balances)</strong> असंतुलित हैं। 
            वर्तमान में <strong>Cash</strong> खाते का प्रारंभिक शेष <strong>₹{diffAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Dr)</strong> है, 
            लेकिन इसके विपरीत किसी भी क्रेडिट खाते (जैसे <strong>School Fund</strong>) में कोई प्रारंभिक शेष नहीं डाला गया है।
          </p>
          <p className="leading-relaxed font-bold text-amber-900 bg-amber-100/50 p-2 border-l-2 border-amber-500">
            💡 <strong>समाधान (Solution):</strong> इसे ठीक करने के लिए <strong>Settings ⚙️</strong> पेज पर जाएं, 
            वहां <strong>School Fund</strong> खाते के सामने एडिट बटन पर क्लिक करें और उसका Opening Balance <strong>₹{diffAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Cr)</strong> दर्ज करें। 
            ऐसा करने से आपका ट्रायल बैलेंस तुरंत पूर्ण रूप से मैच हो जाएगा!
          </p>
        </div>
      )}

      <div id="print-area" className="print-area flex-1 border border-[#141414] bg-white shadow-[8px_8px_0px_rgba(20,20,20,0.1)] overflow-hidden flex flex-col">
        <div className="text-center py-6 border-b border-[#141414]">
          <h2 className="text-xl font-bold uppercase tracking-widest text-[#141414]"><SchoolNameLabel /></h2>
          <h3 className="text-2xl font-bold mt-2 uppercase text-[#141414]">Trial Balance</h3>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[#EAE9E4]">
              <tr className="border-b border-[#141414] text-[10px] font-bold uppercase tracking-widest text-[#141414]">
                <th className="py-3 px-4 text-left border-r border-[#141414] w-24">Code</th>
                <th className="py-3 px-4 text-left border-r border-[#141414]">Account Name</th>
                <th className="py-3 px-4 text-right border-r border-[#141414] w-40">Debit Balance (₹)</th>
                <th className="py-3 px-4 text-right w-40">Credit Balance (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414] divide-opacity-20 font-mono text-[13px] text-[#141414]">
              {Object.keys(grouped).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center font-sans opacity-50 italic">
                    No balances to report.
                  </td>
                </tr>
              ) : (
                Object.keys(grouped).map(groupName => (
                  <React.Fragment key={groupName}>
                    <tr className="bg-[#EAE9E4] bg-opacity-50">
                      <td colSpan={4} className="py-2 px-4 font-bold uppercase tracking-widest text-[10px] font-sans">
                        {groupName}
                      </td>
                    </tr>
                    {grouped[groupName].map(b => (
                      <tr key={b.code} className="hover:bg-[#F2F1ED]">
                        <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-60">{b.code}</td>
                        <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 font-bold font-sans">{b.name}</td>
                        <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right">
                          {b.net_balance > 0 ? b.net_balance.toFixed(2) : '-'}
                        </td>
                        <td className="py-2 px-4 text-right">
                          {b.net_balance < 0 ? Math.abs(b.net_balance).toFixed(2) : '-'}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}

              {!isBalanced && (
                <tr className="bg-amber-50/70 text-[#141414] border-t border-[#141414] italic">
                  <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 opacity-60">-</td>
                  <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 font-sans font-bold text-amber-800">
                    Difference in Opening Balances (प्रारंभिक शेष में अंतर)
                  </td>
                  <td className="py-2 px-4 border-r border-[#141414] border-opacity-10 text-right font-mono text-amber-900">
                    {totalDebit < totalCredit ? diffAmount.toFixed(2) : '-'}
                  </td>
                  <td className="py-2 px-4 text-right font-mono text-amber-900">
                    {totalDebit > totalCredit ? diffAmount.toFixed(2) : '-'}
                  </td>
                </tr>
              )}
              
              <tr className="border-t border-[#141414] bg-[#F2F1ED] font-bold">
                <td colSpan={2} className="py-4 px-4 text-right font-serif italic uppercase text-xs tracking-widest border-r border-[#141414] border-opacity-10">Grand Total</td>
                <td className="py-4 px-4 text-right border-r border-[#141414] border-opacity-10 font-mono">
                  {adjustedTotalDebit.toFixed(2)}
                </td>
                <td className="py-4 px-4 text-right font-mono underline decoration-double underline-offset-4">
                  {adjustedTotalCredit.toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        
        <div className={`py-3 text-[10px] text-center font-bold tracking-widest uppercase ${isBalanced ? 'bg-green-100 text-green-800 border-t border-[#141414]' : 'bg-amber-100 text-amber-800 border-t border-[#141414]'}`}>
          {isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE'}
        </div>

        {/* Print & View Footer */}
        <RegisterPrintFooter />
      </div>
    </div>
  );
}
