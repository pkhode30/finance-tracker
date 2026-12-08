import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Home,
  List,
  PieChart,
  Plus,
  RefreshCw,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { Expense } from './core/models';
import { AppStoreProvider, useAppStore } from './state/AppStore';
import { AnalysisView } from './views/AnalysisView';
import { ExpenseContext, ExpenseEditor } from './views/ExpenseEditor';
import { ExpensesView } from './views/ExpensesView';
import { HomeView } from './views/HomeView';
import { SettingsModal } from './views/SettingsModal';
import { SettlementsView } from './views/SettlementsView';
import { WelcomeView } from './views/WelcomeView';

type TabKey = 'home' | 'expenses' | 'analyze' | 'settle';

const TABS: Array<{ key: TabKey; label: string; title: string; icon: React.FC<{ size?: number }> }> = [
  { key: 'home', label: 'Home', title: 'S&P Home', icon: Home },
  { key: 'expenses', label: 'Expenses', title: 'Expenses', icon: List },
  { key: 'analyze', label: 'Analyze', title: 'Analyze', icon: PieChart },
  { key: 'settle', label: 'Settle up', title: 'Settle up', icon: ArrowLeftRight },
];

const RootShell: React.FC = () => {
  const {
    mode,
    isDemo,
    hasLoaded,
    isBusy,
    syncMessage,
    error,
    clearError,
    refresh,
    snapshot,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [editorContext, setEditorContext] = useState<ExpenseContext | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const openAdd = () => setEditorContext({});
  const openEdit = (expense: Expense) =>
    setEditorContext({ expense, original: snapshot.expenseRows[expense.id] });

  if (mode === 'welcome') {
    return (
      <>
        <WelcomeView />
        {error && (
          <div className="modal-backdrop" role="alertdialog" aria-modal="true">
            <div className="modal-sheet" style={{ maxWidth: 400, borderRadius: 24 }}>
              <div className="modal-body" style={{ textAlign: 'center', gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Something needs attention</h2>
                <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                  {error}
                </p>
                <button type="button" className="primary-btn" onClick={clearError}>
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  const currentTab = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <span className="brand-icon" aria-hidden="true">
            <Home size={20} />
          </span>
          <span className="brand-wordmark">S&amp;P HOME</span>
        </div>

        <nav className="sidebar-nav">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                className={`sidebar-link ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                <Icon size={20} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="primary-btn"
            disabled={!hasLoaded}
            onClick={openAdd}
          >
            <Plus size={18} />
            <span>Add expense</span>
          </button>
          <button
            type="button"
            className="sidebar-link"
            onClick={() => setShowSettings(true)}
          >
            <UserCircle2 size={20} />
            <span>Your space</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="top-bar">
          <div className="top-bar-inner">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowSettings(true)}
              aria-label="Account and settings"
            >
              <UserCircle2 size={24} />
            </button>

            <h1 className="top-bar-title">{currentTab.title}</h1>

            <button
              type="button"
              className="icon-btn"
              onClick={openAdd}
              disabled={!hasLoaded}
              aria-label="Add expense"
            >
              <Plus size={24} />
            </button>
          </div>

          {isDemo && (
            <div className="status-banner demo">
              <Sparkles size={14} />
              <span>Demo · changes stay in this session</span>
            </div>
          )}

          {!isDemo && syncMessage && (
            <div className="status-banner sync">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <RefreshCw size={14} className={isBusy ? 'spin' : undefined} />
                <span>{hasLoaded ? 'Showing saved data' : 'Waiting for first sync'}</span>
              </span>
              <button
                type="button"
                className="secondary-btn"
                style={{ padding: '4px 10px', minHeight: 30, fontSize: 13 }}
                disabled={isBusy}
                onClick={() => void refresh()}
              >
                Retry
              </button>
            </div>
          )}
        </header>

        <main style={{ flex: 1 }}>
          {activeTab === 'home' && <HomeView onAdd={openAdd} onEdit={openEdit} />}
          {activeTab === 'expenses' && <ExpensesView onEdit={openEdit} />}
          {activeTab === 'analyze' && <AnalysisView onEdit={openEdit} />}
          {activeTab === 'settle' && <SettlementsView />}
        </main>
      </div>

      <nav className="mobile-tabbar" aria-label="Bottom tabs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              className={`tab-item ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon size={21} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {editorContext && (
        <ExpenseEditor context={editorContext} onClose={() => setEditorContext(null)} />
      )}

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      {error && (
        <div className="modal-backdrop" role="alertdialog" aria-modal="true">
          <div className="modal-sheet" style={{ maxWidth: 400, borderRadius: 24 }}>
            <div className="modal-body" style={{ textAlign: 'center', gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Something needs attention</h2>
              <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                {error}
              </p>
              <button type="button" className="primary-btn" onClick={clearError}>
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <AppStoreProvider>
    <RootShell />
  </AppStoreProvider>
);

export default App;
