import React from 'react';
import { ExternalLink, Home, RefreshCw, Share } from 'lucide-react';
import { SPREADSHEET_URL } from '../config';
import { MEMBER_EMAILS } from '../core/models';
import { ModalSheet } from '../components/Common';
import { isIOSSafariBrowser } from '../services/googleAuth';
import { useAppStore } from '../state/AppStore';

export const SettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { isDemo, member, hasLoaded, ledger, isBusy, syncMessage, signIn, refresh, signOut } =
    useAppStore();

  const showIOSInstallTip = isIOSSafariBrowser();

  return (
    <ModalSheet title="Your space" closeLabel="Done" onClose={onClose}>
      <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="field-label">Your household</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
          <Home size={18} style={{ color: 'var(--accent)' }} />
          <span>Prathamesh &amp; Sheetal</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <span className="muted">Mode</span>
          <span>{isDemo ? 'Demo' : 'Google Sheets'}</span>
        </div>
        {!isDemo && (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
            {MEMBER_EMAILS[member]}
          </div>
        )}
      </div>

      <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field-label">Connection</div>
        {isDemo ? (
          <>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              Demo data is fictional. Nothing you do here changes your spreadsheet.
            </p>
            <button
              type="button"
              className="primary-btn"
              disabled={isBusy}
              onClick={() => {
                onClose();
                void signIn();
              }}
            >
              Connect my Google Sheet
            </button>
          </>
        ) : (
          <>
            {hasLoaded && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span className="muted">Last synced</span>
                <span>{new Date(ledger.fetchedAt).toLocaleTimeString('en-IN')}</span>
              </div>
            )}
            <button
              type="button"
              className="primary-btn"
              disabled={isBusy}
              onClick={() => void refresh()}
            >
              <RefreshCw size={16} className={isBusy ? 'spin' : undefined} />
              <span>Refresh from Google Sheets</span>
            </button>
            <a
              href={SPREADSHEET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                textDecoration: 'none',
              }}
            >
              <span>Open spreadsheet</span>
              <ExternalLink size={15} />
            </a>
            {syncMessage && (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {syncMessage}
              </p>
            )}
          </>
        )}
      </div>

      {showIOSInstallTip && (
        <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="field-label">Install on iPhone</div>
          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            Tap the Safari{' '}
            <Share size={13} style={{ verticalAlign: 'text-bottom' }} /> Share button, then choose{' '}
            <strong>Add to Home Screen</strong> to use S&amp;P Home like a native iOS app.
          </p>
        </div>
      )}

      <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
        <div className="field-label">How sharing works</div>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Both accounts need Editor access to the spreadsheet. Edit Expenses and Settlements
          directly; monthly tabs are generated reports.
        </p>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Saves need an internet connection. The app checks for changed rows and formulas before
          saving, but simultaneous spreadsheet edits can still conflict.
        </p>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Access tokens stay in memory only and are never saved to local storage.
        </p>
      </div>

      <button
        type="button"
        className="danger-btn"
        disabled={isBusy}
        onClick={() => {
          onClose();
          signOut();
        }}
      >
        {isDemo ? 'Exit demo' : 'Sign out & clear local data'}
      </button>

      <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: 'center' }}>
        S&amp;P Home Web &amp; iOS PWA · INR · India time
      </p>
    </ModalSheet>
  );
};
