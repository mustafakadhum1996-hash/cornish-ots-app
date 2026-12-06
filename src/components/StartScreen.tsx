import { Calendar, ChevronRight, Edit2, Package, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { HeroLogo } from './HeroLogo';
import { formatEventDateTime, NextEventModal } from './NextEventModal';
import { ReserveSheet } from './ReserveSheet';
import './StartScreen.css';
import type { Duelist, LeaderboardRow, NextEvent } from '../types';
import { signInAdmin } from '../utils/cloud';
import {
  fetchStoreItems,
  formatStorePrice,
  loadCachedStoreItems,
  saveCachedStoreItems,
  type StoreItem,
} from '../utils/storeItems';

import { findDuelistByKonamiId, getCurrentPlayer, setCurrentPlayerId } from '../utils/playerIdentity';

export type AppRole = 'admin' | 'viewer';
export type TopScreen = 'start' | 'leaderboard' | 'hall' | 'timer';

interface StartScreenProps {
  onEnter: (role: AppRole, target?: Exclude<TopScreen, 'start'>) => void;
  isAdmin?: boolean;
  duelists?: Duelist[];
  leaderboard?: LeaderboardRow[];
  nextEvent?: NextEvent | null;
  onUpdateNextEvent?: (next: NextEvent | null) => void;
  onSignOut?: () => void;
  onAdminTool?: (tool: 'players' | 'addPlayer' | 'import') => void;
  onOverlayChange?: (open: boolean) => void;
  waitingJudgeCount?: number;
  onOpenStorePreorders?: () => void;
}

export function StartScreen({
  onEnter,
  isAdmin = false,
  duelists = [],
  leaderboard = [],
  nextEvent,
  onUpdateNextEvent,
  onSignOut,
  onAdminTool,
  onOverlayChange,
  onOpenStorePreorders,
}: StartScreenProps) {
  const [showSheet, setShowSheet] = useState(false);
  const [storeItems, setStoreItems] = useState<StoreItem[]>(() => loadCachedStoreItems());
  const [reserveItem, setReserveItem] = useState<StoreItem | null>(null);
  const [preorderImgErr, setPreorderImgErr] = useState(false);

  useEffect(() => {
    let active = true;
    const refreshStore = async () => {
      try {
        const fresh = await fetchStoreItems();
        if (!active) return;
        setStoreItems(fresh);
        saveCachedStoreItems(fresh);
      } catch {
        // Keep cached store items when offline
      }
    };
    void refreshStore();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshStore();
    };
    const onOnline = () => void refreshStore();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    const id = window.setInterval(() => void refreshStore(), 60_000);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.clearInterval(id);
    };
  }, []);

  const featuredPreorder = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return (
      storeItems
        .filter((i) => i.kind === 'preorder' && i.is_active && i.release_date && i.release_date >= today)
        .sort((a, b) => (a.release_date ?? '').localeCompare(b.release_date ?? ''))[0] ?? null
    );
  }, [storeItems]);

  useEffect(() => {
    setPreorderImgErr(false);
  }, [featuredPreorder?.image_url]);
  const [sheetTab, setSheetTab] = useState<'player' | 'admin'>('player');
  const [cardId, setCardId] = useState('');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [player, setPlayer] = useState<Duelist | null>(() => getCurrentPlayer(duelists));
  const [showPlayerMenu, setShowPlayerMenu] = useState(false);
  const [eventModal, setEventModal] = useState<'view' | 'edit' | null>(null);

  useEffect(() => {
    onOverlayChange?.(showSheet || eventModal !== null);
  }, [showSheet, eventModal, onOverlayChange]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    setPlayerError(null);
    const digits = cardId.replace(/\D/g, '');
    if (!digits) {
      setPlayerError('You have no ID identified yet, ask your organiser for registration');
      return;
    }
    const match = findDuelistByKonamiId(digits, duelists);
    if (!match) {
      setPlayerError('You have no ID identified yet, ask your organiser for registration');
      return;
    }
    setCurrentPlayerId(match.id);
    setPlayer(match);
    setShowSheet(false);
    setCardId('');
  };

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

  const hasPodium = leaderboard.length >= 3 && leaderboard.some((r) => r.roundsPlayed > 0);
  const playerRow = player ? leaderboard.find((r) => r.duelist.id === player.id) ?? null : null;
  const firstName = player ? player.name.split(' ')[0] : '';
  const maskedId = player ? `•••${player.id.slice(-3)}` : '';
  const isEventVisible = Boolean(
    nextEvent &&
      nextEvent.title &&
      nextEvent.startsAt &&
      Date.now() - new Date(nextEvent.startsAt).getTime() <= 3 * 60 * 60 * 1000,
  );

  return (
    <main className="home-shell">
      <div className="home-topbar" style={{ position: 'relative', gap: 8 }}>
        {isAdmin ? (
          <>
            <span
              className="home-signin-btn"
              style={{
                background: 'linear-gradient(135deg, #f6d365, #a8841f)',
                color: '#1a1300',
                border: 0,
              }}
            >
              ADMIN
            </span>
            <button
              type="button"
              className="home-signin-btn"
              onClick={() => onSignOut?.()}
            >
              Sign out
            </button>
          </>
        ) : player ? (
          <>
            <button
              type="button"
              className="home-signin-btn"
              onClick={() => setShowPlayerMenu((v) => !v)}
            >
              <User size={16} />
              {firstName} {maskedId}
            </button>
            {showPlayerMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: 48,
                  right: 0,
                  background: '#101622',
                  border: '1px solid rgba(148,163,184,0.24)',
                  borderRadius: 12,
                  padding: 6,
                  zIndex: 40,
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCurrentPlayerId(null);
                    setPlayer(null);
                    setShowPlayerMenu(false);
                  }}
                >
                  Sign out
                </button>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            className="home-signin-btn"
            onClick={() => {
              setSheetTab('player');
              setShowSheet(true);
            }}
          >
            <User size={18} />
            Sign in
          </button>
        )}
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

      {featuredPreorder && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenStorePreorders?.()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpenStorePreorders?.();
          }}
          style={{
            width: '100%',
            background: '#0F1624',
            border: '1px solid #6B5A22',
            borderRadius: 16,
            padding: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            cursor: 'pointer',
            boxSizing: 'border-box',
          }}
        >
          {featuredPreorder.image_url && !preorderImgErr ? (
            <img
              src={featuredPreorder.image_url}
              alt={featuredPreorder.name}
              loading="lazy"
              decoding="async"
              onError={() => setPreorderImgErr(true)}
              style={{
                width: 64,
                height: 64,
                borderRadius: 10,
                objectFit: 'cover',
                flexShrink: 0,
                background: '#11192A',
              }}
            />
          ) : (
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: 10,
                background: '#11192A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Package size={24} color="#A7ADBA" />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#E0B84C',
              }}
            >
              STORE - PREORDER
            </div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 700,
                color: '#F3F4F6',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                marginTop: 2,
              }}
            >
              {featuredPreorder.name}
            </div>
            <div style={{ fontSize: 12, color: '#A7ADBA', marginTop: 2 }}>
              Releases {featuredPreorder.release_date}
              {formatStorePrice(featuredPreorder.price)
                ? ` - ${formatStorePrice(featuredPreorder.price)}`
                : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setReserveItem(featuredPreorder);
            }}
            style={{
              minHeight: 44,
              padding: '0 14px',
              borderRadius: 10,
              border: 'none',
              background: '#E0B84C',
              color: '#080B11',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Reserve
          </button>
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
              <div className="home-podium-nm" style={{ color: '#E2E8F0', fontSize: 12 }}>
                <span className="home-podium-nm-inner">{leaderboard[1].duelist.name}</span>
              </div>
              <div className="home-podium-pt-num" style={{ fontSize: 14, color: '#F1F5F9' }}>
                {leaderboard[1].totalPoints}{' '}
                <span style={{ fontSize: 12, fontWeight: 500, color: '#A9B6C8' }}>pts</span>
              </div>
              <div className="home-podium-bar home-podium-b2">2</div>
            </div>
            <div className="home-podium-col first">
              <div className="home-podium-nm" style={{ color: '#FFFFFF', fontSize: 14 }}>
                <svg
                  width="16"
                  height="13"
                  viewBox="0 0 24 20"
                  fill="#F6D365"
                  aria-hidden="true"
                  style={{ flexShrink: 0, marginBottom: 1 }}
                >
                  <path d="M2 16L0 4l7 5 5-7 5 7 7-5-2 12H2zm0 2h20v2H2v-2z" />
                </svg>
                <span className="home-podium-nm-inner">{leaderboard[0].duelist.name}</span>
              </div>
              <div className="home-podium-pt-num" style={{ fontSize: 16, color: '#F6D365' }}>
                {leaderboard[0].totalPoints}{' '}
                <span style={{ fontSize: 12, fontWeight: 500, color: '#A9B6C8' }}>pts</span>
                {leaderboard[0].rankDelta != null && leaderboard[0].rankDelta > 0 && (
                  <span style={{ fontSize: 11, color: '#34d399', marginLeft: 4 }}>
                    ▲{leaderboard[0].rankDelta}
                  </span>
                )}
              </div>
              <div className="home-podium-bar home-podium-b1">1</div>
            </div>
            <div className="home-podium-col">
              <div className="home-podium-nm" style={{ color: '#F0C19A', fontSize: 12 }}>
                <span className="home-podium-nm-inner">{leaderboard[2].duelist.name}</span>
              </div>
              <div className="home-podium-pt-num" style={{ fontSize: 14, color: '#F1F5F9' }}>
                {leaderboard[2].totalPoints}{' '}
                <span style={{ fontSize: 12, fontWeight: 500, color: '#A9B6C8' }}>pts</span>
              </div>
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

      {!isAdmin && player && playerRow && (
        <div className="home-podium" style={{ padding: '12px 14px' }}>
          <div className="home-kicker" style={{ marginBottom: 6 }}>YOUR SEASON</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span>Rank <b>#{playerRow.rank}</b></span>
            <span><b>{playerRow.totalPoints}</b> pts</span>
            <span>{playerRow.wins}-{playerRow.losses}-{playerRow.draws}</span>
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="home-podium" style={{ padding: '12px 14px' }}>
          <div className="home-kicker" style={{ marginBottom: 8 }}>ADMIN TOOLS</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-gold"
              onClick={() => onAdminTool?.('players')}
            >
              Players
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onAdminTool?.('addPlayer')}
            >
              Add player
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onAdminTool?.('import')}
            >
              Import tournament
            </button>
          </div>
        </div>
      )}

      <div className="home-spacer" />

      {showSheet && (
        <div
          onClick={() => setShowSheet(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#101622',
              borderTop: '1px solid rgba(148,163,184,0.22)',
              borderRadius: '20px 20px 0 0',
              padding: '10px 18px 24px',
              width: '100%',
              maxWidth: 480,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                background: 'rgba(148,163,184,0.4)',
                margin: '0 auto 4px',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Sign in</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${sheetTab === 'player' ? 'btn-gold' : 'btn-ghost'}`}
                  onClick={() => setSheetTab('player')}
                >
                  Player
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${sheetTab === 'admin' ? 'btn-gold' : 'btn-ghost'}`}
                  onClick={() => setSheetTab('admin')}
                >
                  Admin
                </button>
              </div>
            </div>

            {sheetTab === 'player' ? (
              <form onSubmit={submitPlayer} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Card Game ID"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value.replace(/\D/g, ''))}
                  className="input"
                />
                <div style={{ fontSize: 12, color: '#a9b6c8' }}>
                  No ID yet? Ask your organiser for registration.
                </div>
                {playerError && <div style={{ color: '#ef4444', fontSize: 12 }}>{playerError}</div>}
                <button type="submit" className="btn btn-gold" style={{ height: 44 }}>
                  View my season
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowSheet(false)}
                >
                  Continue as guest
                </button>
              </form>
            ) : (
              <form onSubmit={submitLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                <button type="submit" className="btn btn-gold" style={{ height: 44 }} disabled={busy}>
                  {busy ? 'Signing in...' : 'Sign in'}
                </button>
                <div style={{ fontSize: 12, color: '#a9b6c8', textAlign: 'center' }}>
                  Only the store admin can edit.
                </div>
              </form>
            )}
          </div>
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
      {reserveItem && (
        <ReserveSheet item={reserveItem} onClose={() => setReserveItem(null)} />
      )}
    </main>
  );
}
