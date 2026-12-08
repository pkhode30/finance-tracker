import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import {
  createExpense,
  createSettlement,
  demoLedger,
  expenseShare,
  FinanceError,
  LedgerDate,
  memberFromEmail,
  Money,
  netForPrathamesh,
} from '../models';
import {
  CATEGORY_HEADERS,
  EXPENSE_HEADERS,
  SETTLEMENT_HEADERS,
  SheetCodec,
} from '../sheetCodec';

describe('Money', () => {
  it('parses paise and rejects invalid inputs', () => {
    expect(Money.paiseFromText('1000.01')).toBe(100_001);
    expect(Money.paiseFromText('0', true)).toBe(0);
    expect(() => Money.paiseFromText('0', false)).toThrow(FinanceError);
    expect(() => Money.paiseFromText('1.005')).toThrow(FinanceError);
    expect(() => Money.paiseFromText('-10')).toThrow(FinanceError);
  });

  it('rounds Prathamesh share half-up and gives remainder to Sheetal', () => {
    const expense = createExpense({
      id: 'e1',
      date: '2026-12-08',
      category: 'Food',
      title: 'Coffee',
      amount: 101, // ₹1.01
      paidBy: 'Prathamesh',
      prathameshRatio: '0.5',
    });
    expect(expenseShare(expense, 'Prathamesh')).toBe(51);
    expect(expenseShare(expense, 'Sheetal')).toBe(50);
  });

  it('preserves exact amount splits with 12 decimal place ratios', () => {
    const total = 100_001; // ₹1,000.01
    const first = 70_001; // ₹700.01
    const ratio = new Decimal(first).div(total);
    const expense = createExpense({
      id: 'e2',
      date: '2026-12-08',
      category: 'Food',
      title: 'Split meal',
      amount: total,
      paidBy: 'Prathamesh',
      prathameshRatio: ratio,
    });
    expect(expenseShare(expense, 'Prathamesh')).toBe(70_001);
    expect(expenseShare(expense, 'Sheetal')).toBe(30_000);
  });

  it('formats INR with Indian grouping and omits .00 on whole rupees', () => {
    expect(Money.formatted(2_400_000)).toBe('₹24,000');
    expect(Money.formatted(100_001)).toBe('₹1,000.01');
  });
});

describe('LedgerDate', () => {
  it('round-trips spreadsheet serial numbers accurately', () => {
    const serial = LedgerDate.serial('2026-12-08');
    expect(LedgerDate.fromSerial(serial)).toBe('2026-12-08');
    expect(LedgerDate.serial('1899-12-31')).toBe(1);
    expect(LedgerDate.fromSerial(1)).toBe('1899-12-31');
  });

  it('parses YYYY-MM-DD and d MMM yyyy and rejects invalid dates', () => {
    expect(LedgerDate.parse('2026-12-08')).toBe('2026-12-08');
    expect(LedgerDate.parse('8 Dec 2026')).toBe('2026-12-08');
    expect(LedgerDate.parse('2026-02-30')).toBeNull();
  });

  it('moves months across year boundaries', () => {
    expect(LedgerDate.moveMonth('2026-01', -1)).toBe('2025-12');
    expect(LedgerDate.moveMonth('2026-12', 1)).toBe('2027-01');
  });
});

describe('Balance & Demo Ledger', () => {
  it('computes net balance including expenses and repayments', () => {
    const ledger = demoLedger('2026-12');
    // Demo total:
    // Our place: 2,400,000 paid P, P share 60% = 1,440,000 -> +960,000
    // Weekly groceries: 245,000 paid S, P share 50% = 122,500 -> -122,500
    // Dinner: 128,000 paid P, P share 50% = 64,000 -> +64,000
    // Internet: 99,900 paid S, P share 50% = 49,950 -> -49,950
    // Weekend cab: 45,000 paid P, P share 50% = 22,500 -> +22,500
    // Sum = 874,050? Wait: 960,000 - 122,500 + 64,000 - 49,950 + 22,500 = 874,050 paise (₹8,740.50)
    expect(netForPrathamesh(ledger)).toBe(874_050);

    // Sheetal repays ₹300 -> reduces what Sheetal owes Prathamesh by 30,000 paise
    ledger.settlements.push(
      createSettlement({
        id: 's1',
        date: '2026-12-08',
        paidBy: 'Sheetal',
        amount: 30_000,
      })
    );
    expect(netForPrathamesh(ledger)).toBe(844_050);
  });

  it('matches configured household emails case-insensitively', () => {
    expect(memberFromEmail('PrathameshKhode@gmail.com')).toBe('Prathamesh');
    expect(memberFromEmail('gupta.sheetal2015@gmail.com')).toBe('Sheetal');
    expect(memberFromEmail('other@example.com')).toBeNull();
  });
});

describe('SheetCodec', () => {
  it('decodes valid snapshot and round-trips expense cells', () => {
    const serial = LedgerDate.serial('2026-12-08');
    const snap = SheetCodec.snapshot(
      [
        [...EXPENSE_HEADERS],
        ['exp-1', serial, 'Food', 'Lunch', 500.5, 'Prathamesh', 0.5, 'Yum', true, 0.5],
      ],
      [
        [...SETTLEMENT_HEADERS],
        ['set-1', serial, 'Sheetal', 250, 'UPI'],
      ],
      [[...CATEGORY_HEADERS], ['Food'], ['Travel']]
    );

    expect(snap.ledger.expenses).toHaveLength(1);
    expect(snap.ledger.expenses[0].amount).toBe(50_050);
    expect(snap.ledger.settlements).toHaveLength(1);
    expect(snap.ledger.categories).toEqual(['Food', 'Travel']);
    expect(snap.expenseRows['exp-1'].row).toBe(2);
  });

  it('rejects modified headers and duplicate IDs', () => {
    expect(() =>
      SheetCodec.snapshot(
        [['Wrong Header']],
        [[...SETTLEMENT_HEADERS]],
        [[...CATEGORY_HEADERS]]
      )
    ).toThrow(/columns have changed/i);

    const serial = LedgerDate.serial('2026-12-08');
    expect(() =>
      SheetCodec.snapshot(
        [
          [...EXPENSE_HEADERS],
          ['dup-1', serial, 'Food', 'A', 100, 'Prathamesh', 0.5, '', true, 0.5],
          ['dup-1', serial, 'Food', 'B', 200, 'Sheetal', 0.5, '', true, 0.5],
        ],
        [[...SETTLEMENT_HEADERS]],
        [[...CATEGORY_HEADERS]]
      )
    ).toThrow(/Duplicate Expense ID/i);
  });
});
