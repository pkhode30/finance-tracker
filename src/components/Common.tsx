import React from 'react';
import {
  ArrowLeftRight,
  Cat,
  ChevronLeft,
  ChevronRight,
  Home,
  LayoutGrid,
  Loader2,
  Plus,
  ShoppingBag,
  ShoppingBasket,
  TrainFront,
  Utensils,
  Wrench,
  Zap,
} from 'lucide-react';
import { Expense, expenseShare, LedgerDate, Member, Money } from '../core/models';
import { categoryColor } from '../theme';

export const CategoryBadge: React.FC<{ category: string }> = ({ category }) => {
  const color = categoryColor(category);
  const key = category.trim().toLowerCase();

  const Icon = (() => {
    switch (key) {
      case 'food':
        return Utensils;
      case 'grocery':
        return ShoppingBasket;
      case 'household':
        return Home;
      case 'bills':
        return Zap;
      case 'travel':
        return TrainFront;
      case 'cats':
        return Cat;
      case 'maintenance':
        return Wrench;
      case 'shopping':
        return ShoppingBag;
      default:
        return LayoutGrid;
    }
  })();

  return (
    <span
      className="category-badge"
      aria-hidden="true"
      style={{ backgroundColor: `${color}1D`, color }}
    >
      <Icon size={20} strokeWidth={2} />
    </span>
  );
};

export const ExpenseRow: React.FC<{
  expense: Expense;
  member: Member;
  onClick: () => void;
}> = ({ expense, member, onClick }) => {
  const payerLabel = expense.paidBy === member ? 'You' : expense.paidBy;
  return (
    <button type="button" className="expense-row-btn" onClick={onClick}>
      <CategoryBadge category={expense.category} />
      <div className="expense-row-main">
        <div className="expense-row-title">{expense.title}</div>
        <div className="expense-row-sub">
          {expense.category} · {payerLabel} paid
        </div>
      </div>
      <div className="expense-row-amounts tabular">
        <div className="expense-row-total">{Money.formatted(expense.amount)}</div>
        <div className="expense-row-share">
          Yours {Money.formatted(expenseShare(expense, member))}
        </div>
      </div>
    </button>
  );
};

export const MonthSelector: React.FC<{
  month: string;
  onMove: (offset: number) => void;
}> = ({ month, onMove }) => (
  <div className="month-selector">
    <button
      type="button"
      className="icon-btn"
      onClick={() => onMove(-1)}
      aria-label="Previous month"
    >
      <ChevronLeft size={22} />
    </button>
    <span className="month-label">{LedgerDate.formatMonthLabel(month)}</span>
    <button
      type="button"
      className="icon-btn"
      onClick={() => onMove(1)}
      aria-label="Next month"
    >
      <ChevronRight size={22} />
    </button>
  </div>
);

export const PrimaryButton: React.FC<{
  title: string;
  icon?: 'plus' | 'check' | 'refresh' | 'transfer' | 'user';
  busy?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
}> = ({ title, icon = 'plus', busy = false, disabled = false, type = 'button', onClick }) => (
  <button
    type={type}
    className="primary-btn"
    disabled={busy || disabled}
    onClick={onClick}
  >
    {busy ? (
      <Loader2 size={18} className="spin" />
    ) : icon === 'plus' ? (
      <Plus size={18} />
    ) : icon === 'transfer' ? (
      <ArrowLeftRight size={18} />
    ) : null}
    <span>{title}</span>
  </button>
);

export const ModalSheet: React.FC<{
  title: string;
  onClose: () => void;
  closeLabel?: string;
  disableClose?: boolean;
  children: React.ReactNode;
}> = ({ title, onClose, closeLabel = 'Cancel', disableClose = false, children }) => (
  <div
    className="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    onClick={(e) => {
      if (e.target === e.currentTarget && !disableClose) onClose();
    }}
  >
    <div className="modal-sheet">
      <div className="modal-header">
        <button
          type="button"
          className="secondary-btn"
          style={{ padding: '6px 8px', minHeight: 36 }}
          onClick={onClose}
          disabled={disableClose}
        >
          {closeLabel}
        </button>
        <h2 className="modal-title">{title}</h2>
        <div style={{ width: 64 }} />
      </div>
      <div className="modal-body">{children}</div>
    </div>
  </div>
);
