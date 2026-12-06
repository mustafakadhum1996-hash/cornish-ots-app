import { ChevronRight, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Duelist, LeaderboardRow, Season } from '../types';
import { findDuelistByKonamiId, getCurrentPlayer, setCurrentPlayerId } from '../utils/playerIdentity';

export const PERFECT_ATTENDANCE_TARGET = 8;

interface ProfileTabProps {
  duelists: Duelist[];
  season: Season;
  leaderboard: LeaderboardRow[];
  onOpenHeadToHead: (player: Duelist) => void;
}

interface BadgeInfo {
  id: string;
  name: string;
  how: string;
  earned: boolean;
}

export function ProfileTab({
  duelists,
  season,
  leaderboard,
  onOpenHeadToHead,
}: ProfileTabProps) {
  const [player, setPlayer] = useState<Duelist | null>(() => getCurrentPlayer(duelists));
  const [cardId, setCardId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<BadgeInfo | null>(null);

  const activePlayer = player ? duelists.find((d) => d.id === player.id) ?? player : null;

  const { streak, badges } = useMemo(() => {
    if (!activePlayer) return { streak: 0, badges: [] as BadgeInfo[] };
    const roundsDesc = [...season.rounds].reverse();
    let s = 0;
    for (const r of roundsDesc) {
      if (r.entries.some((e) => e.duelistId === activePlayer.id)) s++;
      else break;
    }

    const myEntries = season.rounds
      .map((r) => ({
        round: r,
        entry: r.entries.find((e) => e.duelistId === activePlayer.id),
      }))
      .filter((x) => Boolean(x.entry));

    const hasChampion = myEntries.some((x) => x.entry?.placement === 1);
    const hasTop8 = myEntries.some(
      (x) => x.round.entries.length > 8 && x.entry?.placement != null && x.entry.placement <= 8,
    );
    const decks = new Set(
      myEntries.map((x) => x.entry?.deck?.trim()).filter((d): d is string => Boolean(d)),
    );
    const hasDeckVariety = decks.size >= 3;

    const myRank = leaderboard.find((r) => r.duelist.id === activePlayer.id)?.rank ?? 9999;
    let hasGiantSlayer = false;
    let hasComeback = false;

    for (const { round, entry } of myEntries) {
      const matches = round.importedMatches ?? [];
      if (matches.length === 0) continue;
      for (const m of matches) {
        if (m.winner === activePlayer.id) {
          const oppId = m.p1 === activePlayer.id ? m.p2 : m.p1;
          const oppRank = leaderboard.find((r) => r.duelist.id === oppId)?.rank ?? 9999;
          if (oppRank < myRank) hasGiantSlayer = true;
        }
      }
      const r1 = matches.find((m) => m.round === 1 && (m.p1 === activePlayer.id || m.p2 === activePlayer.id));
      if (r1 && r1.winner && r1.winner !== activePlayer.id && entry?.placement != null && entry.placement <= 3) {
        hasComeback = true;
      }
    }

    const list: BadgeInfo[] = [
      { id: 'champ', name: 'Champion', how: 'Win at least one event (1st place).', earned: hasChampion },
      { id: 'top8', name: 'Top 8', how: 'Place in the top 8 of an event with more than 8 players.', earned: hasTop8 },
      { id: 'perfect', name: 'Perfect Attendance', how: `Attend ${PERFECT_ATTENDANCE_TARGET} events in a row.`, earned: s >= PERFECT_ATTENDANCE_TARGET },
      { id: 'variety', name: 'Deck Variety', how: 'Play at least 3 different decks in the season.', earned: hasDeckVariety },
      { id: 'slayer', name: 'Giant Slayer', how: 'Win a match against a higher-ranked player.', earned: hasGiantSlayer },
      { id: 'comeback', name: 'Comeback', how: 'Lose Round 1 and still finish in the top 3.', earned: hasComeback },
    ];
    return { streak: s, badges: list };
  }, [activePlayer, season.rounds, leaderboard]);

  const submitId = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = cardId.replace(/\D/g, '');
    if (!digits) {
      setError('You have no ID identified yet, ask your organiser for registration');
      return;
    }
    const match = findDuelistByKonamiId(digits, duelists);
    if (!match) {
      setError('You have no ID identified yet, ask your organiser for registration');
      return;
    }
    setCurrentPlayerId(match.id);
    setPlayer(match);
    setCardId('');
  };

  if (!activePlayer) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: '#080B11',
          color: '#ECE8DC',
          padding: 'calc(24px + env(safe-area-inset-top, 0px)) 16px calc(84px + env(safe-area-inset-bottom, 0px))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <form
          onSubmit={submitId}
          style={{
            background: '#0F1624',
            border: '1px solid #1D3347',
            borderRadius: 16,
            padding: 20,
            width: '100%',
            maxWidth: 380,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>See your profile</h2>
          <p style={{ margin: 0, fontSize: 13, color: '#A7ADBA' }}>Enter your Card Game ID</p>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Card Game ID"
            value={cardId}
            onChange={(e) => setCardId(e.target.value.replace(/\D/g, ''))}
            className="input"
          />
          {error && <div style={{ color: '#F87171', fontSize: 12 }}>{error}</div>}
          <button type="submit" className="btn btn-gold" style={{ minHeight: 44 }}>
            View my profile
          </button>
        </form>
      </div>
    );
  }

  const initials = activePlayer.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const maskedId = `•••${activePlayer.id.slice(-3)}`;
  const remaining = Math.max(0, PERFECT_ATTENDANCE_TARGET - streak);
  const progressPct = Math.min(100, (streak / PERFECT_ATTENDANCE_TARGET) * 100);

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#080B11',
        color: '#ECE8DC',
        padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px calc(84px + env(safe-area-inset-bottom, 0px))',
        maxWidth: 480,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          background: '#0F1624',
          border: '1px solid #1D3347',
          borderRadius: 16,
          padding: 16,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            border: '2px solid #E0B84C',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            fontWeight: 800,
            color: '#E0B84C',
            flexShrink: 0,
          }}
        >
          {initials}
        </div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{activePlayer.name}</div>
          <div style={{ fontSize: 13, color: '#A7ADBA' }}>Card Game ID {maskedId}</div>
        </div>
      </div>

      <div
        style={{
          background: '#0F1624',
          border: '1px solid #1D3347',
          borderRadius: 16,
          padding: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 32, fontWeight: 800, color: '#E0B84C' }}>{streak}</span>
          <span style={{ fontSize: 14, color: '#A7ADBA' }}>events in a row</span>
        </div>
        <div style={{ fontSize: 12, color: '#A7ADBA', marginTop: 6 }}>
          {remaining === 0
            ? 'Perfect Attendance unlocked'
            : `${remaining} more events to unlock Perfect Attendance`}
        </div>
        <div
          style={{
            height: 6,
            background: '#1D3347',
            borderRadius: 999,
            marginTop: 8,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: '#E0B84C',
            }}
          />
        </div>
      </div>

      <div
        style={{
          background: '#0F1624',
          border: '1px solid #1D3347',
          borderRadius: 16,
          padding: 16,
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#A7ADBA', marginBottom: 12 }}>
          SEASON BADGES
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {badges.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBadge(b)}
              style={{
                background: 'none',
                border: 'none',
                padding: 4,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
                minHeight: 44,
              }}
            >
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  background: b.earned ? '#E0B84C' : '#1A2333',
                  color: b.earned ? '#080B11' : '#A7ADBA',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {b.earned ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
                  </svg>
                ) : (
                  <Lock size={16} />
                )}
              </div>
              <span
                style={{
                  fontSize: 11,
                  textAlign: 'center',
                  color: b.earned ? '#ECE8DC' : '#64748B',
                  fontWeight: 600,
                }}
              >
                {b.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpenHeadToHead(activePlayer)}
        style={{
          background: '#0F1624',
          border: '1px solid #1D3347',
          borderRadius: 16,
          padding: '16px',
          minHeight: 44,
          color: '#ECE8DC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 15,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <span>Head to head records</span>
        <ChevronRight size={18} color="#A7ADBA" />
      </button>

      <button
        type="button"
        className="btn btn-ghost btn-sm"
        style={{ alignSelf: 'center', marginTop: 4, color: '#A7ADBA' }}
        onClick={() => {
          setCurrentPlayerId(null);
          setPlayer(null);
        }}
      >
        Forget me on this phone
      </button>

      {selectedBadge && (
        <div
          onClick={() => setSelectedBadge(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 60,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0F1624',
              borderTop: '1px solid #1D3347',
              borderRadius: '18px 18px 0 0',
              padding: '16px 18px calc(24px + env(safe-area-inset-bottom, 0px))',
              width: '100%',
              maxWidth: 480,
            }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#E0B84C' }}>
              {selectedBadge.name}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: '#ECE8DC' }}>{selectedBadge.how}</p>
          </div>
        </div>
      )}
    </div>
  );
}
