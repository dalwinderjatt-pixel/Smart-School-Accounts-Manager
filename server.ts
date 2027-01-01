import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import {
  getDb,
  closeDb,
  getDbPath,
  getLockDate,
  setLockDate,
  getLockedMonths,
  setLockedMonths,
  lockMonth,
  unlockMonth,
  isDateOrMonthLocked,
  logAudit,
} from './server/db';

import type { Server } from 'http';

export { closeDb };

let httpServer: Server | null = null;

export async function closeServer() {
  if (httpServer) {
    const srv = httpServer;
    httpServer = null;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
  }
  await closeDb();
}

export async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0';

  app.use(cors());
  app.use(express.json());

  // API Routes
  let db = await getDb();
  
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // --- Accounts API ---
  app.get('/api/accounts', async (req, res) => {
    try {
      const activeFyOnly = req.query.active_fy === 'true' || req.query.active_fy === '1';
      const activeOnly = req.query.active === 'true' || req.query.active_only === '1';

      if (activeFyOnly) {
        const activeFy = await db.get('SELECT * FROM financial_years WHERE is_active = 1 LIMIT 1');
        let accounts;
        if (activeFy) {
          accounts = await db.all(
            `SELECT DISTINCT a.*, ag.name as group_name, ag.type as group_type
             FROM accounts a
             JOIN account_groups ag ON a.group_id = ag.id
             WHERE EXISTS (
               SELECT 1 FROM voucher_entries ve
               JOIN vouchers v ON ve.voucher_id = v.id
               WHERE ve.account_id = a.id
                 AND v.status = 'POSTED'
                 AND (v.financial_year_id = ? OR (v.date >= ? AND v.date <= ?))
                 AND (COALESCE(ve.debit, 0) > 0 OR COALESCE(ve.credit, 0) > 0)
             )
             ORDER BY a.code`,
            activeFy.id,
            activeFy.start_date,
            activeFy.end_date
          );
        } else {
          accounts = await db.all(
            `SELECT DISTINCT a.*, ag.name as group_name, ag.type as group_type
             FROM accounts a
             JOIN account_groups ag ON a.group_id = ag.id
             WHERE EXISTS (
               SELECT 1 FROM voucher_entries ve
               JOIN vouchers v ON ve.voucher_id = v.id
               WHERE ve.account_id = a.id
                 AND v.status = 'POSTED'
                 AND (COALESCE(ve.debit, 0) > 0 OR COALESCE(ve.credit, 0) > 0)
             )
             ORDER BY a.code`
          );
        }
        return res.json(accounts);
      }

      const whereClause = activeOnly
        ? `
          WHERE EXISTS (
            SELECT 1 FROM voucher_entries ve
            JOIN vouchers v ON ve.voucher_id = v.id
            WHERE ve.account_id = a.id
              AND v.status = 'POSTED'
              AND (COALESCE(ve.debit, 0) > 0 OR COALESCE(ve.credit, 0) > 0)
          )
        `
        : '';
      const accounts = await db.all(`
        SELECT DISTINCT a.*, ag.name as group_name, ag.type as group_type
        FROM accounts a
        JOIN account_groups ag ON a.group_id = ag.id
        ${whereClause}
        ORDER BY a.code
      `);
      res.json(accounts);
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to load accounts: ' + e.message });
    }
  });
  
  app.get('/api/accounts/cash-bank', async (req, res) => {
    const accounts = await db.all(`
      SELECT a.*,
        (COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_debit, 
        (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_credit,
        ((COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) - 
         (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END)) as current_balance
      FROM accounts a
      LEFT JOIN (
        SELECT ve.account_id, SUM(ve.debit) as total_debit, SUM(ve.credit) as total_credit
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        WHERE v.status = 'POSTED'
        GROUP BY ve.account_id
      ) e ON a.id = e.account_id
      WHERE a.is_cash = 1 OR a.is_bank = 1 
      ORDER BY a.name
    `);
    res.json(accounts);
  });
  
  app.get('/api/accounts/expense-income', async (req, res) => {
    const accounts = await db.all(`
      SELECT a.*, ag.type as group_type 
      FROM accounts a 
      JOIN account_groups ag ON a.group_id = ag.id
      WHERE ag.type IN ('INCOME', 'EXPENSE')
      ORDER BY a.name
    `);
    res.json(accounts);
  });

  // --- School & Admin Profile API ---
  app.get('/api/school', async (req, res) => {
    try {
      const school = await db.get('SELECT * FROM schools ORDER BY id ASC LIMIT 1');
      if (!school) {
        return res.json({
          name: 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL',
          address: '',
          phone: '',
          email: '',
          principal_name: '',
          manager_name: '',
          accountant_name: 'Accountant',
        });
      }
      res.json(school);
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Failed to load school profile' });
    }
  });

  app.put('/api/school', async (req, res) => {
    const {
      name,
      address = '',
      phone = '',
      email = '',
      principal_name = '',
      manager_name = '',
      accountant_name = 'Accountant',
    } = req.body || {};

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'School name is required (स्कूल का नाम आवश्यक है)' });
    }
    const cleanAdminName = String(accountant_name || '').trim() || 'Accountant';

    try {
      const existing = await db.get('SELECT id FROM schools ORDER BY id ASC LIMIT 1');
      if (existing) {
        await db.run(
          `UPDATE schools
           SET name = ?, address = ?, phone = ?, email = ?, principal_name = ?, manager_name = ?, accountant_name = ?
           WHERE id = ?`,
          cleanName,
          String(address || '').trim(),
          String(phone || '').trim(),
          String(email || '').trim(),
          String(principal_name || '').trim(),
          String(manager_name || '').trim(),
          cleanAdminName,
          existing.id
        );
      } else {
        await db.run(
          `INSERT INTO schools (name, address, phone, email, principal_name, manager_name, accountant_name)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          cleanName,
          String(address || '').trim(),
          String(phone || '').trim(),
          String(email || '').trim(),
          String(principal_name || '').trim(),
          String(manager_name || '').trim(),
          cleanAdminName
        );
      }
      const updated = await db.get('SELECT * FROM schools ORDER BY id ASC LIMIT 1');
      await logAudit(db, {
        action: 'SCHOOL_PROFILE_UPDATED',
        entity_type: 'SCHOOL',
        record_id: updated?.id || null,
        summary: `School profile updated: ${cleanName}`,
        new_value: { name: cleanName, accountant_name: cleanAdminName, principal_name, manager_name },
      });
      res.json({ success: true, school: updated });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Failed to update school profile' });
    }
  });

  app.get('/api/account-groups', async (req, res) => {
    const includeAll = req.query.all === '1' || req.query.all === 'true';
    const groups = includeAll
      ? await db.all('SELECT * FROM account_groups ORDER BY type, name')
      : await db.all("SELECT * FROM account_groups WHERE type IN ('INCOME', 'EXPENSE') ORDER BY name");
    res.json(groups);
  });

  app.post('/api/accounts', async (req, res) => {
    const { name, group_id, code } = req.body;
    const cleanName = String(name || '').trim();
    const parsedGroupId = parseInt(String(group_id), 10);
    if (!cleanName || isNaN(parsedGroupId)) {
      return res.status(400).json({ error: 'Account name and valid group are required' });
    }
    try {
      const targetGroup = await db.get('SELECT * FROM account_groups WHERE id = ?', parsedGroupId);
      if (!targetGroup) {
        return res.status(400).json({ error: 'Selected account group not found' });
      }

      const existingRows = await db.all('SELECT code FROM accounts');
      const existingCodes = new Set(
        existingRows.map((r: any) => String(r.code || '').trim().toUpperCase()).filter(Boolean)
      );

      let newCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
      if (newCode) {
        if (existingCodes.has(newCode)) {
          return res.status(400).json({ error: `Account code "${newCode}" already exists. Please use a unique code.` });
        }
      } else {
        const prefixMap: Record<string, string> = {
          INCOME: 'I',
          EXPENSE: 'E',
          LIABILITY: 'L',
          CAPITAL: 'C',
          ASSET: 'A',
        };
        const prefix = prefixMap[String(targetGroup.type || '').toUpperCase()] || 'A';
        let maxNum = 1000;
        for (const c of existingCodes) {
          if (c.startsWith(prefix)) {
            const num = parseInt(c.slice(prefix.length).replace(/[^0-9]/g, ''), 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        }
        let nextNum = maxNum + 1;
        while (existingCodes.has(`${prefix}${nextNum}`)) {
          nextNum++;
        }
        newCode = `${prefix}${nextNum}`;
      }

      const defaultBalType =
        targetGroup.type === 'INCOME' || targetGroup.type === 'LIABILITY' || targetGroup.type === 'CAPITAL'
          ? 'Cr'
          : 'Dr';

      const result = await db.run(
        'INSERT INTO accounts (code, name, group_id, is_cash, is_bank, opening_balance, opening_balance_type, is_active) VALUES (?, ?, ?, 0, 0, 0.0, ?, 1)',
        newCode, cleanName, parsedGroupId, defaultBalType
      );
      await logAudit(db, {
        action: 'ACCOUNT_CREATED',
        entity_type: 'ACCOUNT',
        record_id: result.lastID,
        summary: `Created account ${newCode} - ${cleanName}`,
        new_value: { code: newCode, name: cleanName, group_id: parsedGroupId },
      });
      res.json({ success: true, id: result.lastID, code: newCode });
    } catch (e: any) {
      console.error('Error creating account:', e);
      if (String(e?.message || '').includes('UNIQUE')) {
        return res.status(400).json({ error: 'Account code already exists. Please try again.' });
      }
      res.status(500).json({ error: e?.message ? `Failed to create account: ${e.message}` : 'Failed to create account' });
    }
  });

  app.put('/api/accounts/:id', async (req, res) => {
    const { name, group_id, code } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Account name is required (खाते का नाम आवश्यक है)' });
    }
    try {
      const existing = await db.get('SELECT * FROM accounts WHERE id = ?', req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Account not found' });
      }
      const nextGroupId = group_id !== undefined && group_id !== '' ? parseInt(String(group_id), 10) : existing.group_id;
      if (isNaN(nextGroupId)) {
        return res.status(400).json({ error: 'Invalid account group' });
      }
      const targetGroup = await db.get('SELECT * FROM account_groups WHERE id = ?', nextGroupId);
      if (!targetGroup) {
        return res.status(400).json({ error: 'Selected account group not found' });
      }
      if ((existing.is_cash === 1 || existing.is_bank === 1) && targetGroup.type !== 'ASSET') {
        return res.status(400).json({
          error: 'Cash and Bank accounts must remain under an Asset group. (Cash/Bank खाते केवल Asset ग्रुप में ही रह सकते हैं।)'
        });
      }
      const cleanCode = code !== undefined && String(code).trim() !== '' ? String(code).trim().toUpperCase() : existing.code;
      await db.run(
        'UPDATE accounts SET code = ?, name = ?, group_id = ? WHERE id = ?',
        cleanCode,
        cleanName,
        nextGroupId,
        req.params.id
      );
      await logAudit(db, {
        action: 'ACCOUNT_UPDATED',
        entity_type: 'ACCOUNT',
        record_id: Number(req.params.id),
        summary: `Updated account ${cleanCode} - ${cleanName}`,
        old_value: { code: existing.code, name: existing.name, group_id: existing.group_id },
        new_value: { code: cleanCode, name: cleanName, group_id: nextGroupId },
      });
      res.json({ success: true });
    } catch (e: any) {
      if (String(e?.message || '').includes('UNIQUE')) {
        return res.status(400).json({ error: 'Account code already exists. Please use a unique code.' });
      }
      console.error(e);
      res.status(500).json({ error: 'Failed to update account' });
    }
  });

  app.put('/api/accounts/:id/opening-balance', async (req, res) => {
    const { opening_balance, opening_balance_type } = req.body;
    try {
      const oldAcc = await db.get('SELECT id, code, name, opening_balance, opening_balance_type FROM accounts WHERE id = ?', req.params.id);
      await db.run(
        'UPDATE accounts SET opening_balance = ?, opening_balance_type = ? WHERE id = ?',
        parseFloat(opening_balance) || 0,
        opening_balance_type || 'Dr',
        req.params.id
      );
      await logAudit(db, {
        action: 'OPENING_BALANCE_UPDATED',
        entity_type: 'ACCOUNT',
        record_id: Number(req.params.id),
        summary: `Opening balance updated for ${oldAcc?.name || req.params.id}: ₹${(parseFloat(opening_balance) || 0).toFixed(2)} ${opening_balance_type || 'Dr'}`,
        old_value: oldAcc ? { opening_balance: oldAcc.opening_balance, opening_balance_type: oldAcc.opening_balance_type } : null,
        new_value: { opening_balance: parseFloat(opening_balance) || 0, opening_balance_type: opening_balance_type || 'Dr' },
      });
      res.json({ success: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to update opening balance' });
    }
  });

  app.delete('/api/accounts/:id', async (req, res) => {
    try {
      const entryCount = await db.get('SELECT COUNT(*) as count FROM voucher_entries WHERE account_id = ?', req.params.id);
      if (entryCount.count > 0) {
        return res.status(400).json({ error: 'Cannot delete account with existing transactions' });
      }
      const oldAcc = await db.get('SELECT id, code, name FROM accounts WHERE id = ?', req.params.id);
      await db.run('DELETE FROM accounts WHERE id = ?', req.params.id);
      await logAudit(db, {
        action: 'ACCOUNT_DELETED',
        entity_type: 'ACCOUNT',
        record_id: Number(req.params.id),
        summary: `Deleted account ${oldAcc ? `${oldAcc.code} - ${oldAcc.name}` : req.params.id}`,
        old_value: oldAcc || null,
      });
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to delete account' });
    }
  });

  // --- Financial Years API ---
  app.get('/api/financial-years', async (req, res) => {
    const fy = await db.all('SELECT * FROM financial_years ORDER BY start_date DESC');
    res.json(fy);
  });

  app.post('/api/financial-years', async (req, res) => {
    const { name, startDate, endDate } = req.body;
    try {
      await db.exec('BEGIN TRANSACTION');
      // Set others to inactive
      await db.run('UPDATE financial_years SET is_active = 0');
      
      const result = await db.run(
        'INSERT INTO financial_years (name, start_date, end_date, is_active) VALUES (?, ?, ?, 1)',
        name, startDate, endDate
      );
      await db.exec('COMMIT');
      res.json({ success: true, id: result.lastID });
    } catch (e) {
      await db.exec('ROLLBACK');
      res.status(500).json({ error: 'Failed to create financial year' });
    }
  });

  app.get('/api/financial-years/active', async (req, res) => {
    const fy = await db.get('SELECT * FROM financial_years WHERE is_active = 1');
    res.json(fy);
  });

  // --- Vouchers API ---
  app.get('/api/vouchers', async (req, res) => {
    const vouchers = await db.all('SELECT * FROM vouchers ORDER BY date DESC, id DESC LIMIT 100');
    res.json(vouchers);
  });
  
  app.delete('/api/vouchers/:voucherNo', async (req, res) => {
    const { voucherNo } = req.params;
    try {
      await db.exec('BEGIN TRANSACTION');
      const voucher = await db.get('SELECT id, voucher_no, type, date, particulars FROM vouchers WHERE voucher_no = ?', voucherNo);
      if (!voucher) {
        await db.exec('ROLLBACK');
        return res.status(404).json({ error: 'Voucher not found' });
      }
      const lockCheck = await isDateOrMonthLocked(db, voucher.date);
      if (lockCheck.locked) {
        await db.exec('ROLLBACK');
        return res.status(403).json({
          error: `${lockCheck.reason} Delete करने के लिए Audit Log & Lock पेज पर केवल इसी माह का लॉक हटाएं।`
        });
      }
      const oldEntries = await db.all('SELECT account_id, debit, credit FROM voucher_entries WHERE voucher_id = ?', voucher.id);
      const oldAmt = oldEntries.reduce((s: number, e: any) => s + (e.debit || 0), 0);
      
      await db.run('DELETE FROM voucher_entries WHERE voucher_id = ?', voucher.id);
      await db.run('DELETE FROM vouchers WHERE id = ?', voucher.id);
      
      await db.exec('COMMIT');
      await logAudit(db, {
        action: 'VOUCHER_DELETED',
        entity_type: 'VOUCHER',
        record_id: voucher.id,
        summary: `Deleted ${voucher.type} voucher ${voucher.voucher_no} (${voucher.date}) • ₹${oldAmt.toFixed(2)}`,
        old_value: { ...voucher, amount: oldAmt, entries: oldEntries },
      });
      res.json({ success: true });
    } catch (e) {
      await db.exec('ROLLBACK');
      res.status(500).json({ error: 'Failed to delete voucher' });
    }
  });

  // --- Search API ---
  app.get('/api/vouchers/search', async (req, res) => {
    const { q } = req.query;
    if (!q) {
      return res.json([]);
    }
    const term = `%${q}%`;
    try {
      const vouchers = await db.all(`
        SELECT DISTINCT v.id, v.voucher_no, v.type, v.date, v.particulars, v.narration, v.status, fy.name as fy_name
        FROM vouchers v
        LEFT JOIN financial_years fy ON v.financial_year_id = fy.id
        LEFT JOIN voucher_entries e ON v.id = e.voucher_id
        LEFT JOIN accounts a ON e.account_id = a.id
        WHERE v.voucher_no LIKE ?
           OR v.particulars LIKE ?
           OR v.narration LIKE ?
           OR e.narration LIKE ?
           OR a.name LIKE ?
           OR v.date LIKE ?
           OR e.debit LIKE ?
           OR e.credit LIKE ?
        ORDER BY v.date DESC, v.id DESC
        LIMIT 100
      `, [term, term, term, term, term, term, term, term]);

      const results = [];
      for (const v of vouchers) {
        const entries = await db.all(`
          SELECT ve.id, ve.account_id, ve.debit, ve.credit, ve.narration, a.name as account_name, a.code as account_code
          FROM voucher_entries ve
          JOIN accounts a ON ve.account_id = a.id
          WHERE ve.voucher_id = ?
        `, [v.id]);
        results.push({ ...v, entries });
      }
      res.json(results);
    } catch (err: any) {
      console.error('Search API Error:', err);
      res.status(500).json({ error: 'Search failed: ' + (err.message || String(err)) });
    }
  });

  app.get('/api/vouchers/:voucherNo', async (req, res) => {
    const { voucherNo } = req.params;
    try {
      const voucher = await db.get('SELECT * FROM vouchers WHERE voucher_no = ?', voucherNo);
      if (!voucher) {
        return res.status(404).json({ error: 'Voucher not found' });
      }
      const entries = await db.all('SELECT * FROM voucher_entries WHERE voucher_id = ?', voucher.id);
      res.json({ ...voucher, entries });
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch voucher' });
    }
  });

  app.put('/api/vouchers/:voucherNo', async (req, res) => {
    const { voucherNo } = req.params;
    const { date, particulars, narration, entries } = req.body;
    
    // Validate double entry
    const totalDebit = entries.reduce((sum: number, e: any) => sum + (e.debit || 0), 0);
    const totalCredit = entries.reduce((sum: number, e: any) => sum + (e.credit || 0), 0);
    
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      return res.status(400).json({ error: 'Total Debit must equal Total Credit' });
    }
    
    try {
      await db.exec('BEGIN TRANSACTION');
      
      const voucher = await db.get('SELECT id, type, date, particulars, narration FROM vouchers WHERE voucher_no = ?', voucherNo);
      if (!voucher) {
        await db.exec('ROLLBACK');
        return res.status(404).json({ error: 'Voucher not found' });
      }

      const oldLockCheck = await isDateOrMonthLocked(db, voucher.date);
      if (oldLockCheck.locked) {
        await db.exec('ROLLBACK');
        return res.status(403).json({
          error: `${oldLockCheck.reason} Edit करने के लिए Audit Log & Lock पेज पर केवल इसी माह का लॉक हटाएं।`
        });
      }
      const newLockCheck = await isDateOrMonthLocked(db, date);
      if (newLockCheck.locked) {
        await db.exec('ROLLBACK');
        return res.status(403).json({
          error: `${newLockCheck.reason} इस माह में वाउचर ट्रांसफर/तारीख नहीं बदली जा सकती।`
        });
      }

      if (voucher.type === 'PAYMENT') {
        for (const entry of entries) {
          if ((entry.credit || 0) > 0) {
            const acc = await db.get('SELECT id, name, is_cash, is_bank FROM accounts WHERE id = ?', entry.accountId);
            if (!acc || (!acc.is_cash && !acc.is_bank)) {
              await db.exec('ROLLBACK');
              return res.status(400).json({ error: 'Payment must be made from a Cash or Bank account only (भुगतान केवल नकद या बैंक खाते से ही हो सकता है)' });
            }
          }
        }
      }
      
      // Update voucher header
      await db.run(
        'UPDATE vouchers SET date = ?, particulars = ?, narration = ? WHERE id = ?',
        date, particulars, narration, voucher.id
      );
      
      // Delete old entries
      await db.run('DELETE FROM voucher_entries WHERE voucher_id = ?', voucher.id);
      
      // Insert new entries
      for (const entry of entries) {
        await db.run(
          'INSERT INTO voucher_entries (voucher_id, account_id, debit, credit, narration) VALUES (?, ?, ?, ?, ?)',
          voucher.id, entry.accountId, entry.debit || 0, entry.credit || 0, entry.narration || ''
        );
      }
      
      await db.exec('COMMIT');
      await logAudit(db, {
        action: 'VOUCHER_UPDATED',
        entity_type: 'VOUCHER',
        record_id: voucher.id,
        summary: `Updated ${voucher.type} voucher ${voucherNo} (${date}) • ₹${totalDebit.toFixed(2)}`,
        old_value: { date: voucher.date, particulars: voucher.particulars, narration: voucher.narration },
        new_value: { date, particulars, narration, amount: totalDebit },
      });
      res.json({ success: true, voucherNo });
    } catch (error) {
      await db.exec('ROLLBACK');
      console.error(error);
      res.status(500).json({ error: 'Failed to update voucher' });
    }
  });
  
  app.post('/api/vouchers', async (req, res) => {
    const { type, date, fyId, particulars, narration, entries } = req.body;
    
    // Validate double entry
    const totalDebit = entries.reduce((sum: number, e: any) => sum + (e.debit || 0), 0);
    const totalCredit = entries.reduce((sum: number, e: any) => sum + (e.credit || 0), 0);
    
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      return res.status(400).json({ error: 'Total Debit must equal Total Credit' });
    }
    
    try {
      await db.exec('BEGIN TRANSACTION');

      const lockCheck = await isDateOrMonthLocked(db, date);
      if (lockCheck.locked) {
        await db.exec('ROLLBACK');
        return res.status(403).json({
          error: `${lockCheck.reason} नई एंट्री जोड़ने के लिए Audit Log & Lock पेज पर केवल इसी माह का लॉक हटाएं।`
        });
      }

      if (type === 'PAYMENT') {
        for (const entry of entries) {
          if ((entry.credit || 0) > 0) {
            const acc = await db.get('SELECT id, name, is_cash, is_bank FROM accounts WHERE id = ?', entry.accountId);
            if (!acc || (!acc.is_cash && !acc.is_bank)) {
              await db.exec('ROLLBACK');
              return res.status(400).json({ error: 'Payment must be made from a Cash or Bank account only (भुगतान केवल नकद या बैंक खाते से ही हो सकता है)' });
            }
          }
        }
      }
      
      // Generate Voucher Number
      const lastVoucher = await db.get('SELECT voucher_no FROM vouchers WHERE type = ? AND financial_year_id = ? ORDER BY id DESC LIMIT 1', type, fyId);
      let nextNum = 1;
      if (lastVoucher && lastVoucher.voucher_no) {
        const parts = lastVoucher.voucher_no.split('-');
        const lastNum = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(lastNum)) nextNum = lastNum + 1;
      }
      
      const prefixMap: Record<string, string> = { 'RECEIPT': 'RCT', 'PAYMENT': 'PMT', 'CONTRA': 'CON', 'JOURNAL': 'JRN' };
      const voucherNo = `${prefixMap[type]}-${nextNum.toString().padStart(4, '0')}`;
      
      const result = await db.run(
        'INSERT INTO vouchers (voucher_no, type, date, financial_year_id, particulars, narration, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        voucherNo, type, date, fyId, particulars, narration, 'POSTED'
      );
      
      const voucherId = result.lastID;
      
      for (const entry of entries) {
        await db.run(
          'INSERT INTO voucher_entries (voucher_id, account_id, debit, credit, narration) VALUES (?, ?, ?, ?, ?)',
          voucherId, entry.accountId, entry.debit || 0, entry.credit || 0, entry.narration || ''
        );
      }
      
      await db.exec('COMMIT');
      await logAudit(db, {
        action: 'VOUCHER_CREATED',
        entity_type: 'VOUCHER',
        record_id: voucherId,
        summary: `Created ${type} voucher ${voucherNo} (${date}) • ₹${totalDebit.toFixed(2)}`,
        new_value: { voucherNo, type, date, particulars, narration, amount: totalDebit },
      });
      res.json({ success: true, voucherId, voucherNo });
    } catch (error) {
      await db.exec('ROLLBACK');
      console.error(error);
      res.status(500).json({ error: 'Failed to save voucher' });
    }
  });

  // --- Reports API ---
  app.get('/api/reports/daybook', async (req, res) => {
    const { date, month } = req.query;
    let entries;
    if (month) {
      entries = await db.all(`
        SELECT v.voucher_no, v.date, v.type, v.particulars as v_particulars, 
               e.debit, e.credit,
               COALESCE(NULLIF(TRIM(e.narration), ''), NULLIF(TRIM(v.narration), ''), '') as narration,
               a.name as account_name, a.is_cash, a.is_bank
        FROM vouchers v
        JOIN voucher_entries e ON v.id = e.voucher_id
        JOIN accounts a ON e.account_id = a.id
        WHERE v.date LIKE ? AND v.status = 'POSTED'
        ORDER BY v.date ASC, v.id ASC
      `, `${month}%`);
    } else {
      entries = await db.all(`
        SELECT v.voucher_no, v.date, v.type, v.particulars as v_particulars, 
               e.debit, e.credit,
               COALESCE(NULLIF(TRIM(e.narration), ''), NULLIF(TRIM(v.narration), ''), '') as narration,
               a.name as account_name, a.is_cash, a.is_bank
        FROM vouchers v
        JOIN voucher_entries e ON v.id = e.voucher_id
        JOIN accounts a ON e.account_id = a.id
        WHERE v.date = ? AND v.status = 'POSTED'
        ORDER BY v.id ASC
      `, date || new Date().toISOString().split('T')[0]);
    }
    res.json(entries);
  });

  app.get('/api/reports/ledger/:accountId', async (req, res) => {
    const { accountId } = req.params;
    try {
      // Check if it is a cash account
      const account = await db.get('SELECT is_cash FROM accounts WHERE id = ?', accountId);
      
      const realEntries = await db.all(`
        SELECT 
          v.date, 
          v.voucher_no, 
          v.type, 
          e.debit, 
          e.credit, 
          COALESCE(NULLIF(TRIM(e.narration), ''), NULLIF(TRIM(v.narration), ''), '') as narration,
          v.narration as voucher_narration,
          v.particulars,
          (
            SELECT a2.id 
            FROM voucher_entries e2
            JOIN accounts a2 ON e2.account_id = a2.id
            WHERE e2.voucher_id = v.id AND e2.account_id != e.account_id
            ORDER BY CASE WHEN a2.is_bank = 1 OR a2.is_cash = 1 THEN 0 ELSE 1 END
            LIMIT 1
          ) as opposing_account_id,
          (
            SELECT a2.name 
            FROM voucher_entries e2
            JOIN accounts a2 ON e2.account_id = a2.id
            WHERE e2.voucher_id = v.id AND e2.account_id != e.account_id
            ORDER BY CASE WHEN a2.is_bank = 1 OR a2.is_cash = 1 THEN 0 ELSE 1 END
            LIMIT 1
          ) as opposing_account_name,
          (
            SELECT a2.is_cash 
            FROM voucher_entries e2
            JOIN accounts a2 ON e2.account_id = a2.id
            WHERE e2.voucher_id = v.id AND e2.account_id != e.account_id
            ORDER BY CASE WHEN a2.is_bank = 1 OR a2.is_cash = 1 THEN 0 ELSE 1 END
            LIMIT 1
          ) as opposing_is_cash,
          (
            SELECT a2.is_bank 
            FROM voucher_entries e2
            JOIN accounts a2 ON e2.account_id = a2.id
            WHERE e2.voucher_id = v.id AND e2.account_id != e.account_id
            ORDER BY CASE WHEN a2.is_bank = 1 OR a2.is_cash = 1 THEN 0 ELSE 1 END
            LIMIT 1
          ) as opposing_is_bank
        FROM voucher_entries e
        JOIN vouchers v ON e.voucher_id = v.id
        WHERE e.account_id = ? AND v.status = 'POSTED'
        ORDER BY v.date ASC, v.id ASC
      `, accountId);

      if (account && account.is_cash === 1) {
        // Fetch all bank payments (cheque, bank charges, online, etc.) to insert matching
        // "Paid from Bank" entries automatically on BOTH sides of the Cash Book so Cash balance stays neutral.
        // Exclude vouchers that already contain cash entries to prevent duplication for legacy 4-line vouchers.
        const bankPayments = await db.all(`
          SELECT v.date, v.voucher_no, v.type, v.particulars, v.narration as voucher_narration,
                 ve_exp.debit as amount,
                 a_exp.id as expense_account_id,
                 a_exp.name as expense_account_name,
                 a_bank.id as bank_account_id,
                 a_bank.name as bank_account_name,
                 ve_exp.narration as expense_narration
          FROM vouchers v
          JOIN voucher_entries ve_bank ON v.id = ve_bank.voucher_id
          JOIN accounts a_bank ON ve_bank.account_id = a_bank.id
          JOIN voucher_entries ve_exp ON v.id = ve_exp.voucher_id
          JOIN accounts a_exp ON ve_exp.account_id = a_exp.id
          WHERE v.status = 'POSTED' 
            AND a_bank.is_bank = 1 AND ve_bank.credit > 0
            AND a_exp.is_cash = 0 AND a_exp.is_bank = 0 AND ve_exp.debit > 0
            AND v.id NOT IN (
              SELECT DISTINCT ve_sub.voucher_id 
              FROM voucher_entries ve_sub
              JOIN accounts a_sub ON ve_sub.account_id = a_sub.id
              WHERE a_sub.is_cash = 1
            )
        `);

        const virtualEntries: any[] = [];
        for (const bp of bankPayments) {
          const rawNarr = (bp.expense_narration || bp.voucher_narration || bp.particulars || '').trim();
          const cleanNarr = rawNarr.replace(/^\((.*)\)$/, '$1').trim();

          const receiptBracket = cleanNarr 
            ? `(${bp.expense_account_name} - ${cleanNarr})`
            : `(${bp.expense_account_name})`;

          const paymentBracket = cleanNarr
            ? `(${bp.bank_account_name} - ${cleanNarr})`
            : `(${bp.bank_account_name})`;

          // 1. Receipt side (Debit): Auto opposite-side entry showing Bank Name & "Paid from Bank"
          virtualEntries.push({
            date: bp.date,
            voucher_no: bp.voucher_no,
            type: bp.type,
            debit: bp.amount,
            credit: 0,
            narration: receiptBracket,
            receipt_subtitle: receiptBracket,
            particulars: bp.bank_account_name,
            bank_account_id: bp.bank_account_id,
            bank_account_name: bp.bank_account_name,
            payment_account_id: bp.expense_account_id,
            payment_account_name: bp.expense_account_name,
            payment_mode_label: 'Paid from Bank',
            raw_narration: cleanNarr,
            is_virtual: true,
            is_bank_cheque: true
          });
          // 2. Payment side (Credit): Expense / Payment Head with "Paid from Bank"
          virtualEntries.push({
            date: bp.date,
            voucher_no: bp.voucher_no,
            type: bp.type,
            debit: 0,
            credit: bp.amount,
            narration: paymentBracket,
            particulars: bp.expense_account_name,
            bank_account_id: bp.bank_account_id,
            bank_account_name: bp.bank_account_name,
            payment_account_id: bp.expense_account_id,
            payment_account_name: bp.expense_account_name,
            payment_mode_label: 'Paid from Bank',
            raw_narration: cleanNarr,
            is_virtual: true,
            is_bank_cheque: true
          });
        }

        const combinedEntries = [...realEntries, ...virtualEntries];
        combinedEntries.sort((a, b) => {
          const dateCompare = a.date.localeCompare(b.date);
          if (dateCompare !== 0) return dateCompare;
          // Sort real/virtual so Receipts come before Payments if same voucher/date
          if (a.voucher_no === b.voucher_no) {
            return b.debit - a.debit; // debit (receipt) first
          }
          return a.voucher_no.localeCompare(b.voucher_no);
        });

        return res.json(combinedEntries);
      }

      res.json(realEntries);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to fetch ledger' });
    }
  });
  
  app.get('/api/reports/trial-balance', async (req, res) => {
    const balances = await db.all(`
      SELECT a.id, a.code, a.name, ag.name as group_name,
        (COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_debit, 
        (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_credit,
        ((COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) - 
         (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END)) as net_balance
      FROM accounts a
      JOIN account_groups ag ON a.group_id = ag.id
      LEFT JOIN (
        SELECT ve.account_id, SUM(ve.debit) as total_debit, SUM(ve.credit) as total_credit
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        WHERE v.status = 'POSTED'
        GROUP BY ve.account_id
      ) e ON a.id = e.account_id
      GROUP BY a.id, a.code, a.name, ag.name, a.opening_balance, a.opening_balance_type
      HAVING net_balance != 0 OR COALESCE(a.opening_balance, 0) != 0
      ORDER BY a.code
    `);
    res.json(balances);
  });

  // --- Receipts & Payments Account API (Annual / Quarterly / Custom Range) ---
  app.get('/api/reports/receipts-payments', async (req, res) => {
    try {
      const activeFy = await db.get('SELECT * FROM financial_years WHERE is_active = 1');
      const todayStr = new Date().toISOString().split('T')[0];
      const fromDate = String(req.query.from || activeFy?.start_date || `${todayStr.slice(0, 4)}-04-01`);
      const toDate = String(req.query.to || activeFy?.end_date || todayStr);

      // Opening Cash & Bank strictly before fromDate
      const cbAccounts = await db.all(`
        SELECT a.id, a.code, a.name, a.is_cash, a.is_bank,
               COALESCE(a.opening_balance, 0) as opening_balance,
               COALESCE(a.opening_balance_type, 'Dr') as opening_balance_type,
               COALESCE(p.prior_dr, 0) as prior_dr,
               COALESCE(p.prior_cr, 0) as prior_cr,
               COALESCE(t.period_dr, 0) as period_dr,
               COALESCE(t.period_cr, 0) as period_cr
        FROM accounts a
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as prior_dr, SUM(ve.credit) as prior_cr
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date < ?
          GROUP BY ve.account_id
        ) p ON a.id = p.account_id
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as period_dr, SUM(ve.credit) as period_cr
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date >= ? AND v.date <= ?
          GROUP BY ve.account_id
        ) t ON a.id = t.account_id
        WHERE a.is_cash = 1 OR a.is_bank = 1
        ORDER BY a.is_cash DESC, a.code ASC
      `, fromDate, fromDate, toDate);

      let openingCash = 0;
      let openingBank = 0;
      let closingCash = 0;
      let closingBank = 0;
      const bankOpeningDetails: any[] = [];
      const bankClosingDetails: any[] = [];

      for (const acc of cbAccounts) {
        const baseOp = acc.opening_balance_type === 'Cr' ? -acc.opening_balance : acc.opening_balance;
        const opBal = baseOp + acc.prior_dr - acc.prior_cr;
        const clBal = opBal + acc.period_dr - acc.period_cr;
        if (acc.is_cash === 1) {
          openingCash += opBal;
          closingCash += clBal;
        } else if (acc.is_bank === 1) {
          openingBank += opBal;
          closingBank += clBal;
          bankOpeningDetails.push({ id: acc.id, code: acc.code, name: acc.name, amount: opBal });
          bankClosingDetails.push({ id: acc.id, code: acc.code, name: acc.name, amount: clBal });
        }
      }

      // Period Receipts grouped by account head
      const receiptHeads = await db.all(`
        SELECT a.id, a.code, a.name, ag.name as group_name,
               SUM(ve.credit) as amount
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        JOIN accounts a ON ve.account_id = a.id
        JOIN account_groups ag ON a.group_id = ag.id
        WHERE v.status = 'POSTED'
          AND v.type = 'RECEIPT'
          AND v.date >= ? AND v.date <= ?
          AND a.is_cash = 0 AND a.is_bank = 0
          AND ve.credit > 0
        GROUP BY a.id, a.code, a.name, ag.name
        HAVING amount > 0
        ORDER BY ag.name, a.code
      `, fromDate, toDate);

      // Period Payments grouped by account head
      const paymentHeads = await db.all(`
        SELECT a.id, a.code, a.name, ag.name as group_name,
               SUM(ve.debit) as amount
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        JOIN accounts a ON ve.account_id = a.id
        JOIN account_groups ag ON a.group_id = ag.id
        WHERE v.status = 'POSTED'
          AND v.type = 'PAYMENT'
          AND v.date >= ? AND v.date <= ?
          AND a.is_cash = 0 AND a.is_bank = 0
          AND ve.debit > 0
        GROUP BY a.id, a.code, a.name, ag.name
        HAVING amount > 0
        ORDER BY ag.name, a.code
      `, fromDate, toDate);

      // Also include any direct Journal cash/bank adjustments so totals always reconcile
      const journalCashAdj = await db.get(`
        SELECT COALESCE(SUM(ve.debit - ve.credit), 0) as net_adj
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        JOIN accounts a ON ve.account_id = a.id
        WHERE v.status = 'POSTED'
          AND v.type = 'JOURNAL'
          AND v.date >= ? AND v.date <= ?
          AND (a.is_cash = 1 OR a.is_bank = 1)
      `, fromDate, toDate);

      const adj = journalCashAdj?.net_adj || 0;
      const totalReceiptHeads = receiptHeads.reduce((s: number, r: any) => s + r.amount, 0) + (adj > 0 ? adj : 0);
      const totalPaymentHeads = paymentHeads.reduce((s: number, p: any) => s + p.amount, 0) + (adj < 0 ? Math.abs(adj) : 0);

      if (adj > 0.005) {
        receiptHeads.push({ id: -1, code: 'JRN', name: 'Other Journal Receipts (Cash/Bank Adj.)', group_name: 'Adjustments', amount: adj });
      } else if (adj < -0.005) {
        paymentHeads.push({ id: -2, code: 'JRN', name: 'Other Journal Payments (Cash/Bank Adj.)', group_name: 'Adjustments', amount: Math.abs(adj) });
      }

      const grandTotalReceipts = openingCash + openingBank + totalReceiptHeads;
      const grandTotalPayments = totalPaymentHeads + closingCash + closingBank;

      res.json({
        fromDate,
        toDate,
        openingCash,
        openingBank,
        bankOpeningDetails,
        receipts: receiptHeads,
        payments: paymentHeads,
        closingCash,
        closingBank,
        bankClosingDetails,
        totalReceiptHeads,
        totalPaymentHeads,
        grandTotalReceipts,
        grandTotalPayments,
        isBalanced: Math.abs(grandTotalReceipts - grandTotalPayments) < 0.05,
        difference: grandTotalReceipts - grandTotalPayments,
      });
    } catch (e: any) {
      console.error('Receipts & Payments API error:', e);
      res.status(500).json({ error: 'Failed to generate Receipts & Payments report: ' + e.message });
    }
  });

  // --- Final Accounts API: Income & Expenditure + Balance Sheet ---
  app.get('/api/reports/final-accounts', async (req, res) => {
    try {
      const activeFy = await db.get('SELECT * FROM financial_years WHERE is_active = 1');
      const todayStr = new Date().toISOString().split('T')[0];
      const fromDate = String(req.query.from || activeFy?.start_date || `${todayStr.slice(0, 4)}-04-01`);
      const toDate = String(req.query.to || activeFy?.end_date || todayStr);

      // 1. Income & Expenditure for [fromDate, toDate]
      const ieRows = await db.all(`
        SELECT a.id, a.code, a.name, ag.name as group_name, ag.type as group_type,
               COALESCE(SUM(ve.debit), 0) as total_debit,
               COALESCE(SUM(ve.credit), 0) as total_credit
        FROM accounts a
        JOIN account_groups ag ON a.group_id = ag.id
        LEFT JOIN (
          SELECT ve2.account_id, ve2.debit, ve2.credit
          FROM voucher_entries ve2
          JOIN vouchers v ON ve2.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date >= ? AND v.date <= ?
        ) ve ON a.id = ve.account_id
        WHERE ag.type IN ('INCOME', 'EXPENSE')
        GROUP BY a.id, a.code, a.name, ag.name, ag.type
        ORDER BY ag.type, ag.name, a.code
      `, fromDate, toDate);

      const expenses: any[] = [];
      const incomes: any[] = [];
      for (const r of ieRows) {
        if (r.group_type === 'EXPENSE') {
          const amt = r.total_debit - r.total_credit;
          if (Math.abs(amt) > 0.005) {
            expenses.push({ id: r.id, code: r.code, name: r.name, group_name: r.group_name, amount: amt });
          }
        } else {
          const amt = r.total_credit - r.total_debit;
          if (Math.abs(amt) > 0.005) {
            incomes.push({ id: r.id, code: r.code, name: r.name, group_name: r.group_name, amount: amt });
          }
        }
      }

      const totalExpenses = expenses.reduce((s, x) => s + x.amount, 0);
      const totalIncomes = incomes.reduce((s, x) => s + x.amount, 0);
      const surplus = totalIncomes - totalExpenses; // > 0 surplus, < 0 deficit

      // 2. Balance Sheet As on toDate (cumulative up to toDate)
      const bsRows = await db.all(`
        SELECT a.id, a.code, a.name, a.is_cash, a.is_bank,
               ag.name as group_name, ag.type as group_type,
               COALESCE(a.opening_balance, 0) as opening_balance,
               COALESCE(a.opening_balance_type, 'Dr') as opening_balance_type,
               COALESCE(e.total_debit, 0) as total_debit,
               COALESCE(e.total_credit, 0) as total_credit
        FROM accounts a
        JOIN account_groups ag ON a.group_id = ag.id
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as total_debit, SUM(ve.credit) as total_credit
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date <= ?
          GROUP BY ve.account_id
        ) e ON a.id = e.account_id
        WHERE ag.type IN ('ASSET', 'LIABILITY', 'CAPITAL')
        ORDER BY ag.type, ag.name, a.code
      `, toDate);

      // Cumulative I&E surplus/deficit up to toDate so Balance Sheet balances cleanly across periods
      const cumIE = await db.get(`
        SELECT
          COALESCE(SUM(CASE WHEN ag.type = 'INCOME' THEN (ve.credit - ve.debit) ELSE 0 END), 0) as cum_income,
          COALESCE(SUM(CASE WHEN ag.type = 'EXPENSE' THEN (ve.debit - ve.credit) ELSE 0 END), 0) as cum_expense
        FROM voucher_entries ve
        JOIN vouchers v ON ve.voucher_id = v.id
        JOIN accounts a ON ve.account_id = a.id
        JOIN account_groups ag ON a.group_id = ag.id
        WHERE v.status = 'POSTED' AND v.date <= ? AND ag.type IN ('INCOME', 'EXPENSE')
      `, toDate);
      const cumulativeSurplus = (cumIE?.cum_income || 0) - (cumIE?.cum_expense || 0);

      // Check Opening Balance Difference across ALL accounts
      const opDiffRow = await db.get(`
        SELECT
          COALESCE(SUM(CASE WHEN opening_balance_type = 'Dr' THEN opening_balance ELSE -opening_balance END), 0) as op_diff
        FROM accounts
      `);
      const openingBalanceDiff = opDiffRow?.op_diff || 0; // > 0 means excess Dr (needs Cr side entry to balance)

      const assets: any[] = [];
      const liabilities: any[] = [];

      for (const r of bsRows) {
        const opSigned = r.opening_balance_type === 'Cr' ? -r.opening_balance : r.opening_balance;
        const net = opSigned + r.total_debit - r.total_credit; // +ve = Dr, -ve = Cr
        if (Math.abs(net) < 0.005) continue;

        if (r.group_type === 'ASSET') {
          if (net >= 0) {
            assets.push({ id: r.id, code: r.code, name: r.name, group_name: r.group_name, amount: net });
          } else {
            liabilities.push({ id: r.id, code: r.code, name: `${r.name} (Overdraft/Cr)`, group_name: r.group_name, amount: Math.abs(net) });
          }
        } else {
          if (net <= 0) {
            liabilities.push({ id: r.id, code: r.code, name: r.name, group_name: r.group_name, amount: Math.abs(net) });
          } else {
            assets.push({ id: r.id, code: r.code, name: `${r.name} (Dr Balance)`, group_name: r.group_name, amount: net });
          }
        }
      }

      if (Math.abs(cumulativeSurplus) > 0.005) {
        if (cumulativeSurplus > 0) {
          liabilities.push({
            id: -101,
            code: 'SURP',
            name: 'Excess of Income over Expenditure (Surplus)',
            group_name: 'Capital Account / General Fund',
            amount: cumulativeSurplus,
          });
        } else {
          assets.push({
            id: -102,
            code: 'DEF',
            name: 'Excess of Expenditure over Income (Deficit)',
            group_name: 'Accumulated Deficit',
            amount: Math.abs(cumulativeSurplus),
          });
        }
      }

      if (Math.abs(openingBalanceDiff) > 0.01) {
        if (openingBalanceDiff > 0) {
          liabilities.push({
            id: -201,
            code: 'OPDF',
            name: 'Difference in Opening Balances',
            group_name: 'Opening Adjustment',
            amount: openingBalanceDiff,
          });
        } else {
          assets.push({
            id: -202,
            code: 'OPDF',
            name: 'Difference in Opening Balances',
            group_name: 'Opening Adjustment',
            amount: Math.abs(openingBalanceDiff),
          });
        }
      }

      const totalAssets = assets.reduce((s, a) => s + a.amount, 0);
      const totalLiabilities = liabilities.reduce((s, l) => s + l.amount, 0);

      res.json({
        fromDate,
        toDate,
        incomeExpenditure: {
          expenses,
          incomes,
          totalExpenses,
          totalIncomes,
          surplus,
          grandTotal: Math.max(totalExpenses, totalIncomes),
        },
        balanceSheet: {
          liabilities,
          assets,
          totalLiabilities,
          totalAssets,
          cumulativeSurplus,
          openingBalanceDiff,
          isBalanced: Math.abs(totalAssets - totalLiabilities) < 0.05,
        },
      });
    } catch (e: any) {
      console.error('Final Accounts API error:', e);
      res.status(500).json({ error: 'Failed to generate Final Accounts: ' + e.message });
    }
  });

  // --- Daily Income & Expenses Register API ---
  app.get('/api/reports/daily-income-expenses', async (req, res) => {
    try {
      const latestRow = await db.get(
        `SELECT MAX(date) as latest_date FROM vouchers WHERE status = 'POSTED'`
      );
      const todayStr = new Date().toISOString().split('T')[0];
      const requestedDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      const targetDate = requestedDate || latestRow?.latest_date || todayStr;

      const cbAccounts = await db.all(
        `
        SELECT a.id, a.code, a.name, a.is_cash, a.is_bank,
               COALESCE(a.opening_balance, 0) as opening_balance,
               COALESCE(a.opening_balance_type, 'Dr') as opening_balance_type,
               COALESCE(p.prior_dr, 0) as prior_dr,
               COALESCE(p.prior_cr, 0) as prior_cr,
               COALESCE(t.day_dr, 0) as day_dr,
               COALESCE(t.day_cr, 0) as day_cr
        FROM accounts a
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as prior_dr, SUM(ve.credit) as prior_cr
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date < ?
          GROUP BY ve.account_id
        ) p ON a.id = p.account_id
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as day_dr, SUM(ve.credit) as day_cr
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date = ?
          GROUP BY ve.account_id
        ) t ON a.id = t.account_id
        WHERE a.is_active = 1 AND (a.is_cash = 1 OR a.is_bank = 1)
        ORDER BY a.is_cash DESC, a.code ASC
      `,
        targetDate,
        targetDate
      );

      let openingCashBalance = 0;
      let closingCashInHand = 0;
      let openingBankBalance = 0;
      let closingBankBalance = 0;

      for (const acc of cbAccounts) {
        const baseOp =
          acc.opening_balance_type === 'Cr' ? -acc.opening_balance : acc.opening_balance;
        const opBal = baseOp + acc.prior_dr - acc.prior_cr;
        const clBal = opBal + acc.day_dr - acc.day_cr;
        if (acc.is_cash === 1) {
          openingCashBalance += opBal;
          closingCashInHand += clBal;
        } else if (acc.is_bank === 1) {
          openingBankBalance += opBal;
          closingBankBalance += clBal;
        }
      }

      const lastActivityRow = await db.get(
        `SELECT MAX(date) as last_date FROM vouchers WHERE status = 'POSTED' AND date < ?`,
        targetDate
      );

      const dayVouchers = await db.all(
        `
        SELECT v.id, v.voucher_no, v.type, v.date, v.particulars, v.narration
        FROM vouchers v
        WHERE v.status = 'POSTED' AND v.date = ?
        ORDER BY v.id ASC
      `,
        targetDate
      );

      const incomeItems: any[] = [];
      const expenseItems: any[] = [];
      const bankIncomeItems: any[] = [];
      const bankExpenseItems: any[] = [];

      for (const v of dayVouchers) {
        const lines = await db.all(
          `
          SELECT ve.id, ve.account_id, ve.debit, ve.credit, ve.narration,
                 a.name as account_name, a.code as account_code, a.is_cash, a.is_bank,
                 ag.name as group_name, ag.type as group_type
          FROM voucher_entries ve
          JOIN accounts a ON ve.account_id = a.id
          JOIN account_groups ag ON a.group_id = ag.id
          WHERE ve.voucher_id = ?
          ORDER BY ve.id ASC
        `,
          v.id
        );

        const cashDr = lines.filter(l => l.is_cash === 1).reduce((s, l) => s + (l.debit || 0), 0);
        const cashCr = lines.filter(l => l.is_cash === 1).reduce((s, l) => s + (l.credit || 0), 0);
        const bankDr = lines.filter(l => l.is_bank === 1).reduce((s, l) => s + (l.debit || 0), 0);
        const bankCr = lines.filter(l => l.is_bank === 1).reduce((s, l) => s + (l.credit || 0), 0);

        const cleanVchNarr = (v.narration || '').trim();

        if (cashDr > 0.001) {
          const oppCredits = lines.filter(l => l.is_cash !== 1 && (l.credit || 0) > 0.001);
          const oppSum = oppCredits.reduce((s, l) => s + l.credit, 0);
          if (oppCredits.length > 0 && Math.abs(oppSum - cashDr) < 0.02) {
            for (const opp of oppCredits) {
              incomeItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: (opp.narration || cleanVchNarr || v.particulars || '').trim(),
                amount: opp.credit,
                mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH',
              });
            }
          } else {
            const firstOpp = oppCredits[0] || lines.find(l => l.is_cash !== 1);
            incomeItems.push({
              voucher_no: v.voucher_no,
              type: v.type,
              account_id: firstOpp?.account_id || null,
              account_code: firstOpp?.account_code || '',
              head_name: firstOpp?.account_name || v.particulars || 'Cash Receipt',
              group_name: firstOpp?.group_name || '',
              narration: (cleanVchNarr || v.particulars || '').trim(),
              amount: cashDr,
              mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH',
            });
          }
        }

        if (cashCr > 0.001) {
          const oppDebits = lines.filter(l => l.is_cash !== 1 && (l.debit || 0) > 0.001);
          const oppSum = oppDebits.reduce((s, l) => s + l.debit, 0);
          if (oppDebits.length > 0 && Math.abs(oppSum - cashCr) < 0.02) {
            for (const opp of oppDebits) {
              expenseItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: (opp.narration || cleanVchNarr || v.particulars || '').trim(),
                amount: opp.debit,
                mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH',
              });
            }
          } else {
            const firstOpp = oppDebits[0] || lines.find(l => l.is_cash !== 1);
            expenseItems.push({
              voucher_no: v.voucher_no,
              type: v.type,
              account_id: firstOpp?.account_id || null,
              account_code: firstOpp?.account_code || '',
              head_name: firstOpp?.account_name || v.particulars || 'Cash Payment',
              group_name: firstOpp?.group_name || '',
              narration: (cleanVchNarr || v.particulars || '').trim(),
              amount: cashCr,
              mode: v.type === 'CONTRA' ? 'CONTRA' : 'CASH',
            });
          }
        }

        // Track pure bank receipts/expenses on the same date (without touching Cash-in-Hand)
        if (cashDr <= 0.001 && cashCr <= 0.001) {
          if (bankDr > 0.001 && v.type !== 'CONTRA') {
            const oppCredits = lines.filter(l => l.is_bank !== 1 && (l.credit || 0) > 0.001);
            for (const opp of oppCredits) {
              bankIncomeItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: (opp.narration || cleanVchNarr || '').trim(),
                amount: opp.credit,
                mode: 'BANK',
              });
            }
          }
          if (bankCr > 0.001 && v.type !== 'CONTRA') {
            const oppDebits = lines.filter(l => l.is_bank !== 1 && (l.debit || 0) > 0.001);
            for (const opp of oppDebits) {
              bankExpenseItems.push({
                voucher_no: v.voucher_no,
                type: v.type,
                account_id: opp.account_id,
                account_code: opp.account_code,
                head_name: opp.account_name,
                group_name: opp.group_name,
                narration: (opp.narration || cleanVchNarr || '').trim(),
                amount: opp.debit,
                mode: 'BANK',
              });
            }
          }
        }
      }

      const totalCashIncome = incomeItems.reduce((s, item) => s + item.amount, 0);
      const totalCashExpense = expenseItems.reduce((s, item) => s + item.amount, 0);
      const totalBankIncome = bankIncomeItems.reduce((s, item) => s + item.amount, 0);
      const totalBankExpense = bankExpenseItems.reduce((s, item) => s + item.amount, 0);

      res.json({
        date: targetDate,
        latestVoucherDate: latestRow?.latest_date || todayStr,
        lastActivityDate: lastActivityRow?.last_date || null,
        openingCashBalance,
        totalCashIncome,
        totalCashExpense,
        closingCashInHand,
        openingBankBalance,
        closingBankBalance,
        totalBankIncome,
        totalBankExpense,
        incomeItems,
        expenseItems,
        bankIncomeItems,
        bankExpenseItems,
      });
    } catch (e: any) {
      console.error('Daily Income & Expenses API error:', e);
      res.status(500).json({ error: 'Failed to load Daily Income & Expenses: ' + e.message });
    }
  });

  app.get('/api/reports/daily-income-expenses/monthly', async (req, res) => {
    try {
      const month = String(req.query.month || new Date().toISOString().slice(0, 7)).trim();
      const monthStart = `${month}-01`;

      const cashAccs = await db.all(
        `
        SELECT a.id,
               COALESCE(a.opening_balance, 0) as opening_balance,
               COALESCE(a.opening_balance_type, 'Dr') as opening_balance_type,
               COALESCE(p.prior_dr, 0) as prior_dr,
               COALESCE(p.prior_cr, 0) as prior_cr
        FROM accounts a
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as prior_dr, SUM(ve.credit) as prior_cr
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED' AND v.date < ?
          GROUP BY ve.account_id
        ) p ON a.id = p.account_id
        WHERE a.is_active = 1 AND a.is_cash = 1
      `,
        monthStart
      );

      let runningBalance = 0;
      for (const acc of cashAccs) {
        const base =
          acc.opening_balance_type === 'Cr' ? -acc.opening_balance : acc.opening_balance;
        runningBalance += base + acc.prior_dr - acc.prior_cr;
      }

      const dayRows = await db.all(
        `
        SELECT v.date,
               COALESCE(SUM(CASE WHEN a.is_cash = 1 THEN ve.debit ELSE 0 END), 0) as cash_income,
               COALESCE(SUM(CASE WHEN a.is_cash = 1 THEN ve.credit ELSE 0 END), 0) as cash_expense,
               COUNT(DISTINCT v.id) as voucher_count
        FROM vouchers v
        JOIN voucher_entries ve ON v.id = ve.voucher_id
        JOIN accounts a ON ve.account_id = a.id
        WHERE v.status = 'POSTED' AND v.date LIKE ?
        GROUP BY v.date
        ORDER BY v.date ASC
      `,
        `${month}%`
      );

      const days = dayRows.map(r => {
        const openingBalance = runningBalance;
        const cashIncome = r.cash_income || 0;
        const cashExpense = r.cash_expense || 0;
        const closingCashInHand = openingBalance + cashIncome - cashExpense;
        runningBalance = closingCashInHand;
        return {
          date: r.date,
          openingBalance,
          cashIncome,
          cashExpense,
          closingCashInHand,
          voucherCount: r.voucher_count || 0,
        };
      });

      res.json({
        month,
        monthOpeningBalance: days.length > 0 ? days[0].openingBalance : runningBalance,
        monthClosingBalance: runningBalance,
        days,
      });
    } catch (e: any) {
      console.error('Monthly Daily Income & Expenses API error:', e);
      res.status(500).json({ error: 'Failed to load monthly daily summary: ' + e.message });
    }
  });

  // --- Audit Log & Month-Wise / Date-Lock Security API ---
  app.get('/api/security/locks', async (req, res) => {
    try {
      const locked_months = await getLockedMonths(db);
      const locked_before_date = await getLockDate(db);
      res.json({ locked_months, locked_before_date });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to read security locks: ' + e.message });
    }
  });

  app.post('/api/security/lock-month', async (req, res) => {
    try {
      const month = String(req.body?.month || '').trim();
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
      }
      const updated = await lockMonth(db, month);
      await logAudit(db, {
        action: 'MONTH_LOCKED',
        entity_type: 'SECURITY',
        summary: `Month ${month} locked (is month ki entries/edits band ki gayi hain)`,
        old_value: null,
        new_value: { locked_month: month, locked_months: updated },
      });
      res.json({ success: true, month, locked_months: updated });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to lock month: ' + e.message });
    }
  });

  app.post('/api/security/unlock-month', async (req, res) => {
    try {
      const month = String(req.body?.month || '').trim();
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
      }
      const updated = await unlockMonth(db, month);
      const locked_before_date = await getLockDate(db);
      const covered_by_cutoff = Boolean(locked_before_date && `${month}-01` <= locked_before_date);
      await logAudit(db, {
        action: 'MONTH_UNLOCKED',
        entity_type: 'SECURITY',
        summary: `Month ${month} unlocked (keval yahi month khola gaya hai, baki locked months surakshit hain)`,
        old_value: null,
        new_value: { unlocked_month: month, remaining_locked_months: updated, locked_before_date, covered_by_cutoff },
      });
      res.json({ success: true, month, locked_months: updated, locked_before_date, covered_by_cutoff });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to unlock month: ' + e.message });
    }
  });

  app.post('/api/security/set-locked-months', async (req, res) => {
    try {
      const months = Array.isArray(req.body?.months) ? req.body.months : [];
      const prev = await getLockedMonths(db);
      const updated = await setLockedMonths(db, months);
      await logAudit(db, {
        action: 'LOCKED_MONTHS_UPDATED',
        entity_type: 'SECURITY',
        summary: `Locked months list updated: ${updated.join(', ') || 'None'}`,
        old_value: { locked_months: prev },
        new_value: { locked_months: updated },
      });
      res.json({ success: true, locked_months: updated });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to set locked months: ' + e.message });
    }
  });

  app.get('/api/security/lock-date', async (req, res) => {
    try {
      const lockDate = await getLockDate(db);
      res.json({ locked_before_date: lockDate });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to read lock date: ' + e.message });
    }
  });

  app.put('/api/security/lock-date', async (req, res) => {
    try {
      const raw = String(req.body?.locked_before_date || '').trim();
      if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
      }
      const prev = await getLockDate(db);
      await setLockDate(db, raw);
      const dmyRaw = raw ? raw.split('-').reverse().join('/') : '';
      await logAudit(db, {
        action: 'LOCK_DATE_UPDATED',
        entity_type: 'SECURITY',
        summary: raw
          ? `Date-Lock enabled up to ${dmyRaw} (entries on/before ${dmyRaw} are protected)`
          : 'Date-Lock cleared (all dates unlocked for editing)',
        old_value: { locked_before_date: prev },
        new_value: { locked_before_date: raw },
      });
      res.json({ success: true, locked_before_date: raw });
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to update lock date: ' + e.message });
    }
  });

  app.get('/api/audit-logs', async (req, res) => {
    try {
      const actionFilter = String(req.query.action || '').trim();
      const search = String(req.query.search || '').trim();
      const limit = Math.min(Math.max(parseInt(String(req.query.limit || '200'), 10) || 200, 1), 1000);

      const where: string[] = [];
      const params: any[] = [];
      if (actionFilter) {
        where.push('action = ?');
        params.push(actionFilter);
      }
      if (search) {
        where.push('(summary LIKE ? OR action LIKE ? OR old_value LIKE ? OR new_value LIKE ?)');
        const t = `%${search}%`;
        params.push(t, t, t, t);
      }
      const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
      const logs = await db.all(
        `SELECT id, action, entity_type, record_id, summary, old_value, new_value, timestamp
         FROM audit_logs ${whereSql}
         ORDER BY id DESC LIMIT ?`,
        ...params,
        limit
      );
      res.json(logs);
    } catch (e: any) {
      res.status(500).json({ error: 'Failed to fetch audit logs: ' + e.message });
    }
  });

  app.get('/api/dashboard', async (req, res) => {
    // Get cash balance
    const cashAccounts = await db.all('SELECT id FROM accounts WHERE is_cash = 1');
    const cashIds = cashAccounts.map(a => a.id).join(',');
    
    let cashBalance = 0;
    if (cashIds) {
      const opRes = await db.get(`
        SELECT SUM(CASE WHEN opening_balance_type = 'Dr' THEN opening_balance ELSE -opening_balance END) as op_bal
        FROM accounts WHERE id IN (${cashIds})
      `);
      const cashRes = await db.get(`
        SELECT (SUM(debit) - SUM(credit)) as bal 
        FROM voucher_entries e JOIN vouchers v ON e.voucher_id = v.id 
        WHERE e.account_id IN (${cashIds}) AND v.status = 'POSTED'
      `);
      cashBalance = (opRes?.op_bal || 0) + (cashRes?.bal || 0);
    }
    
    // Get bank balance
    const bankAccounts = await db.all('SELECT id FROM accounts WHERE is_bank = 1');
    const bankIds = bankAccounts.map(a => a.id).join(',');
    
    let bankBalance = 0;
    if (bankIds) {
      const opRes = await db.get(`
        SELECT SUM(CASE WHEN opening_balance_type = 'Dr' THEN opening_balance ELSE -opening_balance END) as op_bal
        FROM accounts WHERE id IN (${bankIds})
      `);
      const bankRes = await db.get(`
        SELECT (SUM(debit) - SUM(credit)) as bal 
        FROM voucher_entries e JOIN vouchers v ON e.voucher_id = v.id 
        WHERE e.account_id IN (${bankIds}) AND v.status = 'POSTED'
      `);
      bankBalance = (opRes?.op_bal || 0) + (bankRes?.bal || 0);
    }
    
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.slice(0, 7);
    
    // Today's receipts (assuming type='RECEIPT')
    const receiptRes = await db.get(`
      SELECT SUM(e.credit) as amount
      FROM vouchers v JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.type = 'RECEIPT' AND v.date = ? AND v.status = 'POSTED' AND a.is_cash = 0 AND a.is_bank = 0
    `, today);
    
    // Today's payments (assuming type='PAYMENT')
    const paymentRes = await db.get(`
      SELECT SUM(e.debit) as amount
      FROM vouchers v JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.type = 'PAYMENT' AND v.date = ? AND v.status = 'POSTED' AND a.is_cash = 0 AND a.is_bank = 0
    `, today);

    // Current month receipts & payments
    const monthTotals = await db.get(`
      SELECT
        SUM(CASE WHEN v.type = 'RECEIPT' THEN e.credit ELSE 0 END) as month_receipts,
        SUM(CASE WHEN v.type = 'PAYMENT' THEN e.debit ELSE 0 END) as month_payments
      FROM vouchers v JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.status = 'POSTED' AND strftime('%Y-%m', v.date) = ? AND a.is_cash = 0 AND a.is_bank = 0
    `, currentMonth);

    // Voucher & account counts
    const countsRow = await db.get(`
      SELECT
        COUNT(*) as total_vouchers,
        SUM(CASE WHEN strftime('%Y-%m', date) = ? THEN 1 ELSE 0 END) as month_vouchers
      FROM vouchers
      WHERE status = 'POSTED'
    `, currentMonth);
    const accCountRow = await db.get(`SELECT COUNT(*) as total_accounts FROM accounts WHERE is_active = 1`);

    // Recent posted vouchers (last 12)
    const recentVouchers = await db.all(`
      SELECT
        v.voucher_no,
        v.date,
        v.type,
        v.particulars,
        v.narration,
        COALESCE((SELECT MAX(val) FROM (
          SELECT SUM(debit) as val FROM voucher_entries WHERE voucher_id = v.id
          UNION ALL
          SELECT SUM(credit) as val FROM voucher_entries WHERE voucher_id = v.id
        )), 0) as amount,
        (SELECT a.name FROM voucher_entries ve JOIN accounts a ON ve.account_id = a.id
         WHERE ve.voucher_id = v.id AND a.is_cash = 0 AND a.is_bank = 0 LIMIT 1) as primary_account
      FROM vouchers v
      WHERE v.status = 'POSTED'
      ORDER BY v.date DESC, v.id DESC
      LIMIT 12
    `);

    // Monthly receipts & payments trend for charts (up to 12 active months)
    const monthlyRaw = await db.all(`
      SELECT 
        strftime('%Y-%m', v.date) as month_val,
        SUM(CASE WHEN v.type = 'RECEIPT' THEN e.credit ELSE 0 END) as receipts_val,
        SUM(CASE WHEN v.type = 'PAYMENT' THEN e.debit ELSE 0 END) as payments_val
      FROM vouchers v
      JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.status = 'POSTED' AND a.is_cash = 0 AND a.is_bank = 0
      GROUP BY month_val
      ORDER BY month_val DESC
      LIMIT 12
    `);

    const monthlyTrend = monthlyRaw.reverse().map(row => ({
      month: row.month_val,
      receipts: row.receipts_val || 0,
      payments: row.payments_val || 0
    }));

    // Top 5 Expenses by account
    const topExpenses = await db.all(`
      SELECT a.id, a.name, SUM(e.debit) as amount
      FROM vouchers v
      JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.status = 'POSTED' AND v.type = 'PAYMENT' AND a.is_cash = 0 AND a.is_bank = 0
      GROUP BY a.id, a.name
      ORDER BY amount DESC
      LIMIT 5
    `);

    // Top 5 Income heads by account
    const topIncome = await db.all(`
      SELECT a.id, a.name, SUM(e.credit) as amount
      FROM vouchers v
      JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.status = 'POSTED' AND v.type = 'RECEIPT' AND a.is_cash = 0 AND a.is_bank = 0
      GROUP BY a.id, a.name
      ORDER BY amount DESC
      LIMIT 5
    `);

    // Cash vs Bank mode totals across posted Receipts & Payments
    const modeSplitRow = await db.get(`
      SELECT
        SUM(CASE WHEN v.type = 'PAYMENT' AND a.is_cash = 1 THEN e.credit ELSE 0 END) as cash_payments,
        SUM(CASE WHEN v.type = 'PAYMENT' AND a.is_bank = 1 THEN e.credit ELSE 0 END) as bank_payments,
        SUM(CASE WHEN v.type = 'RECEIPT' AND a.is_cash = 1 THEN e.debit ELSE 0 END) as cash_receipts,
        SUM(CASE WHEN v.type = 'RECEIPT' AND a.is_bank = 1 THEN e.debit ELSE 0 END) as bank_receipts
      FROM vouchers v
      JOIN voucher_entries e ON v.id = e.voucher_id
      JOIN accounts a ON e.account_id = a.id
      WHERE v.status = 'POSTED'
    `);

    res.json({
      cashBalance,
      bankBalance,
      todayReceipts: receiptRes?.amount || 0,
      todayPayments: paymentRes?.amount || 0,
      monthReceipts: monthTotals?.month_receipts || 0,
      monthPayments: monthTotals?.month_payments || 0,
      monthVouchers: countsRow?.month_vouchers || 0,
      totalVouchers: countsRow?.total_vouchers || 0,
      totalAccounts: accCountRow?.total_accounts || 0,
      recentVouchers,
      monthlyTrend,
      topExpenses,
      topIncome,
      paymentModes: {
        cashPayments: modeSplitRow?.cash_payments || 0,
        bankPayments: modeSplitRow?.bank_payments || 0,
        cashReceipts: modeSplitRow?.cash_receipts || 0,
        bankReceipts: modeSplitRow?.bank_receipts || 0
      }
    });
  });

  // --- Negative Balance / Overdraft Warning API ---
  app.get('/api/accounts/overdrawn', async (req, res) => {
    try {
      // Find all Cash and Bank accounts or Asset accounts where closing balance is negative (< 0) or overdrawn
      const accounts = await db.all(`
        SELECT a.id, a.code, a.name, a.type, a.is_cash, a.is_bank, ag.name as group_name, ag.type as group_type,
          (COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_debit, 
          (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) as total_credit,
          ((COALESCE(e.total_debit, 0) + CASE WHEN a.opening_balance_type = 'Dr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END) - 
           (COALESCE(e.total_credit, 0) + CASE WHEN a.opening_balance_type = 'Cr' THEN COALESCE(a.opening_balance, 0) ELSE 0 END)) as net_balance
        FROM accounts a
        JOIN account_groups ag ON a.group_id = ag.id
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as total_debit, SUM(ve.credit) as total_credit
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED'
          GROUP BY ve.account_id
        ) e ON a.id = e.account_id
        WHERE a.is_active = 1
      `);

      // Filter overdrawn accounts:
      // Only CASH accounts (Cash in Hand) are checked because the user only tracks cash
      // ("Bank cheque wale transaction mein warning nhi ani chahiye kyunki hme kewal cash ka hisab rkhna hai")
      const overdrawnAccounts = accounts
        .filter(a => a.is_cash && a.net_balance < -0.01)
        .map(a => ({
          id: a.id,
          code: a.code,
          name: a.name,
          is_cash: true,
          is_bank: false,
          group_name: a.group_name,
          balance: a.net_balance,
          deficit: Math.abs(a.net_balance),
          issueType: 'CASH_DEFICIT' as const
        }));

      res.json({
        hasOverdraft: overdrawnAccounts.length > 0,
        count: overdrawnAccounts.length,
        accounts: overdrawnAccounts
      });
    } catch (e: any) {
      console.error('Error checking overdrawn accounts:', e);
      res.status(500).json({ error: 'Failed to check overdrawn accounts: ' + e.message });
    }
  });

  // --- Financial Year Transfer & Activation API ---
  app.put('/api/financial-years/:id/activate', async (req, res) => {
    const { id } = req.params;
    try {
      await db.exec('BEGIN TRANSACTION');
      await db.run('UPDATE financial_years SET is_active = 0');
      await db.run('UPDATE financial_years SET is_active = 1 WHERE id = ?', id);
      await db.exec('COMMIT');
      await logAudit(db, {
        action: 'FY_ACTIVATED',
        entity_type: 'FINANCIAL_YEAR',
        record_id: Number(id),
        summary: `Activated financial year #${id}`,
      });
      res.json({ success: true });
    } catch (e: any) {
      await db.exec('ROLLBACK');
      res.status(500).json({ error: 'Failed to activate financial year' });
    }
  });

  app.post('/api/financial-years/transfer', async (req, res) => {
    const { name, startDate, endDate } = req.body;
    if (!name || !startDate || !endDate) {
      return res.status(400).json({ error: 'Session Name, Start Date, and End Date are required' });
    }
    
    try {
      await db.exec('BEGIN TRANSACTION');
      
      // 1. Get current active financial year
      const activeFy = await db.get('SELECT * FROM financial_years WHERE is_active = 1');
      const activeFyId = activeFy ? activeFy.id : null;
      
      // 2. Compute Closing Balances for ASSET, LIABILITY, CAPITAL accounts across all posted vouchers
      const accountsWithBalances = await db.all(`
        SELECT a.id, a.opening_balance, a.opening_balance_type, ag.type as group_type,
               COALESCE(e.total_debit, 0) as total_debit,
               COALESCE(e.total_credit, 0) as total_credit
        FROM accounts a
        JOIN account_groups ag ON a.group_id = ag.id
        LEFT JOIN (
          SELECT ve.account_id, SUM(ve.debit) as total_debit, SUM(ve.credit) as total_credit
          FROM voucher_entries ve
          JOIN vouchers v ON ve.voucher_id = v.id
          WHERE v.status = 'POSTED'
          GROUP BY ve.account_id
        ) e ON a.id = e.account_id
      `);
      
      // 3. Close the active year and deactivate all financial years
      await db.run("UPDATE financial_years SET is_active = 0, is_closed = 1 WHERE is_active = 1");
      await db.run("UPDATE financial_years SET is_active = 0");
      
      // 4. Create new financial year and set it active
      const result = await db.run(
        'INSERT INTO financial_years (name, start_date, end_date, is_active, is_closed) VALUES (?, ?, ?, 1, 0)',
        name, startDate, endDate
      );
      const newFyId = result.lastID;
      
      // 5. Update global opening balances for balance sheet accounts, and reset income/expense to 0
      for (const acc of accountsWithBalances) {
        let newBalance = 0;
        let newType = 'Dr';
        
        if (acc.group_type === 'ASSET' || acc.group_type === 'LIABILITY' || acc.group_type === 'CAPITAL') {
          let startingVal = 0;
          if (acc.opening_balance_type === 'Dr') {
            startingVal = acc.opening_balance || 0;
          } else if (acc.opening_balance_type === 'Cr') {
            startingVal = -(acc.opening_balance || 0);
          }
          
          const totalNet = startingVal + acc.total_debit - acc.total_credit;
          if (totalNet > 0) {
            newBalance = totalNet;
            newType = 'Dr';
          } else if (totalNet < 0) {
            newBalance = Math.abs(totalNet);
            newType = 'Cr';
          } else {
            newBalance = 0;
            newType = 'Dr';
          }
        } else {
          // Income and expenses reset to 0
          newBalance = 0;
          newType = 'Dr';
        }
        
        await db.run(
          'UPDATE accounts SET opening_balance = ?, opening_balance_type = ? WHERE id = ?',
          newBalance, newType, acc.id
        );
      }
      
      await db.exec('COMMIT');
      await logAudit(db, {
        action: 'FY_TRANSFERRED',
        entity_type: 'FINANCIAL_YEAR',
        record_id: newFyId,
        summary: `Year-end transfer completed to ${name} (${startDate} to ${endDate})`,
        new_value: { name, startDate, endDate },
      });
      res.json({ success: true, message: 'Financial year transferred successfully!', newFyId });
    } catch (e: any) {
      await db.exec('ROLLBACK');
      console.error(e);
      res.status(500).json({ error: 'Failed to perform year end transfer: ' + e.message });
    }
  });

  // --- Backup API ---
  app.get('/api/backup/stats', async (req, res) => {
    try {
      const dbPath = getDbPath();
      let fileSize = 0;
      let lastModified = new Date();
      if (fs.existsSync(dbPath)) {
        const stats = fs.statSync(dbPath);
        fileSize = stats.size;
        lastModified = stats.mtime;
      }
      const vouchersCount = await db.get('SELECT COUNT(*) as count FROM vouchers');
      const entriesCount = await db.get('SELECT COUNT(*) as count FROM voucher_entries');
      const accountsCount = await db.get('SELECT COUNT(*) as count FROM accounts');
      const fyCount = await db.get('SELECT COUNT(*) as count FROM financial_years');

      res.json({
        fileSize,
        lastModified,
        vouchers: vouchersCount?.count || 0,
        entries: entriesCount?.count || 0,
        accounts: accountsCount?.count || 0,
        financialYears: fyCount?.count || 0
      });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Failed to fetch backup stats: ' + e.message });
    }
  });

  app.get('/api/backup', (req, res) => {
    const dbPath = getDbPath();
    res.download(dbPath, `SchoolAccounts_Backup_${new Date().toISOString().split('T')[0]}.db`);
  });

  const serveZipArtifact = (zipFileName: string, req: express.Request, res: express.Response) => {
    const rootZip = path.resolve(process.cwd(), zipFileName);
    const publicZip = path.resolve(process.cwd(), 'public', 'downloads', zipFileName);
    const zipPath = fs.existsSync(rootZip) ? rootZip : publicZip;
    if (!fs.existsSync(zipPath)) {
      return res.status(404).json({ error: `${zipFileName} not found` });
    }
    res.setHeader('Cache-Control', 'no-store');
    if (req.query.format === 'base64') {
      const buf = fs.readFileSync(zipPath);
      return res.json({
        filename: zipFileName,
        mimeType: 'application/zip',
        size: buf.length,
        base64: buf.toString('base64')
      });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFileName}"`);
    res.sendFile(zipPath);
  };

  app.get('/api/download-standalone-zip', (req, res) => {
    serveZipArtifact('SchoolAccountsRegister_Standalone_EXE_Ready.zip', req, res);
  });

  app.get('/api/export-full-source-zip', (req, res) => {
    serveZipArtifact('SchoolAccountsRegister_Complete_Source_Electron.zip', req, res);
  });

  app.get('/api/backup/json', async (req, res) => {
    try {
      const schools = await db.all('SELECT * FROM schools');
      const financial_years = await db.all('SELECT * FROM financial_years');
      const account_groups = await db.all('SELECT * FROM account_groups');
      const accounts = await db.all('SELECT * FROM accounts');
      const vouchers = await db.all('SELECT * FROM vouchers');
      const voucher_entries = await db.all('SELECT * FROM voucher_entries');
      const audit_logs = await db.all('SELECT * FROM audit_logs');

      const backupData = {
        app: 'SmartSchool Accounts Manager',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        summary: {
          schools: schools.length,
          financialYears: financial_years.length,
          accountGroups: account_groups.length,
          accounts: accounts.length,
          vouchers: vouchers.length,
          voucherEntries: voucher_entries.length,
        },
        data: {
          schools,
          financial_years,
          account_groups,
          accounts,
          vouchers,
          voucher_entries,
          audit_logs,
        }
      };

      const filename = `SchoolAccounts_DataBackup_${new Date().toISOString().split('T')[0]}.json`;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(JSON.stringify(backupData, null, 2));
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Failed to generate JSON backup: ' + e.message });
    }
  });

  app.post('/api/restore/json', express.json({ limit: '50mb' }), async (req, res) => {
    try {
      const payload = req.body;
      const tables = payload.data || payload;

      if (!tables || !Array.isArray(tables.accounts) || !Array.isArray(tables.vouchers)) {
        return res.status(400).json({ error: 'Invalid JSON backup format. Missing accounts or vouchers table.' });
      }

      await db.exec('PRAGMA foreign_keys = OFF;');
      await db.exec('BEGIN TRANSACTION;');

      try {
        // Clear existing tables in orderly fashion
        await db.exec('DELETE FROM voucher_entries;');
        await db.exec('DELETE FROM vouchers;');
        await db.exec('DELETE FROM audit_logs;');
        await db.exec('DELETE FROM accounts;');
        await db.exec('DELETE FROM account_groups;');
        await db.exec('DELETE FROM financial_years;');
        await db.exec('DELETE FROM schools;');

        // 1. Schools
        if (Array.isArray(tables.schools)) {
          for (const s of tables.schools) {
            await db.run(
              `INSERT OR REPLACE INTO schools (id, name, address, city, district, state, pin, phone, email, school_code, affiliation_number, principal_name, manager_name, accountant_name, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              s.id, s.name, s.address, s.city, s.district, s.state, s.pin, s.phone, s.email, s.school_code, s.affiliation_number, s.principal_name, s.manager_name || '', s.accountant_name, s.created_at || new Date().toISOString()
            );
          }
        }

        // 2. Financial Years
        if (Array.isArray(tables.financial_years)) {
          for (const f of tables.financial_years) {
            await db.run(
              `INSERT OR REPLACE INTO financial_years (id, name, start_date, end_date, is_active, is_closed, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              f.id, f.name, f.start_date, f.end_date, f.is_active ? 1 : 0, f.is_closed ? 1 : 0, f.created_at || new Date().toISOString()
            );
          }
        }

        // 3. Account Groups
        if (Array.isArray(tables.account_groups)) {
          for (const g of tables.account_groups) {
            await db.run(
              `INSERT OR REPLACE INTO account_groups (id, name, type, is_default)
               VALUES (?, ?, ?, ?)`,
              g.id, g.name, g.type, g.is_default ? 1 : 0
            );
          }
        }

        // 4. Accounts
        if (Array.isArray(tables.accounts)) {
          for (const a of tables.accounts) {
            await db.run(
              `INSERT OR REPLACE INTO accounts (id, code, name, group_id, type, is_cash, is_bank, opening_balance, opening_balance_type, is_active, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              a.id, a.code, a.name, a.group_id, a.type, a.is_cash ? 1 : 0, a.is_bank ? 1 : 0, a.opening_balance || 0, a.opening_balance_type || 'Dr', a.is_active !== undefined ? (a.is_active ? 1 : 0) : 1, a.created_at || new Date().toISOString()
            );
          }
        }

        // 5. Vouchers
        if (Array.isArray(tables.vouchers)) {
          for (const v of tables.vouchers) {
            await db.run(
              `INSERT OR REPLACE INTO vouchers (id, voucher_no, type, date, financial_year_id, particulars, narration, status, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              v.id, v.voucher_no, v.type, v.date, v.financial_year_id, v.particulars, v.narration, v.status || 'POSTED', v.created_by, v.created_at || new Date().toISOString()
            );
          }
        }

        // 6. Voucher Entries
        if (Array.isArray(tables.voucher_entries)) {
          for (const ve of tables.voucher_entries) {
            await db.run(
              `INSERT OR REPLACE INTO voucher_entries (id, voucher_id, account_id, debit, credit, narration)
               VALUES (?, ?, ?, ?, ?, ?)`,
              ve.id, ve.voucher_id, ve.account_id, ve.debit || 0, ve.credit || 0, ve.narration
            );
          }
        }

        // 7. Audit Logs
        if (Array.isArray(tables.audit_logs)) {
          for (const al of tables.audit_logs) {
            await db.run(
              `INSERT OR REPLACE INTO audit_logs (id, user_id, action, record_id, old_value, new_value, timestamp)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              al.id, al.user_id, al.action, al.record_id, al.old_value, al.new_value, al.timestamp || new Date().toISOString()
            );
          }
        }

        await db.exec('COMMIT;');
        await db.exec('PRAGMA foreign_keys = ON;');

        res.json({
          success: true,
          message: `Database successfully restored! Restored ${tables.accounts.length} accounts and ${tables.vouchers.length} vouchers.`
        });
      } catch (err: any) {
        await db.exec('ROLLBACK;');
        await db.exec('PRAGMA foreign_keys = ON;');
        throw err;
      }
    } catch (e: any) {
      console.error('JSON restore error:', e);
      res.status(500).json({ error: 'Failed to restore JSON database: ' + e.message });
    }
  });

  app.post('/api/restore', express.raw({ type: 'application/octet-stream', limit: '50mb' }), async (req, res) => {
    try {
      const dbPath = getDbPath();
      
      // Close database connection cleanly
      await closeDb();
      
      // Overwrite db file
      fs.writeFileSync(dbPath, req.body);
      
      // Re-initialize database connection and refresh active route handle
      db = await getDb();
      
      res.json({ success: true, message: 'Database restored successfully!' });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Failed to restore database: ' + e.message });
    }
  });

  // Vite middleware for development (disabled when packaged or run via Electron)
  if (process.env.NODE_ENV !== "production" && process.env.ELECTRON_RUN !== "1") {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = process.env.DIST_PATH
      ? path.resolve(process.env.DIST_PATH)
      : path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return new Promise<void>((resolve) => {
    httpServer = app.listen(PORT, HOST, () => {
      console.log(`Server running on http://${HOST}:${PORT}`);
      resolve();
    });
  });
}

if (process.env.SKIP_AUTO_START !== '1') {
  startServer();
}
