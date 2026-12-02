import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import logo from '../assets/cornish-logo.jpg';
import { signInAdmin } from '../utils/cloud';

export type AppRole = 'admin' | 'viewer';

interface StartScreenProps {
  onEnter: (role: AppRole) => void;
}

export function StartScreen({ onEnter }: StartScreenProps) {
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInAdmin(email.trim(), password);
      onEnter('admin');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      setError(
        message.toLowerCase().includes('invalid')
          ? 'Wrong email or password.'
          : 'Could not sign in. Check your internet connection and try again.',
      );
      setPassword('');
      setBusy(false);
    }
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

      {!showLogin ? (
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
            onClick={() => setShowLogin(true)}
          >
            <Lock size={13} />
            Store admin access
          </button>
        </div>
      ) : (
        <form className="start-actions" onSubmit={submitLogin}>
          <label className="start-field-label" htmlFor="admin-email">
            Admin email
          </label>
          <input
            id="admin-email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoFocus
            className="text-input start-field"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
          />
          <label className="start-field-label" htmlFor="admin-password">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            className="text-input start-field"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
          />
          {error && <div className="start-login-error">{error}</div>}
          <button
            type="submit"
            className="btn btn-gold start-btn"
            disabled={busy || !email.trim() || !password}
          >
            {busy ? 'Signing in…' : 'Sign In'}
          </button>
          <button
            type="button"
            className="start-admin-btn"
            onClick={() => {
              setShowLogin(false);
              setEmail('');
              setPassword('');
              setError(null);
            }}
          >
            Back to start
          </button>
        </form>
      )}

      <div className="start-footnote">
        View-only for guests • Admin signs in to record rounds, players &amp; prizing
      </div>
    </div>
  );
}
