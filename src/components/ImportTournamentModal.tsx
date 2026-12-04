import { AlertTriangle, Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Duelist, Round, RoundEntry, Season } from '../types';
import { digitsOnly, type ParsedTournament } from '../utils/kcgnImport';

type ReviewAction = 'ignore' | 'win' | 'draw';

interface ImportTournamentModalProps {
  parsed: ParsedTournament;
  season: Season;
  duelists: Duelist[];
  onClose: () => void;
  onAddDuelist: (duelist: Duelist) => void;
  onSaveRound: (round: Round) => void;
}

export function ImportTournamentModal({
  parsed,
  season,
  duelists,
  onClose,
  onAddDuelist,
  onSaveRound,
}: ImportTournamentModalProps) {
  const [title, setTitle] = useState(parsed.name);
  const [date, setDate] = useState(parsed.date);
  const [reviewActions, setReviewActions] = useState<Record<number, ReviewAction>>({});
  const [unmatchedAction, setUnmatchedAction] = useState<Record<string, 'add' | 'skip'>>({});
  const [includeDropped, setIncludeDropped] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const p of parsed.players) {
      init[p.id] = true;
    }
    return init;
  });

  const alreadyImported = Boolean(
    parsed.id && season.rounds.some((r) => r.importedFrom === parsed.id),
  );

  const duelistByCardId = useMemo(() => {
    const map = new Map<string, Duelist>();
    for (const d of duelists) {
      if (d.kcgnId) map.set(digitsOnly(d.kcgnId), d);
    }
    return map;
  }, [duelists]);

  const recordsByPlayerId = useMemo(() => {
    const map = new Map<string, { wins: number; draws: number; losses: number }>();
    for (const p of parsed.players) {
      let wins = 0;
      let played = 0;
      let draws = 0;
      for (const m of parsed.matches) {
        if (m.p1 !== p.id && m.p2 !== p.id) continue;
        if (m.status !== 'Winner') {
          const action = reviewActions[m.index] ?? 'ignore';
          if (action === 'ignore') continue;
          played += 1;
          if (action === 'draw') draws += 1;
          else if (action === 'win' && m.winner === p.id) wins += 1;
          continue;
        }
        played += 1;
        if (m.winner === p.id) {
          wins += 1;
        } else if (!m.winner && !/bye/i.test(m.status)) {
          draws += 1;
        }
      }
      map.set(p.id, {
        wins,
        draws,
        losses: Math.max(0, played - wins - draws),
      });
    }
    return map;
  }, [parsed, reviewActions]);

  const handleConfirm = () => {
    if (
      alreadyImported &&
      !window.confirm(
        `Event "${parsed.id}" was already imported into this season. Import again anyway?`,
      )
    ) {
      return;
    }

    const entries: RoundEntry[] = [];
    for (const p of parsed.players) {
      const isDropped = p.dropReason !== 'Active';
      if (isDropped && !includeDropped[p.id]) continue;

      let duelist = duelistByCardId.get(p.id);
      if (!duelist) {
        const action = unmatchedAction[p.id] ?? 'add';
        if (action === 'skip') continue;
        const created: Duelist = {
          id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: p.fileName,
          kcgnId: p.id,
          favoriteDeck: 'Unknown',
          attribute: 'DARK',
          joinedDate: new Date().toISOString().slice(0, 10),
        };
        onAddDuelist(created);
        duelist = created;
      }

      const rec = recordsByPlayerId.get(p.id) ?? { wins: 0, draws: 0, losses: 0 };
      entries.push({
        duelistId: duelist.id,
        wins: rec.wins,
        losses: rec.losses,
        draws: rec.draws,
        deck: duelist.favoriteDeck || 'Unknown',
        placement: p.rank > 0 ? p.rank : undefined,
      });
    }

    const nextNum =
      season.rounds.reduce((max, r) => Math.max(max, r.number), 0) + 1;

    const newRound: Round = {
      id: `round-${Date.now()}`,
      number: nextNum,
      name: title.trim() || parsed.name,
      date: date || parsed.date,
      format: 'Advanced',
      entries,
      importedFrom: parsed.id || undefined,
      importedMatches: parsed.matches.map((m) => ({
        round: m.round,
        table: m.table,
        p1: m.p1,
        p2: m.p2,
        winner: m.winner,
      })),
    };

    onSaveRound(newRound);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 760, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
            Import KCGN Tournament {parsed.id ? `(${parsed.id})` : ''}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!parsed.finalized && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(251, 191, 36, 0.14)',
                border: '1px solid var(--amber-400)',
                color: 'var(--amber-400)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} />
              Tournament is not marked Finalized in the file.
            </div>
          )}

          {alreadyImported && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(251, 113, 133, 0.14)',
                border: '1px solid var(--rose-400)',
                color: 'var(--rose-400)',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              Already imported ({parsed.id}). Confirming will ask for an extra confirmation.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 10 }}>
            <label className="field-label">
              Event Title
              <input
                type="text"
                className="text-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="field-label">
              Date
              <input
                type="date"
                className="text-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>

          <div className="table-scroll">
            <table className="standings-table">
              <thead>
                <tr>
                  <th className="center">#</th>
                  <th>Roster / File Name</th>
                  <th className="center">W-L-D</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {parsed.players.map((p) => {
                  const matched = duelistByCardId.get(p.id);
                  const rec = recordsByPlayerId.get(p.id) ?? { wins: 0, draws: 0, losses: 0 };
                  const isDropped = p.dropReason !== 'Active';
                  return (
                    <tr key={p.id || p.fileName}>
                      <td className="center tabular-nums">{p.rank || '—'}</td>
                      <td>
                        <div style={{ fontWeight: 700 }}>
                          {matched ? matched.name : p.fileName}
                          {isDropped && (
                            <span
                              style={{
                                marginLeft: 6,
                                fontSize: '0.72rem',
                                color: 'var(--amber-400)',
                              }}
                            >
                              Dropped
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          File: {p.fileName} · ID {p.id || '—'}
                        </div>
                      </td>
                      <td className="center tabular-nums">
                        {rec.wins}-{rec.losses}-{rec.draws}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {!matched && (
                            <select
                              className="select-input"
                              style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                              value={unmatchedAction[p.id] ?? 'add'}
                              onChange={(e) =>
                                setUnmatchedAction((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value as 'add' | 'skip',
                                }))
                              }
                            >
                              <option value="add">Add as new duelist</option>
                              <option value="skip">Skip</option>
                            </select>
                          )}
                          {isDropped && (
                            <label style={{ fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="checkbox"
                                checked={includeDropped[p.id] ?? true}
                                onChange={(e) =>
                                  setIncludeDropped((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.checked,
                                  }))
                                }
                              />
                              Include
                            </label>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {parsed.needsReview.length > 0 && (
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: 6, color: 'var(--amber-400)' }}>
                Needs review ({parsed.needsReview.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {parsed.needsReview.map((m) => (
                  <div
                    key={m.index}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span>
                      R{m.round} T{m.table || '—'}: {m.p1} vs {m.p2 || 'BYE'} ({m.status || 'Unknown'})
                    </span>
                    <select
                      className="select-input"
                      style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                      value={reviewActions[m.index] ?? 'ignore'}
                      onChange={(e) =>
                        setReviewActions((prev) => ({
                          ...prev,
                          [m.index]: e.target.value as ReviewAction,
                        }))
                      }
                    >
                      <option value="ignore">Ignore</option>
                      <option value="win">Win</option>
                      <option value="draw">Draw</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-gold" onClick={handleConfirm}>
            <Check size={15} />
            Confirm Import
          </button>
        </div>
      </div>
    </div>
  );
}
