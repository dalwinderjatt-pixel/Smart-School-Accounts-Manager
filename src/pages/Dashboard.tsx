import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Landmark,
  Layers,
  Plus,
  Scale,
  Search,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { fetchSchoolProfile, getCachedSchoolProfile, SchoolProfile } from '../utils/schoolProfile';

interface MonthlyTrendItem {
  month: string;
  receipts: number;
  payments: number;
}

interface BreakdownItem {
  id?: number;
  name: string;
  amount: number;
}

interface RecentVoucherItem {
  voucher_no: string;
  date: string;
  type: 'RECEIPT' | 'PAYMENT' | 'CONTRA' | 'JOURNAL' | string;
  particulars?: string;
  narration?: string;
  amount: number;
  primary_account?: string;
}

interface PaymentModesSummary {
  cashPayments: number;
  bankPayments: number;
  cashReceipts: number;
  bankReceipts: number;
}

interface DashboardStats {
  cashBalance: number;
  bankBalance: number;
  todayReceipts: number;
  todayPayments: number;
  monthReceipts: number;
  monthPayments: number;
  monthVouchers: number;
  totalVouchers: number;
  totalAccounts: number;
  recentVouchers: RecentVoucherItem[];
  monthlyTrend: MonthlyTrendItem[];
  topExpenses: BreakdownItem[];
  topIncome: BreakdownItem[];
  paymentModes: PaymentModesSummary;
}

const formatINR = (amount: number, decimals = 2) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount || 0);

const formatCompactINR = (amount: number) => {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

const BREAKDOWN_PALETTE = ['#141414', '#B45309', '#047857', '#334155', '#A8A29E'];

export default function Dashboard() {
  const navigate = useNavigate();
  const [school, setSchool] = useState<SchoolProfile>(() => getCachedSchoolProfile());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<DashboardStats>({
    cashBalance: 0,
    bankBalance: 0,
    todayReceipts: 0,
    todayPayments: 0,
    monthReceipts: 0,
    monthPayments: 0,
    monthVouchers: 0,
    totalVouchers: 0,
    totalAccounts: 0,
    recentVouchers: [],
    monthlyTrend: [],
    topExpenses: [],
    topIncome: [],
    paymentModes: { cashPayments: 0, bankPayments: 0, cashReceipts: 0, bankReceipts: 0 },
  });

  // Interactive controls
  const [trendRange, setTrendRange] = useState<'3M' | '6M' | '12M'>('6M');
  const [chartMode, setChartMode] = useState<'bars' | 'curve'>('bars');
  const [hoveredMonth, setHoveredMonth] = useState<MonthlyTrendItem | null>(null);
  const [breakdownTab, setBreakdownTab] = useState<'expenses' | 'income'>('expenses');
  const [voucherFilter, setVoucherFilter] = useState<'ALL' | 'RECEIPT' | 'PAYMENT' | 'CONTRA'>('ALL');
  const [voucherQuery, setVoucherQuery] = useState('');

  useEffect(() => {
    fetchSchoolProfile().then(setSchool);
    const onSchoolUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SchoolProfile>).detail;
      if (detail) setSchool(detail);
    };
    window.addEventListener('school-profile-updated', onSchoolUpdate);

    fetch('/api/dashboard')
      .then(r => {
        if (!r.ok) throw new Error('Failed to load dashboard');
        return r.json();
      })
      .then(data => {
        setStats({
          cashBalance: data.cashBalance || 0,
          bankBalance: data.bankBalance || 0,
          todayReceipts: data.todayReceipts || 0,
          todayPayments: data.todayPayments || 0,
          monthReceipts: data.monthReceipts || 0,
          monthPayments: data.monthPayments || 0,
          monthVouchers: data.monthVouchers || 0,
          totalVouchers: data.totalVouchers || 0,
          totalAccounts: data.totalAccounts || 0,
          recentVouchers: data.recentVouchers || [],
          monthlyTrend: data.monthlyTrend || [],
          topExpenses: data.topExpenses || [],
          topIncome: data.topIncome || [],
          paymentModes: data.paymentModes || { cashPayments: 0, bankPayments: 0, cashReceipts: 0, bankReceipts: 0 },
        });
      })
      .catch(() => setError('Dashboard data load nahi ho saka.'))
      .finally(() => setLoading(false));

    return () => window.removeEventListener('school-profile-updated', onSchoolUpdate);
  }, []);

  const getMonthLabel = (monthStr: string) => {
    if (!monthStr) return '';
    const parts = monthStr.split('-');
    if (parts.length < 2) return monthStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(parts[1], 10) - 1;
    return `${months[idx] || parts[1]} '${parts[0].slice(2)}`;
  };

  const getMonthHindi = (monthStr: string) => {
    if (!monthStr) return '';
    const parts = monthStr.split('-');
    if (parts.length < 2) return '';
    const monthsHindi = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    return monthsHindi[parseInt(parts[1], 10) - 1] || '';
  };

  const todayFormatted = formatDateDDMMYYYY(new Date());

  const visibleTrend = useMemo(() => {
    const count = trendRange === '3M' ? 3 : trendRange === '6M' ? 6 : 12;
    return stats.monthlyTrend.slice(-count);
  }, [stats.monthlyTrend, trendRange]);

  const maxRaw = Math.max(...visibleTrend.map(t => Math.max(t.receipts, t.payments)), 0);
  const maxTrendVal = maxRaw > 0 ? Math.ceil(maxRaw / 1000) * 1000 : 5000;
  const totalTrendReceipts = visibleTrend.reduce((s, t) => s + t.receipts, 0);
  const totalTrendPayments = visibleTrend.reduce((s, t) => s + t.payments, 0);

  const activeBreakdownList = breakdownTab === 'expenses' ? stats.topExpenses : stats.topIncome;
  const totalBreakdownAmount = activeBreakdownList.reduce((sum, item) => sum + item.amount, 0);

  const monthNetFlow = stats.monthReceipts - stats.monthPayments;
  const isCashDeficit = stats.cashBalance < -0.005;

  const totalCashVolume = stats.paymentModes.cashReceipts + stats.paymentModes.cashPayments;
  const totalBankVolume = stats.paymentModes.bankReceipts + stats.paymentModes.bankPayments;
  const totalModeVolume = totalCashVolume + totalBankVolume;
  const cashSharePct = totalModeVolume > 0 ? (totalCashVolume / totalModeVolume) * 100 : 100;
  const bankSharePct = totalModeVolume > 0 ? (totalBankVolume / totalModeVolume) * 100 : 0;

  const filteredVouchers = useMemo(() => {
    const q = voucherQuery.trim().toLowerCase();
    return stats.recentVouchers.filter(v => {
      if (voucherFilter !== 'ALL' && v.type !== voucherFilter) return false;
      if (!q) return true;
      return (
        (v.voucher_no || '').toLowerCase().includes(q) ||
        (v.primary_account || '').toLowerCase().includes(q) ||
        (v.particulars || '').toLowerCase().includes(q) ||
        (v.narration || '').toLowerCase().includes(q)
      );
    });
  }, [stats.recentVouchers, voucherFilter, voucherQuery]);

  // Build SVG Sparkline points for Cash-in-Hand card from recent trend net deltas
  const sparklineData = useMemo(() => {
    const src = stats.monthlyTrend.slice(-6);
    if (src.length === 0) return null;
    const nets = src.map(t => t.receipts - t.payments);
    const min = Math.min(...nets, 0);
    const max = Math.max(...nets, 1);
    const span = max - min || 1;
    const w = 160;
    const h = 36;
    const pts = nets.map((val, idx) => {
      const x = src.length === 1 ? w : (idx / (src.length - 1)) * w;
      const y = h - 4 - ((val - min) / span) * (h - 8);
      return { x, y };
    });
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return { d, pts, w, h };
  }, [stats.monthlyTrend]);

  // Build SVG Curve paths for Cash Flow Curve mode
  const curveChart = useMemo(() => {
    if (visibleTrend.length === 0) return null;
    const w = 640;
    const h = 210;
    const padX = 24;
    const padTop = 14;
    const padBot = 14;
    const innerW = w - padX * 2;
    const innerH = h - padTop - padBot;

    const toPoints = (values: number[]) =>
      values.map((v, i) => {
        const x = visibleTrend.length === 1 ? padX + innerW / 2 : padX + (i / (visibleTrend.length - 1)) * innerW;
        const y = padTop + innerH - (v / maxTrendVal) * innerH;
        return { x, y, v };
      });

    const rPts = toPoints(visibleTrend.map(t => t.receipts));
    const pPts = toPoints(visibleTrend.map(t => t.payments));

    const smoothPath = (pts: { x: number; y: number }[]) => {
      if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
      return pts.reduce((acc, pt, idx) => {
        if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        const prev = pts[idx - 1];
        const cx = ((prev.x + pt.x) / 2).toFixed(1);
        return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      }, '');
    };

    const rLine = smoothPath(rPts);
    const pLine = smoothPath(pPts);
    const baselineY = padTop + innerH;
    const rArea = `${rLine} L ${rPts[rPts.length - 1].x.toFixed(1)} ${baselineY} L ${rPts[0].x.toFixed(1)} ${baselineY} Z`;

    return { w, h, baselineY, rPts, pPts, rLine, pLine, rArea };
  }, [visibleTrend, maxTrendVal]);

  // Donut Ring segments calculation
  const donutSegments = useMemo(() => {
    if (totalBreakdownAmount <= 0 || activeBreakdownList.length === 0) return [];
    const radius = 50;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return activeBreakdownList.map((item, idx) => {
      const fraction = item.amount / totalBreakdownAmount;
      const length = fraction * circumference;
      const seg = {
        name: item.name,
        length,
        offset,
        circumference,
        color: BREAKDOWN_PALETTE[idx] || '#78716C',
      };
      offset += length;
      return seg;
    });
  }, [activeBreakdownList, totalBreakdownAmount]);

  const typeLabelClass = (type: string) => {
    if (type === 'RECEIPT') return 'text-emerald-700';
    if (type === 'PAYMENT') return 'text-amber-700';
    if (type === 'CONTRA') return 'text-blue-700';
    return 'text-[#141414]/75';
  };

  return (
    <div className="flex flex-1 flex-col gap-6 max-w-[1440px] w-full mx-auto">
      {error && (
        <div className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Executive Architectural Command Masthead */}
      <section className="relative bg-[#141414] text-white border border-[#141414] overflow-hidden">
        {/* Subtle Precision Ledger Grid Backdrop */}
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.06]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="ledger-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#ledger-grid)" />
        </svg>

        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Identity & Action Dock */}
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs text-white/65 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-mono">{todayFormatted}</span>
                <span aria-hidden="true">/</span>
                <span className="truncate max-w-md font-medium text-white/85">
                  {school.name || 'SmartSchool Accounts Manager'}
                </span>
              </div>
              <h2 className="font-serif text-3xl md:text-4xl italic font-normal text-white mt-2.5 tracking-tight text-balance">
                Financial Command Center
              </h2>
              <p className="text-sm text-white/70 mt-1.5 max-w-xl leading-relaxed">
                Live cash-in-hand position, monthly cash-flow curves, head-wise analytics, and instant register access.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/vouchers/new"
                className="inline-flex items-center gap-2 bg-white text-[#141414] px-5 py-2.5 text-sm font-semibold hover:bg-[#EAE9E4] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Voucher</span>
              </Link>
              <Link
                to="/search"
                className="inline-flex items-center gap-2 border border-white/25 text-white/90 px-4 py-2.5 text-sm font-medium hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>Global Search</span>
              </Link>
              <span className="text-xs text-white/60 font-mono tabular-nums pl-1 whitespace-nowrap">
                {stats.monthVouchers} entries this month · {stats.totalAccounts} heads
              </span>
            </div>
          </div>

          {/* Right Focal Panel: Cash in Hand + Net Flow Sparkline */}
          <div
            className={`lg:col-span-5 p-6 md:p-8 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-white/15 ${
              isCashDeficit ? 'bg-[#3B1212]' : 'bg-[#1B1B19]'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-white/65">Cash in Hand · नकद शेष</p>
                <p className={`text-xs mt-1 font-medium ${isCashDeficit ? 'text-red-300' : 'text-emerald-300'}`}>
                  {isCashDeficit ? 'Cash Shortage (माइनस शेष)' : 'Physical Register Balance'}
                </p>
              </div>
              <div
                className={`p-2.5 border ${
                  isCashDeficit ? 'border-red-400/40 text-red-300' : 'border-white/15 text-emerald-300'
                }`}
              >
                <Wallet className="w-5 h-5" />
              </div>
            </div>

            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                {loading ? (
                  <div className="h-10 w-48 bg-white/10 animate-pulse" />
                ) : (
                  <p
                    className={`font-mono tabular-nums text-3xl md:text-4xl font-semibold tracking-tight ${
                      isCashDeficit ? 'text-red-200' : 'text-white'
                    }`}
                  >
                    {formatINR(stats.cashBalance)}
                  </p>
                )}
              </div>

              {sparklineData && (
                <div className="hidden sm:flex flex-col items-end shrink-0">
                  <svg
                    width={sparklineData.w}
                    height={sparklineData.h}
                    viewBox={`0 0 ${sparklineData.w} ${sparklineData.h}`}
                    className="overflow-visible"
                    aria-label="Recent cash momentum sparkline"
                  >
                    <path
                      d={sparklineData.d}
                      fill="none"
                      stroke={isCashDeficit ? '#FCA5A5' : '#6EE7B7'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {sparklineData.pts.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r={i === sparklineData.pts.length - 1 ? 3.5 : 2}
                        fill={isCashDeficit ? '#FCA5A5' : '#6EE7B7'}
                      />
                    ))}
                  </svg>
                  <span className="text-[11px] text-white/45 mt-0.5">Net momentum</span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3.5 border-t border-white/12 flex items-center justify-between gap-3 text-xs text-white/65">
              <span className="truncate">Admin: {school.accountant_name || 'Accountant'}</span>
              <Link
                to="/reports/cashbook"
                className="text-white hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Open Cash Book <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Top Quick Actions & Registers Hub */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Quick Voucher Entry (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-[#141414]/20 flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#141414]/12 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#141414]">Quick Voucher Entry</h3>
              <p className="text-xs text-[#141414]/55 mt-0.5">त्वरित वाउचर प्रविष्टि</p>
            </div>
            <Link
              to="/vouchers/new"
              className="text-xs font-semibold text-[#141414] hover:underline whitespace-nowrap shrink-0"
            >
              All Vouchers →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 flex-1 divide-y sm:divide-y-0">
            <QuickTile
              to="/vouchers/new?type=RECEIPT"
              title="New Receipt"
              sub="प्राप्ति वाउचर (Fee / Grant)"
              accent="text-emerald-800"
              iconBg="bg-emerald-50 text-emerald-700"
              icon={<ArrowUpRight className="w-4 h-4" />}
              border="sm:border-r border-b border-[#141414]/10"
            />
            <QuickTile
              to="/vouchers/new?type=PAYMENT"
              title="New Payment"
              sub="भुगतान वाउचर (Expense / Bill)"
              accent="text-amber-800"
              iconBg="bg-amber-50 text-amber-700"
              icon={<ArrowDownRight className="w-4 h-4" />}
              border="border-b border-[#141414]/10"
            />
            <QuickTile
              to="/vouchers/new?type=CONTRA"
              title="Bank Deposit"
              sub="कॉन्ट्रा ट्रांसफर (Cash ↔ Bank)"
              accent="text-blue-800"
              iconBg="bg-blue-50 text-blue-700"
              icon={<ArrowRightLeft className="w-4 h-4" />}
              border="sm:border-r border-b sm:border-b-0 border-[#141414]/10"
            />
            <QuickTile
              to="/vouchers/new?type=JOURNAL"
              title="Journal Entry"
              sub="रोजनामचा (Adjustment)"
              accent="text-[#141414]"
              iconBg="bg-[#EAE9E4] text-[#141414]"
              icon={<FileSpreadsheet className="w-4 h-4" />}
              border=""
            />
          </div>
        </div>

        {/* Registers & Statements Directory (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-[#141414]/20 flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#141414]/12 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#141414]">Registers & Final Accounts</h3>
              <p className="text-xs text-[#141414]/55 mt-0.5">मुख्य खाता बही एवं रिपोर्ट्स</p>
            </div>
            <Link
              to="/audit-log"
              className="text-xs font-semibold text-[#141414]/75 hover:text-[#141414] hover:underline whitespace-nowrap shrink-0"
            >
              Audit & Lock →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 flex-1">
            <RegisterRow
              to="/reports/daily-income-expenses"
              title="Daily Income & Exp."
              desc="दैनिक आय-व्यय व नकद शेष"
              icon={<TrendingUp className="w-4 h-4 text-emerald-700" />}
              border="sm:border-r border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/daybook"
              title="Day Book"
              desc="दैनिक खाता बही"
              icon={<BookOpen className="w-4 h-4 text-[#141414]/70" />}
              border="border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/cashbook"
              title="Cash Book"
              desc="नकद बही (Cash-in-Hand)"
              icon={<Wallet className="w-4 h-4 text-emerald-700" />}
              border="sm:border-r border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/ledger"
              title="General Ledger"
              desc="खाता-वार लेजर"
              icon={<FileText className="w-4 h-4 text-[#141414]/70" />}
              border="border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/trial-balance"
              title="Trial Balance"
              desc="तलपट (Dr & Cr)"
              icon={<Scale className="w-4 h-4 text-amber-700" />}
              border="sm:border-r border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/receipts-payments"
              title="Receipts & Payments"
              desc="प्राप्ति एवं भुगतान"
              icon={<Landmark className="w-4 h-4 text-blue-700" />}
              border="border-b border-[#141414]/10"
            />
            <RegisterRow
              to="/reports/final-accounts"
              title="Income & Exp. / B.S."
              desc="अंतिम खाते"
              icon={<Layers className="w-4 h-4 text-[#141414]/70" />}
              border="sm:border-r border-b sm:border-b-0 border-[#141414]/10"
            />
            <RegisterRow
              to="/search"
              title="Global Search"
              desc="त्वरित वाउचर खोज"
              icon={<Search className="w-4 h-4 text-[#141414]/70" />}
              border=""
            />
          </div>
        </div>
      </section>

      {/* 4-Column KPI Metric Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Today's Receipts"
          hindi="आज की प्राप्तियां"
          value={formatINR(stats.todayReceipts)}
          meta="Posted receipts today"
          loading={loading}
          valueClass="text-emerald-800"
          icon={<ArrowUpRight className="w-4 h-4 text-emerald-700" />}
        />
        <KpiCard
          label="Today's Payments"
          hindi="आज का भुगतान"
          value={formatINR(stats.todayPayments)}
          meta="Posted expenses today"
          loading={loading}
          valueClass="text-amber-800"
          icon={<ArrowDownRight className="w-4 h-4 text-amber-700" />}
        />
        <KpiCard
          label="This Month Net Flow"
          hindi="मासिक शुद्ध प्रवाह"
          value={`${monthNetFlow >= 0 ? '+' : '−'}${formatINR(Math.abs(monthNetFlow), 0)}`}
          meta={`In ${formatCompactINR(stats.monthReceipts)} · Out ${formatCompactINR(stats.monthPayments)}`}
          loading={loading}
          valueClass={monthNetFlow >= 0 ? 'text-emerald-800' : 'text-red-700'}
          icon={<TrendingUp className="w-4 h-4 text-[#141414]/70" />}
        />
        <div className="bg-white border border-[#141414]/20 p-5 flex flex-col justify-between gap-3 hover:border-[#141414]/45 transition-colors">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#141414] truncate">Cash vs Bank Volume</p>
              <p className="text-xs text-[#141414]/50 truncate">नकद बनाम बैंक लेनदेन</p>
            </div>
            <div className="p-2 bg-[#F2F1ED] shrink-0">
              <Landmark className="w-4 h-4 text-[#141414]/70" />
            </div>
          </div>

          {loading ? (
            <div className="h-10 bg-[#EAE9E4] animate-pulse" />
          ) : (
            <div>
              <div className="flex items-baseline justify-between font-mono tabular-nums text-sm font-semibold">
                <span className="text-emerald-800">Cash {cashSharePct.toFixed(0)}%</span>
                <span className="text-blue-800">Bank {bankSharePct.toFixed(0)}%</span>
              </div>
              <div className="w-full h-2 bg-[#EAE9E4] mt-2 flex overflow-hidden">
                <div style={{ width: `${cashSharePct}%` }} className="bg-emerald-700 h-full" />
                <div style={{ width: `${bankSharePct}%` }} className="bg-blue-700 h-full" />
              </div>
              <p className="text-xs text-[#141414]/55 mt-2 truncate">
                {stats.totalVouchers} vouchers · {stats.totalAccounts} active heads
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Primary Analytics Grid: Interactive Cash Flow (2/3) + Composition Donut (1/3) */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        {/* Cash Flow Analytics Canvas */}
        <div className="xl:col-span-2 bg-white border border-[#141414]/20 flex flex-col">
          <div className="px-6 py-4 border-b border-[#141414]/15 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#141414]">Cash Flow Analytics</h3>
              <p className="text-xs text-[#141414]/55 mt-0.5">
                Receipts vs Payments · मासिक आय बनाम खर्च विश्लेषण
              </p>
            </div>

            {/* Interactive Controls: Period Range + Chart Style */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-0.5 bg-[#F2F1ED] border border-[#141414]/15">
                {(['3M', '6M', '12M'] as const).map(rng => (
                  <button
                    key={rng}
                    type="button"
                    onClick={() => setTrendRange(rng)}
                    className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      trendRange === rng
                        ? 'bg-[#141414] text-white'
                        : 'text-[#141414]/70 hover:text-[#141414]'
                    }`}
                  >
                    {rng}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center p-0.5 bg-[#F2F1ED] border border-[#141414]/15">
                <button
                  type="button"
                  onClick={() => setChartMode('bars')}
                  className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    chartMode === 'bars'
                      ? 'bg-[#141414] text-white'
                      : 'text-[#141414]/70 hover:text-[#141414]'
                  }`}
                >
                  Bars
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('curve')}
                  className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    chartMode === 'curve'
                      ? 'bg-[#141414] text-white'
                      : 'text-[#141414]/70 hover:text-[#141414]'
                  }`}
                >
                  Curve
                </button>
              </div>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between min-h-[320px]">
            {loading ? (
              <div className="flex-1 flex items-end gap-6 pt-8 pb-4">
                {[45, 70, 55, 85, 60, 75].map((h, i) => (
                  <div key={i} className="flex-1 bg-[#EAE9E4] animate-pulse" style={{ height: `${h}%` }} />
                ))}
              </div>
            ) : visibleTrend.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                <p className="font-serif text-xl italic text-[#141414]/80">No transactions recorded yet</p>
                <p className="text-xs text-[#141414]/55 mt-1.5 max-w-sm">
                  Create your first Receipt or Payment voucher to unlock monthly cash-flow curves and comparisons.
                </p>
                <Link
                  to="/vouchers/new"
                  className="mt-5 inline-flex items-center gap-1.5 bg-[#141414] text-white px-4 py-2 text-xs font-semibold hover:bg-[#2C2C2A] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create First Voucher
                </Link>
              </div>
            ) : (
              <div className="flex-1 flex flex-col">
                {/* Dynamic Hover Inspection Strip + Legend */}
                <div className="min-h-[30px] mb-4 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-[#141414]/10 pb-2.5">
                  {hoveredMonth ? (
                    <>
                      <span className="font-semibold text-[#141414]">
                        {getMonthLabel(hoveredMonth.month)} ({getMonthHindi(hoveredMonth.month)})
                      </span>
                      <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                        <span className="text-emerald-700 font-semibold">
                          In {formatINR(hoveredMonth.receipts, 0)}
                        </span>
                        <span className="text-amber-700 font-semibold">
                          Out {formatINR(hoveredMonth.payments, 0)}
                        </span>
                        <span
                          className={`font-semibold ${
                            hoveredMonth.receipts - hoveredMonth.payments >= 0
                              ? 'text-[#141414]'
                              : 'text-red-700'
                          }`}
                        >
                          Net {hoveredMonth.receipts - hoveredMonth.payments >= 0 ? '+' : '−'}
                          {formatINR(Math.abs(hoveredMonth.receipts - hoveredMonth.payments), 0)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[#141414]/55">
                        Hover over any month to inspect exact figures.
                      </span>
                      <div className="flex items-center gap-4 text-xs text-[#141414]/80">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="w-2.5 h-2.5 bg-emerald-700 inline-block" />
                          Receipts
                        </span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="w-2.5 h-2.5 bg-amber-600 inline-block" />
                          Payments
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {chartMode === 'bars' ? (
                  <div className="relative flex flex-1 min-h-[210px] items-stretch gap-3">
                    <div className="w-12 flex flex-col justify-between pb-10 text-right font-mono tabular-nums text-[11px] text-[#141414]/45 shrink-0">
                      <span>{formatCompactINR(maxTrendVal)}</span>
                      <span>{formatCompactINR(maxTrendVal / 2)}</span>
                      <span>₹0</span>
                    </div>

                    <div className="relative flex-1 flex flex-col">
                      <div className="relative flex-1 flex items-end justify-around gap-3 border-b border-[#141414]/25">
                        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                          <div className="border-t border-dashed border-[#141414]/12 w-full" />
                          <div className="border-t border-dashed border-[#141414]/12 w-full" />
                          <div className="h-0" />
                        </div>

                        {visibleTrend.map(t => {
                          const rHeight = t.receipts > 0 ? Math.max((t.receipts / maxTrendVal) * 100, 3) : 0;
                          const pHeight = t.payments > 0 ? Math.max((t.payments / maxTrendVal) * 100, 3) : 0;
                          const isHovered = hoveredMonth?.month === t.month;

                          return (
                            <div
                              key={t.month}
                              onMouseEnter={() => setHoveredMonth(t)}
                              onMouseLeave={() => setHoveredMonth(null)}
                              className={`relative z-10 flex-1 max-w-[84px] h-full flex items-end justify-center gap-1.5 px-1 cursor-pointer transition-opacity duration-150 ${
                                hoveredMonth && !isHovered ? 'opacity-45' : 'opacity-100'
                              }`}
                            >
                              <div
                                style={{ height: `${rHeight}%` }}
                                className="w-1/2 bg-emerald-700 transition-transform duration-150 origin-bottom hover:brightness-110"
                              />
                              <div
                                style={{ height: `${pHeight}%` }}
                                className="w-1/2 bg-amber-600 transition-transform duration-150 origin-bottom hover:brightness-110"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex justify-around gap-3 pt-2.5 h-10 shrink-0">
                        {visibleTrend.map(t => (
                          <div key={t.month} className="flex-1 max-w-[84px] text-center">
                            <div className="text-xs font-medium text-[#141414] whitespace-nowrap">
                              {getMonthLabel(t.month)}
                            </div>
                            <div className="text-[11px] text-[#141414]/45 whitespace-nowrap">
                              {getMonthHindi(t.month)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  curveChart && (
                    <div className="relative flex flex-1 min-h-[210px] items-stretch gap-3">
                      <div className="w-12 flex flex-col justify-between pb-10 text-right font-mono tabular-nums text-[11px] text-[#141414]/45 shrink-0">
                        <span>{formatCompactINR(maxTrendVal)}</span>
                        <span>{formatCompactINR(maxTrendVal / 2)}</span>
                        <span>₹0</span>
                      </div>

                      <div className="flex-1 flex flex-col">
                        <svg
                          viewBox={`0 0 ${curveChart.w} ${curveChart.h}`}
                          preserveAspectRatio="none"
                          className="w-full h-[180px] overflow-visible"
                        >
                          <defs>
                            <linearGradient id="receiptAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#047857" stopOpacity="0.22" />
                              <stop offset="100%" stopColor="#047857" stopOpacity="0.01" />
                            </linearGradient>
                          </defs>

                          {/* Horizontal Guide Lines */}
                          <line x1="24" y1="14" x2={curveChart.w - 24} y2="14" stroke="#141414" strokeOpacity="0.1" strokeDasharray="4 4" />
                          <line x1="24" y1={curveChart.h / 2} x2={curveChart.w - 24} y2={curveChart.h / 2} stroke="#141414" strokeOpacity="0.1" strokeDasharray="4 4" />
                          <line x1="24" y1={curveChart.baselineY} x2={curveChart.w - 24} y2={curveChart.baselineY} stroke="#141414" strokeOpacity="0.25" />

                          {/* Receipts Area & Curve */}
                          <path d={curveChart.rArea} fill="url(#receiptAreaGrad)" />
                          <path d={curveChart.rLine} fill="none" stroke="#047857" strokeWidth="2.5" />

                          {/* Payments Curve */}
                          <path d={curveChart.pLine} fill="none" stroke="#D97706" strokeWidth="2.5" strokeDasharray="6 3" />

                          {/* Interactive Month Nodes */}
                          {visibleTrend.map((t, i) => {
                            const rPt = curveChart.rPts[i];
                            const pPt = curveChart.pPts[i];
                            const isHovered = hoveredMonth?.month === t.month;
                            return (
                              <g
                                key={t.month}
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredMonth(t)}
                                onMouseLeave={() => setHoveredMonth(null)}
                              >
                                <rect
                                  x={rPt.x - 24}
                                  y={0}
                                  width={48}
                                  height={curveChart.h}
                                  fill="transparent"
                                />
                                {isHovered && (
                                  <line
                                    x1={rPt.x}
                                    y1={14}
                                    x2={rPt.x}
                                    y2={curveChart.baselineY}
                                    stroke="#141414"
                                    strokeOpacity="0.25"
                                  />
                                )}
                                <circle
                                  cx={rPt.x}
                                  cy={rPt.y}
                                  r={isHovered ? 5.5 : 3.5}
                                  fill="#047857"
                                  stroke="#ffffff"
                                  strokeWidth="1.5"
                                />
                                <circle
                                  cx={pPt.x}
                                  cy={pPt.y}
                                  r={isHovered ? 5.5 : 3.5}
                                  fill="#D97706"
                                  stroke="#ffffff"
                                  strokeWidth="1.5"
                                />
                              </g>
                            );
                          })}
                        </svg>

                        <div className="flex justify-around gap-3 pt-2 h-10 shrink-0">
                          {visibleTrend.map(t => (
                            <div key={t.month} className="flex-1 text-center">
                              <div className="text-xs font-medium text-[#141414] whitespace-nowrap">
                                {getMonthLabel(t.month)}
                              </div>
                              <div className="text-[11px] text-[#141414]/45 whitespace-nowrap">
                                {getMonthHindi(t.month)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {visibleTrend.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#141414]/10 flex flex-wrap items-center justify-between gap-4 text-xs">
                <span className="text-[#141414]/55">
                  Showing {visibleTrend.length} {visibleTrend.length === 1 ? 'month' : 'months'} total
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                  <span className="text-emerald-800 font-semibold">
                    Receipts {formatINR(totalTrendReceipts, 0)}
                  </span>
                  <span className="text-amber-800 font-semibold">
                    Payments {formatINR(totalTrendPayments, 0)}
                  </span>
                  <span className="text-[#141414] font-semibold">
                    Net {totalTrendReceipts - totalTrendPayments >= 0 ? '+' : '−'}
                    {formatINR(Math.abs(totalTrendReceipts - totalTrendPayments), 0)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Breakdown Donut Ring (Expenses / Income) */}
        <div className="bg-white border border-[#141414]/20 flex flex-col">
          <div className="px-6 py-4 border-b border-[#141414]/15 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#141414]">
                {breakdownTab === 'expenses' ? 'Top Expenses' : 'Top Income Heads'}
              </h3>
              <p className="text-xs text-[#141414]/55 mt-0.5">
                {breakdownTab === 'expenses' ? 'प्रमुख स्कूल खर्च मद' : 'प्रमुख आय स्रोत'}
              </p>
            </div>

            <div className="inline-flex items-center p-0.5 bg-[#F2F1ED] border border-[#141414]/15 shrink-0">
              <button
                type="button"
                onClick={() => setBreakdownTab('expenses')}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  breakdownTab === 'expenses'
                    ? 'bg-[#141414] text-white'
                    : 'text-[#141414]/70 hover:text-[#141414]'
                }`}
              >
                Expenses
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab('income')}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  breakdownTab === 'income'
                    ? 'bg-[#141414] text-white'
                    : 'text-[#141414]/70 hover:text-[#141414]'
                }`}
              >
                Income
              </button>
            </div>
          </div>

          <div className="p-6 flex-1 flex flex-col justify-between gap-5">
            {loading ? (
              <div className="space-y-4">
                <div className="w-32 h-32 mx-auto rounded-full bg-[#EAE9E4] animate-pulse" />
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-4 bg-[#F2F1ED] animate-pulse" />
                ))}
              </div>
            ) : activeBreakdownList.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                <p className="font-serif text-lg italic text-[#141414]/80">
                  {breakdownTab === 'expenses' ? 'No expenses logged yet' : 'No income receipts yet'}
                </p>
                <p className="text-xs text-[#141414]/55 mt-1 max-w-[220px]">
                  {breakdownTab === 'expenses'
                    ? 'Posted payments will rank here by account head.'
                    : 'Posted fee or grant receipts will rank here by head.'}
                </p>
              </div>
            ) : (
              <>
                {/* Precision SVG Donut Composition Ring */}
                <div className="flex items-center justify-center py-1">
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg viewBox="0 0 124 124" className="w-full h-full -rotate-90">
                      <circle cx="62" cy="62" r="50" fill="none" stroke="#EAE9E4" strokeWidth="14" />
                      {donutSegments.map(seg => (
                        <circle
                          key={seg.name}
                          cx="62"
                          cy="62"
                          r="50"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="14"
                          strokeDasharray={`${seg.length} ${seg.circumference - seg.length}`}
                          strokeDashoffset={-seg.offset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                      <span className="text-[11px] text-[#141414]/55">Top {activeBreakdownList.length}</span>
                      <span className="font-mono tabular-nums text-sm font-bold text-[#141414] mt-0.5">
                        {formatCompactINR(totalBreakdownAmount)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Clickable Head List (opens Ledger) */}
                <div className="space-y-3.5">
                  {activeBreakdownList.map((item, idx) => {
                    const percent = totalBreakdownAmount > 0 ? (item.amount / totalBreakdownAmount) * 100 : 0;
                    const color = BREAKDOWN_PALETTE[idx] || '#78716C';
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => {
                          if (item.id) navigate(`/reports/ledger?account=${item.id}`);
                          else navigate('/reports/ledger');
                        }}
                        className="w-full text-left group space-y-1 hover:bg-[#FAF9F5] p-1.5 -mx-1.5 transition-colors"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-[#141414] truncate group-hover:underline flex items-center gap-2">
                            <span
                              className="w-2 h-2 inline-block shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="truncate">{item.name}</span>
                          </span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#141414] whitespace-nowrap shrink-0">
                            {formatINR(item.amount, 0)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-[#EAE9E4] overflow-hidden">
                            <div
                              style={{ width: `${Math.max(percent, 2)}%`, backgroundColor: color }}
                              className="h-full"
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] text-[#141414]/50 w-11 text-right shrink-0">
                            {percent.toFixed(0)}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="pt-3 border-t border-[#141414]/15 flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[#141414]/65">
                {breakdownTab === 'expenses' ? 'Total top expenses' : 'Total top income'}
              </span>
              <span className="font-mono tabular-nums text-base font-semibold text-[#141414]">
                {formatINR(totalBreakdownAmount, 0)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Vouchers Stream (Full-Width High-Clarity Ledger Table) */}
      <section className="bg-white border border-[#141414]/20 flex flex-col">
        <div className="px-6 py-4 border-b border-[#141414]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#141414]">Recent Vouchers</h3>
            <p className="text-xs text-[#141414]/55 mt-0.5">
              Filter or click any row to edit · हाल की प्रविष्टियां
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 bg-[#F2F1ED] border border-[#141414]/15">
              {(['ALL', 'RECEIPT', 'PAYMENT', 'CONTRA'] as const).map(tab => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setVoucherFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    voucherFilter === tab
                      ? 'bg-[#141414] text-white'
                      : 'text-[#141414]/70 hover:text-[#141414]'
                  }`}
                >
                  {tab === 'ALL'
                    ? 'All'
                    : tab === 'RECEIPT'
                      ? 'Receipt'
                      : tab === 'PAYMENT'
                        ? 'Payment'
                        : 'Contra'}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={voucherQuery}
              onChange={e => setVoucherQuery(e.target.value)}
              placeholder="Filter entries..."
              aria-label="Filter recent vouchers"
              className="border border-[#141414]/20 bg-[#FAF9F5] px-3 py-1 text-xs text-[#141414] focus:outline-none focus:border-[#141414] w-48"
            />
          </div>
        </div>

        <div className="flex-1 overflow-x-auto">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-9 bg-[#F2F1ED] animate-pulse" />
              ))}
            </div>
          ) : filteredVouchers.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-12 px-6">
              <p className="font-serif text-lg italic text-[#141414]/80">
                {stats.recentVouchers.length === 0 ? 'No vouchers posted yet' : 'No matching vouchers'}
              </p>
              <p className="text-xs text-[#141414]/55 mt-1">
                {stats.recentVouchers.length === 0
                  ? 'Your latest receipts, payments, and bank deposits will appear right here.'
                  : 'Try clearing the filter or switching voucher type.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#141414]/15 bg-[#FAF9F5] text-xs font-semibold text-[#141414]/65 text-left">
                  <th className="py-2.5 px-6 font-medium whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Voucher No.</th>
                  <th className="py-2.5 px-4 font-medium whitespace-nowrap">Type</th>
                  <th className="py-2.5 px-4 font-medium">Head &amp; Narration</th>
                  <th className="py-2.5 px-6 font-medium text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414]/10">
                {filteredVouchers.slice(0, 8).map(v => {
                  const desc = v.primary_account || v.particulars || 'Cash / Bank Transfer';
                  const narr = (v.narration || '').trim();
                  return (
                    <tr
                      key={v.voucher_no}
                      onClick={() => navigate(`/vouchers/edit/${v.voucher_no}`)}
                      className="hover:bg-[#F7F6F2] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-6 font-mono tabular-nums text-xs text-[#141414]/75 whitespace-nowrap">
                        {formatDateDDMMYYYY(v.date)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-[#141414] whitespace-nowrap">
                        {v.voucher_no}
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${typeLabelClass(v.type)}`}>
                        {v.type === 'RECEIPT'
                          ? 'Receipt'
                          : v.type === 'PAYMENT'
                            ? 'Payment'
                            : v.type === 'CONTRA'
                              ? 'Contra'
                              : 'Journal'}
                      </td>
                      <td className="py-3 px-4 max-w-[440px]">
                        <div className="text-sm font-medium text-[#141414] truncate">{desc}</div>
                        {narr && (
                          <div className="text-xs text-[#141414]/55 truncate italic">{narr}</div>
                        )}
                      </td>
                      <td className="py-3 px-6 font-mono tabular-nums text-sm font-semibold text-right text-[#141414] whitespace-nowrap">
                        {formatINR(v.amount, 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-6 py-3 border-t border-[#141414]/10 bg-[#FAF9F5] flex items-center justify-between text-xs">
          <span className="text-[#141414]/55">
            Showing {Math.min(filteredVouchers.length, 8)} of {filteredVouchers.length} entries
          </span>
          <Link to="/reports/daybook" className="font-semibold text-[#141414] hover:underline whitespace-nowrap">
            Full Day Book →
          </Link>
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  hindi,
  value,
  meta,
  loading,
  valueClass,
  icon,
}: {
  label: string;
  hindi: string;
  value: string;
  meta: string;
  loading: boolean;
  valueClass: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#141414]/20 p-5 flex flex-col justify-between gap-4 hover:border-[#141414]/45 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#141414] truncate">{label}</p>
          <p className="text-xs text-[#141414]/50 truncate">{hindi}</p>
        </div>
        <div className="p-2 bg-[#F2F1ED] shrink-0">{icon}</div>
      </div>

      <div>
        {loading ? (
          <div className="h-7 w-28 bg-[#EAE9E4] animate-pulse" />
        ) : (
          <p className={`font-mono tabular-nums text-2xl font-semibold tracking-tight ${valueClass}`}>
            {value}
          </p>
        )}
        <p className="text-xs text-[#141414]/55 mt-1 truncate">{meta}</p>
      </div>
    </div>
  );
}

function QuickTile({
  to,
  title,
  sub,
  accent,
  iconBg,
  icon,
  border,
}: {
  to: string;
  title: string;
  sub: string;
  accent: string;
  iconBg: string;
  icon: React.ReactNode;
  border: string;
}) {
  return (
    <Link
      to={to}
      className={`px-5 py-4 hover:bg-[#FAF9F5] transition-colors flex items-center justify-between gap-3 group ${border}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className={`w-9 h-9 flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <span className={`block text-sm font-semibold truncate ${accent}`}>{title}</span>
          <span className="block text-xs text-[#141414]/55 mt-0.5 truncate">{sub}</span>
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-[#141414]/30 group-hover:text-[#141414] transition-colors shrink-0" />
    </Link>
  );
}

function RegisterRow({
  to,
  title,
  desc,
  icon,
  border,
}: {
  to: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  border: string;
}) {
  return (
    <Link
      to={to}
      className={`px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF9F5] transition-colors group ${border}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="p-1.5 bg-[#F2F1ED] shrink-0">{icon}</div>
        <div className="min-w-0">
          <span className="block text-sm font-medium text-[#141414] group-hover:underline truncate">
            {title}
          </span>
          <span className="block text-[11px] text-[#141414]/50 truncate">{desc}</span>
        </div>
      </div>
      <ArrowRight className="w-3.5 h-3.5 text-[#141414]/30 group-hover:text-[#141414] transition-colors shrink-0" />
    </Link>
  );
}
