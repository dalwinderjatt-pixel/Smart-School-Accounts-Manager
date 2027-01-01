import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search as SearchIcon, Calendar, ArrowRight, Edit, Loader2, Printer } from 'lucide-react';
import VoucherSlipModal from '../components/VoucherSlipModal';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

interface VoucherEntry {
  id: number;
  account_id: number;
  debit: number;
  credit: number;
  narration: string;
  account_name: string;
  account_code: string;
}

interface Voucher {
  id: number;
  voucher_no: string;
  type: string;
  date: string;
  particulars: string;
  narration: string;
  status: string;
  fy_name: string;
  entries: VoucherEntry[];
}

export default function Search() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slipVoucherNo, setSlipVoucherNo] = useState<string | null>(null);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setSearched(true);
    setError(null);
    fetch(`/api/vouchers/search?q=${encodeURIComponent(query)}`)
      .then(async r => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.error || 'खोज असफल रही (Search failed)');
        }
        return data;
      })
      .then(data => {
        if (Array.isArray(data)) {
          setResults(data);
        } else {
          setResults([]);
        }
      })
      .catch(err => {
        console.error('Search client error:', err);
        setError(err.message || 'खोज करते समय कुछ गलत हुआ (Something went wrong)');
        setResults([]);
      })
      .finally(() => setLoading(false));
  };

  // Trigger search on debounce or Enter. Let's make it on form submit for precise control.
  const getVoucherTypeBadgeClass = (type: string) => {
    switch (type) {
      case 'RECEIPT': return 'bg-emerald-50 text-emerald-800 border-emerald-600/30';
      case 'PAYMENT': return 'bg-amber-50 text-amber-800 border-amber-600/30';
      case 'CONTRA': return 'bg-blue-50 text-blue-800 border-blue-600/30';
      case 'JOURNAL': return 'bg-stone-50 text-stone-800 border-stone-600/30';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getVoucherTypeLabelHindi = (type: string) => {
    switch (type) {
      case 'RECEIPT': return 'प्राप्ति वाउचर';
      case 'PAYMENT': return 'भुगतान वाउचर';
      case 'CONTRA': return 'बैंक ट्रांसफर';
      case 'JOURNAL': return 'एडजस्टमेंट';
      default: return '';
    }
  };

  return (
    <div className="flex flex-1 flex-col space-y-6">
      {/* Header */}
      <div>
        <h2 className="font-serif text-3xl italic text-[#141414]">Global Search</h2>
        <p className="text-sm opacity-60 italic text-[#141414]">खोजें - पूरे रजिस्टर में किसी भी छात्र का नाम, वाउचर नं, विवरण या राशि</p>
      </div>

      {/* Search Input Box */}
      <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] p-6">
        <form onSubmit={handleSearch} className="flex gap-3">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3.5 top-1/2 transform -translate-y-1/2 text-[#141414] opacity-40 w-4 h-4" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="e.g. Gurpreet, PMT-0002, School Bus, 1500, etc..."
              className="w-full pl-10 pr-4 py-3 border border-[#141414] text-sm focus:outline-none focus:bg-[#F2F1ED] transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-[#141414] text-white px-8 py-3 text-xs font-bold uppercase tracking-widest hover:bg-[#F2F1ED] hover:text-[#141414] border border-[#141414] transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer shadow-[4px_4px_0px_rgba(20,20,20,0.15)] active:translate-y-0.5 active:shadow-none"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
          </button>
        </form>
        <p className="text-[10px] text-[#141414] opacity-50 font-bold uppercase mt-2.5 tracking-wider">
          * Tip: You can search by Student Name, Account Title, Voucher ID, Date, Remarks, or precise Amount figures.
        </p>
      </div>

      {/* Results Section */}
      <div className="flex-1 space-y-6">
        {error && (
          <div className="bg-red-50 border border-red-600 text-red-800 p-4 text-xs font-bold uppercase tracking-wider flex items-center justify-between">
            <span>त्रुटि (Error): {error}</span>
          </div>
        )}

        {loading && (
          <div className="text-center py-16">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#141414] opacity-40" />
            <p className="text-xs font-bold uppercase tracking-wider text-[#141414] opacity-50 mt-4">Searching register database...</p>
          </div>
        )}

        {!loading && searched && !error && results.length === 0 && (
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] py-16 text-center">
            <span className="text-3xl">🔍</span>
            <h3 className="font-serif text-lg italic text-[#141414] mt-4">No Matching Vouchers Found</h3>
            <p className="text-xs opacity-60 mt-1 max-w-sm mx-auto">हम आपकी खोज "{query}" से मेल खाता कोई रिकॉर्ड नहीं पा सके। कृपया स्पेलिंग जांचें या कोई अन्य शब्द खोजें।</p>
          </div>
        )}

        {!loading && results.length > 0 && (
          <div className="space-y-6">
            <div className="flex justify-between items-center px-2">
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">
                Search Results ({results.length} Vouchers Found)
              </span>
            </div>

            <div className="space-y-6">
              {results.map(voucher => (
                <div key={voucher.id} className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] flex flex-col overflow-hidden">
                  {/* Voucher Header Card info */}
                  <div className="border-b border-[#141414] bg-[#EAE9E4] px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xs font-black tracking-wider bg-[#141414] text-white px-2.5 py-1">
                        {voucher.voucher_no}
                      </span>
                      <span className={`px-2.5 py-0.5 border text-[10px] font-black uppercase tracking-wider ${getVoucherTypeBadgeClass(voucher.type)}`}>
                        {voucher.type} ({getVoucherTypeLabelHindi(voucher.type)})
                      </span>
                      {voucher.fy_name && (
                        <span className="text-[10px] font-bold uppercase opacity-60 bg-stone-200/60 px-2 py-0.5 border border-[#141414] border-opacity-10">
                          FY {voucher.fy_name}
                        </span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-4 text-xs">
                      <span className="flex items-center gap-1.5 font-mono text-[#141414] opacity-80">
                        <Calendar className="w-3.5 h-3.5 text-[#141414]" />
                        {formatDateDDMMYYYY(voucher.date)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSlipVoucherNo(voucher.voucher_no)}
                        className="text-[10px] font-bold uppercase tracking-widest bg-[#141414] text-white border border-[#141414] px-3 py-1.5 hover:opacity-85 transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Print Slip</span>
                      </button>
                      <Link
                        to={`/vouchers/edit/${voucher.voucher_no}`}
                        className="text-[10px] font-bold uppercase tracking-widest bg-white border border-[#141414] px-3 py-1.5 hover:bg-[#141414] hover:text-white transition-all flex items-center gap-1 shadow-[2px_2px_0px_rgba(20,20,20,0.1)] active:translate-y-0.5 active:shadow-none"
                      >
                        <Edit className="w-3 h-3" />
                        <span>Edit Voucher</span>
                      </Link>
                    </div>
                  </div>

                  {/* Voucher Description */}
                  <div className="p-6 border-b border-[#141414] border-opacity-10 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#141414]">
                    <div>
                      <p className="font-extrabold uppercase tracking-widest text-[9px] opacity-40">Particulars (विवरण)</p>
                      <p className="mt-1 font-medium">{voucher.particulars || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="font-extrabold uppercase tracking-widest text-[9px] opacity-40">Narration (टिप्पणी)</p>
                      <p className="mt-1 font-medium italic opacity-80">{voucher.narration || 'N/A'}</p>
                    </div>
                  </div>

                  {/* Double Entry Items */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F2F1ED] border-b border-[#141414] border-opacity-10 text-[9px] font-bold uppercase tracking-widest opacity-60">
                          <th className="py-2.5 px-6 border-r border-[#141414] border-opacity-10 w-24">Code</th>
                          <th className="py-2.5 px-6 border-r border-[#141414] border-opacity-10">Account Title (खाता)</th>
                          <th className="py-2.5 px-6 border-r border-[#141414] border-opacity-10 text-right w-36">Debit (Dr - ₹)</th>
                          <th className="py-2.5 px-6 text-right w-36">Credit (Cr - ₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414] divide-opacity-10 font-mono">
                        {voucher.entries.map((entry) => (
                          <tr key={entry.id} className="hover:bg-stone-50">
                            <td className="py-3 px-6 border-r border-[#141414] border-opacity-10 opacity-70">{entry.account_code}</td>
                            <td className="py-3 px-6 border-r border-[#141414] border-opacity-10 font-sans font-bold">
                              {entry.account_name}
                              {entry.narration && (
                                <span className="block font-mono text-[9px] font-normal opacity-50 italic mt-0.5">
                                  ↳ {entry.narration}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-6 border-r border-[#141414] border-opacity-10 text-right font-bold text-green-800">
                              {entry.debit > 0 ? `₹${entry.debit.toFixed(2)}` : '-'}
                            </td>
                            <td className="py-3 px-6 text-right font-bold text-blue-800">
                              {entry.credit > 0 ? `₹${entry.credit.toFixed(2)}` : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!searched && (
          <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] py-20 text-center flex flex-col items-center">
            <span className="text-4xl">📚</span>
            <h3 className="font-serif text-lg italic text-[#141414] mt-4">Ready to Search school ledger...</h3>
            <p className="text-xs opacity-50 mt-1 max-w-sm">खोजने के लिए ऊपर सर्च बॉक्स में नाम, वाउचर नंबर, विवरण या राशि डालकर "Search" पर क्लिक करें।</p>
          </div>
        )}
      </div>

      <VoucherSlipModal voucherNo={slipVoucherNo} onClose={() => setSlipVoucherNo(null)} />
    </div>
  );
}
