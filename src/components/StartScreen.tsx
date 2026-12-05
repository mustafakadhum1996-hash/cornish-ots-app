import { ArrowRight, Calendar, ChevronRight, Clock, Edit2, Trophy, User } from 'lucide-react';
import { useState } from 'react';
import { HeroLogo } from './HeroLogo';
import { formatEventDateTime, NextEventModal } from './NextEventModal';
import './StartScreen.css';
import type { Duelist, LeaderboardRow, NextEvent } from '../types';
import { signInAdmin } from '../utils/cloud';

export type AppRole = 'admin' | 'viewer';
export type TopScreen = 'start' | 'leaderboard' | 'hall' | 'timer';

interface StartScreenProps {
  onEnter: (role: AppRole, target?: Exclude<TopScreen, 'start'>) => void;
  isAdmin?: boolean;
  duelists?: Duelist[];
  leaderboard?: LeaderboardRow[];
  nextEvent?: NextEvent | null;
  onUpdateNextEvent?: (next: NextEvent | null) => void;
  waitingJudgeCount?: number;
}

export function StartScreen({
  onEnter,
  isAdmin = false,
  duelists = [],
  leaderboard = [],
  nextEvent,
  onUpdateNextEvent,
  waitingJudgeCount = 0,
}: StartScreenProps) {
  const [showLogin, setShowLogin] = useState(false);
  const [eventModal, setEventModal] = useState<'view' | 'edit' | null>(null);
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

  const activeDuelistCount = duelists.length;
  const hasPodium = leaderboard.length >= 3 && leaderboard.some((r) => r.roundsPlayed > 0);
  const isEventVisible = Boolean(
    nextEvent &&
      nextEvent.title &&
      nextEvent.startsAt &&
      Date.now() - new Date(nextEvent.startsAt).getTime() <= 3 * 60 * 60 * 1000,
  );

  return (
    <main className="home-shell">
      <div className="home-topbar">
        <button
          type="button"
          className="home-signin-btn"
          onClick={() => setShowLogin(true)}
        >
          <User size={18} />
          {isAdmin ? 'ADMIN' : 'Sign in'}
        </button>
      </div>

      <HeroLogo />

      {isEventVisible && nextEvent ? (
        <div className="home-event" style={{ paddingRight: isAdmin ? 44 : 16 }}>
          <button
            type="button"
            onClick={() => setEventModal('view')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              flex: 1,
              minWidth: 0,
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'inherit',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <div className="home-event-ico">
              <Calendar size={22} />
            </div>
            <div className="home-event-txt">
              <div className="home-kicker">NEXT EVENT</div>
              <div className="home-event-title">{nextEvent.title}</div>
              <div className="home-event-meta">
                {formatEventDateTime(nextEvent.startsAt)}
                {nextEvent.location ? ` · ${nextEvent.location}` : ''}
              </div>
            </div>
            {!isAdmin && <ChevronRight size={18} color="#a9b6c8" />}
          </button>
          {isAdmin && (
            <button
              type="button"
              aria-label="Edit next event"
              onClick={() => setEventModal('edit')}
              style={{
                position: 'absolute',
                right: 10,
                top: 10,
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'rgba(56,189,248,0.12)',
                border: 'none',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Edit2 size={15} />
            </button>
          )}
        </div>
      ) : (
        <div
          className="home-event"
          style={{ cursor: isAdmin ? 'pointer' : 'default', opacity: 0.85 }}
          onClick={() => {
            if (isAdmin) setEventModal('edit');
          }}
        >
          <div className="home-event-ico">
            <Calendar size={22} />
          </div>
          <div className="home-event-txt">
            <div className="home-kicker">NEXT EVENT</div>
            <div className="home-event-title" style={{ fontSize: 14, color: '#a9b6c8' }}>
              No event scheduled yet
            </div>
          </div>
          {isAdmin && <Edit2 size={16} color="#38bdf8" />}
        </div>
      )}

      <div className="home-podium">
        <div className="home-podium-head">
          <div className="home-kicker">SEASON TOP 3</div>
          <button
            type="button"
            className="home-see-all"
            onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'leaderboard')}
          >
            See all
          </button>
        </div>
        {hasPodium ? (
          <div className="home-podium-row">
            <div className="home-podium-col">
              <div className="home-podium-nm" style={{ color: '#cbd5e1' }}>
                {leaderboard[1].duelist.name}
              </div>
              <div className="home-podium-pt">{leaderboard[1].totalPoints} pts</div>
              <div className="home-podium-bar home-podium-b2">2</div>
            </div>
            <div className="home-podium-col">
              <div className="home-leader-tag">LEADER</div>
              <div className="home-podium-nm" style={{ fontSize: 15, fontWeight: 700 }}>
                {leaderboard[0].duelist.name}
              </div>
              <div className="home-podium-pt">{leaderboard[0].totalPoints} pts</div>
              <div className="home-podium-bar home-podium-b1">1</div>
            </div>
            <div className="home-podium-col">
              <div className="home-podium-nm" style={{ color: '#d99b66' }}>
                {leaderboard[2].duelist.name}
              </div>
              <div className="home-podium-pt">{leaderboard[2].totalPoints} pts</div>
              <div className="home-podium-bar home-podium-b3">3</div>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '14px 0', color: '#a9b6c8', fontSize: 13 }}>
            No results yet
          </div>
        )}
      </div>

      <div className="home-spacer" />

      <button
        type="button"
        className="home-main-btn"
        onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'leaderboard')}
      >
        <span>
          <b>LEADERBOARD</b>
          <small>{activeDuelistCount} duelists · full standings</small>
        </span>
        <ArrowRight size={22} />
      </button>

      <div className="home-two">
        <button
          type="button"
          className="home-sec-btn"
          onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'hall')}
        >
          <Trophy size={22} color="#f6d365" />
          <span>Hall of Fame</span>
        </button>
        <button
          type="button"
          className="home-sec-btn timer"
          onClick={() => onEnter(isAdmin ? 'admin' : 'viewer', 'timer')}
        >
          <Clock size={22} color="#38bdf8" />
          <span>
            <span>
              Timer
              {isAdmin && waitingJudgeCount > 0 ? ` (${waitingJudgeCount})` : ''}
            </span>
            <small>Round clock</small>
          </span>
        </button>
      </div>

      {showLogin && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 50,
          }}
        >
          <form
            onSubmit={submitLogin}
            style={{
              background: '#101622',
              border: '1px solid rgba(148,163,184,0.2)',
              borderRadius: 16,
              padding: 18,
              width: '100%',
              maxWidth: 360,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16 }}>Admin Sign In</h3>
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="input"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="input"
            />
            {error && <div style={{ color: '#ef4444', fontSize: 12 }}>{error}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowLogin(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-gold" disabled={busy}>
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </form>
        </div>
      )}
      {eventModal && (
        <NextEventModal
          mode={eventModal}
          event={nextEvent}
          isAdmin={isAdmin}
          onClose={() => setEventModal(null)}
          onSwitchToEdit={() => setEventModal('edit')}
          onSave={(next) => onUpdateNextEvent?.(next)}
        />
      )}
    </main>
  );
}
