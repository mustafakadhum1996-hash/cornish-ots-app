import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Edit3,
  Maximize2,
  Plus,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeRoundEntryPoints } from '../engine/leaderboard';
import type {
  Duelist,
  Round,
  RoundEntry,
  RoundMatch,
  ScoringRules,
  Season,
  TournamentFormat,
} from '../types';
import { AttributeBadge } from './AttributeBadge';
import { EventTimerCard } from './EventTimerCard';

interface RoundsManagerProps {
  season: Season;
  duelists: Duelist[];
  onSaveRound: (round: Round) => void;
  onDeleteRound: (roundId: string) => void;
  onAddDuelist: (duelist: Duelist) => void;
  readOnly?: boolean;
}

const FORMATS: TournamentFormat[] = [
  'Advanced',
  'Edison',
  'Goat',
  'Time Wizard',
  'Speed Duel',
];

const QUICK_RECORDS: Array<{ label: string; wins: number; losses: number; draws: number }> = [
  { label: '4-0', wins: 4, losses: 0, draws: 0 },
  { label: '3-1', wins: 3, losses: 1, draws: 0 },
  { label: '2-2', wins: 2, losses: 2, draws: 0 },
  { label: '1-3', wins: 1, losses: 3, draws: 0 },
  { label: '0-4', wins: 0, losses: 4, draws: 0 },
  { label: '3-0', wins: 3, losses: 0, draws: 0 },
  { label: '2-1', wins: 2, losses: 1, draws: 0 },
  { label: '1-2', wins: 1, losses: 2, draws: 0 },
];

export function RoundsManager({
  season,
  duelists,
  onSaveRound,
  onDeleteRound,
  onAddDuelist,
  readOnly = false,
}: RoundsManagerProps) {
  const sortedRounds = useMemo(
    () => [...season.rounds].sort((a, b) => b.number - a.number),
    [season.rounds],
  );

  const [selectedRoundId, setSelectedRoundId] = useState<string>(
    sortedRounds[0]?.id ?? '',
  );
  const [editingRound, setEditingRound] = useState<Round | null>(null);
  const [initialStep, setInitialStep] = useState<'setup' | 'scores'>('setup');
  const [isNewRound, setIsNewRound] = useState(false);

  useEffect(() => {
    if (!sortedRounds.some((r) => r.id === selectedRoundId)) {
      setSelectedRoundId(sortedRounds[0]?.id ?? '');
    }
  }, [sortedRounds, selectedRoundId]);

  const duelistMap = useMemo(
    () => new Map(duelists.map((d) => [d.id, d])),
    [duelists],
  );

  const selectedRound =
    sortedRounds.find((r) => r.id === selectedRoundId) ?? sortedRounds[0] ?? null;

  const openNewRoundModal = () => {
    const nextNumber =
      season.rounds.reduce((max, r) => Math.max(max, r.number), 0) + 1;
    const today = new Date().toISOString().slice(0, 10);
    setIsNewRound(true);
    setInitialStep('setup');
    setEditingRound({
      id: `round-${Date.now()}`,
      number: nextNumber,
      name: `Week ${nextNumber} — Friday Night Locals`,
      date: today,
      format: 'Advanced',
      notes: '',
      entries: duelists.slice(0, Math.min(8, duelists.length)).map((d) => ({
        duelistId: d.id,
        wins: 0,
        losses: 0,
        draws: 0,
        deck: d.favoriteDeck,
        bonusPoints: 0,
        otsPacksWon: 1,
      })),
      matches: [],
    });
  };

  const openEditRoundModal = (round: Round, step: 'setup' | 'scores') => {
    setIsNewRound(false);
    setInitialStep(step);
    setEditingRound(JSON.parse(JSON.stringify(round)) as Round);
  };

  return (
    <div>
      <EventTimerCard
        round={selectedRound ?? sortedRounds[0]}
        canEdit={!readOnly}
        onSaveTimer={onSaveRound}
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
            Season Events & Event Logs
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            {readOnly
              ? 'Viewing the event log. Admin sign-in is required to record or edit events.'
              : 'Record weekly Swiss events, deck choices, OTS prizing, and optional head-to-head pairings.'}
          </div>
        </div>
        {!readOnly && (
          <button
            type="button"
            className="btn btn-gold"
            onClick={openNewRoundModal}
          >
            <Plus size={16} />
            Record New Event
          </button>
        )}
      </div>

      {sortedRounds.length === 0 ? (
        <div className="panel empty-state">
          <p style={{ margin: '0 0 12px' }}>No events recorded in this season yet.</p>
          {!readOnly && (
            <button type="button" className="btn btn-gold" onClick={openNewRoundModal}>
              <Plus size={15} /> Create Event 1
            </button>
          )}
        </div>
      ) : (
        <div className="rounds-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sortedRounds.map((round) => {
              const winnerEntry =
                round.entries.find((e) => e.placement === 1) ??
                [...round.entries].sort(
                  (a, b) =>
                    computeRoundEntryPoints(b, season.scoring).total -
                    computeRoundEntryPoints(a, season.scoring).total,
                )[0];
              const winner = winnerEntry
                ? duelistMap.get(winnerEntry.duelistId)
                : null;
              const packsSum = round.entries.reduce(
                (s, e) => s + (e.otsPacksWon ?? 0),
                0,
              );

              return (
                <button
                  key={round.id}
                  type="button"
                  className={`round-list-item ${
                    selectedRound?.id === round.id ? 'selected' : ''
                  }`}
                  onClick={() => setSelectedRoundId(round.id)}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: 'var(--gold-400)',
                      }}
                    >
                      ROUND {round.number}
                    </span>
                    <span className="format-badge">{round.format}</span>
                  </div>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '0.94rem',
                      margin: '5px 0 6px',
                    }}
                  >
                    {round.name}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      fontSize: '0.76rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={12} /> {round.date}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Users size={12} /> {round.entries.length} Duelists
                    </span>
                    <span className="font-mono" style={{ color: 'var(--cyan-400)' }}>
                      {packsSum} Packs
                    </span>
                  </div>
                  {winner && (
                    <div
                      style={{
                        marginTop: 8,
                        paddingTop: 7,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        fontSize: '0.76rem',
                        color: 'var(--gold-400)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <Trophy size={12} />
                      <span>
                        1st: <strong>{winner.name}</strong> ({winnerEntry?.deck})
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {selectedRound && (
            <div className="panel">
              <div className="panel-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="ots-pill">Round {selectedRound.number}</span>
                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                      {selectedRound.name}
                    </h3>
                    <span className="format-badge">{selectedRound.format}</span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                      marginTop: 5,
                    }}
                  >
                    {selectedRound.date}
                    {selectedRound.notes ? ` • ${selectedRound.notes}` : ''}
                  </div>
                </div>

                <div className="toolbar-group">
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        className="btn btn-gold btn-sm"
                        onClick={() => openEditRoundModal(selectedRound, 'scores')}
                      >
                        <Maximize2 size={14} /> Enter Scores
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openEditRoundModal(selectedRound, 'setup')}
                      >
                        <Edit3 size={14} /> Setup & Players
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete Round ${selectedRound.number} (${selectedRound.name})?`,
                            )
                          ) {
                            onDeleteRound(selectedRound.id);
                          }
                        }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="table-scroll">
                <table className="standings-table">
                  <thead>
                    <tr>
                      <th>Place</th>
                      <th>Duelist</th>
                      <th>Deck</th>
                      <th className="center">W-L-D</th>
                      <th className="num">Base Pts</th>
                      <th className="num">Bonus</th>
                      <th className="num">Round Total</th>
                      <th className="num">OTS Packs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...selectedRound.entries]
                      .sort((a, b) => {
                        if (a.placement && b.placement) {
                          return a.placement - b.placement;
                        }
                        if (a.placement) return -1;
                        if (b.placement) return 1;
                        return (
                          computeRoundEntryPoints(b, season.scoring).total -
                          computeRoundEntryPoints(a, season.scoring).total
                        );
                      })
                      .map((entry, idx) => {
                        const duelist = duelistMap.get(entry.duelistId);
                        if (!duelist) return null;
                        const pts = computeRoundEntryPoints(entry, season.scoring);
                        const place = entry.placement ?? idx + 1;
                        return (
                          <tr key={entry.duelistId}>
                            <td>
                              <span
                                className={`rank-badge ${
                                  place <= 3 ? `r${place}` : ''
                                }`}
                              >
                                #{place}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <AttributeBadge attribute={duelist.attribute} />
                                <span style={{ fontWeight: 600 }}>{duelist.name}</span>
                              </div>
                            </td>
                            <td>
                              <span className="deck-tag">{entry.deck}</span>
                            </td>
                            <td className="center font-mono">
                              {entry.wins}-{entry.losses}-{entry.draws}
                            </td>
                            <td className="num font-mono">{pts.basePoints}</td>
                            <td className="num font-mono" style={{ color: 'var(--text-secondary)' }}>
                              {pts.bonusPoints > 0 ? `+${pts.bonusPoints}` : '0'}
                            </td>
                            <td
                              className="num font-mono"
                              style={{ fontWeight: 700, color: 'var(--gold-400)' }}
                            >
                              +{pts.total}
                            </td>
                            <td className="num font-mono" style={{ color: 'var(--cyan-400)' }}>
                              {entry.otsPacksWon ?? 0}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {selectedRound.matches && selectedRound.matches.length > 0 && (
                <div
                  style={{
                    padding: '16px 20px',
                    borderTop: '1px solid var(--border-muted)',
                    background: 'rgba(8, 11, 17, 0.4)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--text-secondary)',
                      marginBottom: 10,
                    }}
                  >
                    <Swords size={14} style={{ color: 'var(--gold-400)' }} />
                    Logged Head-to-Head Pairings ({selectedRound.matches.length})
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {selectedRound.matches.map((m) => {
                      const pA = duelistMap.get(m.playerAId);
                      const pB = m.playerBId ? duelistMap.get(m.playerBId) : null;
                      return (
                        <div
                          key={m.id}
                          style={{
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: '1px solid var(--border-muted)',
                            background: 'var(--bg-surface)',
                            fontSize: '0.82rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <div>
                            <span
                              style={{
                                fontWeight: m.winnerId === m.playerAId ? 700 : 500,
                                color:
                                  m.winnerId === m.playerAId
                                    ? 'var(--gold-400)'
                                    : 'var(--text-primary)',
                              }}
                            >
                              {pA?.name ?? 'Unknown'}
                            </span>
                            <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>
                              vs
                            </span>
                            <span
                              style={{
                                fontWeight: m.winnerId === m.playerBId ? 700 : 500,
                                color:
                                  m.winnerId === m.playerBId
                                    ? 'var(--gold-400)'
                                    : 'var(--text-primary)',
                              }}
                            >
                              {pB ? pB.name : 'BYE'}
                            </span>
                          </div>
                          <span className="font-mono" style={{ fontWeight: 700 }}>
                            {m.playerAGames}-{m.playerBGames}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {editingRound && (
        <RoundWorkflowModal
          round={editingRound}
          isNew={isNewRound}
          initialStep={initialStep}
          scoring={season.scoring}
          duelists={duelists}
          onAddDuelist={onAddDuelist}
          onClose={() => setEditingRound(null)}
          onSave={(saved) => {
            onSaveRound(saved);
            setSelectedRoundId(saved.id);
            setEditingRound(null);
          }}
        />
      )}
    </div>
  );
}

interface RoundWorkflowModalProps {
  round: Round;
  isNew: boolean;
  initialStep: 'setup' | 'scores';
  scoring: ScoringRules;
  duelists: Duelist[];
  onAddDuelist: (duelist: Duelist) => void;
  onClose: () => void;
  onSave: (round: Round) => void;
}

function RoundWorkflowModal({
  round,
  isNew,
  initialStep,
  scoring,
  duelists,
  onAddDuelist,
  onClose,
  onSave,
}: RoundWorkflowModalProps) {
  const [draft, setDraft] = useState<Round>(round);
  const [step, setStep] = useState<'setup' | 'scores'>(initialStep);
  const [scoreMode, setScoreMode] = useState<'cards' | 'matches'>('cards');
  const [playerSearch, setPlayerSearch] = useState('');

  // Quick-add player fields (shared across Setup and Score window)
  const [quickName, setQuickName] = useState('');
  const [quickKcgnId, setQuickKcgnId] = useState('');
  const [quickDeck, setQuickDeck] = useState('');

  const enrolledSet = useMemo(
    () => new Set(draft.entries.map((e) => e.duelistId)),
    [draft.entries],
  );

  const duelistMap = useMemo(
    () => new Map(duelists.map((d) => [d.id, d])),
    [duelists],
  );

  const toggleDuelist = (duelist: Duelist) => {
    if (enrolledSet.has(duelist.id)) {
      setDraft((prev) => ({
        ...prev,
        entries: prev.entries.filter((e) => e.duelistId !== duelist.id),
      }));
    } else {
      const nextEntry: RoundEntry = {
        duelistId: duelist.id,
        wins: 0,
        losses: 0,
        draws: 0,
        deck: duelist.favoriteDeck,
        bonusPoints: 0,
        otsPacksWon: 1,
      };
      setDraft((prev) => ({
        ...prev,
        entries: [...prev.entries, nextEntry],
      }));
    }
  };

  const handleQuickAddPlayer = (openScoresImmediately = false) => {
    if (!quickName.trim()) return;
    const newDuelist: Duelist = {
      id: `d-${Date.now()}`,
      name: quickName.trim(),
      kcgnId: quickKcgnId.trim() || undefined,
      favoriteDeck: quickDeck.trim() || 'Rogue Deck',
      attribute: 'DARK',
      joinedDate: new Date().toISOString().slice(0, 10),
    };
    onAddDuelist(newDuelist);
    setDraft((prev) => ({
      ...prev,
      entries: [
        ...prev.entries,
        {
          duelistId: newDuelist.id,
          wins: 0,
          losses: 0,
          draws: 0,
          deck: newDuelist.favoriteDeck,
          bonusPoints: 0,
          otsPacksWon: 1,
        },
      ],
    }));
    setQuickName('');
    setQuickKcgnId('');
    setQuickDeck('');
    if (openScoresImmediately) {
      setStep('scores');
    }
  };

  const updateEntry = (duelistId: string, patch: Partial<RoundEntry>) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.duelistId === duelistId ? { ...e, ...patch } : e,
      ),
    }));
  };

  const stepEntryField = (
    duelistId: string,
    field: 'wins' | 'losses' | 'draws' | 'bonusPoints' | 'otsPacksWon',
    delta: number,
  ) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => {
        if (e.duelistId !== duelistId) return e;
        const current = e[field] ?? 0;
        return { ...e, [field]: Math.max(0, current + delta) };
      }),
    }));
  };

  const autoRankPlacements = () => {
    setDraft((prev) => {
      const ranked = [...prev.entries].sort((a, b) => {
        const ptsB = computeRoundEntryPoints(b, scoring).total;
        const ptsA = computeRoundEntryPoints(a, scoring).total;
        if (ptsB !== ptsA) return ptsB - ptsA;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
      });
      const placeMap = new Map<string, number>();
      ranked.forEach((e, idx) => placeMap.set(e.duelistId, idx + 1));
      return {
        ...prev,
        entries: prev.entries.map((e) => ({
          ...e,
          placement: placeMap.get(e.duelistId),
        })),
      };
    });
  };

  const addMatchRow = () => {
    const participants = draft.entries.map((e) => e.duelistId);
    if (participants.length < 2) return;
    const newMatch: RoundMatch = {
      id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerAId: participants[0],
      playerBId: participants[1],
      playerAGames: 2,
      playerBGames: 0,
      winnerId: participants[0],
    };
    setDraft((prev) => ({
      ...prev,
      matches: [...(prev.matches ?? []), newMatch],
    }));
  };

  const updateMatch = (matchId: string, patch: Partial<RoundMatch>) => {
    setDraft((prev) => ({
      ...prev,
      matches: (prev.matches ?? []).map((m) => {
        if (m.id !== matchId) return m;
        const merged = { ...m, ...patch };
        if (merged.playerBId === null) {
          merged.winnerId = merged.playerAId;
        } else if (merged.playerAGames > merged.playerBGames) {
          merged.winnerId = merged.playerAId;
        } else if (merged.playerBGames > merged.playerAGames) {
          merged.winnerId = merged.playerBId;
        } else {
          merged.winnerId = 'DRAW';
        }
        return merged;
      }),
    }));
  };

  const syncStandingsFromMatches = () => {
    const tallies = new Map<
      string,
      { wins: number; losses: number; draws: number }
    >();
    for (const entry of draft.entries) {
      tallies.set(entry.duelistId, { wins: 0, losses: 0, draws: 0 });
    }
    for (const m of draft.matches ?? []) {
      const a = tallies.get(m.playerAId);
      const b = m.playerBId ? tallies.get(m.playerBId) : null;
      if (m.playerBId === null) {
        if (a) a.wins += 1;
        continue;
      }
      if (m.winnerId === 'DRAW') {
        if (a) a.draws += 1;
        if (b) b.draws += 1;
      } else if (m.winnerId === m.playerAId) {
        if (a) a.wins += 1;
        if (b) b.losses += 1;
      } else if (m.winnerId === m.playerBId) {
        if (b) b.wins += 1;
        if (a) a.losses += 1;
      }
    }

    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => {
        const t = tallies.get(e.duelistId);
        return t ? { ...e, ...t } : e;
      }),
    }));
    setScoreMode('cards');
  };

  const filteredEntries = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return draft.entries;
    return draft.entries.filter((e) => {
      const d = duelistMap.get(e.duelistId);
      return (
        (d?.name.toLowerCase().includes(q) ?? false) ||
        (d?.kcgnId?.toLowerCase().includes(q) ?? false) ||
        e.deck.toLowerCase().includes(q)
      );
    });
  }, [draft.entries, duelistMap, playerSearch]);

  const totalPacksDraft = draft.entries.reduce(
    (s, e) => s + (e.otsPacksWon ?? 0),
    0,
  );

  const handleSave = () => {
    if (!draft.name.trim() || draft.entries.length === 0) return;
    onSave(draft);
  };

  // STEP 1: Round Setup & Players Selection
  if (step === 'setup') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
        <div
          className="modal-card"
          style={{ maxWidth: 820 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header">
            <div>
              <h2 style={{ margin: 0, fontSize: '1.14rem' }}>
                {isNew
                  ? `Step 1: Setup Event ${draft.number} & Players`
                  : `Event ${draft.number} — Setup & Players`}
              </h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                Select or add participating players, then open the large Score Entry window to record results.
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              <X size={18} />
            </button>
          </div>

          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field-grid">
              <label className="field-label">
                Event Title
                <input
                  type="text"
                  className="text-input"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '86px 1fr 1fr', gap: 10 }}>
                <label className="field-label">
                  Event #
                  <input
                    type="number"
                    min={1}
                    className="number-input"
                    value={draft.number}
                    onChange={(e) =>
                      setDraft({ ...draft, number: Math.max(1, Number(e.target.value)) })
                    }
                  />
                </label>
                <label className="field-label">
                  Date
                  <input
                    type="date"
                    className="text-input"
                    value={draft.date}
                    onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Format
                  <select
                    className="select-input"
                    value={draft.format}
                    onChange={(e) =>
                      setDraft({ ...draft, format: e.target.value as TournamentFormat })
                    }
                  >
                    {FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <label className="field-label">
              Event Notes (Optional)
              <input
                type="text"
                className="text-input"
                placeholder="e.g., Win-a-Box night, 4 rounds Swiss, OTS Pack 29 prizing"
                value={draft.notes ?? ''}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </label>

            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Participating Players ({draft.entries.length} selected)
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      entries:
                        prev.entries.length === duelists.length
                          ? []
                          : duelists.map(
                              (d) =>
                                prev.entries.find((e) => e.duelistId === d.id) ?? {
                                  duelistId: d.id,
                                  wins: 0,
                                  losses: 0,
                                  draws: 0,
                                  deck: d.favoriteDeck,
                                  bonusPoints: 0,
                                  otsPacksWon: 1,
                                },
                            ),
                    }))
                  }
                >
                  {draft.entries.length === duelists.length ? 'Clear All' : 'Select All'}
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {duelists.map((d) => {
                  const active = enrolledSet.has(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleDuelist(d)}
                      className={`btn btn-sm ${active ? 'btn-gold' : ''}`}
                    >
                      {active && <Check size={12} />}
                      {d.name}
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(8, 11, 17, 0.6)',
                  border: '1px solid var(--border-muted)',
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  className="text-input"
                  placeholder="New player name *"
                  style={{ flex: '1 1 160px', padding: '7px 10px' }}
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                />
                <input
                  type="text"
                  className="text-input font-mono"
                  placeholder="Konami ID (optional)"
                  style={{ flex: '1 1 150px', padding: '7px 10px' }}
                  value={quickKcgnId}
                  onChange={(e) => setQuickKcgnId(e.target.value)}
                />
                <input
                  type="text"
                  className="text-input"
                  placeholder="Deck (optional)"
                  style={{ flex: '1 1 140px', padding: '7px 10px' }}
                  value={quickDeck}
                  onChange={(e) => setQuickDeck(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!quickName.trim()}
                  onClick={() => handleQuickAddPlayer(false)}
                >
                  <Plus size={13} /> Add & Enroll
                </button>
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  disabled={!quickName.trim()}
                  onClick={() => handleQuickAddPlayer(true)}
                  title="Add player and open the large Score Entry window immediately"
                >
                  Add & Enter Scores <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>

          <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <div style={{ display: 'flex', gap: 10 }}>
              {!isNew && (
                <button
                  type="button"
                  className="btn"
                  disabled={!draft.name.trim() || draft.entries.length === 0}
                  onClick={handleSave}
                >
                  Save Event
                </button>
              )}
              <button
                type="button"
                className="btn btn-gold"
                disabled={!draft.name.trim() || draft.entries.length === 0}
                onClick={() => setStep('scores')}
              >
                <Maximize2 size={15} />
                Open Score Entry Window ({draft.entries.length} Players)
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // STEP 2: Large Dedicated Score Entry Window
  return (
    <div
      className="modal-backdrop score-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Large Round Score Entry Window"
    >
      <div className="score-window-card" onClick={(e) => e.stopPropagation()}>
        <div
          className="modal-header"
          style={{
            background: 'linear-gradient(135deg, rgba(16, 22, 34, 0.98), rgba(22, 30, 46, 0.96))',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="ots-pill">EVENT {draft.number} SCOREBOARD</span>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{draft.name}</h2>
              <span className="format-badge">{draft.format}</span>
            </div>
            <div
              className="font-mono"
              style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}
            >
              {draft.date} • {draft.entries.length} Players • {totalPacksDraft} OTS Packs • Scoring:{' '}
              {scoring.pointsPerWin}W / {scoring.pointsPerDraw}D / {scoring.pointsPerLoss}L (+
              {scoring.participationPoints} Participation)
            </div>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setStep('setup')}
            >
              <ArrowLeft size={14} /> Back to Players
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Close score entry window"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Sub-toolbar inside the large window */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '12px 22px',
            borderBottom: '1px solid var(--border-muted)',
            background: 'rgba(8, 11, 17, 0.45)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <div className="tab-group" style={{ padding: 3 }}>
              <button
                type="button"
                className={`tab-btn ${scoreMode === 'cards' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={() => setScoreMode('cards')}
              >
                Quick Score Cards ({draft.entries.length})
              </button>
              <button
                type="button"
                className={`tab-btn ${scoreMode === 'matches' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={() => setScoreMode('matches')}
              >
                <Swords size={14} /> Match Pairings ({draft.matches?.length ?? 0})
              </button>
            </div>

            {scoreMode === 'cards' && (
              <>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Filter players..."
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    style={{ paddingLeft: 30, width: 190, paddingTop: 6, paddingBottom: 6 }}
                  />
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={autoRankPlacements}
                  title="Automatically assign 1st, 2nd, 3rd... placements by round score"
                >
                  <Sparkles size={14} style={{ color: 'var(--gold-400)' }} />
                  Auto-Rank Placements
                </button>
              </>
            )}
          </div>

          {/* Quick walk-in player add inside the Score window */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              className="text-input"
              placeholder="Walk-in player name..."
              style={{ width: 165, padding: '6px 10px', fontSize: '0.82rem' }}
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
            />
            <input
              type="text"
              className="text-input font-mono"
              placeholder="Konami ID (opt)"
              style={{ width: 130, padding: '6px 10px', fontSize: '0.82rem' }}
              value={quickKcgnId}
              onChange={(e) => setQuickKcgnId(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={!quickName.trim()}
              onClick={() => handleQuickAddPlayer(false)}
            >
              <Plus size={13} /> Add Player
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: '18px 22px' }}>
          {scoreMode === 'cards' ? (
            filteredEntries.length === 0 ? (
              <div className="empty-state">
                No enrolled players match "{playerSearch}".
              </div>
            ) : (
              <div className="score-player-grid">
                {filteredEntries.map((entry) => {
                  const d = duelistMap.get(entry.duelistId);
                  if (!d) return null;
                  const pts = computeRoundEntryPoints(entry, scoring);
                  return (
                    <div
                      key={entry.duelistId}
                      className={`score-player-card ${
                        entry.placement === 1 ? 'place-1' : ''
                      }`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <AttributeBadge attribute={d.attribute} />
                            <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                              {d.name}
                            </span>
                            {entry.placement !== undefined && (
                              <span
                                className={`rank-badge ${
                                  entry.placement <= 3 ? `r${entry.placement}` : ''
                                }`}
                                style={{ height: 22, minWidth: 24, fontSize: '0.72rem' }}
                              >
                                #{entry.placement}
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              marginTop: 6,
                            }}
                          >
                            <input
                              type="text"
                              className="text-input"
                              aria-label={`${d.name} deck`}
                              placeholder="Deck played"
                              style={{ padding: '4px 8px', fontSize: '0.78rem', width: 175 }}
                              value={entry.deck}
                              onChange={(e) =>
                                updateEntry(entry.duelistId, { deck: e.target.value })
                              }
                            />
                            {d.kcgnId && (
                              <span
                                className="font-mono"
                                style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}
                              >
                                ID {d.kcgnId}
                              </span>
                            )}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div
                            className="font-mono tabular-nums"
                            style={{
                              fontSize: '1.35rem',
                              fontWeight: 700,
                              color: 'var(--gold-400)',
                              lineHeight: 1.1,
                            }}
                          >
                            +{pts.total}
                          </div>
                          <div
                            className="font-mono"
                            style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}
                          >
                            ROUND PTS
                          </div>
                        </div>
                      </div>

                      {/* One-click W-L Presets */}
                      <div className="preset-row">
                        <span
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--text-muted)',
                            fontWeight: 600,
                            marginRight: 2,
                          }}
                        >
                          QUICK:
                        </span>
                        {QUICK_RECORDS.map((preset) => {
                          const isActive =
                            entry.wins === preset.wins &&
                            entry.losses === preset.losses &&
                            entry.draws === preset.draws;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              className={`preset-chip ${isActive ? 'active' : ''}`}
                              onClick={() =>
                                updateEntry(entry.duelistId, {
                                  wins: preset.wins,
                                  losses: preset.losses,
                                  draws: preset.draws,
                                })
                              }
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Big Steppers */}
                      <div className="stepper-group">
                        <div className="stepper-box">
                          <span className="stepper-label" style={{ color: 'var(--emerald-400)' }}>
                            Wins
                          </span>
                          <div className="stepper-controls">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Decrease ${d.name} wins`}
                              onClick={() => stepEntryField(entry.duelistId, 'wins', -1)}
                            >
                              −
                            </button>
                            <span className="stepper-val">{entry.wins}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Increase ${d.name} wins`}
                              onClick={() => stepEntryField(entry.duelistId, 'wins', 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="stepper-box">
                          <span className="stepper-label" style={{ color: 'var(--rose-400)' }}>
                            Losses
                          </span>
                          <div className="stepper-controls">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Decrease ${d.name} losses`}
                              onClick={() => stepEntryField(entry.duelistId, 'losses', -1)}
                            >
                              −
                            </button>
                            <span className="stepper-val">{entry.losses}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Increase ${d.name} losses`}
                              onClick={() => stepEntryField(entry.duelistId, 'losses', 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="stepper-box">
                          <span className="stepper-label">Draws</span>
                          <div className="stepper-controls">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Decrease ${d.name} draws`}
                              onClick={() => stepEntryField(entry.duelistId, 'draws', -1)}
                            >
                              −
                            </button>
                            <span className="stepper-val">{entry.draws}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Increase ${d.name} draws`}
                              onClick={() => stepEntryField(entry.duelistId, 'draws', 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="stepper-box">
                          <span className="stepper-label" style={{ color: 'var(--gold-400)' }}>
                            Bonus
                          </span>
                          <div className="stepper-controls">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Decrease ${d.name} bonus points`}
                              onClick={() =>
                                stepEntryField(entry.duelistId, 'bonusPoints', -1)
                              }
                            >
                              −
                            </button>
                            <span className="stepper-val">{entry.bonusPoints ?? 0}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Increase ${d.name} bonus points`}
                              onClick={() =>
                                stepEntryField(entry.duelistId, 'bonusPoints', 1)
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="stepper-box">
                          <span className="stepper-label" style={{ color: 'var(--cyan-400)' }}>
                            Packs
                          </span>
                          <div className="stepper-controls">
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Decrease ${d.name} OTS packs`}
                              onClick={() =>
                                stepEntryField(entry.duelistId, 'otsPacksWon', -1)
                              }
                            >
                              −
                            </button>
                            <span className="stepper-val">{entry.otsPacksWon ?? 0}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              aria-label={`Increase ${d.name} OTS packs`}
                              onClick={() =>
                                stepEntryField(entry.duelistId, 'otsPacksWon', 1)
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={addMatchRow}
                  disabled={draft.entries.length < 2}
                >
                  <Plus size={15} /> Add Match Pairing
                </button>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={syncStandingsFromMatches}
                  disabled={(draft.matches?.length ?? 0) === 0}
                >
                  <Check size={15} /> Apply Match Results to W-L-D
                </button>
              </div>

              {(draft.matches ?? []).length === 0 ? (
                <div className="empty-state">
                  No match pairings added yet. Log pairings to calculate Opponent Match Win % (OMW%) automatically, or use Quick Score Cards.
                </div>
              ) : (
                (draft.matches ?? []).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      alignItems: 'center',
                      padding: 12,
                      borderRadius: 12,
                      border: '1px solid var(--border-muted)',
                      background: 'rgba(8, 11, 17, 0.55)',
                    }}
                  >
                    <select
                      className="select-input"
                      style={{ flex: '1 1 180px' }}
                      value={m.playerAId}
                      onChange={(e) => updateMatch(m.id, { playerAId: e.target.value })}
                    >
                      {draft.entries.map((en) => {
                        const d = duelistMap.get(en.duelistId);
                        return (
                          <option key={en.duelistId} value={en.duelistId}>
                            {d?.name ?? en.duelistId}
                          </option>
                        );
                      })}
                    </select>

                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      {[
                        { label: '2-0', a: 2, b: 0 },
                        { label: '2-1', a: 2, b: 1 },
                        { label: '1-1', a: 1, b: 1 },
                        { label: '1-2', a: 1, b: 2 },
                        { label: '0-2', a: 0, b: 2 },
                      ].map((sc) => {
                        const active =
                          m.playerAGames === sc.a && m.playerBGames === sc.b;
                        return (
                          <button
                            key={sc.label}
                            type="button"
                            className={`preset-chip ${active ? 'active' : ''}`}
                            onClick={() =>
                              updateMatch(m.id, {
                                playerAGames: sc.a,
                                playerBGames: sc.b,
                              })
                            }
                          >
                            {sc.label}
                          </button>
                        );
                      })}
                    </div>

                    <select
                      className="select-input"
                      style={{ flex: '1 1 180px' }}
                      value={m.playerBId ?? 'BYE'}
                      onChange={(e) =>
                        updateMatch(m.id, {
                          playerBId: e.target.value === 'BYE' ? null : e.target.value,
                        })
                      }
                    >
                      <option value="BYE">BYE</option>
                      {draft.entries.map((en) => {
                        const d = duelistMap.get(en.duelistId);
                        return (
                          <option key={en.duelistId} value={en.duelistId}>
                            {d?.name ?? en.duelistId}
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          matches: (prev.matches ?? []).filter((x) => x.id !== m.id),
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn" onClick={() => setStep('setup')}>
            <ArrowLeft size={15} /> Setup & Players
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-gold"
              disabled={!draft.name.trim() || draft.entries.length === 0}
              onClick={handleSave}
            >
              <Check size={16} />
              {isNew ? 'Save & Publish Event' : 'Save Event Scores'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
