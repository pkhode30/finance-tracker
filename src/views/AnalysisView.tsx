import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, PieChart as PieIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { Expense, expenseShare, LedgerDate, Money, otherMember } from '../core/models';
import { CategoryBadge, ExpenseRow, ModalSheet, MonthSelector } from '../components/Common';
import { useAppStore } from '../state/AppStore';
import { categoryColor } from '../theme';

type Perspective = 'Household' | 'My share' | 'Partner';

interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
}

export const AnalysisView: React.FC<{ onEdit: (expense: Expense) => void }> = ({ onEdit }) => {
  const { month, moveMonth, monthExpenses, member } = useAppStore();
  const [perspective, setPerspective] = useState<Perspective>('Household');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [drilldownCategory, setDrilldownCategory] = useState<string | null>(null);

  const other = otherMember(member);

  useEffect(() => {
    setSelectedCategory(null);
  }, [month, perspective]);

  const valueFor = (expense: Expense): number => {
    if (perspective === 'My share') return expenseShare(expense, member);
    if (perspective === 'Partner') return expenseShare(expense, other);
    return expense.amount;
  };

  const totals = useMemo<CategoryTotal[]>(() => {
    const map = new Map<string, { amount: number; count: number }>();
    for (const e of monthExpenses) {
      const v = valueFor(e);
      if (v <= 0) continue;
      const cur = map.get(e.category) ?? { amount: 0, count: 0 };
      cur.amount += v;
      cur.count += 1;
      map.set(e.category, cur);
    }
    return Array.from(map.entries())
      .map(([category, info]) => ({ category, amount: info.amount, count: info.count }))
      .sort((a, b) => b.amount - a.amount);
  }, [monthExpenses, perspective, member, other]);

  const total = useMemo(() => totals.reduce((sum, item) => sum + item.amount, 0), [totals]);
  const selected = totals.find((t) => t.category === selectedCategory) ?? null;

  const drilldownExpenses = useMemo(() => {
    if (!drilldownCategory) return [];
    return monthExpenses.filter((e) => e.category === drilldownCategory && valueFor(e) > 0);
  }, [drilldownCategory, monthExpenses, perspective, member, other]);

  return (
    <div className="page-content">
      <MonthSelector month={month} onMove={moveMonth} />

      <div
        className="segmented"
        style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}
        role="tablist"
        aria-label="Spending perspective"
      >
        {(['Household', 'My share', 'Partner'] as Perspective[]).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={perspective === p}
            className={perspective === p ? 'active' : undefined}
            onClick={() => setPerspective(p)}
          >
            {p === 'Partner' ? other : p}
          </button>
        ))}
      </div>

      {totals.length === 0 ? (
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
          <PieIcon size={32} className="muted" />
          <div style={{ fontWeight: 700 }}>Your spending, at a glance</div>
          <div className="muted" style={{ fontSize: 14 }}>
            Add expenses for this month to see your category breakdown.
          </div>
        </div>
      ) : (
        <>
          <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>Where it went</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                Tap a slice to take a closer look.
              </div>
            </div>

            <div style={{ position: 'relative', width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={totals}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius="68%"
                    outerRadius="92%"
                    paddingAngle={2}
                    cornerRadius={5}
                    stroke="none"
                    onClick={(entry: CategoryTotal) => {
                      setSelectedCategory((prev) =>
                        prev === entry.category ? null : entry.category
                      );
                    }}
                  >
                    {totals.map((item) => (
                      <Cell
                        key={item.category}
                        fill={categoryColor(item.category)}
                        fillOpacity={
                          selected === null || selected.category === item.category ? 1 : 0.35
                        }
                        style={{ cursor: 'pointer', outline: 'none' }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  textAlign: 'center',
                  padding: '0 44px',
                }}
              >
                <span className="muted" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em' }}>
                  {selected ? selected.category : 'TOTAL SPENT'}
                </span>
                <span className="tabular" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {Money.formatted(selected ? selected.amount : total)}
                </span>
              </div>
            </div>

            <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
              {perspective === 'Partner' ? `${other}’s share` : perspective} ·{' '}
              {LedgerDate.formatMonthLabel(month)}
              <br />
              Repayments are excluded.
            </div>
          </div>

          <div className="section-header">
            <h2>By category</h2>
            <span className="muted" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em' }}>
              AMOUNT / SHARE
            </span>
          </div>

          <div className="surface-list">
            {totals.map((item, idx) => {
              const pct = total > 0 ? ((item.amount / total) * 100).toFixed(1) : '0.0';
              return (
                <React.Fragment key={item.category}>
                  <button
                    type="button"
                    className="expense-row-btn"
                    onClick={() => setDrilldownCategory(item.category)}
                  >
                    <CategoryBadge category={item.category} />
                    <div className="expense-row-main">
                      <div className="expense-row-title">{item.category}</div>
                      <div className="expense-row-sub">
                        {item.count} expense{item.count === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="expense-row-amounts tabular">
                      <div className="expense-row-total">{Money.formatted(item.amount)}</div>
                      <div className="expense-row-share">{pct}%</div>
                    </div>
                    <ChevronRight size={16} className="muted" />
                  </button>
                  {idx < totals.length - 1 && <div className="row-divider" />}
                </React.Fragment>
              );
            })}
          </div>
        </>
      )}

      {drilldownCategory && (
        <ModalSheet
          title={drilldownCategory}
          closeLabel="Done"
          onClose={() => setDrilldownCategory(null)}
        >
          <div className="surface-list">
            {drilldownExpenses.map((expense, idx) => (
              <React.Fragment key={expense.id}>
                <ExpenseRow
                  expense={expense}
                  member={member}
                  onClick={() => {
                    setDrilldownCategory(null);
                    onEdit(expense);
                  }}
                />
                {idx < drilldownExpenses.length - 1 && <div className="row-divider" />}
              </React.Fragment>
            ))}
          </div>
        </ModalSheet>
      )}
    </div>
  );
};
