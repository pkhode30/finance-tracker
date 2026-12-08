import Decimal from 'decimal.js';
import React, { useMemo, useState } from 'react';
import {
  createExpense,
  Expense,
  expenseShare,
  FinanceError,
  generateId,
  LedgerDate,
  Member,
  MEMBERS,
  Money,
  validateExpense,
} from '../core/models';
import { SheetRecord } from '../core/sheetCodec';
import { ModalSheet, PrimaryButton } from '../components/Common';
import { useAppStore } from '../state/AppStore';

type SplitMode = 'Equal' | 'Percent' | 'Amounts' | 'Personal';
const SPLIT_MODES: SplitMode[] = ['Equal', 'Percent', 'Amounts', 'Personal'];

export interface ExpenseContext {
  expense?: Expense;
  original?: SheetRecord;
}

export const ExpenseEditor: React.FC<{
  context: ExpenseContext;
  onClose: () => void;
}> = ({ context, onClose }) => {
  const { ledger, member, isDemo, isBusy, saveExpense } = useAppStore();
  const existing = context.expense;

  // Keep a single stable UUID for the lifetime of this open form (prevents duplicate appends on retry).
  const [id] = useState<string>(() => existing?.id ?? generateId());
  const [title, setTitle] = useState<string>(() => existing?.title ?? '');
  const [amount, setAmount] = useState<string>(() => (existing ? Money.text(existing.amount) : ''));
  const [date, setDate] = useState<string>(() => existing?.date ?? LedgerDate.todayIST());
  const [category, setCategory] = useState<string>(() => existing?.category ?? '');
  const [paidBy, setPaidBy] = useState<Member>(() => existing?.paidBy ?? member);

  const initialRatio = existing ? new Decimal(existing.prathameshRatio) : new Decimal('0.5');
  const [split, setSplit] = useState<SplitMode>(() => {
    if (!existing) return 'Equal';
    if (initialRatio.eq(0) || initialRatio.eq(1)) return 'Personal';
    if (initialRatio.eq('0.5')) return 'Equal';
    return 'Percent';
  });
  const [percentage, setPercentage] = useState<string>(() => initialRatio.mul(100).toString());
  const [exactAmount, setExactAmount] = useState<string>(() =>
    existing ? Money.text(expenseShare(existing, 'Prathamesh')) : ''
  );
  const [personalOwner, setPersonalOwner] = useState<Member>(() =>
    existing ? (initialRatio.eq(0) ? 'Sheetal' : 'Prathamesh') : member
  );
  const [notes, setNotes] = useState<string>(() => existing?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const buildExpense = (): Expense => {
    const total = Money.paiseFromText(amount);
    let ratio: Decimal;
    switch (split) {
      case 'Equal':
        ratio = new Decimal('0.5');
        break;
      case 'Percent': {
        const cleaned = percentage.trim();
        if (!/^\d+(\.\d{1,12})?$/.test(cleaned)) {
          throw new FinanceError('invalid', 'Use a percentage between 0 and 100.');
        }
        const val = new Decimal(cleaned);
        if (val.lt(0) || val.gt(100)) {
          throw new FinanceError('invalid', 'Use a percentage between 0 and 100.');
        }
        ratio = val.div(100);
        break;
      }
      case 'Amounts': {
        const first = Money.paiseFromText(exactAmount, true);
        if (first > total) {
          throw new FinanceError('invalid', 'A share cannot exceed the total expense.');
        }
        ratio = new Decimal(first).div(total);
        break;
      }
      case 'Personal':
        ratio = new Decimal(personalOwner === 'Prathamesh' ? 1 : 0);
        break;
    }

    const expense = createExpense({
      id,
      date,
      category,
      title: title.trim(),
      amount: total,
      paidBy,
      prathameshRatio: ratio,
      notes,
    });
    validateExpense(expense);
    return expense;
  };

  const draft = useMemo(() => {
    try {
      const total = Money.paiseFromText(amount);
      let ratio: Decimal;
      if (split === 'Equal') ratio = new Decimal('0.5');
      else if (split === 'Personal') ratio = new Decimal(personalOwner === 'Prathamesh' ? 1 : 0);
      else if (split === 'Percent') {
        const cleaned = percentage.trim();
        if (!/^\d+(\.\d{1,12})?$/.test(cleaned)) return null;
        const val = new Decimal(cleaned);
        if (val.lt(0) || val.gt(100)) return null;
        ratio = val.div(100);
      } else {
        const first = Money.paiseFromText(exactAmount, true);
        if (first > total) return null;
        ratio = new Decimal(first).div(total);
      }
      return createExpense({
        id,
        date,
        category: category || 'Other',
        title: title || 'Draft',
        amount: total,
        paidBy,
        prathameshRatio: ratio,
        notes,
      });
    } catch {
      return null;
    }
  }, [id, amount, split, percentage, exactAmount, personalOwner, date, category, title, paidBy, notes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let expense: Expense;
    try {
      expense = buildExpense();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Check the form fields.');
      return;
    }

    setSaving(true);
    try {
      await saveExpense(expense, context.original);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      title={existing ? 'Edit expense' : 'New expense'}
      onClose={onClose}
      disableClose={saving}
    >
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field-label">The expense</div>
          <div className="amount-input-wrap">
            <span className="amount-currency">₹</span>
            <input
              type="text"
              inputMode="decimal"
              className="amount-input tabular"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Expense amount in rupees"
              autoFocus={!existing}
            />
          </div>
          <input
            type="text"
            className="input"
            placeholder="What was it for?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Description"
          />
        </div>

        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="expense-category">
              Category
            </label>
            <select
              id="expense-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Choose a category</option>
              {ledger.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="expense-date">
                Date (IST)
              </label>
              <input
                id="expense-date"
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="expense-payer">
                Paid by
              </label>
              <select
                id="expense-payer"
                className="select"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value as Member)}
              >
                {MEMBERS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-label">How should we split it?</div>
          <div
            className="segmented"
            style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}
            role="tablist"
            aria-label="Split type"
          >
            {SPLIT_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={split === m}
                className={split === m ? 'active' : undefined}
                onClick={() => setSplit(m)}
              >
                {m}
              </button>
            ))}
          </div>

          {split === 'Equal' && (
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              Half each. Nice and simple.
            </p>
          )}

          {split === 'Percent' && (
            <div className="field-group">
              <label className="field-label" htmlFor="split-pct">
                Prathamesh’s share (%)
              </label>
              <input
                id="split-pct"
                type="text"
                inputMode="decimal"
                className="input tabular"
                value={percentage}
                onChange={(e) => setPercentage(e.target.value)}
                placeholder="50"
              />
            </div>
          )}

          {split === 'Amounts' && (
            <div className="field-group">
              <label className="field-label" htmlFor="split-exact">
                Prathamesh’s amount (₹)
              </label>
              <input
                id="split-exact"
                type="text"
                inputMode="decimal"
                className="input tabular"
                value={exactAmount}
                onChange={(e) => setExactAmount(e.target.value)}
                placeholder="0.00"
              />
              <span className="muted" style={{ fontSize: 12 }}>
                Sheetal’s amount is the remainder.
              </span>
            </div>
          )}

          {split === 'Personal' && (
            <div className="field-group">
              <label className="field-label" htmlFor="split-owner">
                Entire expense belongs to
              </label>
              <select
                id="split-owner"
                className="select"
                value={personalOwner}
                onChange={(e) => setPersonalOwner(e.target.value as Member)}
              >
                {MEMBERS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          {draft && (
            <div
              style={{
                borderTop: '1px solid var(--divider)',
                paddingTop: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              {MEMBERS.map((m) => (
                <div
                  key={m}
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}
                >
                  <span>{m}</span>
                  <span className="tabular" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {Money.formatted(expenseShare(draft, m))}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Shares always add up to the total. Any remaining paise goes to Sheetal’s share.
          </p>
        </div>

        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label className="field-label" htmlFor="expense-notes">
            Notes
          </label>
          <textarea
            id="expense-notes"
            className="textarea"
            rows={3}
            placeholder="Optional details"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {formError && <div className="error-box">{formError}</div>}

        <PrimaryButton
          type="submit"
          title={existing ? 'Save changes' : 'Add expense'}
          icon="check"
          busy={saving}
          disabled={isBusy}
        />

        <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: 'center' }}>
          {isDemo
            ? 'Demo only. This will not change your Google Sheet.'
            : 'Saves to your shared sheet. Internet required. Close this form to discard unsaved changes.'}
        </p>
      </form>
    </ModalSheet>
  );
};
