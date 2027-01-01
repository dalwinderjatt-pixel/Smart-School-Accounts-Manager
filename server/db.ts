import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import fs from 'fs';
import path from 'path';

export function getDbPath() {
  return process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.resolve(process.cwd(), 'school_accounts.db');
}

let dbInstance: Database<sqlite3.Database, sqlite3.Statement> | null = null;

export async function getDb() {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  dbInstance = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });

  // Enable foreign keys
  await dbInstance.exec('PRAGMA foreign_keys = ON;');
  
  await initializeSchema(dbInstance);
  
  return dbInstance;
}

export async function closeDb() {
  if (dbInstance) {
    try {
      await dbInstance.close();
    } catch (e) {
      console.error('Error closing database:', e);
    }
    dbInstance = null;
  }
}

async function initializeSchema(db: Database<sqlite3.Database, sqlite3.Statement>) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      address TEXT,
      city TEXT,
      district TEXT,
      state TEXT,
      pin TEXT,
      phone TEXT,
      email TEXT,
      school_code TEXT,
      affiliation_number TEXT,
      principal_name TEXT,
      manager_name TEXT,
      accountant_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS financial_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      is_active BOOLEAN DEFAULT 0,
      is_closed BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'ACCOUNTANT', 'VIEWER')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS account_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'CAPITAL')),
      is_default BOOLEAN DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      group_id INTEGER NOT NULL,
      type TEXT, 
      is_cash BOOLEAN DEFAULT 0,
      is_bank BOOLEAN DEFAULT 0,
      opening_balance REAL DEFAULT 0.0,
      opening_balance_type TEXT CHECK(opening_balance_type IN ('Dr', 'Cr')),
      is_active BOOLEAN DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES account_groups(id)
    );

    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_no TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL')),
      date DATE NOT NULL,
      financial_year_id INTEGER NOT NULL,
      particulars TEXT,
      narration TEXT,
      status TEXT DEFAULT 'POSTED' CHECK(status IN ('DRAFT', 'POSTED', 'CANCELLED')),
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (financial_year_id) REFERENCES financial_years(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS voucher_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL,
      account_id INTEGER NOT NULL,
      debit REAL DEFAULT 0.0,
      credit REAL DEFAULT 0.0,
      narration TEXT,
      FOREIGN KEY (voucher_id) REFERENCES vouchers(id) ON DELETE CASCADE,
      FOREIGN KEY (account_id) REFERENCES accounts(id)
    );
    
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      record_id INTEGER,
      old_value TEXT,
      new_value TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Seed initial data if empty
  const groupCount = await db.get('SELECT COUNT(*) as count FROM account_groups');
  if (groupCount.count === 0) {
    await seedDefaultData(db);
  }

  // Safe schema migration: add manager_name to schools if missing
  const schoolCols = await db.all('PRAGMA table_info(schools)');
  if (!schoolCols.some((c: any) => c.name === 'manager_name')) {
    await db.exec('ALTER TABLE schools ADD COLUMN manager_name TEXT');
  }

  // Additive table for optional app settings (e.g. date lock) without altering existing tables
  await db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // Safe schema migration: add entity_type and summary columns to audit_logs if missing
  const auditCols = await db.all('PRAGMA table_info(audit_logs)');
  if (!auditCols.some((c: any) => c.name === 'entity_type')) {
    await db.exec('ALTER TABLE audit_logs ADD COLUMN entity_type TEXT');
  }
  if (!auditCols.some((c: any) => c.name === 'summary')) {
    await db.exec('ALTER TABLE audit_logs ADD COLUMN summary TEXT');
  }

  // Rename legacy "SBI Main A/c" bank account to "Bank A/c"
  await db.run(
    "UPDATE accounts SET name = 'Bank A/c' WHERE is_bank = 1 AND LOWER(TRIM(name)) = 'sbi main a/c'"
  );
}

export async function getLockDate(db: Database<sqlite3.Database, sqlite3.Statement>): Promise<string> {
  try {
    const row = await db.get("SELECT value FROM app_settings WHERE key = 'locked_before_date'");
    return row?.value ? String(row.value).trim() : '';
  } catch {
    return '';
  }
}

export async function setLockDate(db: Database<sqlite3.Database, sqlite3.Statement>, lockDate: string): Promise<void> {
  const clean = String(lockDate || '').trim();
  await db.run(
    "INSERT INTO app_settings (key, value) VALUES ('locked_before_date', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    clean
  );
}

export async function getLockedMonths(db: Database<sqlite3.Database, sqlite3.Statement>): Promise<string[]> {
  try {
    const row = await db.get("SELECT value FROM app_settings WHERE key = 'locked_months'");
    if (!row?.value) return [];
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed.filter(m => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)) : [];
  } catch {
    return [];
  }
}

export async function setLockedMonths(db: Database<sqlite3.Database, sqlite3.Statement>, months: string[]): Promise<string[]> {
  const clean = Array.from(new Set(months.filter(m => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)))).sort();
  await db.run(
    "INSERT INTO app_settings (key, value) VALUES ('locked_months', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    JSON.stringify(clean)
  );
  return clean;
}

export async function lockMonth(db: Database<sqlite3.Database, sqlite3.Statement>, monthStr: string): Promise<string[]> {
  const cleanMonth = String(monthStr || '').trim();
  if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
    throw new Error('Invalid month format. Expected YYYY-MM.');
  }
  const current = await getLockedMonths(db);
  if (!current.includes(cleanMonth)) {
    current.push(cleanMonth);
    return await setLockedMonths(db, current);
  }
  return current;
}

export async function unlockMonth(db: Database<sqlite3.Database, sqlite3.Statement>, monthStr: string): Promise<string[]> {
  const cleanMonth = String(monthStr || '').trim();
  const current = await getLockedMonths(db);
  // Clear ONLY this specific month, keeping all other locked months intact
  const updated = current.filter(m => m !== cleanMonth);
  return await setLockedMonths(db, updated);
}

export async function isDateOrMonthLocked(
  db: Database<sqlite3.Database, sqlite3.Statement>,
  dateStr: string
): Promise<{ locked: boolean; reason?: string; month?: string }> {
  if (!dateStr) return { locked: false };
  const month = dateStr.slice(0, 7);
  const lockedMonths = await getLockedMonths(db);
  if (lockedMonths.includes(month)) {
    return {
      locked: true,
      month,
      reason: `Month Locked: ${month} माह की एंट्री लॉक है।`,
    };
  }
  const lockDate = await getLockDate(db);
  if (lockDate && dateStr <= lockDate) {
    const parts = lockDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dmyLock = parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : lockDate;
    return {
      locked: true,
      month,
      reason: `Date Locked: ${dmyLock} तक की तारीखें लॉक हैं।`,
    };
  }
  return { locked: false, month };
}


export async function logAudit(
  db: Database<sqlite3.Database, sqlite3.Statement>,
  entry: {
    action: string;
    entity_type?: string;
    record_id?: number | null;
    summary?: string;
    old_value?: any;
    new_value?: any;
  }
): Promise<void> {
  try {
    const oldStr = entry.old_value !== undefined && entry.old_value !== null
      ? (typeof entry.old_value === 'string' ? entry.old_value : JSON.stringify(entry.old_value))
      : null;
    const newStr = entry.new_value !== undefined && entry.new_value !== null
      ? (typeof entry.new_value === 'string' ? entry.new_value : JSON.stringify(entry.new_value))
      : null;
    await db.run(
      `INSERT INTO audit_logs (action, entity_type, record_id, summary, old_value, new_value, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      entry.action,
      entry.entity_type || null,
      entry.record_id ?? null,
      entry.summary || null,
      oldStr,
      newStr,
      new Date().toISOString()
    );
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

async function seedDefaultData(db: Database<sqlite3.Database, sqlite3.Statement>) {
  await db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Account Groups
    const groups = [
      { name: 'Fixed Assets', type: 'ASSET' },
      { name: 'Current Assets', type: 'ASSET' },
      { name: 'Cash-in-hand', type: 'ASSET' },
      { name: 'Bank Accounts', type: 'ASSET' },
      { name: 'Current Liabilities', type: 'LIABILITY' },
      { name: 'Capital Account', type: 'CAPITAL' },
      { name: 'Direct Incomes', type: 'INCOME' },
      { name: 'Indirect Incomes', type: 'INCOME' },
      { name: 'Direct Expenses', type: 'EXPENSE' },
      { name: 'Indirect Expenses', type: 'EXPENSE' },
    ];
    
    for (const g of groups) {
      await db.run('INSERT INTO account_groups (name, type, is_default) VALUES (?, ?, 1)', g.name, g.type);
    }
    
    // Fetch group IDs
    const cashGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Cash-in-hand'");
    const bankGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Bank Accounts'");
    const indirectIncomeGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Indirect Incomes'");
    const indirectExpenseGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Indirect Expenses'");
    const capitalGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Capital Account'");
    
    // 2. Default Accounts
    const accounts = [
      { code: 'A1001', name: 'Cash', group_id: cashGroup.id, is_cash: 1, is_bank: 0 },
      { code: 'A1002', name: 'Bank A/c', group_id: bankGroup.id, is_cash: 0, is_bank: 1 },
      
      { code: 'I1001', name: 'Tuition Fee', group_id: indirectIncomeGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'I1002', name: 'Bus Fee', group_id: indirectIncomeGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'I1003', name: 'T.C charges', group_id: indirectIncomeGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'I1004', name: 'Readmission charges', group_id: indirectIncomeGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'I1005', name: 'others', group_id: indirectIncomeGroup.id, is_cash: 0, is_bank: 0 },
      
      { code: 'E1001', name: 'Travel Allowance', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1002', name: 'Building Expenses', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1003', name: 'Computer expenses', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1004', name: 'Diesel', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1005', name: 'Labour Garden', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1006', name: 'electricity', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1007', name: 'staff salary', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1008', name: 'bank charges', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1009', name: 'staff welfare', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1010', name: 'students welfare', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      { code: 'E1011', name: 'Laboratory', group_id: indirectExpenseGroup.id, is_cash: 0, is_bank: 0 },
      
      { code: 'C1001', name: 'School Fund', group_id: capitalGroup.id, is_cash: 0, is_bank: 0 },
    ];
    
    for (const a of accounts) {
      await db.run(
        'INSERT INTO accounts (code, name, group_id, is_cash, is_bank, opening_balance, opening_balance_type) VALUES (?, ?, ?, ?, ?, 0.0, "Dr")',
        a.code, a.name, a.group_id, a.is_cash, a.is_bank
      );
    }

    // 3. Current Financial Year
    const today = new Date();
    const currentYear = today.getFullYear();
    const startYear = today.getMonth() >= 3 ? currentYear : currentYear - 1;
    const endYear = startYear + 1;
    const fyName = `${startYear}-${endYear.toString().slice(-2)}`;
    
    await db.run(
      'INSERT INTO financial_years (name, start_date, end_date, is_active) VALUES (?, ?, ?, 1)',
      fyName, `${startYear}-04-01`, `${endYear}-03-31`
    );

    // 4. Default School Profile
    await db.run(
      'INSERT INTO schools (name, address, city, state, email, phone) VALUES (?, ?, ?, ?, ?, ?)',
      'SHRI GURU TEG BAHADUR PLATINUM SCHOOL', 'School Address', 'City', 'State', 'info@school.edu', '0000000000'
    );
    
    // 5. Default User
    await db.run(
      'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
      'admin', 'admin', 'ADMIN' // Very insecure, but this is a local offline desktop tool concept
    );

    await db.exec('COMMIT;');
  } catch (err) {
    await db.exec('ROLLBACK;');
    console.error('Error seeding database:', err);
  }
}
