import React from 'react';
import { ArrowLeftRight, Home, Leaf, PieChart, Scale } from 'lucide-react';
import { useAppStore } from '../state/AppStore';

export const WelcomeView: React.FC = () => {
  const { signIn, startDemo, isBusy } = useAppStore();

  return (
    <div className="welcome-wrap">
      <div className="welcome-card">
        <div className="brand-pill">
          <span className="brand-icon" aria-hidden="true">
            <Home size={20} />
          </span>
          <span className="brand-wordmark">S&amp;P HOME</span>
        </div>

        <div>
          <h1 style={{ margin: '0 0 10px', fontSize: 34, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            A little clarity.
            <br />
            For both of you.
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
            Your everyday expenses, shared fairly.
            <br />
            One home for the numbers that matter.
          </p>
        </div>

        <div className="hero-card">
          <div className="hero-kicker">
            <span>BETTER, TOGETHER</span>
            <Leaf size={16} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="avatar-stack">
              <span className="avatar-circle" style={{ background: 'rgba(255,255,255,0.18)' }}>
                P
              </span>
              <span className="avatar-circle" style={{ background: 'rgba(255,255,255,0.28)' }}>
                S
              </span>
            </div>
            <ArrowLeftRight size={24} style={{ opacity: 0.8 }} />
          </div>

          <div style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.3 }}>
            Less keeping track.
            <br />
            More living together.
          </div>

          <div className="hero-divider" />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 13,
              opacity: 0.85,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Scale size={14} /> Fair splits
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PieChart size={14} /> Clear spending
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="primary-btn"
            onClick={() => void signIn()}
            disabled={isBusy}
          >
            {isBusy ? 'Connecting…' : 'Continue with Google'}
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={startDemo}
            disabled={isBusy}
          >
            Explore the demo
          </button>
          <p className="muted" style={{ margin: 0, fontSize: 12, textAlign: 'center' }}>
            For Prathamesh &amp; Sheetal · Connected to your Google Sheet
          </p>
        </div>
      </div>
    </div>
  );
};
