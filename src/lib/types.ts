export type TransactionType = "Chi tiêu" | "Thu nhập";

/** Matches the 6 columns of Google Sheet tab 'Sổ Chi Tiêu'. */
export interface TransactionRecord {
  id: string;
  time: string;
  type: TransactionType;
  amount: number;
  unit: string;
  note: string;
}

export type DebtStatus = "Nợ" | "Đã trả";

/** Matches the 8 columns of Google Sheet tab 'Sổ Ghi Nợ'. */
export interface DebtRecord {
  id: string;
  createdTime: string;
  debtDate: string;
  person: string;
  amount: number;
  unit: string;
  note: string;
  status: DebtStatus;
}

export interface SheetPayload {
  defaultMonth: number;
  defaultYear: number;
  todayStr: string;
  todayIso: string;
  nowDateTimeStr: string;
  sheetUrl: string | null;
  spreadsheetLabel: string;
  transactions: TransactionRecord[];
  debts: DebtRecord[];
}

export interface DebtUpdateItem {
  id: string;
  person: string;
  oldAmount: number;
  paidAmount: number;
  newAmount: number;
  status: DebtStatus;
  note: string;
}
