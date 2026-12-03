import { ArrowRight, Clock, Lock, ShieldCheck, Trophy, User } from 'lucide-react';
import { useState } from 'react';
import logo from '../assets/cornish-logo.jpg';
import type { Duelist } from '../types';
import { signInAdmin } from '../utils/cloud';
import { getCurrentPlayer, setCurrentPlayerId } from '../utils/playerIdentity';
import { PlayerIdentifyModal } from './PlayerIdentifyModal';

export type AppRole = 'admin' | 'viewer';
export type TopScreen = 'start' | 'leaderboard' | 'hall' | 'timer';

interface StartScreenProps {
  onEnter: (role: AppRole, target?: Exclude<TopScreen, 'start'>) => void;
  isAdmin?: boolean;
  duelists?: Duelist[];
  waitingJudgeCount?: number;
}

export function StartScreen({
  onEnter,
  isAdmin = false,
  duelists = [],
  waitingJudgeCount = 0,
}: StartScreenProps) {
  const [showLogin, setShowLogin] = useState(false);
  const [showIdentify, setShowIdentify] = useState(false);
  const [player, setPlayer] = useState<Duelist | null>(() =>
    getCurrentPlayer(duelists),
  );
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
      onEnter('admin', 'leaderboard');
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
        YU-GI-OH! OTS
      </div>

      {!showLogin ? (
        <div className="start-actions">
          <button
            type="button"
            className="btn btn-gold start-btn"
            style={{ justifyContent: 'space-between' }}
            onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'leaderboard')}
          >
            <span style={{ textAlign: 'left' }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Leaderboard</span>
              <span style={{ display: 'block', fontSize: '0.75rem', opacity: 0.85, fontWeight: 500 }}>
                All details
              </span>
            </span>
            <ArrowRight size={18} />
          </button>
          <button
            type="button"
            className="btn start-btn"
            style={{ justifyContent: 'space-between' }}
            onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'hall')}
          >
            <span style={{ textAlign: 'left' }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Hall of fame</span>
              <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Past winners
              </span>
            </span>
            <Trophy size={18} style={{ color: 'var(--gold-400)' }} />
          </button>
          <button
            type="button"
            className="btn start-btn"
            style={{ justifyContent: 'space-between' }}
            onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'timer')}
          >
            <span style={{ textAlign: 'left' }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Timer</span>
              <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Round clock
              </span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {waitingJudgeCount > 0 && (
                <span
                  className="tabular-nums"
                  style={{
                    background: 'var(--rose-400)',
                    color: '#080b11',
                    borderRadius: 999,
                    padding: '2px 7px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                  }}
                >
                  {waitingJudgeCount}
                </span>
              )}
              <Clock size={18} style={{ color: 'var(--cyan-400)' }} />
            </span>
          </button>

          {player ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'var(--cyan-bg)',
                border: '1px solid var(--cyan-border)',
                color: 'var(--cyan-400)',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              <span>Hi, {player.name}</span>
              <button
                type="button"
                onClick={() => {
                  setCurrentPlayerId(null);
                  setPlayer(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  padding: '2px 4px',
                }}
              >
                Not me
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="start-admin-btn"
              onClick={() => setShowIdentify(true)}
            >
              <User size={13} />
              I&apos;m a player
            </button>
          )}

          <button
            type="button"
            className="start-admin-btn"
            onClick={() => setShowLogin(true)}
          >
            <Lock size={13} />
            {isAdmin ? 'Admin signed in' : 'Store admin access'}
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
        View-only for guests • Admin signs in to record events, players &amp; prizing
      </div>

      {showIdentify && (
        <PlayerIdentifyModal
          duelists={duelists}
          onClose={() => setShowIdentify(false)}
          onIdentified={(d) => setPlayer(d)}
        />
      )}
    </div>
  );
}
