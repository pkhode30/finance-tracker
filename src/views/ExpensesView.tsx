import React, { useMemo, useState } from 'react';
import { Inbox, Search } from 'lucide-react';
import { Expense, LedgerDate, MEMBERS, Money } from '../core/models';
import { ExpenseRow, MonthSelector } from '../components/Common';
import { useAppStore } from '../state/AppStore';

export const ExpensesView: React.FC<{ onEdit: (expense: Expense) => void }> = ({ onEdit }) => {
  const { month, moveMonth, monthExpenses, ledger, member } = useAppStore();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [payer, setPayer] = useState('Everyone');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthExpenses.filter((e) => {
      if (category !== 'All categories' && e.category !== category) return false;
      if (payer !== 'Everyone' && e.paidBy !== payer) return false;
      if (q && !`${e.title} ${e.category} ${e.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [monthExpenses, category, payer, query]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const e of filtered) {
      const list = map.get(e.date);
      if (list) list.push(e);
      else map.set(e.date, [e]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => (a < b ? 1 : -1));
  }, [filtered]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, e) => sum + e.amount, 0),
    [filtered]
  );

  return (
    <div className="page-content">
      <MonthSelector month={month} onMove={moveMonth} />

      <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            className="muted"
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: 40 }}
            placeholder="Search expenses or notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search expenses or notes"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <select
            className="select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="All categories">All categories</option>
            {ledger.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={payer}
            onChange={(e) => setPayer(e.target.value)}
            aria-label="Filter by payer"
          >
            <option value="Everyone">Everyone</option>
            {MEMBERS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 14,
            paddingTop: 4,
          }}
        >
          <span className="muted">{filtered.length} expenses</span>
          <span className="tabular" style={{ fontWeight: 700 }}>
            {Money.formatted(filteredTotal)}
          </span>
        </div>
      </div>

      {groupedByDate.length === 0 ? (
        <div
          className="surface"
          style={{
            textAlign: 'center',
            padding: '36px 20px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <Inbox size={32} className="muted" />
          <div style={{ fontWeight: 700 }}>No expenses here</div>
          <div className="muted" style={{ fontSize: 14 }}>
            Try another month or filter, or add an expense with +.
          </div>
        </div>
      ) : (
        groupedByDate.map(([date, items]) => (
          <div key={date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="field-label" style={{ paddingLeft: 6 }}>
              {LedgerDate.formatDayLabel(date)}
            </div>
            <div className="surface-list">
              {items.map((expense, idx) => (
                <React.Fragment key={expense.id}>
                  <ExpenseRow expense={expense} member={member} onClick={() => onEdit(expense)} />
                  {idx < items.length - 1 && <div className="row-divider" />}
                </React.Fragment>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
