import { Check, Edit3, Plus, Trash2, Trophy, UserPlus, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { computeSeasonLeaderboard } from '../engine/leaderboard';
import type { CardAttribute, Duelist, Season } from '../types';
import { AttributeBadge } from './AttributeBadge';

const ATTRIBUTES: CardAttribute[] = [
  'DARK',
  'LIGHT',
  'FIRE',
  'WATER',
  'WIND',
  'EARTH',
  'DIVINE',
];

interface RosterManagerProps {
  duelists: Duelist[];
  seasons: Season[];
  onAddDuelist: (duelist: Duelist) => void;
  onUpdateDuelist: (duelist: Duelist) => void;
  onDeleteDuelist: (duelistId: string) => void;
  readOnly?: boolean;
  showKcgnId?: boolean;
}

export function RosterManager({
  duelists,
  seasons,
  onAddDuelist,
  onUpdateDuelist,
  onDeleteDuelist,
  readOnly = false,
  showKcgnId = true,
}: RosterManagerProps) {
  const [name, setName] = useState('');
  const [kcgnId, setKcgnId] = useState('');
  const [favoriteDeck, setFavoriteDeck] = useState('');
  const [attribute, setAttribute] = useState<CardAttribute>('DARK');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    kcgnId: string;
    favoriteDeck: string;
    attribute: CardAttribute;
  } | null>(null);

  const championshipCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of seasons) {
      if (s.status !== 'completed') continue;
      const top = computeSeasonLeaderboard(s, duelists)[0];
      if (top) counts.set(top.duelist.id, (counts.get(top.duelist.id) ?? 0) + 1);
    }
    return counts;
  }, [seasons, duelists]);

  const isDuelistUsed = (id: string) =>
    seasons.some((s) =>
      s.rounds.some((r) => r.entries.some((e) => e.duelistId === id)),
    );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanedId = kcgnId.trim();
    onAddDuelist({
      id: `d-${Date.now()}`,
      name: name.trim(),
      kcgnId: cleanedId || undefined,
      favoriteDeck: favoriteDeck.trim() || 'Rogue Deck',
      attribute,
      joinedDate: new Date().toISOString().slice(0, 10),
    });
    setName('');
    setKcgnId('');
    setFavoriteDeck('');
  };

  const startEdit = (d: Duelist) => {
    setEditingId(d.id);
    setEditDraft({
      name: d.name,
      kcgnId: d.kcgnId ?? '',
      favoriteDeck: d.favoriteDeck,
      attribute: d.attribute,
    });
  };

  const saveEdit = (d: Duelist) => {
    if (!editDraft || !editDraft.name.trim()) return;
    onUpdateDuelist({
      ...d,
      name: editDraft.name.trim(),
      kcgnId: editDraft.kcgnId.trim() || undefined,
      favoriteDeck: editDraft.favoriteDeck.trim() || 'Rogue Deck',
      attribute: editDraft.attribute,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div className={readOnly ? undefined : 'two-col-roster'}>
      {!readOnly && (
        <form className="panel" style={{ padding: 20, alignSelf: 'start' }} onSubmit={handleAdd}>
        <h3 className="panel-title" style={{ marginBottom: 14 }}>
          <UserPlus size={17} style={{ color: 'var(--gold-400)' }} />
          Add Player to Store
        </h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field-label">
            Player Name *
            <input
              type="text"
              className="text-input"
              placeholder="e.g. Julian Mercer"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field-label">
            Card Game ID (Optional)
            <input
              type="text"
              className="text-input font-mono"
              placeholder="e.g. 0301234567 (leave blank if none)"
              value={kcgnId}
              onChange={(e) => setKcgnId(e.target.value)}
            />
          </label>
          <label className="field-label">
            Primary Deck Archetype
            <input
              type="text"
              className="text-input"
              placeholder="e.g. Ryzeal, Maliss, Blue-Eyes"
              value={favoriteDeck}
              onChange={(e) => setFavoriteDeck(e.target.value)}
            />
          </label>
          <label className="field-label">
            Signature Attribute
            <select
              className="select-input"
              value={attribute}
              onChange={(e) => setAttribute(e.target.value as CardAttribute)}
            >
              {ATTRIBUTES.map((attr) => (
                <option key={attr} value={attr}>
                  {attr}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-gold" style={{ marginTop: 4 }}>
            <Plus size={15} /> Add Player
          </button>
        </div>
      </form>
      )}

      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Users size={17} style={{ color: 'var(--cyan-400)' }} />
            Registered Store Players ({duelists.length})
          </h3>
        </div>
        <div className="table-scroll">
          <table className="standings-table">
            <thead>
              <tr>
                <th>Player</th>
                {showKcgnId && <th>Card Game ID</th>}
                <th>Primary Deck</th>
                <th>Joined</th>
                {!readOnly && <th className="num">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {duelists.map((d) => {
                const used = isDuelistUsed(d.id);
                const isEditing = editingId === d.id && editDraft !== null;
                return (
                  <tr key={d.id}>
                    <td>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <select
                            className="select-input"
                            style={{ padding: '4px 6px', fontSize: '0.75rem' }}
                            value={editDraft.attribute}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                attribute: e.target.value as CardAttribute,
                              })
                            }
                          >
                            {ATTRIBUTES.map((attr) => (
                              <option key={attr} value={attr}>
                                {attr}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            className="text-input"
                            style={{ padding: '5px 8px', width: 150 }}
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, name: e.target.value })
                            }
                          />
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <AttributeBadge attribute={d.attribute} />
                          <span style={{ fontWeight: 600 }}>{d.name}</span>
                          {(championshipCounts.get(d.id) ?? 0) > 0 && (
                            <span
                              className="ots-pill tabular-nums"
                              title={`${championshipCounts.get(d.id)} season win(s)`}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <Trophy size={11} />
                              {championshipCounts.get(d.id)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    {showKcgnId && (
                      <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {isEditing ? (
                          <input
                            type="text"
                            className="text-input font-mono"
                            placeholder="Optional"
                            style={{ padding: '5px 8px', width: 130 }}
                            value={editDraft.kcgnId}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, kcgnId: e.target.value })
                            }
                          />
                        ) : d.kcgnId ? (
                          d.kcgnId
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                    )}
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          className="text-input"
                          style={{ padding: '5px 8px', width: 145 }}
                          value={editDraft.favoriteDeck}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, favoriteDeck: e.target.value })
                          }
                        />
                      ) : (
                        <span className="deck-tag">{d.favoriteDeck}</span>
                      )}
                    </td>
                    <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      {d.joinedDate}
                    </td>
                    {!readOnly && (
                    <td className="num">
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-gold btn-sm"
                              onClick={() => saveEdit(d)}
                              title="Save player"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft(null);
                              }}
                              title="Cancel"
                            >
                              <X size={13} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => startEdit(d)}
                              title="Edit player name or Konami ID"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={used}
                              title={
                                used
                                  ? 'Cannot delete player with recorded season rounds'
                                  : 'Remove player'
                              }
                              onClick={() => onDeleteDuelist(d.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface QuickAddDuelistModalProps {
  onClose: () => void;
  onAddDuelist: (duelist: Duelist) => void;
}

export function QuickAddDuelistModal({
  onClose,
  onAddDuelist,
}: QuickAddDuelistModalProps) {
  const [name, setName] = useState('');
  const [kcgnId, setKcgnId] = useState('');
  const [favoriteDeck, setFavoriteDeck] = useState('');
  const [attribute, setAttribute] = useState<CardAttribute>('DARK');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddDuelist({
      id: `d-${Date.now()}`,
      name: name.trim(),
      kcgnId: kcgnId.trim() || undefined,
      favoriteDeck: favoriteDeck.trim() || 'Rogue Deck',
      attribute,
      joinedDate: new Date().toISOString().slice(0, 10),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <form
        className="modal-card"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} style={{ color: 'var(--gold-400)' }} />
            Add New Player
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <label className="field-label">
            Player Name *
            <input
              type="text"
              className="text-input"
              placeholder="Enter player name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field-label">
            Card Game ID (Optional)
            <input
              type="text"
              className="text-input font-mono"
              placeholder="e.g. 0301234567 (leave blank if none)"
              value={kcgnId}
              onChange={(e) => setKcgnId(e.target.value)}
            />
          </label>
          <div className="field-grid">
            <label className="field-label">
              Deck Archetype (Optional)
              <input
                type="text"
                className="text-input"
                placeholder="e.g. Ryzeal, Blue-Eyes"
                value={favoriteDeck}
                onChange={(e) => setFavoriteDeck(e.target.value)}
              />
            </label>
            <label className="field-label">
              Attribute
              <select
                className="select-input"
                value={attribute}
                onChange={(e) => setAttribute(e.target.value as CardAttribute)}
              >
                {ATTRIBUTES.map((attr) => (
                  <option key={attr} value={attr}>
                    {attr}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold" disabled={!name.trim()}>
            <Check size={15} /> Add Player
          </button>
        </div>
      </form>
    </div>
  );
}

interface SeasonModalProps {
  storeName: string;
  onClose: () => void;
  onCreateSeason: (season: Season) => void;
}

export function CreateSeasonModal({
  storeName,
  onClose,
  onCreateSeason,
}: SeasonModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState('Spring 2027 OTS Championship League');
  const [subtitle, setSubtitle] = useState('8-Week Store Leaderboard • OTS Pack Prizing');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('2027-02-28');
  const [pointsPerWin, setPointsPerWin] = useState(3);
  const [pointsPerDraw, setPointsPerDraw] = useState(1);
  const [pointsPerLoss, setPointsPerLoss] = useState(0);
  const [participationPoints, setParticipationPoints] = useState(1);
  const [dropWorstRounds, setDropWorstRounds] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateSeason({
      id: `season-${Date.now()}`,
      name: name.trim(),
      storeName,
      subtitle: subtitle.trim(),
      startDate,
      endDate,
      status: 'active',
      scoring: {
        pointsPerWin,
        pointsPerDraw,
        pointsPerLoss,
        participationPoints,
        dropWorstRounds,
      },
      rounds: [],
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <form
        className="modal-card"
        style={{ maxWidth: 620 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Create New OTS Season</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field-label">
            Season Name
            <input
              type="text"
              className="text-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field-label">
            Subtitle / Prizing Info
            <input
              type="text"
              className="text-input"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </label>

          <div className="field-grid">
            <label className="field-label">
              Start Date
              <input
                type="date"
                className="text-input"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label className="field-label">
              End Date
              <input
                type="date"
                className="text-input"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
          </div>

          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: 'rgba(8, 11, 17, 0.6)',
              border: '1px solid var(--border-muted)',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10 }}>
              Scoring Configuration
            </div>
            <div className="field-grid">
              <label className="field-label">
                Points per Match Win
                <input
                  type="number"
                  min={0}
                  className="number-input"
                  value={pointsPerWin}
                  onChange={(e) => setPointsPerWin(Number(e.target.value))}
                />
              </label>
              <label className="field-label">
                Points per Draw
                <input
                  type="number"
                  min={0}
                  className="number-input"
                  value={pointsPerDraw}
                  onChange={(e) => setPointsPerDraw(Number(e.target.value))}
                />
              </label>
              <label className="field-label">
                Points per Loss
                <input
                  type="number"
                  min={0}
                  className="number-input"
                  value={pointsPerLoss}
                  onChange={(e) => setPointsPerLoss(Number(e.target.value))}
                />
              </label>
              <label className="field-label">
                Participation Bonus / Round
                <input
                  type="number"
                  min={0}
                  className="number-input"
                  value={participationPoints}
                  onChange={(e) => setParticipationPoints(Number(e.target.value))}
                />
              </label>
            </div>
            <label className="field-label" style={{ marginTop: 10 }}>
              Drop Worst N Rounds (0 = keep all)
              <input
                type="number"
                min={0}
                className="number-input"
                value={dropWorstRounds}
                onChange={(e) => setDropWorstRounds(Math.max(0, Number(e.target.value)))}
              />
            </label>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold">
            <Check size={15} /> Launch Season
          </button>
        </div>
      </form>
    </div>
  );
}

interface HallOfFameModalProps {
  seasons: Season[];
  duelists: Duelist[];
  onClose: () => void;
}

export function HallOfFameModal({
  seasons,
  duelists,
  onClose,
}: HallOfFameModalProps) {
  const completedSeasons = useMemo(
    () =>
      seasons
        .filter((s) => s.status === 'completed')
        .sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate)),
    [seasons],
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 620 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.12rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={18} style={{ color: 'var(--gold-400)' }} />
            Hall of Fame
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {completedSeasons.length === 0 ? (
            <div className="empty-state">
              No completed seasons yet. Mark a season as completed to enshrine its top 3 duelists.
            </div>
          ) : (
            completedSeasons.map((season) => {
              const top3 = computeSeasonLeaderboard(season, duelists).slice(0, 3);
              return (
                <div
                  key={season.id}
                  className="panel"
                  style={{ padding: 14, background: 'rgba(8, 11, 17, 0.5)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: '0.98rem' }}>{season.name}</h3>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {season.startDate} → {season.endDate}
                    </span>
                  </div>
                  {top3.length === 0 ? (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      No standings recorded.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {top3.map((row) => (
                        <div
                          key={row.duelist.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: 'var(--bg-elevated)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                              className="tabular-nums"
                              style={{
                                fontWeight: 800,
                                color: row.rank === 1 ? 'var(--gold-400)' : 'var(--text-secondary)',
                              }}
                            >
                              #{row.rank}
                            </span>
                            <span style={{ fontWeight: 700 }}>{row.duelist.name}</span>
                            <span className="deck-tag">{row.activeDeck}</span>
                          </div>
                          <span className="tabular-nums" style={{ fontWeight: 700 }}>
                            {row.totalPoints} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
