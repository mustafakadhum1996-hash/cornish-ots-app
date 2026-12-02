import { Award, Calendar, Layers, Sparkles, Trophy, X } from 'lucide-react';
import type { LeaderboardRow } from '../types';
import { AttributeBadge } from './AttributeBadge';

interface DuelistProfileModalProps {
  row: LeaderboardRow | null;
  onClose: () => void;
  showKcgnId?: boolean;
}

export function DuelistProfileModal({
  row,
  onClose,
  showKcgnId = true,
}: DuelistProfileModalProps) {
  if (!row) return null;

  const history = row.cumulativeHistory;
  const maxPoints = Math.max(
    10,
    ...history.map((h) => h.cumulativePoints),
  );

  // Build SVG polyline points
  const svgW = 460;
  const svgH = 130;
  const padX = 22;
  const padY = 18;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padY * 2;

  const coords = history.map((pt, idx) => {
    const x =
      history.length === 1
        ? padX + plotW / 2
        : padX + (idx / (history.length - 1)) * plotW;
    const y = padY + plotH - (pt.cumulativePoints / maxPoints) * plotH;
    return { x, y, pt };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const roundCells = Object.values(row.roundBreakdown).sort(
    (a, b) => b.roundNumber - a.roundNumber,
  );

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${row.duelist.name} Season Profile`}
      onClick={onClose}
    >
      <div className="drawer-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className={`rank-badge ${row.rank <= 3 ? `r${row.rank}` : ''}`}>
                #{row.rank}
              </span>
              <h2 style={{ margin: 0, fontSize: '1.18rem' }}>{row.duelist.name}</h2>
              <AttributeBadge attribute={row.duelist.attribute} />
            </div>
            <div
              className="font-mono"
              style={{
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                marginTop: 4,
              }}
            >
              {showKcgnId && row.duelist.kcgnId ? `KCGN ${row.duelist.kcgnId} • ` : ''}
              Active Deck: {row.activeDeck}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close profile"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 10,
            }}
          >
            <div className="kpi-card" style={{ padding: 12 }}>
              <div className="kpi-label">Points</div>
              <div
                className="kpi-value"
                style={{ fontSize: '1.25rem', color: 'var(--gold-400)' }}
              >
                {row.totalPoints}
              </div>
            </div>
            <div className="kpi-card" style={{ padding: 12 }}>
              <div className="kpi-label">Record</div>
              <div className="kpi-value" style={{ fontSize: '1.15rem' }}>
                {row.wins}-{row.losses}-{row.draws}
              </div>
            </div>
            <div className="kpi-card" style={{ padding: 12 }}>
              <div className="kpi-label">Win %</div>
              <div className="kpi-value" style={{ fontSize: '1.15rem' }}>
                {row.matchWinPct.toFixed(1)}%
              </div>
            </div>
            <div className="kpi-card" style={{ padding: 12 }}>
              <div className="kpi-label">OTS Packs</div>
              <div
                className="kpi-value"
                style={{ fontSize: '1.15rem', color: 'var(--cyan-400)' }}
              >
                {row.otsPacksTotal}
              </div>
            </div>
          </div>

          {history.length > 0 && (
            <div
              style={{
                background: 'rgba(8, 11, 17, 0.7)',
                border: '1px solid var(--border-muted)',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} style={{ color: 'var(--gold-400)' }} />
                  Cumulative Points Trajectory
                </span>
                <span className="font-mono" style={{ fontSize: '0.74rem' }}>
                  {row.omwPct !== null ? `OMW ${row.omwPct.toFixed(1)}%` : 'No pairings OMW'}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                style={{ width: '100%', height: 'auto', display: 'block' }}
              >
                <defs>
                  <linearGradient id="goldLine" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#f6d365" />
                  </linearGradient>
                </defs>
                {/* Baseline */}
                <line
                  x1={padX}
                  y1={padY + plotH}
                  x2={svgW - padX}
                  y2={padY + plotH}
                  stroke="rgba(148,163,184,0.2)"
                  strokeDasharray="3 3"
                />
                {coords.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="url(#goldLine)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}
                {coords.map(({ x, y, pt }) => (
                  <g key={pt.roundId}>
                    <circle
                      cx={x}
                      cy={y}
                      r={pt.participated ? 4.5 : 3}
                      fill={pt.participated ? '#f6d365' : '#64748b'}
                      stroke="#080b11"
                      strokeWidth="1.5"
                    />
                    <text
                      x={x}
                      y={y - 9}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.cumulativePoints}
                    </text>
                    <text
                      x={x}
                      y={svgH - 3}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      R{pt.roundNumber}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}

          <div>
            <h3
              style={{
                margin: '0 0 10px',
                fontSize: '0.88rem',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <Calendar size={14} />
              Round-by-Round Log ({roundCells.length} Entered)
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {roundCells.map((cell) => (
                <div
                  key={cell.roundId}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 12,
                    border:
                      cell.placement === 1
                        ? '1px solid rgba(212, 175, 55, 0.4)'
                        : '1px solid var(--border-muted)',
                    background:
                      cell.placement === 1
                        ? 'rgba(212, 175, 55, 0.08)'
                        : 'rgba(255, 255, 255, 0.02)',
                    opacity: cell.dropped ? 0.55 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontWeight: 600,
                        fontSize: '0.88rem',
                      }}
                    >
                      <span className="font-mono" style={{ color: 'var(--gold-400)' }}>
                        R{cell.roundNumber}
                      </span>
                      <span>{cell.roundName}</span>
                      {cell.placement === 1 && (
                        <span
                          className="ots-pill"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Trophy size={10} /> 1st
                        </span>
                      )}
                      {cell.placement && cell.placement > 1 && cell.placement <= 4 && (
                        <span
                          className="format-badge"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                        >
                          <Award size={10} /> #{cell.placement}
                        </span>
                      )}
                      {cell.dropped && (
                        <span className="delta-pill delta-down">DROPPED</span>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        marginTop: 5,
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Layers size={12} /> {cell.deck}
                      </span>
                      <span className="font-mono">
                        Record {cell.wins}W-{cell.losses}L
                        {cell.draws > 0 ? `-${cell.draws}D` : ''}
                      </span>
                      {cell.otsPacksWon > 0 && (
                        <span className="font-mono" style={{ color: 'var(--cyan-400)' }}>
                          {cell.otsPacksWon} OTS {cell.otsPacksWon === 1 ? 'Pack' : 'Packs'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div
                      className="font-mono"
                      style={{
                        fontWeight: 700,
                        fontSize: '1.05rem',
                        color: 'var(--gold-400)',
                      }}
                    >
                      +{cell.points} pts
                    </div>
                    {cell.bonusPoints > 0 && (
                      <div
                        className="font-mono"
                        style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}
                      >
                        ({cell.basePoints} + {cell.bonusPoints} bonus)
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
