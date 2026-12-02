import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import logo from '../assets/cornish-logo.jpg';
import { ADMIN_PIN } from '../config';

export type AppRole = 'admin' | 'viewer';

interface StartScreenProps {
  onEnter: (role: AppRole) => void;
}

export function StartScreen({ onEnter }: StartScreenProps) {
  const [showPin, setShowPin] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const submitPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === ADMIN_PIN) {
      onEnter('admin');
      return;
    }
    setError(true);
    setPin('');
  };

  return (
    <div className="start-screen">
      <img
        src={logo}
        alt="Cornish Store"
        className="start-logo"
        draggable={false}
      />

      <div className="start-kicker">
        <ShieldCheck size={14} />
        Yu-Gi-Oh! OTS Season Leaderboard
      </div>

      {!showPin ? (
        <div className="start-actions">
          <button
            type="button"
            className="btn btn-gold start-btn"
            onClick={() => onEnter('viewer')}
          >
            Start
            <ArrowRight size={18} />
          </button>
          <button
            type="button"
            className="start-admin-btn"
            onClick={() => setShowPin(true)}
          >
            <Lock size={13} />
            Store admin access
          </button>
        </div>
      ) : (
        <form className="start-actions" onSubmit={submitPin}>
          <label className="start-pin-label" htmlFor="admin-pin">
            Admin PIN
          </label>
          <input
            id="admin-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            className="text-input start-pin-input font-mono"
            value={pin}
            placeholder="••••"
            onChange={(e) => {
              setPin(e.target.value);
              setError(false);
            }}
          />
          {error && <div className="start-pin-error">Incorrect PIN — try again.</div>}
          <button type="submit" className="btn btn-gold start-btn" disabled={!pin}>
            Unlock Admin Mode
          </button>
          <button
            type="button"
            className="start-admin-btn"
            onClick={() => {
              setShowPin(false);
              setPin('');
              setError(false);
            }}
          >
            Back to start
          </button>
        </form>
      )}

      <div className="start-footnote">
        View-only for guests • Admin can record rounds, players &amp; prizing
      </div>
    </div>
  );
}
