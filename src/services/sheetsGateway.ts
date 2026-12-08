import {
  Expense,
  expensesEqual,
  FinanceError,
  Settlement,
  settlementsEqual,
  validateExpense,
  validateSettlement,
} from '../core/models';
import {
  Cell,
  cellsEqual,
  cellString,
  cellToRaw,
  RawCell,
  rawToCell,
  SheetCodec,
  SheetRecord,
  SheetSnapshot,
} from '../core/sheetCodec';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface SheetMetadataResponse {
  sheets?: Array<{
    properties: {
      title: string;
      gridProperties: {
        rowCount: number;
        columnCount: number;
      };
    };
  }>;
}

interface BatchValuesResponse {
  valueRanges?: Array<{
    range?: string;
    values?: RawCell[][];
  }>;
}

interface GoogleErrorEnvelope {
  error?: {
    details?: Array<{
      reason?: string;
      domain?: string;
    }>;
  };
}

/**
 * Direct Google Sheets API v4 gateway with strict parity to FinanceCore/SheetsGateway.swift.
 * All writes are explicit. A failed POST is never automatically repeated.
 */
export class SheetsGateway {
  private readonly spreadsheetId: string;
  private readonly getToken: () => Promise<string>;
  private readonly transport: FetchLike;
  private isWriting = false;

  constructor(
    spreadsheetId: string,
    getToken: () => Promise<string>,
    transport: FetchLike = (input, init) => fetch(input, init)
  ) {
    this.spreadsheetId = spreadsheetId;
    this.getToken = getToken;
    this.transport = transport;
  }

  async load(): Promise<SheetSnapshot> {
    const metadata = await this.get<SheetMetadataResponse>('', [
      ['fields', 'sheets.properties(title,gridProperties)'],
    ]);
    const tabs = metadata.sheets ?? [];
    const requiredTabs: Array<[string, number, string]> = [
      ['Expenses', 10, 'J'],
      ['Settlements', 5, 'E'],
      ['Categories', 1, 'A'],
    ];
    const query: Array<[string, string]> = [];

    for (const [name, columns, lastColumn] of requiredTabs) {
      const prop = tabs.find((t) => t.properties.title === name)?.properties;
      if (!prop || prop.gridProperties.columnCount < columns) {
        throw new FinanceError(
          'invalid',
          `The sheet must contain the ${name} tab with its original columns.`
        );
      }
      if (prop.gridProperties.rowCount > 20_000) {
        throw new FinanceError(
          'invalid',
          `The ${name} tab exceeds the 20,000-row limit of this version. Sync stopped to avoid showing incomplete totals.`
        );
      }
      query.push(['ranges', `'${name}'!A1:${lastColumn}${prop.gridProperties.rowCount}`]);
    }

    query.push(['valueRenderOption', 'UNFORMATTED_VALUE']);
    query.push(['dateTimeRenderOption', 'SERIAL_NUMBER']);

    const result = await this.get<BatchValuesResponse>('/values:batchGet', query);
    const valueRanges = result.valueRanges ?? [];
    if (valueRanges.length !== 3) {
      throw new FinanceError('network', 'Google returned an incomplete sheet. Please refresh.');
    }

    return SheetCodec.snapshot(
      valueRanges[0].values ?? [],
      valueRanges[1].values ?? [],
      valueRanges[2].values ?? []
    );
  }

  async saveExpense(expense: Expense, original?: SheetRecord): Promise<SheetSnapshot> {
    if (this.isWriting) {
      throw new FinanceError('network', 'Another save is in progress. Please wait.');
    }
    this.isWriting = true;
    try {
      validateExpense(expense);
      const latest = await this.load();
      const current = latest.ledger.expenses.find((e) => e.id === expense.id);

      if (current) {
        // Handles a previous write whose response was lost.
        if (expensesEqual(current, expense)) {
          return latest;
        }
        const record = latest.expenseRows[expense.id];
        if (!original || !record || !cellsEqual(record.values, original.values)) {
          throw new FinanceError('conflict');
        }
        const range = `'Expenses'!A${record.row}:J${record.row}`;
        await this.verifyEditable(range, record.values);
        await this.update(range, SheetCodec.expenseToCells(expense));
      } else {
        if (original) {
          throw new FinanceError('missing');
        }
        await this.append('Expenses', 'J', SheetCodec.expenseToCells(expense));
      }

      try {
        const confirmed = await this.load();
        const saved = confirmed.ledger.expenses.find((e) => e.id === expense.id);
        if (!saved || !expensesEqual(saved, expense)) {
          throw new FinanceError('uncertainSave');
        }
        return confirmed;
      } catch {
        throw new FinanceError('uncertainSave');
      }
    } finally {
      this.isWriting = false;
    }
  }

  async saveSettlement(settlement: Settlement): Promise<SheetSnapshot> {
    if (this.isWriting) {
      throw new FinanceError('network', 'Another save is in progress. Please wait.');
    }
    this.isWriting = true;
    try {
      validateSettlement(settlement);
      const latest = await this.load();
      const existing = latest.ledger.settlements.find((s) => s.id === settlement.id);
      if (existing) {
        if (!settlementsEqual(existing, settlement)) {
          throw new FinanceError('conflict');
        }
        return latest;
      }

      await this.append('Settlements', 'E', SheetCodec.settlementToCells(settlement));

      try {
        const confirmed = await this.load();
        const saved = confirmed.ledger.settlements.find((s) => s.id === settlement.id);
        if (!saved || !settlementsEqual(saved, settlement)) {
          throw new FinanceError('uncertainSave');
        }
        return confirmed;
      } catch {
        throw new FinanceError('uncertainSave');
      }
    } finally {
      this.isWriting = false;
    }
  }

  private async verifyEditable(range: string, expected: Cell[]): Promise<void> {
    const response = await this.get<BatchValuesResponse>('/values:batchGet', [
      ['ranges', range],
      ['valueRenderOption', 'FORMULA'],
    ]);
    const rawValues = response.valueRanges?.[0]?.values?.[0] ?? [];
    const values = rawValues.map(rawToCell);
    if (values.some((c) => cellString(c).startsWith('='))) {
      throw new FinanceError(
        'invalid',
        'This expense contains a formula. Edit it in Google Sheets so the formula is preserved.'
      );
    }
    if (!cellsEqual(SheetCodec.padded(values, expected.length), expected)) {
      throw new FinanceError('conflict');
    }
  }

  private async append(tab: string, lastColumn: string, values: Cell[]): Promise<void> {
    const range = `'${tab}'!A:${lastColumn}`;
    const encodedRange = encodeURIComponent(range);
    await this.request(
      `/values/${encodedRange}:append`,
      'POST',
      [
        ['valueInputOption', 'RAW'],
        ['insertDataOption', 'INSERT_ROWS'],
      ],
      JSON.stringify({ range, values: [values.map(cellToRaw)] })
    );
  }

  private async update(range: string, values: Cell[]): Promise<void> {
    await this.request(
      '/values:batchUpdate',
      'POST',
      [],
      JSON.stringify({
        valueInputOption: 'RAW',
        data: [{ range, values: [values.map(cellToRaw)] }],
      })
    );
  }

  private async get<T>(path: string, query: Array<[string, string]>): Promise<T> {
    const text = await this.request(path, 'GET', query);
    return JSON.parse(text) as T;
  }

  private async request(
    path: string,
    method: 'GET' | 'POST',
    query: Array<[string, string]> = [],
    body?: string
  ): Promise<string> {
    const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}${path}`);
    for (const [k, v] of query) {
      url.searchParams.append(k, v);
    }

    const token = await this.getToken();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25_000);

    let response: Response;
    try {
      response = await this.transport(url.toString(), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body,
        signal: controller.signal,
      });
    } catch {
      if (method === 'POST') {
        throw new FinanceError('uncertainSave');
      }
      throw new FinanceError(
        'network',
        'Could not reach Google Sheets. Check your connection and try again. Your last synced data is still available.'
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const text = await response.text();
    if (response.status >= 200 && response.status < 300) {
      return text;
    }
    if (response.status === 401) {
      throw new FinanceError('signedOut');
    }
    if (response.status === 403) {
      throw this.permissionError(text);
    }
    if (response.status === 404) {
      throw new FinanceError(
        'invalid',
        'The spreadsheet could not be found or is not shared with this account.'
      );
    }
    if (response.status === 429) {
      throw new FinanceError(
        'network',
        'Google is receiving too many requests. Wait a moment, then refresh or retry the save.'
      );
    }
    if (response.status >= 500 && response.status <= 599 && method === 'POST') {
      throw new FinanceError('uncertainSave');
    }
    throw new FinanceError(
      'network',
      `Google Sheets could not complete the request (${response.status}). Please try again.`
    );
  }

  private permissionError(text: string): FinanceError {
    try {
      const envelope = JSON.parse(text) as GoogleErrorEnvelope;
      const reasons = new Set(
        (envelope.error?.details ?? [])
          .filter((d) => d.domain === 'googleapis.com' && typeof d.reason === 'string')
          .map((d) => d.reason as string)
      );
      if (reasons.has('SERVICE_DISABLED')) return new FinanceError('sheetsAPIDisabled');
      if (reasons.has('ACCESS_TOKEN_SCOPE_INSUFFICIENT')) return new FinanceError('sheetsScopeMissing');
      if (reasons.has('RATE_LIMIT_EXCEEDED')) {
        return new FinanceError(
          'network',
          'Google’s request limit was reached. Wait a moment, then tap Refresh.'
        );
      }
    } catch {
      // Ignore parse failure and fall through to forbidden.
    }
    return new FinanceError('forbidden');
  }
}
