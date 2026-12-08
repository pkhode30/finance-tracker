import { describe, expect, it } from 'vitest';
import { createExpense, FinanceError, LedgerDate } from '../../core/models';
import {
  CATEGORY_HEADERS,
  EXPENSE_HEADERS,
  RawCell,
  SETTLEMENT_HEADERS,
} from '../../core/sheetCodec';
import { FetchLike, SheetsGateway } from '../sheetsGateway';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeFakeTransport(state: {
  expenses: RawCell[][];
  settlements: RawCell[][];
  categories: RawCell[][];
  formulaOverride?: RawCell[];
  failNextPost?: number;
}): FetchLike {
  return async (input, init) => {
    const url = new URL(input);
    const method = init?.method ?? 'GET';

    if (method === 'GET' && url.pathname.endsWith('/spreadsheets/sheet-123')) {
      return jsonResponse({
        sheets: [
          { properties: { title: 'Expenses', gridProperties: { rowCount: 100, columnCount: 10 } } },
          { properties: { title: 'Settlements', gridProperties: { rowCount: 100, columnCount: 5 } } },
          { properties: { title: 'Categories', gridProperties: { rowCount: 50, columnCount: 1 } } },
        ],
      });
    }

    if (method === 'GET' && url.pathname.endsWith('/values:batchGet')) {
      const render = url.searchParams.get('valueRenderOption');
      if (render === 'FORMULA') {
        const values = state.formulaOverride ?? state.expenses[1] ?? [];
        return jsonResponse({ valueRanges: [{ values: [values] }] });
      }
      return jsonResponse({
        valueRanges: [
          { values: state.expenses },
          { values: state.settlements },
          { values: state.categories },
        ],
      });
    }

    if (method === 'POST') {
      if (state.failNextPost) {
        const status = state.failNextPost;
        state.failNextPost = undefined;
        return jsonResponse({ error: { message: 'boom' } }, status);
      }
      const parsed = JSON.parse(String(init?.body ?? '{}'));
      if (url.pathname.includes(':append')) {
        const row = parsed.values[0] as RawCell[];
        if (url.pathname.includes('Expenses')) state.expenses.push(row);
        if (url.pathname.includes('Settlements')) state.settlements.push(row);
        return jsonResponse({ updates: { updatedRows: 1 } });
      }
      if (url.pathname.endsWith('/values:batchUpdate')) {
        const row = parsed.data[0].values[0] as RawCell[];
        const idx = state.expenses.findIndex((r, i) => i > 0 && r[0] === row[0]);
        if (idx > 0) state.expenses[idx] = row;
        return jsonResponse({ totalUpdatedRows: 1 });
      }
    }

    return jsonResponse({ error: { message: 'not found' } }, 404);
  };
}

describe('SheetsGateway', () => {
  const serial = LedgerDate.serial('2026-12-08');

  it('loads and saves a new expense, and avoids duplicate append on retry', async () => {
    const state = {
      expenses: [[...EXPENSE_HEADERS]] as RawCell[][],
      settlements: [[...SETTLEMENT_HEADERS]] as RawCell[][],
      categories: [[...CATEGORY_HEADERS], ['Food']] as RawCell[][],
    };
    const gw = new SheetsGateway('sheet-123', async () => 'tok', makeFakeTransport(state));
    const expense = createExpense({
      id: 'exp-new',
      date: '2026-12-08',
      category: 'Food',
      title: 'Biryani',
      amount: 65_000,
      paidBy: 'Prathamesh',
      prathameshRatio: '0.5',
    });

    const snap = await gw.saveExpense(expense);
    expect(snap.ledger.expenses).toHaveLength(1);
    expect(state.expenses).toHaveLength(2);

    // Retrying same expense ID with identical fields does not duplicate.
    const retrySnap = await gw.saveExpense(expense);
    expect(retrySnap.ledger.expenses).toHaveLength(1);
    expect(state.expenses).toHaveLength(2);
  });

  it('refuses to overwrite a formula-bearing expense row', async () => {
    const state = {
      expenses: [
        [...EXPENSE_HEADERS],
        ['exp-1', serial, 'Food', 'Lunch', 500, 'Prathamesh', 0.5, '', true, 0.5],
      ] as RawCell[][],
      settlements: [[...SETTLEMENT_HEADERS]] as RawCell[][],
      categories: [[...CATEGORY_HEADERS], ['Food']] as RawCell[][],
      formulaOverride: ['exp-1', serial, 'Food', 'Lunch', '=250+250', 'Prathamesh', 0.5, '', true, 0.5] as RawCell[],
    };
    const gw = new SheetsGateway('sheet-123', async () => 'tok', makeFakeTransport(state));
    const initial = await gw.load();
    const updated = { ...initial.ledger.expenses[0], amount: 60_000 };

    await expect(
      gw.saveExpense(updated, initial.expenseRows['exp-1'])
    ).rejects.toThrow(/contains a formula/i);
  });

  it('detects stale edit conflicts when sheet row changed', async () => {
    const state = {
      expenses: [
        [...EXPENSE_HEADERS],
        ['exp-1', serial, 'Food', 'Lunch', 500, 'Prathamesh', 0.5, '', true, 0.5],
      ] as RawCell[][],
      settlements: [[...SETTLEMENT_HEADERS]] as RawCell[][],
      categories: [[...CATEGORY_HEADERS], ['Food']] as RawCell[][],
    };
    const gw = new SheetsGateway('sheet-123', async () => 'tok', makeFakeTransport(state));
    const initial = await gw.load();

    // Another user edits row 2 in the sheet.
    state.expenses[1][4] = 999;

    const updated = { ...initial.ledger.expenses[0], amount: 60_000 };
    await expect(gw.saveExpense(updated, initial.expenseRows['exp-1'])).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('maps 403 SERVICE_DISABLED and 500 POST to specific FinanceErrors', async () => {
    const disabledGw = new SheetsGateway(
      'sheet-123',
      async () => 'tok',
      async () =>
        jsonResponse(
          { error: { details: [{ domain: 'googleapis.com', reason: 'SERVICE_DISABLED' }] } },
          403
        )
    );
    await expect(disabledGw.load()).rejects.toMatchObject({ code: 'sheetsAPIDisabled' });

    const state = {
      expenses: [[...EXPENSE_HEADERS]] as RawCell[][],
      settlements: [[...SETTLEMENT_HEADERS]] as RawCell[][],
      categories: [[...CATEGORY_HEADERS], ['Food']] as RawCell[][],
      failNextPost: 500,
    };
    const gw = new SheetsGateway('sheet-123', async () => 'tok', makeFakeTransport(state));
    const expense = createExpense({
      id: 'exp-500',
      date: '2026-12-08',
      category: 'Food',
      title: 'Tea',
      amount: 10_000,
      paidBy: 'Sheetal',
      prathameshRatio: '0.5',
    });
    await expect(gw.saveExpense(expense)).rejects.toBeInstanceOf(FinanceError);
    await expect(gw.saveExpense(expense)).resolves.toBeDefined();
  });
});
