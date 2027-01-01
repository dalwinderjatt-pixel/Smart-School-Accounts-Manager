export interface Account {
  id: number;
  code: string;
  name: string;
  group_id: number;
  group_name?: string;
  group_type?: string;
  is_cash: boolean;
  is_bank: boolean;
  opening_balance: number;
  opening_balance_type: 'Dr' | 'Cr';
  is_active?: boolean | number;
  current_balance?: number;
}

export interface VoucherEntry {
  accountId: number;
  debit: number;
  credit: number;
  narration?: string;
}

export interface Voucher {
  id?: number;
  voucher_no: string;
  type: 'RECEIPT' | 'PAYMENT' | 'CONTRA' | 'JOURNAL';
  date: string;
  financial_year_id: number;
  particulars: string;
  narration?: string;
  entries: VoucherEntry[];
}

export interface FinancialYear {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_closed: boolean;
}
