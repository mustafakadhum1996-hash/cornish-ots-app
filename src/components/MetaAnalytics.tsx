import { Layers, Scale, ShieldCheck, Trophy } from 'lucide-react';
import { computeDeckMetaStats } from '../engine/leaderboard';
import type { Season } from '../types';

interface MetaAnalyticsProps {
  season: Season;
}

export function MetaAnalytics({ season }: MetaAnalyticsProps) {
  const deckStats = computeDeckMetaStats(season.rounds);
  const maxEntries = Math.max(1, ...deckStats.map((d) => d.entries));
  const totalEntries = deckStats.reduce((sum, d) => sum + d.entries, 0);

  return (
    <div className="two-col-meta">
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Layers size={18} style={{ color: 'var(--cyan-400)' }} />
            Store Deck Metagame Breakdown
          </h2>
          <span className="font-mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            {totalEntries} total deck entries across {season.rounds.length} rounds
          </span>
        </div>

        {deckStats.length === 0 ? (
          <div className="empty-state">No deck data recorded yet for this season.</div>
        ) : (
          <div className="table-scroll">
            <table className="standings-table">
              <thead>
                <tr>
                  <th>Deck Archetype</th>
                  <th className="center">Entries</th>
                  <th className="center">Share</th>
                  <th className="center">W-L-D</th>
                  <th className="num">Win Rate</th>
                  <th className="center">Top 3</th>
                </tr>
              </thead>
              <tbody>
                {deckStats.map((item) => {
                  const share = totalEntries > 0 ? (item.entries / totalEntries) * 100 : 0;
                  const barWidth = (item.entries / maxEntries) * 100;
                  return (
                    <tr key={item.deck}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.deck}</div>
                        <div
                          style={{
                            marginTop: 5,
                            height: 4,
                            width: '100%',
                            maxWidth: 180,
                            background: 'rgba(148, 163, 184, 0.14)',
                            borderRadius: 999,
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${barWidth}%`,
                              height: '100%',
                              background: 'linear-gradient(90deg, var(--cyan-400), var(--gold-400))',
                            }}
                          />
                        </div>
                      </td>
                      <td className="center font-mono">{item.entries}</td>
                      <td className="center font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {share.toFixed(1)}%
                      </td>
                      <td className="center font-mono">
                        {item.wins}-{item.losses}-{item.draws}
                      </td>
                      <td
                        className="num font-mono"
                        style={{
                          fontWeight: 700,
                          color:
                            item.winPct >= 60
                              ? 'var(--emerald-400)'
                              : item.winPct >= 45
                                ? 'var(--text-primary)'
                                : 'var(--rose-400)',
                        }}
                      >
                        {item.winPct.toFixed(1)}%
                      </td>
                      <td className="center font-mono">
                        {item.topPlacements > 0 ? (
                          <span style={{ color: 'var(--gold-400)', fontWeight: 700 }}>
                            {item.topPlacements}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>0</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="panel" style={{ padding: 20 }}>
          <h3 className="panel-title" style={{ marginBottom: 14 }}>
            <Scale size={17} style={{ color: 'var(--gold-400)' }} />
            Season Scoring & Tiebreakers
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.86rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Match Win</span>
              <span className="font-mono" style={{ fontWeight: 700, color: 'var(--emerald-400)' }}>
                +{season.scoring.pointsPerWin} pts
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Match Draw</span>
              <span className="font-mono" style={{ fontWeight: 700 }}>
                +{season.scoring.pointsPerDraw} pts
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Match Loss</span>
              <span className="font-mono" style={{ fontWeight: 700 }}>
                +{season.scoring.pointsPerLoss} pts
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Event Participation</span>
              <span className="font-mono" style={{ fontWeight: 700, color: 'var(--cyan-400)' }}>
                +{season.scoring.participationPoints} pts / round
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Worst Rounds Dropped</span>
              <span className="font-mono" style={{ fontWeight: 700 }}>
                {season.scoring.dropWorstRounds === 0
                  ? 'None (All count)'
                  : `${season.scoring.dropWorstRounds} worst dropped`}
              </span>
            </div>
          </div>

          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid var(--border-muted)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.55,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--text-primary)',
                fontWeight: 600,
                marginBottom: 6,
              }}
            >
              <ShieldCheck size={14} style={{ color: 'var(--gold-400)' }} />
              Official Tiebreaker Priority
            </div>
            1. Total Season Points
            <br />
            2. Match Win Percentage
            <br />
            3. Opponent Match Win % (OMW%, floored at 33.3%)
            <br />
            4. Round 1st-Place Finishes → Total Match Wins
          </div>
        </div>

        <div className="panel" style={{ padding: 20 }}>
          <h3 className="panel-title" style={{ marginBottom: 12 }}>
            <Trophy size={17} style={{ color: 'var(--gold-400)' }} />
            Season Timeline
          </h3>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>Store:</strong> {season.storeName}
            </div>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>Window:</strong> {season.startDate} →{' '}
              {season.endDate}
            </div>
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>Status:</strong>{' '}
              <span className={`status-badge status-${season.status}`}>{season.status}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
