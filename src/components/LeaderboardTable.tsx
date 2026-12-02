import {
  Grid3X3,
  ListOrdered,
  Minus,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LeaderboardRow, Round } from '../types';
import { AttributeBadge } from './AttributeBadge';

interface LeaderboardTableProps {
  rows: LeaderboardRow[];
  rounds: Round[];
  throughRoundNumber: number | null;
  onThroughRoundChange: (roundNumber: number | null) => void;
  onSelectDuelist: (row: LeaderboardRow) => void;
  tvMode?: boolean;
  showKcgnId?: boolean;
}

export function LeaderboardTable({
  rows,
  rounds,
  throughRoundNumber,
  onThroughRoundChange,
  onSelectDuelist,
  tvMode = false,
  showKcgnId = true,
}: LeaderboardTableProps) {
  const [search, setSearch] = useState('');
  const [deckFilter, setDeckFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState<'summary' | 'matrix'>('summary');

  const sortedRounds = useMemo(
    () =>
      [...rounds]
        .filter((r) =>
          throughRoundNumber === null ? true : r.number <= throughRoundNumber,
        )
        .sort((a, b) => a.number - b.number),
    [rounds, throughRoundNumber],
  );

  const deckOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => set.add(r.activeDeck));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (deckFilter !== 'ALL' && row.activeDeck !== deckFilter) return false;
      if (!q) return true;
      return (
        row.duelist.name.toLowerCase().includes(q) ||
        (row.duelist.kcgnId ?? '').toLowerCase().includes(q) ||
        row.activeDeck.toLowerCase().includes(q)
      );
    });
  }, [rows, search, deckFilter]);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">
            <Trophy size={18} style={{ color: 'var(--gold-400)' }} />
            Season Standings
            <span
              className="font-mono"
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                fontWeight: 500,
              }}
            >
              ({filteredRows.length} Duelists • {sortedRounds.length}{' '}
              {sortedRounds.length === 1 ? 'Round' : 'Rounds'})
            </span>
          </h2>
        </div>

        <div className="toolbar-group">
          {!tvMode && (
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
                  placeholder="Search duelist, deck, ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ paddingLeft: 30, width: 205 }}
                />
              </div>

              <select
                className="select-input"
                aria-label="Filter by Deck"
                value={deckFilter}
                onChange={(e) => setDeckFilter(e.target.value)}
              >
                <option value="ALL">All Decks ({deckOptions.length})</option>
                {deckOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </>
          )}

          {rounds.length > 1 && (
            <select
              className="select-input"
              aria-label="Standings through round"
              value={throughRoundNumber ?? 'LATEST'}
              onChange={(e) =>
                onThroughRoundChange(
                  e.target.value === 'LATEST' ? null : Number(e.target.value),
                )
              }
            >
              <option value="LATEST">Through Latest Round</option>
              {[...rounds]
                .sort((a, b) => a.number - b.number)
                .map((r) => (
                  <option key={r.id} value={r.number}>
                    Through Round {r.number} ({r.date})
                  </option>
                ))}
            </select>
          )}

          <div className="tab-group" style={{ padding: 3 }}>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'summary' ? 'active' : ''}`}
              onClick={() => setViewMode('summary')}
              style={{ padding: '5px 10px', fontSize: '0.78rem' }}
            >
              <ListOrdered size={14} />
              Standings
            </button>
            <button
              type="button"
              className={`tab-btn ${viewMode === 'matrix' ? 'active' : ''}`}
              onClick={() => setViewMode('matrix')}
              style={{ padding: '5px 10px', fontSize: '0.78rem' }}
            >
              <Grid3X3 size={14} />
              Round Matrix
            </button>
          </div>
        </div>
      </div>

      {filteredRows.length === 0 ? (
        <div className="empty-state">
          No duelists match the current filters or no rounds have been recorded yet.
        </div>
      ) : (
        <div className="table-scroll">
          <table className="standings-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Move</th>
                <th>Duelist</th>
                <th>Active Deck</th>
                <th className="num">Season Pts</th>
                {viewMode === 'summary' ? (
                  <>
                    <th className="center">W-L-D</th>
                    <th className="num">Win %</th>
                    <th className="num">OMW %</th>
                    <th className="center">Rounds</th>
                    <th className="center">1st Finishes</th>
                    <th className="num">OTS Packs</th>
                  </>
                ) : (
                  sortedRounds.map((round) => (
                    <th key={round.id} className="center">
                      <div>R{round.number}</div>
                      <div
                        style={{
                          fontSize: '0.64rem',
                          color: 'var(--text-muted)',
                          fontWeight: 500,
                        }}
                      >
                        {round.format}
                      </div>
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr
                  key={row.duelist.id}
                  className="standings-row"
                  tabIndex={0}
                  onClick={() => onSelectDuelist(row)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectDuelist(row);
                    }
                  }}
                >
                  <td>
                    <span
                      className={`rank-badge ${row.rank <= 3 ? `r${row.rank}` : ''}`}
                    >
                      #{row.rank}
                    </span>
                  </td>

                  <td>
                    {row.rankDelta === null ? (
                      <span className="delta-pill delta-flat">NEW</span>
                    ) : row.rankDelta > 0 ? (
                      <span className="delta-pill delta-up">
                        <TrendingUp size={11} />+{row.rankDelta}
                      </span>
                    ) : row.rankDelta < 0 ? (
                      <span className="delta-pill delta-down">
                        <TrendingDown size={11} />
                        {row.rankDelta}
                      </span>
                    ) : (
                      <span className="delta-pill delta-flat">
                        <Minus size={11} />
                      </span>
                    )}
                  </td>

                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AttributeBadge attribute={row.duelist.attribute} />
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {row.duelist.name}
                        </div>
                        {showKcgnId && row.duelist.kcgnId && (
                          <div
                            className="font-mono"
                            style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}
                          >
                            KCGN {row.duelist.kcgnId}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className="deck-tag">{row.activeDeck}</span>
                  </td>

                  <td className="num">
                    <span
                      className="font-mono tabular-nums"
                      style={{
                        fontWeight: 700,
                        fontSize: '1rem',
                        color:
                          row.rank === 1
                            ? 'var(--gold-400)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {row.totalPoints}
                    </span>
                    {row.bonusPoints > 0 && (
                      <div
                        className="font-mono"
                        style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}
                      >
                        +{row.bonusPoints} bonus
                      </div>
                    )}
                  </td>

                  {viewMode === 'summary' ? (
                    <>
                      <td className="center font-mono tabular-nums">
                        {row.wins}-{row.losses}-{row.draws}
                      </td>
                      <td className="num font-mono tabular-nums">
                        {row.matchWinPct.toFixed(1)}%
                      </td>
                      <td
                        className="num font-mono tabular-nums"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {row.omwPct !== null ? `${row.omwPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="center font-mono tabular-nums">
                        {row.roundsPlayed}/{sortedRounds.length}
                      </td>
                      <td className="center font-mono tabular-nums">
                        {row.roundWins > 0 ? (
                          <span style={{ color: 'var(--gold-400)', fontWeight: 700 }}>
                            {row.roundWins}x
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>0</span>
                        )}
                      </td>
                      <td
                        className="num font-mono tabular-nums"
                        style={{ color: 'var(--cyan-400)' }}
                      >
                        {row.otsPacksTotal}
                      </td>
                    </>
                  ) : (
                    sortedRounds.map((round) => {
                      const cell = row.roundBreakdown[round.id];
                      if (!cell) {
                        return (
                          <td key={round.id} className="center">
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          </td>
                        );
                      }
                      return (
                        <td key={round.id} className="center">
                          <div
                            className={`round-cell ${
                              cell.placement === 1 ? 'winner' : ''
                            } ${cell.dropped ? 'dropped' : ''}`}
                            title={`${cell.deck} • ${cell.wins}W-${cell.losses}L-${cell.draws}D`}
                          >
                            <span
                              className="font-mono tabular-nums"
                              style={{
                                fontWeight: 700,
                                fontSize: '0.82rem',
                                color:
                                  cell.placement === 1
                                    ? 'var(--gold-400)'
                                    : 'var(--text-primary)',
                              }}
                            >
                              +{cell.points}
                            </span>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '0.67rem',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {cell.wins}-{cell.losses}
                              {cell.draws > 0 ? `-${cell.draws}` : ''}
                            </span>
                          </div>
                        </td>
                      );
                    })
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
