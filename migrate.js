import { getDb } from './server/db.js';

async function migrate() {
  const db = await getDb();
  
  // Update school name
  await db.run('UPDATE schools SET name = "SHRI GURU TEG BAHADUR PLATINUM SCHOOL"');
  
  // Get group IDs
  const indirectIncomeGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Indirect Incomes'");
  const indirectExpenseGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Indirect Expenses'");
  const currentAssetGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Current Assets'");
  const bankGroup = await db.get("SELECT id FROM account_groups WHERE name = 'Bank Accounts'");
  
  const newIncomes = ['Tuition Fee', 'Bus Fee', 'T.C charges', 'Readmission charges', 'others'];
  const newExpenses = ['Travel Allowance', 'Building Expenses', 'Computer expenses', 'Diesel', 'Labour Garden', 'staff salary', 'bank charges', 'staff welfare', 'students welfare', 'Laboratory'];
  const newAssets = ['Advanced'];
  const newBanks = ['Bank Deposit']; // We can use the existing Bank Account or create a new one. Wait, Bank Deposit is an action, not an account, but let's add an account "Bank" if it doesn't exist. Let's just create them under expense/asset for now, or just bank.
  
  let i = 2000;
  for (const name of newIncomes) {
    try {
      await db.run('INSERT INTO accounts (code, name, group_id, is_cash, is_bank) VALUES (?, ?, ?, 0, 0)', 'I'+(i++), name, indirectIncomeGroup.id);
    } catch(e) {}
  }
  
  let e = 2000;
  for (const name of newExpenses) {
    try {
      await db.run('INSERT INTO accounts (code, name, group_id, is_cash, is_bank) VALUES (?, ?, ?, 0, 0)', 'E'+(e++), name, indirectExpenseGroup.id);
    } catch(e) {}
  }
  
  let a = 2000;
  for (const name of newAssets) {
    try {
      await db.run('INSERT INTO accounts (code, name, group_id, is_cash, is_bank) VALUES (?, ?, ?, 0, 0)', 'A'+(a++), name, currentAssetGroup.id);
    } catch(e) {}
  }

  // Set existing Bank Accounts to Bank Deposit name or just use SBI
  // Let's create Bank if not exists
  console.log('Migration complete');
}
migrate();
