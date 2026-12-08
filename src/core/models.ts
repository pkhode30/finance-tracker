import Decimal from 'decimal.js';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type FinanceErrorCode =
  | 'invalid'
  | 'conflict'
  | 'missing'
  | 'configuration'
  | 'signedOut'
  | 'forbidden'
  | 'sheetsAPIDisabled'
  | 'sheetsScopeMissing'
  | 'network'
  | 'uncertainSave';

export class FinanceError extends Error {
  readonly code: FinanceErrorCode;

  constructor(code: FinanceErrorCode, detail?: string) {
    super(FinanceError.defaultMessage(code, detail));
    this.name = 'FinanceError';
    this.code = code;
  }

  static defaultMessage(code: FinanceErrorCode, detail?: string): string {
    switch (code) {
      case 'invalid':
        return detail ?? 'Invalid data.';
      case 'conflict':
        return 'This expense changed in the sheet or on another device. Close this form, refresh, and open it again before editing.';
      case 'missing':
        return 'This expense no longer exists in the sheet. Refresh to see the latest data.';
      case 'configuration':
        return 'Google connection needs setup. Set VITE_GOOGLE_CLIENT_ID and try again. You can explore the demo now.';
      case 'signedOut':
        return 'Sign in with Google again to continue.';
      case 'forbidden':
        return 'Google denied access. Check that this account has Editor access to the sheet and has granted the requested permission.';
      case 'sheetsAPIDisabled':
        return 'Google Sheets API is disabled for this Google Cloud project. Enable Google Sheets API in Google Cloud → APIs & Services → Library, wait a few minutes, then tap Refresh.';
      case 'sheetsScopeMissing':
        return 'Google Sheets permission was not granted. Sign out, sign in again, and allow the requested Google Sheets access.';
      case 'network':
        return detail ?? 'Network request failed. Please try again.';
      case 'uncertainSave':
        return 'The save could not be confirmed. Keep this form open and retry: the same expense ID will be checked before another write.';
    }
  }
}

export type Member = 'Prathamesh' | 'Sheetal';

export const MEMBERS: readonly Member[] = ['Prathamesh', 'Sheetal'] as const;

export const MEMBER_EMAILS: Record<Member, string> = {
  Prathamesh: 'prathameshkhode@gmail.com',
  Sheetal: 'gupta.sheetal2015@gmail.com',
};

export function otherMember(member: Member): Member {
  return member === 'Prathamesh' ? 'Sheetal' : 'Prathamesh';
}

export function memberFromEmail(email: string): Member | null {
  const normalized = email.trim().toLowerCase();
  for (const member of MEMBERS) {
    if (MEMBER_EMAILS[member].toLowerCase() === normalized) {
      return member;
    }
  }
  return null;
}

export function isMember(value: string): value is Member {
  return value === 'Prathamesh' || value === 'Sheetal';
}

export const Money = {
  maximumPaise: 100_000_000_000,

  paiseFromText(text: string, allowZero = false): number {
    const cleaned = text.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
      throw new FinanceError('invalid', 'Enter a valid amount with at most two decimal places.');
    }
    return Money.paiseFromDecimal(new Decimal(cleaned), allowZero);
  },

  paiseFromDecimal(rupees: Decimal, allowZero = false): number {
    if (!rupees.isFinite()) {
      throw new FinanceError(
        'invalid',
        'Amounts must be positive, within ₹1,000,000,000, and have at most two decimal places.'
      );
    }
    const scaled = rupees.mul(100);
    const rounded = scaled.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const min = allowZero ? 0 : 1;
    if (!scaled.eq(rounded) || rounded.lt(min) || rounded.gt(Money.maximumPaise)) {
      throw new FinanceError(
        'invalid',
        'Amounts must be positive, within ₹1,000,000,000, and have at most two decimal places.'
      );
    }
    return rounded.toNumber();
  },

  share(totalPaise: number, ratio: string | Decimal): number {
    const d = ratio instanceof Decimal ? ratio : new Decimal(ratio);
    return new Decimal(totalPaise).mul(d).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  },

  text(paise: number): string {
    return new Decimal(paise).div(100).toString();
  },

  formatted(paise: number): string {
    const isWhole = paise % 100 === 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(paise / 100);
  },
};

const EPOCH_UTC_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;
const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTH_NAMES_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function isValidYMD(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function formatYMD(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const LedgerDate = {
  todayIST(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  },

  currentMonthIST(): string {
    return LedgerDate.todayIST().slice(0, 7);
  },

  serial(isoDate: string): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) {
      throw new FinanceError('invalid', 'Use a real spreadsheet date or YYYY-MM-DD.');
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidYMD(year, month, day)) {
      throw new FinanceError('invalid', 'The sheet contains an invalid date.');
    }
    return Math.round((Date.UTC(year, month - 1, day) - EPOCH_UTC_MS) / MS_PER_DAY);
  },

  fromSerial(serial: number): string {
    const intSerial = Math.trunc(serial);
    if (!Number.isFinite(serial) || intSerial < 1 || intSerial > 150_000) {
      throw new FinanceError('invalid', 'The sheet contains an invalid date.');
    }
    const date = new Date(EPOCH_UTC_MS + intSerial * MS_PER_DAY);
    return formatYMD(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  },

  parse(text: string): string | null {
    const trimmed = text.trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]);
      const d = Number(iso[3]);
      return isValidYMD(y, m, d) ? formatYMD(y, m, d) : null;
    }
    const dmy = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/.exec(trimmed);
    if (dmy) {
      const d = Number(dmy[1]);
      const mIdx = MONTH_NAMES_SHORT.findIndex((m) => m.toLowerCase() === dmy[2].toLowerCase());
      const y = Number(dmy[3]);
      if (mIdx >= 0 && isValidYMD(y, mIdx + 1, d)) {
        return formatYMD(y, mIdx + 1, d);
      }
    }
    return null;
  },

  isInMonth(isoDate: string, monthKey: string): boolean {
    return isoDate.slice(0, 7) === monthKey;
  },

  moveMonth(monthKey: string, offset: number): string {
    const [yStr, mStr] = monthKey.split('-');
    const totalMonths = Number(yStr) * 12 + (Number(mStr) - 1) + offset;
    const newYear = Math.floor(totalMonths / 12);
    const newMonth = ((totalMonths % 12) + 12) % 12 + 1;
    return `${String(newYear).padStart(4, '0')}-${String(newMonth).padStart(2, '0')}`;
  },

  formatMonthLabel(monthKey: string): string {
    const [yStr, mStr] = monthKey.split('-');
    const mIdx = Number(mStr) - 1;
    return `${MONTH_NAMES_LONG[mIdx] ?? mStr} ${yStr}`;
  },

  formatDayLabel(isoDate: string): string {
    const [yStr, mStr, dStr] = isoDate.split('-');
    const mIdx = Number(mStr) - 1;
    return `${Number(dStr)} ${MONTH_NAMES_SHORT[mIdx] ?? mStr} ${yStr}`;
  },
};

export function normalizeRatio(ratio: Decimal | string | number): string {
  const d = ratio instanceof Decimal ? ratio : new Decimal(ratio);
  return d.toDecimalPlaces(12, Decimal.ROUND_HALF_UP).toString();
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD (India calendar day)
  category: string;
  title: string;
  amount: number; // integer paise
  paidBy: Member;
  prathameshRatio: string; // normalized Decimal string (<= 12 dp)
  notes: string;
}

export function createExpense(params: {
  id?: string;
  date: string;
  category: string;
  title: string;
  amount: number;
  paidBy: Member;
  prathameshRatio: Decimal | string | number;
  notes?: string;
}): Expense {
  return {
    id: params.id ?? generateId(),
    date: params.date,
    category: params.category,
    title: params.title,
    amount: params.amount,
    paidBy: params.paidBy,
    prathameshRatio: normalizeRatio(params.prathameshRatio),
    notes: params.notes ?? '',
  };
}

export function expenseShare(expense: Expense, member: Member): number {
  const first = Money.share(expense.amount, expense.prathameshRatio);
  return member === 'Prathamesh' ? first : expense.amount - first;
}

export function expensesEqual(a: Expense, b: Expense): boolean {
  return (
    a.id === b.id &&
    a.date === b.date &&
    a.category === b.category &&
    a.title === b.title &&
    a.amount === b.amount &&
    a.paidBy === b.paidBy &&
    new Decimal(a.prathameshRatio).eq(new Decimal(b.prathameshRatio)) &&
    a.notes === b.notes
  );
}

export function validateExpense(expense: Expense): void {
  if (
    !expense.id ||
    !expense.title.trim() ||
    !expense.category.trim()
  ) {
    throw new FinanceError('invalid', 'Add a description and category.');
  }
  const ratio = new Decimal(expense.prathameshRatio);
  if (
    !Number.isInteger(expense.amount) ||
    expense.amount <= 0 ||
    expense.amount > Money.maximumPaise ||
    !ratio.isFinite() ||
    ratio.lt(0) ||
    ratio.gt(1)
  ) {
    throw new FinanceError('invalid', 'Check the amount and split. Shares must add up to the total.');
  }
  if (expense.title.length > 500 || expense.notes.length > 5_000 || expense.category.length > 100) {
    throw new FinanceError('invalid', 'The description, notes, or category is too long.');
  }
  // Ensure date is valid YYYY-MM-DD
  LedgerDate.serial(expense.date);
}

export interface Settlement {
  id: string;
  date: string; // YYYY-MM-DD (India calendar day)
  paidBy: Member;
  amount: number; // integer paise
  notes: string;
}

export function createSettlement(params: {
  id?: string;
  date: string;
  paidBy: Member;
  amount: number;
  notes?: string;
}): Settlement {
  return {
    id: params.id ?? generateId(),
    date: params.date,
    paidBy: params.paidBy,
    amount: params.amount,
    notes: params.notes ?? '',
  };
}

export function settlementsEqual(a: Settlement, b: Settlement): boolean {
  return (
    a.id === b.id &&
    a.date === b.date &&
    a.paidBy === b.paidBy &&
    a.amount === b.amount &&
    a.notes === b.notes
  );
}

export function validateSettlement(settlement: Settlement): void {
  if (
    !settlement.id ||
    !Number.isInteger(settlement.amount) ||
    settlement.amount <= 0 ||
    settlement.amount > Money.maximumPaise ||
    settlement.notes.length > 5_000
  ) {
    throw new FinanceError(
      'invalid',
      'Enter a positive repayment amount and keep notes under 5,000 characters.'
    );
  }
  LedgerDate.serial(settlement.date);
}

export interface Ledger {
  expenses: Expense[];
  settlements: Settlement[];
  categories: string[];
  fetchedAt: string; // ISO timestamp
}

export function createEmptyLedger(): Ledger {
  return {
    expenses: [],
    settlements: [],
    categories: [],
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Positive means Sheetal owes Prathamesh; negative means the reverse.
 * Includes all dates.
 */
export function netForPrathamesh(ledger: Ledger): number {
  const expenseNet = ledger.expenses.reduce(
    (sum, e) => sum + (e.paidBy === 'Prathamesh' ? e.amount : 0) - expenseShare(e, 'Prathamesh'),
    0
  );
  const settlementNet = ledger.settlements.reduce(
    (sum, s) => sum + (s.paidBy === 'Prathamesh' ? s.amount : -s.amount),
    0
  );
  return expenseNet + settlementNet;
}

export function expensesInMonth(ledger: Ledger, monthKey: string): Expense[] {
  return ledger.expenses
    .filter((e) => LedgerDate.isInMonth(e.date, monthKey))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function demoLedger(monthKey = LedgerDate.currentMonthIST()): Ledger {
  const startDate = `${monthKey}-01`;
  const rows: Array<[string, string, number, Member, string]> = [
    ['Our place', 'Household', 2_400_000, 'Prathamesh', '0.6'],
    ['Weekly groceries', 'Grocery', 245_000, 'Sheetal', '0.5'],
    ['Dinner together', 'Food', 128_000, 'Prathamesh', '0.5'],
    ['Internet', 'Bills', 99_900, 'Sheetal', '0.5'],
    ['Weekend cab', 'Travel', 45_000, 'Prathamesh', '0.5'],
  ];
  return {
    expenses: rows.map(([title, category, amount, paidBy, ratio], index) =>
      createExpense({
        id: `demo-${index}`,
        date: startDate,
        category,
        title,
        amount,
        paidBy,
        prathameshRatio: ratio,
      })
    ),
    settlements: [],
    categories: [
      'Bills',
      'Cats',
      'Food',
      'Grocery',
      'Household',
      'Maintenance',
      'Other',
      'Shopping',
      'Travel',
    ],
    fetchedAt: new Date().toISOString(),
  };
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
