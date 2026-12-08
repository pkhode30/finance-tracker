import Decimal from 'decimal.js';
import {
  createEmptyLedger,
  createExpense,
  createSettlement,
  Expense,
  FinanceError,
  isMember,
  Ledger,
  LedgerDate,
  Money,
  Settlement,
  validateExpense,
  validateSettlement,
} from './models';

export type Cell =
  | { type: 'text'; value: string }
  | { type: 'number'; value: string } // canonical decimal string
  | { type: 'boolean'; value: boolean }
  | { type: 'blank' };

export type RawCell = string | number | boolean | null | undefined;

export function rawToCell(raw: RawCell): Cell {
  if (raw === null || raw === undefined) return { type: 'blank' };
  if (typeof raw === 'boolean') return { type: 'boolean', value: raw };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { type: 'blank' };
    return { type: 'number', value: new Decimal(raw).toString() };
  }
  return { type: 'text', value: String(raw) };
}

export function cellToRaw(cell: Cell): string | number | boolean | null {
  switch (cell.type) {
    case 'text':
      return cell.value;
    case 'number':
      return Number(cell.value);
    case 'boolean':
      return cell.value;
    case 'blank':
      return null;
  }
}

export function cellString(cell: Cell): string {
  switch (cell.type) {
    case 'text':
      return cell.value;
    case 'number':
      return cell.value;
    case 'boolean':
      return cell.value ? 'TRUE' : 'FALSE';
    case 'blank':
      return '';
  }
}

export function cellDecimal(cell: Cell): Decimal | null {
  if (cell.type === 'number') {
    return new Decimal(cell.value);
  }
  if (cell.type === 'text') {
    const trimmed = cell.value.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return new Decimal(trimmed);
    }
  }
  return null;
}

export function cellIsEmpty(cell: Cell): boolean {
  return cellString(cell).trim().length === 0;
}

export function cellsEqual(a: Cell[], b: Cell[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ca = a[i];
    const cb = b[i];
    if (ca.type !== cb.type) return false;
    if (ca.type === 'blank' && cb.type === 'blank') continue;
    if (ca.type === 'number' && cb.type === 'number') {
      if (!new Decimal(ca.value).eq(new Decimal(cb.value))) return false;
    } else if (ca.type === 'text' && cb.type === 'text') {
      if (ca.value !== cb.value) return false;
    } else if (ca.type === 'boolean' && cb.type === 'boolean') {
      if (ca.value !== cb.value) return false;
    }
  }
  return true;
}

export interface SheetRecord {
  row: number; // 1-based sheet row number
  values: Cell[];
}

export interface SheetSnapshot {
  ledger: Ledger;
  expenseRows: Record<string, SheetRecord>;
  settlementRows: Record<string, SheetRecord>;
}

export function createEmptySnapshot(): SheetSnapshot {
  return {
    ledger: createEmptyLedger(),
    expenseRows: {},
    settlementRows: {},
  };
}

export const EXPENSE_HEADERS = [
  'Expense ID',
  'Date',
  'Category',
  'Description',
  'Amount',
  'Paid by',
  'Prathmesh’s share (%)',
  'Notes',
  'Split expense',
  'Sheetal’s share (%)',
] as const;

export const SETTLEMENT_HEADERS = [
  'Settlement ID',
  'Date',
  'Paid by',
  'Amount',
  'Notes',
] as const;

export const CATEGORY_HEADERS = ['Category'] as const;

export const SheetCodec = {
  padded(cells: Cell[], count: number): Cell[] {
    const result: Cell[] = [];
    for (let i = 0; i < count; i += 1) {
      const c = i < cells.length ? cells[i] : ({ type: 'blank' } as Cell);
      result.push(cellIsEmpty(c) ? { type: 'blank' } : c);
    }
    return result;
  },

  validateHeaders(cells: Cell[], expected: readonly string[], tab: string): void {
    const actual = cells.slice(0, expected.length).map(cellString);
    const matches =
      actual.length === expected.length &&
      expected.every((header, idx) => actual[idx] === header);
    if (!matches) {
      throw new FinanceError(
        'invalid',
        `The ${tab} columns have changed. Restore the expected headers before syncing; no data was written.`
      );
    }
  },

  parseRatio(cell: Cell): Decimal | null {
    if (cell.type === 'text' && cell.value.trim().endsWith('%')) {
      const numPart = cell.value.trim().slice(0, -1).trim();
      if (/^-?\d+(\.\d+)?$/.test(numPart)) {
        return new Decimal(numPart).div(100);
      }
      return null;
    }
    return cellDecimal(cell);
  },

  parseDate(cell: Cell): string {
    if (cell.type === 'number') {
      return LedgerDate.fromSerial(Number(cell.value));
    }
    const parsed = LedgerDate.parse(cellString(cell));
    if (!parsed) {
      throw new FinanceError('invalid', 'Use a real spreadsheet date or YYYY-MM-DD.');
    }
    return parsed;
  },

  snapshot(
    expenseRowsRaw: RawCell[][],
    settlementRowsRaw: RawCell[][],
    categoryRowsRaw: RawCell[][]
  ): SheetSnapshot {
    const expenseRows = expenseRowsRaw.map((r) => r.map(rawToCell));
    const settlementRows = settlementRowsRaw.map((r) => r.map(rawToCell));
    const categoryRows = categoryRowsRaw.map((r) => r.map(rawToCell));

    SheetCodec.validateHeaders(expenseRows[0] ?? [], EXPENSE_HEADERS, 'Expenses');
    SheetCodec.validateHeaders(settlementRows[0] ?? [], SETTLEMENT_HEADERS, 'Settlements');
    SheetCodec.validateHeaders(categoryRows[0] ?? [], CATEGORY_HEADERS, 'Categories');

    const expenses: Expense[] = [];
    const settlements: Settlement[] = [];
    const expenseRecords: Record<string, SheetRecord> = {};
    const settlementRecords: Record<string, SheetRecord> = {};

    for (let i = 1; i < expenseRows.length; i += 1) {
      const cells = expenseRows[i];
      if (cells.every(cellIsEmpty)) continue;
      const row = SheetCodec.padded(cells, 10);
      const sheetRowNumber = i + 1;
      try {
        const id = cellString(row[0]);
        if (!id) throw new FinanceError('invalid', 'Every expense needs a unique Expense ID.');
        if (expenseRecords[id]) throw new FinanceError('invalid', `Duplicate Expense ID: ${id}.`);
        const amount = cellDecimal(row[4]);
        const payerText = cellString(row[5]);
        const ratio = SheetCodec.parseRatio(row[6]);
        if (!amount || !isMember(payerText) || !ratio) {
          throw new FinanceError('invalid', 'Check the amount, payer, and Prathamesh share.');
        }
        const expense = createExpense({
          id,
          date: SheetCodec.parseDate(row[1]),
          category: cellString(row[2]),
          title: cellString(row[3]),
          amount: Money.paiseFromDecimal(amount),
          paidBy: payerText,
          prathameshRatio: ratio,
          notes: cellString(row[7]),
        });
        validateExpense(expense);
        expenses.push(expense);
        expenseRecords[id] = { row: sheetRowNumber, values: row };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new FinanceError('invalid', `Expenses row ${sheetRowNumber}: ${msg}`);
      }
    }

    for (let i = 1; i < settlementRows.length; i += 1) {
      const cells = settlementRows[i];
      if (cells.every(cellIsEmpty)) continue;
      const row = SheetCodec.padded(cells, 5);
      const sheetRowNumber = i + 1;
      try {
        const id = cellString(row[0]);
        const payerText = cellString(row[2]);
        const amount = cellDecimal(row[3]);
        if (!id || settlementRecords[id] || !isMember(payerText) || !amount) {
          throw new FinanceError('invalid', 'Check the unique Settlement ID, payer, and amount.');
        }
        const settlement = createSettlement({
          id,
          date: SheetCodec.parseDate(row[1]),
          paidBy: payerText,
          amount: Money.paiseFromDecimal(amount),
          notes: cellString(row[4]),
        });
        validateSettlement(settlement);
        settlements.push(settlement);
        settlementRecords[id] = { row: sheetRowNumber, values: row };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new FinanceError('invalid', `Settlements row ${sheetRowNumber}: ${msg}`);
      }
    }

    const categorySet = new Set<string>();
    for (let i = 1; i < categoryRows.length; i += 1) {
      const first = categoryRows[i]?.[0];
      if (!first) continue;
      const trimmed = cellString(first).trim();
      if (trimmed) categorySet.add(trimmed);
    }
    for (const e of expenses) {
      categorySet.add(e.category);
    }

    const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));

    return {
      ledger: {
        expenses,
        settlements,
        categories,
        fetchedAt: new Date().toISOString(),
      },
      expenseRows: expenseRecords,
      settlementRows: settlementRecords,
    };
  },

  expenseToCells(expense: Expense): Cell[] {
    const ratio = new Decimal(expense.prathameshRatio);
    const isSplit = ratio.gt(0) && ratio.lt(1);
    return [
      { type: 'text', value: expense.id },
      { type: 'number', value: String(LedgerDate.serial(expense.date)) },
      { type: 'text', value: expense.category },
      { type: 'text', value: expense.title },
      { type: 'number', value: new Decimal(expense.amount).div(100).toString() },
      { type: 'text', value: expense.paidBy },
      { type: 'number', value: expense.prathameshRatio },
      { type: 'text', value: expense.notes },
      { type: 'boolean', value: isSplit },
      { type: 'number', value: expense.prathameshRatio },
    ];
  },

  settlementToCells(settlement: Settlement): Cell[] {
    return [
      { type: 'text', value: settlement.id },
      { type: 'number', value: String(LedgerDate.serial(settlement.date)) },
      { type: 'text', value: settlement.paidBy },
      { type: 'number', value: new Decimal(settlement.amount).div(100).toString() },
      { type: 'text', value: settlement.notes },
    ];
  },
};
