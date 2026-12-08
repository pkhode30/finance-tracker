import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SPREADSHEET_ID } from '../config';
import {
  demoLedger,
  Expense,
  expensesInMonth,
  expenseShare,
  FinanceError,
  Ledger,
  LedgerDate,
  Member,
  Settlement,
  validateExpense,
  validateSettlement,
} from '../core/models';
import { createEmptySnapshot, SheetRecord, SheetSnapshot } from '../core/sheetCodec';
import { GoogleAuthService } from '../services/googleAuth';
import { LedgerCache } from '../services/ledgerCache';
import { SheetsGateway } from '../services/sheetsGateway';

export type AppMode = 'welcome' | 'demo' | 'live';

interface AppStoreValue {
  mode: AppMode;
  snapshot: SheetSnapshot;
  ledger: Ledger;
  member: Member;
  isBusy: boolean;
  hasLoaded: boolean;
  isDemo: boolean;
  syncMessage: string | null;
  error: string | null;
  month: string; // YYYY-MM
  monthExpenses: Expense[];
  monthTotal: number;
  monthShare: number;
  clearError: () => void;
  signIn: () => Promise<void>;
  startDemo: () => void;
  signOut: () => void;
  refresh: () => Promise<void>;
  saveExpense: (expense: Expense, original?: SheetRecord) => Promise<void>;
  saveSettlement: (settlement: Settlement) => Promise<void>;
  moveMonth: (offset: number) => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export const AppStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const authRef = useRef(new GoogleAuthService());
  const gatewayRef = useRef<SheetsGateway | null>(null);
  const busyRef = useRef(false);

  const [mode, setMode] = useState<AppMode>('welcome');
  const [snapshot, setSnapshot] = useState<SheetSnapshot>(() => createEmptySnapshot());
  const [member, setMember] = useState<Member>('Prathamesh');
  const [isBusy, setIsBusy] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(() => LedgerDate.currentMonthIST());

  const setBusy = useCallback((value: boolean) => {
    busyRef.current = value;
    setIsBusy(value);
  }, []);

  const acceptSnapshot = useCallback((next: SheetSnapshot, activeMember: Member) => {
    setSnapshot(next);
    setHasLoaded(true);
    setSyncMessage(null);
    try {
      LedgerCache.write(next, activeMember);
    } catch {
      setSyncMessage('Synced with Google. Offline storage is unavailable on this device.');
    }
  }, []);

  const refreshInternal = useCallback(
    async (activeMember: Member) => {
      const gateway = gatewayRef.current;
      if (!gateway) return;
      try {
        const next = await gateway.load();
        acceptSnapshot(next, activeMember);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to refresh from Google Sheets.';
        setSyncMessage(msg);
        setError(msg);
      }
    },
    [acceptSnapshot]
  );

  const connect = useCallback((nextMember: Member) => {
    setMember(nextMember);
    const saved = LedgerCache.read(nextMember);
    setSnapshot(saved ?? createEmptySnapshot());
    setHasLoaded(saved !== null);
    setMode('live');
    gatewayRef.current = new SheetsGateway(SPREADSHEET_ID, () => authRef.current.getAccessToken());
    setSyncMessage(saved ? 'Showing saved data. Refreshing…' : null);
  }, []);

  // Handle OAuth redirect callback (used in iOS Home Screen standalone mode).
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const signedInMember = await authRef.current.handleRedirectCallback();
        if (!active || !signedInMember) return;
        setBusy(true);
        connect(signedInMember);
        await refreshInternal(signedInMember);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [connect, refreshInternal, setBusy]);

  // Refresh when returning to foreground in live mode.
  useEffect(() => {
    if (mode !== 'live') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !busyRef.current && gatewayRef.current) {
        setBusy(true);
        refreshInternal(member).finally(() => setBusy(false));
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [mode, member, refreshInternal, setBusy]);

  const signIn = useCallback(async () => {
    if (busyRef.current) return;
    setBusy(true);
    setError(null);
    try {
      const signedInMember = await authRef.current.signIn();
      connect(signedInMember);
      await refreshInternal(signedInMember);
    } catch (err) {
      if (err instanceof FinanceError && err.message === 'CANCELLED') {
        return;
      }
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  }, [connect, refreshInternal, setBusy]);

  const startDemo = useCallback(() => {
    if (busyRef.current) return;
    setMode('demo');
    setMember('Prathamesh');
    const currentMonth = LedgerDate.currentMonthIST();
    setMonth(currentMonth);
    setSnapshot({
      ledger: demoLedger(currentMonth),
      expenseRows: {},
      settlementRows: {},
    });
    setHasLoaded(true);
    setSyncMessage(null);
    setError(null);
  }, []);

  const signOut = useCallback(() => {
    if (busyRef.current) return;
    authRef.current.signOut();
    LedgerCache.clear();
    gatewayRef.current = null;
    setSnapshot(createEmptySnapshot());
    setHasLoaded(false);
    setMode('welcome');
    setSyncMessage(null);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (mode !== 'live' || busyRef.current) return;
    setBusy(true);
    try {
      await refreshInternal(member);
    } finally {
      setBusy(false);
    }
  }, [mode, member, refreshInternal, setBusy]);

  const saveExpense = useCallback(
    async (expense: Expense, original?: SheetRecord) => {
      if (busyRef.current) {
        throw new FinanceError('network', 'Please wait for the current sync to finish.');
      }
      validateExpense(expense);
      setBusy(true);
      try {
        if (mode === 'demo') {
          setSnapshot((prev) => ({
            ...prev,
            ledger: {
              ...prev.ledger,
              expenses: [
                ...prev.ledger.expenses.filter((e) => e.id !== expense.id),
                expense,
              ],
            },
          }));
          return;
        }
        const gateway = gatewayRef.current;
        if (!gateway) throw new FinanceError('signedOut');
        const next = await gateway.saveExpense(expense, original);
        acceptSnapshot(next, member);
      } finally {
        setBusy(false);
      }
    },
    [mode, member, acceptSnapshot, setBusy]
  );

  const saveSettlement = useCallback(
    async (settlement: Settlement) => {
      if (busyRef.current) {
        throw new FinanceError('network', 'Please wait for the current sync to finish.');
      }
      validateSettlement(settlement);
      setBusy(true);
      try {
        if (mode === 'demo') {
          setSnapshot((prev) => ({
            ...prev,
            ledger: {
              ...prev.ledger,
              settlements: [...prev.ledger.settlements, settlement],
            },
          }));
          return;
        }
        const gateway = gatewayRef.current;
        if (!gateway) throw new FinanceError('signedOut');
        const next = await gateway.saveSettlement(settlement);
        acceptSnapshot(next, member);
      } finally {
        setBusy(false);
      }
    },
    [mode, member, acceptSnapshot, setBusy]
  );

  const moveMonth = useCallback((offset: number) => {
    setMonth((prev) => LedgerDate.moveMonth(prev, offset));
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const monthExpenses = useMemo(
    () => expensesInMonth(snapshot.ledger, month),
    [snapshot.ledger, month]
  );

  const monthTotal = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const monthShare = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + expenseShare(e, member), 0),
    [monthExpenses, member]
  );

  const value: AppStoreValue = {
    mode,
    snapshot,
    ledger: snapshot.ledger,
    member,
    isBusy,
    hasLoaded,
    isDemo: mode === 'demo',
    syncMessage,
    error,
    month,
    monthExpenses,
    monthTotal,
    monthShare,
    clearError,
    signIn,
    startDemo,
    signOut,
    refresh,
    saveExpense,
    saveSettlement,
    moveMonth,
  };

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
};

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used within AppStoreProvider');
  }
  return ctx;
}
