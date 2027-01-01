/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import VoucherEntry from './pages/VoucherEntry';
import DayBook from './pages/DayBook';
import CashBook from './pages/CashBook';
import DailyIncomeExpenses from './pages/DailyIncomeExpenses';
import Ledger from './pages/Ledger';
import TrialBalance from './pages/TrialBalance';
import ReceiptsPayments from './pages/ReceiptsPayments';
import FinalAccounts from './pages/FinalAccounts';
import AuditLog from './pages/AuditLog';
import Settings from './pages/Settings';
import Search from './pages/Search';
import PrivacyPolicy from './pages/PrivacyPolicy';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="vouchers/new" element={<VoucherEntry />} />
          <Route path="vouchers/edit/:voucherNo" element={<VoucherEntry />} />
          <Route path="reports/daybook" element={<DayBook />} />
          <Route path="reports/cashbook" element={<CashBook />} />
          <Route path="reports/daily-income-expenses" element={<DailyIncomeExpenses />} />
          <Route path="reports/ledger" element={<Ledger />} />
          <Route path="reports/trial-balance" element={<TrialBalance />} />
          <Route path="reports/receipts-payments" element={<ReceiptsPayments />} />
          <Route path="reports/final-accounts" element={<FinalAccounts />} />
          <Route path="audit-log" element={<AuditLog />} />
          <Route path="search" element={<Search />} />
          <Route path="settings" element={<Settings />} />
          <Route path="privacy" element={<PrivacyPolicy />} />
          <Route path="privacy-policy" element={<PrivacyPolicy />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
