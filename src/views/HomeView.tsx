import React from 'react';
import { ArrowLeftRight, ArrowUpRight, Check, Leaf, RefreshCw } from 'lucide-react';
import { Expense, Money, netForPrathamesh, otherMember } from '../core/models';
import { ExpenseRow, MonthSelector, PrimaryButton } from '../components/Common';
import { useAppStore } from '../state/AppStore';

export const HomeView: React.FC<{
  onAdd: () => void;
  onEdit: (expense: Expense) => void;
}> = ({ onAdd, onEdit }) => {
  const {
    member,
    month,
    moveMonth,
    hasLoaded,
    isBusy,
    refresh,
    monthTotal,
    monthShare,
    monthExpenses,
    ledger,
  } = useAppStore();

  const other = otherMember(member);
  const net = netForPrathamesh(ledger);
  const personalNet = member === 'Prathamesh' ? net : -net;
  const recent = monthExpenses.slice(0, 5);

  return (
    <div className="page-content">
      <div>
        <h1 style={{ margin: '0 0 4px', fontSize: 24, fontWeight: 700 }}>Hi, {member}</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15 }}>
          A shared view of your everyday.
        </p>
      </div>

      <MonthSelector month={month} onMove={moveMonth} />

      {!hasLoaded ? (
        <div className="surface" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
          <RefreshCw size={32} className="muted" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>Let’s connect your sheet</div>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>
              Refresh to load expenses and balances.
            </div>
          </div>
          <PrimaryButton title="Refresh" icon="refresh" busy={isBusy} onClick={() => void refresh()} />
        </div>
      ) : (
        <>
          <div className="hero-card">
            <div className="hero-kicker">
              <span>HOUSEHOLD SPENDING</span>
              <ArrowUpRight size={16} />
            </div>
            <div className="hero-amount tabular">{Money.formatted(monthTotal)}</div>
            <div className="hero-divider" />
            <div className="hero-metrics">
              <div>
                <div className="hero-metric-label">Your share</div>
                <div className="hero-metric-value tabular">{Money.formatted(monthShare)}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="hero-metric-label">{other}’s share</div>
                <div className="hero-metric-value tabular">
                  {Money.formatted(monthTotal - monthShare)}
                </div>
              </div>
            </div>
          </div>

          <div className="surface" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {personalNet === 0 ? <Check size={20} /> : <ArrowLeftRight size={20} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>
                {personalNet === 0
                  ? 'All settled up'
                  : personalNet > 0
                  ? `${other} owes you`
                  : `You owe ${other}`}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                Across all months · includes repayments
              </div>
            </div>
            <div className="tabular" style={{ fontSize: 17, fontWeight: 700, color: 'var(--accent)' }}>
              {Money.formatted(Math.abs(personalNet))}
            </div>
          </div>

          <PrimaryButton title="Add an expense" icon="plus" onClick={onAdd} />

          <div className="section-header">
            <h2>Recent expenses</h2>
            <span className="muted" style={{ fontSize: 12 }}>
              {monthExpenses.length} this month
            </span>
          </div>

          {recent.length === 0 ? (
            <div className="surface">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <Leaf size={18} style={{ color: 'var(--accent)' }} />
                <span>A fresh month</span>
              </div>
              <p className="muted" style={{ margin: '8px 0 0', fontSize: 14 }}>
                Add your first expense to start seeing the picture.
              </p>
            </div>
          ) : (
            <div className="surface-list">
              {recent.map((expense, idx) => (
                <React.Fragment key={expense.id}>
                  <ExpenseRow expense={expense} member={member} onClick={() => onEdit(expense)} />
                  {idx < recent.length - 1 && <div className="row-divider" />}
                </React.Fragment>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
