import { Award, Crown, Medal, TrendingDown, TrendingUp } from 'lucide-react';
import type { LeaderboardRow } from '../types';
import { AttributeBadge } from './AttributeBadge';

interface PodiumShowcaseProps {
  topThree: LeaderboardRow[];
  onSelectDuelist: (row: LeaderboardRow) => void;
  showKcgnId?: boolean;
}

export function PodiumShowcase({
  topThree,
  onSelectDuelist,
  showKcgnId = true,
}: PodiumShowcaseProps) {
  if (topThree.length === 0) return null;

  const getIcon = (rank: number) => {
    if (rank === 1) return <Crown size={14} />;
    if (rank === 2) return <Medal size={14} />;
    return <Award size={14} />;
  };

  const getTitle = (rank: number) => {
    if (rank === 1) return '1ST • KING OF GAMES';
    if (rank === 2) return '2ND • RUNNER-UP';
    return '3RD • TOP CONTENDER';
  };

  return (
    <section aria-label="Season Top 3 Podium" className="podium-grid">
      {topThree.map((row) => (
        <button
          key={row.duelist.id}
          type="button"
          className={`podium-card rank-${row.rank}`}
          onClick={() => onSelectDuelist(row)}
        >
          <div className="podium-top">
            <span className="rank-medal">
              {getIcon(row.rank)}
              {getTitle(row.rank)}
            </span>
            {row.rankDelta !== null && row.rankDelta !== 0 && (
              <span
                className={`delta-pill ${row.rankDelta > 0 ? 'delta-up' : 'delta-down'}`}
              >
                {row.rankDelta > 0 ? (
                  <TrendingUp size={12} />
                ) : (
                  <TrendingDown size={12} />
                )}
                {row.rankDelta > 0 ? `+${row.rankDelta}` : row.rankDelta}
              </span>
            )}
          </div>

          <h3 className="podium-name">{row.duelist.name}</h3>
          <div className="podium-meta">
            <AttributeBadge attribute={row.duelist.attribute} />
            <span className="deck-tag">{row.activeDeck}</span>
            {showKcgnId && row.duelist.kcgnId && (
              <span className="font-mono" style={{ fontSize: '0.72rem' }}>
                ID {row.duelist.kcgnId}
              </span>
            )}
          </div>

          <div className="podium-stats">
            <div>
              <div className="podium-stat-label">Season Pts</div>
              <div
                className="podium-stat-val tabular-nums"
                style={{
                  color: row.rank === 1 ? 'var(--gold-400)' : 'var(--text-primary)',
                }}
              >
                {row.totalPoints}
              </div>
            </div>
            <div>
              <div className="podium-stat-label">Record</div>
              <div className="podium-stat-val tabular-nums">
                {row.wins}-{row.losses}-{row.draws}
              </div>
            </div>
            <div>
              <div className="podium-stat-label">Win Rate</div>
              <div className="podium-stat-val tabular-nums">
                {row.matchWinPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </button>
      ))}
    </section>
  );
}
