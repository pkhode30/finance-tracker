import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';
import {
  createSettlement,
  generateId,
  LedgerDate,
  Member,
  MEMBERS,
  Money,
  netForPrathamesh,
  otherMember,
} from '../core/models';
import { ModalSheet, PrimaryButton } from '../components/Common';
import { useAppStore } from '../state/AppStore';

export const SettlementsView: React.FC = () => {
  const { ledger, hasLoaded } = useAppStore();
  const [showForm, setShowForm] = useState(false);

  const net = netForPrathamesh(ledger);
  const debtor: Member = net >= 0 ? 'Sheetal' : 'Prathamesh';

  const sortedSettlements = useMemo(
    () => [...ledger.settlements].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [ledger.settlements]
  );

  return (
    <div className="page-content">
      <div
        className="surface"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 12,
          padding: '28px 20px',
        }}
      >
        {net === 0 ? (
          <CheckCircle2 size={46} style={{ color: 'var(--accent)' }} strokeWidth={1.6} />
        ) : (
          <ArrowLeftRight size={46} style={{ color: 'var(--accent)' }} strokeWidth={1.6} />
        )}
        <div style={{ fontSize: 17, fontWeight: 700 }}>
          {!hasLoaded
            ? 'Sync to see your balance'
            : net === 0
            ? 'You’re all square'
            : `${debtor} owes ${otherMember(debtor)}`}
        </div>
        {hasLoaded && (
          <div className="tabular" style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {Money.formatted(Math.abs(net))}
          </div>
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          Across all months, after repayments.
        </div>
      </div>

      <PrimaryButton
        title="Record a repayment"
        icon="transfer"
        disabled={!hasLoaded}
        onClick={() => setShowForm(true)}
      />

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        Already sent the money? Log it here to update your balance. This app does not move money.
      </p>

      <div className="section-header">
        <h2>Repayment history</h2>
      </div>

      {sortedSettlements.length === 0 ? (
        <div className="surface">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Clock size={18} style={{ color: 'var(--accent)' }} />
            <span>A clean slate</span>
          </div>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: 14 }}>
            Your repayments will appear here.
          </p>
        </div>
      ) : (
        <div className="surface-list">
          {sortedSettlements.map((settlement, idx) => (
            <React.Fragment key={settlement.id}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '14px 16px',
                }}
              >
                <span
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowUpRight size={18} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>
                    {settlement.paidBy} → {otherMember(settlement.paidBy)}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {LedgerDate.formatDayLabel(settlement.date)}
                  </div>
                  {settlement.notes && (
                    <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                      {settlement.notes}
                    </div>
                  )}
                </div>
                <div className="tabular" style={{ fontSize: 15, fontWeight: 600 }}>
                  {Money.formatted(settlement.amount)}
                </div>
              </div>
              {idx < sortedSettlements.length - 1 && <div className="row-divider" />}
            </React.Fragment>
          ))}
        </div>
      )}

      {showForm && (
        <SettlementEditor
          initialPayer={debtor}
          suggestedAmount={Math.abs(net)}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
};

const SettlementEditor: React.FC<{
  initialPayer: Member;
  suggestedAmount: number;
  onClose: () => void;
}> = ({ initialPayer, suggestedAmount, onClose }) => {
  const { isBusy, saveSettlement } = useAppStore();
  const [id] = useState<string>(() => generateId());
  const [payer, setPayer] = useState<Member>(initialPayer);
  const [amount, setAmount] = useState<string>(() =>
    suggestedAmount > 0 ? Money.text(suggestedAmount) : ''
  );
  const [date, setDate] = useState<string>(() => LedgerDate.todayIST());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isValidAmount = useMemo(() => {
    try {
      Money.paiseFromText(amount);
      return true;
    } catch {
      return false;
    }
  }, [amount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let paise: number;
    try {
      paise = Money.paiseFromText(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid repayment amount.');
      return;
    }
    const settlement = createSettlement({ id, date, paidBy: payer, amount: paise, notes });
    setSaving(true);
    try {
      await saveSettlement(settlement);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save repayment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet title="Record repayment" onClose={onClose} disableClose={saving}>
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field-label">Money already sent</div>
          <div className="field-group">
            <label className="field-label" htmlFor="settlement-from">
              From
            </label>
            <select
              id="settlement-from"
              className="select"
              value={payer}
              onChange={(e) => setPayer(e.target.value as Member)}
            >
              {MEMBERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
            <span className="muted">To</span>
            <strong>{otherMember(payer)}</strong>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="settlement-amount">
              Amount (₹)
            </label>
            <input
              id="settlement-amount"
              type="text"
              inputMode="decimal"
              className="input tabular"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="settlement-date">
              Date (IST)
            </label>
            <input
              id="settlement-date"
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="settlement-notes">
              Optional note
            </label>
            <textarea
              id="settlement-notes"
              className="textarea"
              rows={2}
              placeholder="e.g. UPI transfer"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}

        <PrimaryButton
          type="submit"
          title="Record repayment"
          icon="check"
          busy={saving}
          disabled={isBusy || !isValidAmount}
        />

        <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: 'center' }}>
          Record only a payment you have already made. This does not transfer money. Repayments
          affect your all-time balance, not spending charts.
        </p>
      </form>
    </ModalSheet>
  );
};
