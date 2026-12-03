import type {
  DeckMetaStat,
  Duelist,
  LeaderboardRow,
  Round,
  RoundBreakdownCell,
  RoundEntry,
  ScoringRules,
  Season,
} from '../types';

export function computeRoundEntryPoints(
  entry: RoundEntry,
  scoring: ScoringRules,
): { basePoints: number; bonusPoints: number; total: number } {
  const basePoints =
    entry.wins * scoring.pointsPerWin +
    entry.draws * scoring.pointsPerDraw +
    entry.losses * scoring.pointsPerLoss +
    scoring.participationPoints;
  const bonusPoints = entry.bonusPoints ?? 0;
  return {
    basePoints,
    bonusPoints,
    total: basePoints + bonusPoints,
  };
}

function computeMatchWinRate(
  wins: number,
  losses: number,
  draws: number,
  scoring: ScoringRules,
): number {
  const matches = wins + losses + draws;
  if (matches === 0) return 0;
  const maxPossible = matches * Math.max(scoring.pointsPerWin, 1);
  const earned =
    wins * scoring.pointsPerWin +
    draws * scoring.pointsPerDraw +
    losses * scoring.pointsPerLoss;
  return Math.min(100, Math.max(0, (earned / maxPossible) * 100));
}

function computeOpponentMatchWinPct(
  rounds: Round[],
  rawWinRates: Map<string, number>,
): Map<string, number | null> {
  const opponentsByPlayer = new Map<string, string[]>();

  for (const round of rounds) {
    if (!round.matches) continue;
    for (const match of round.matches) {
      if (!match.playerBId) continue; // Bye does not count toward OMW%
      const listA = opponentsByPlayer.get(match.playerAId) ?? [];
      listA.push(match.playerBId);
      opponentsByPlayer.set(match.playerAId, listA);

      const listB = opponentsByPlayer.get(match.playerBId) ?? [];
      listB.push(match.playerAId);
      opponentsByPlayer.set(match.playerBId, listB);
    }
  }

  const omwMap = new Map<string, number | null>();
  for (const [playerId, opponents] of opponentsByPlayer.entries()) {
    if (opponents.length === 0) {
      omwMap.set(playerId, null);
      continue;
    }
    // Konami tournament policy floors each opponent's match win % at 33.3%
    const sum = opponents.reduce((acc, oppId) => {
      const oppRate = rawWinRates.get(oppId) ?? 33.3;
      return acc + Math.max(33.3, oppRate);
    }, 0);
    omwMap.set(playerId, sum / opponents.length);
  }
  return omwMap;
}

interface RawRowAccumulator {
  duelist: Duelist;
  wins: number;
  losses: number;
  draws: number;
  roundsPlayed: number;
  bonusPoints: number;
  otsPacksTotal: number;
  roundWins: number;
  activeDeck: string;
  cells: RoundBreakdownCell[];
}

function buildRankedSnapshot(
  rounds: Round[],
  duelists: Duelist[],
  scoring: ScoringRules,
): Omit<LeaderboardRow, 'previousRank' | 'rankDelta' | 'cumulativeHistory'>[] {
  const sortedRounds = [...rounds].sort((a, b) => a.number - b.number);
  const duelistMap = new Map(duelists.map((d) => [d.id, d]));
  const accumulators = new Map<string, RawRowAccumulator>();

  for (const round of sortedRounds) {
    const hasExplicitFirst = round.entries.some((e) => e.placement === 1);
    const maxRoundTotal =
      !hasExplicitFirst && round.entries.length > 0
        ? Math.max(...round.entries.map((e) => computeRoundEntryPoints(e, scoring).total))
        : -Infinity;

    for (const entry of round.entries) {
      const duelist = duelistMap.get(entry.duelistId);
      if (!duelist) continue;

      let acc = accumulators.get(duelist.id);
      if (!acc) {
        acc = {
          duelist,
          wins: 0,
          losses: 0,
          draws: 0,
          roundsPlayed: 0,
          bonusPoints: 0,
          otsPacksTotal: 0,
          roundWins: 0,
          activeDeck: duelist.favoriteDeck,
          cells: [],
        };
        accumulators.set(duelist.id, acc);
      }

      const pts = computeRoundEntryPoints(entry, scoring);
      acc.wins += entry.wins;
      acc.losses += entry.losses;
      acc.draws += entry.draws;
      acc.roundsPlayed += 1;
      acc.bonusPoints += pts.bonusPoints;
      acc.otsPacksTotal += entry.otsPacksWon ?? 0;
      if (entry.placement === 1 || (!hasExplicitFirst && pts.total === maxRoundTotal)) {
        acc.roundWins += 1;
      }
      if (entry.deck.trim()) {
        acc.activeDeck = entry.deck.trim();
      }

      acc.cells.push({
        roundId: round.id,
        roundNumber: round.number,
        roundName: round.name,
        points: pts.total,
        basePoints: pts.basePoints,
        bonusPoints: pts.bonusPoints,
        wins: entry.wins,
        losses: entry.losses,
        draws: entry.draws,
        deck: entry.deck || duelist.favoriteDeck,
        placement: entry.placement,
        dropped: false,
        otsPacksWon: entry.otsPacksWon ?? 0,
      });
    }
  }

  // Raw match win rate map for OMW% calculation
  const rawWinRates = new Map<string, number>();
  for (const [id, acc] of accumulators.entries()) {
    rawWinRates.set(
      id,
      computeMatchWinRate(acc.wins, acc.losses, acc.draws, scoring),
    );
  }
  const omwMap = computeOpponentMatchWinPct(sortedRounds, rawWinRates);

  const rows: Omit<
    LeaderboardRow,
    'previousRank' | 'rankDelta' | 'cumulativeHistory'
  >[] = [];

  for (const acc of accumulators.values()) {
    // Handle dropWorstRounds if configured and player played more rounds than drop count
    const dropCount = Math.max(0, scoring.dropWorstRounds);
    if (dropCount > 0 && acc.cells.length > 1) {
      const actualDrops = Math.min(dropCount, acc.cells.length - 1);
      const sortedByLowest = [...acc.cells].sort((a, b) => a.points - b.points);
      const dropIds = new Set(
        sortedByLowest.slice(0, actualDrops).map((c) => c.roundId),
      );
      for (const cell of acc.cells) {
        cell.dropped = dropIds.has(cell.roundId);
      }
    }

    const totalPoints = acc.cells
      .filter((c) => !c.dropped)
      .reduce((sum, c) => sum + c.points, 0);

    const roundBreakdown: Record<string, RoundBreakdownCell> = {};
    for (const cell of acc.cells) {
      roundBreakdown[cell.roundId] = cell;
    }

    const matchesPlayed = acc.wins + acc.losses + acc.draws;
    const matchWinPct = rawWinRates.get(acc.duelist.id) ?? 0;

    rows.push({
      duelist: acc.duelist,
      rank: 0,
      totalPoints,
      wins: acc.wins,
      losses: acc.losses,
      draws: acc.draws,
      matchesPlayed,
      roundsPlayed: acc.roundsPlayed,
      matchWinPct,
      omwPct: omwMap.get(acc.duelist.id) ?? null,
      bonusPoints: acc.bonusPoints,
      otsPacksTotal: acc.otsPacksTotal,
      roundWins: acc.roundWins,
      activeDeck: acc.activeDeck,
      roundBreakdown,
    });
  }

  // Official OTS / Swiss-style tiebreaker order:
  // 1. Total Season Points
  // 2. Match Win %
  // 3. Opponent Match Win % (OMW%)
  // 4. Round Wins (1st place finishes)
  // 5. Total Wins
  // 6. Alphabetical
  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (Math.abs(b.matchWinPct - a.matchWinPct) > 0.001) {
      return b.matchWinPct - a.matchWinPct;
    }
    const omwA = a.omwPct ?? -1;
    const omwB = b.omwPct ?? -1;
    if (Math.abs(omwB - omwA) > 0.001) return omwB - omwA;
    if (b.roundWins !== a.roundWins) return b.roundWins - a.roundWins;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.duelist.name.localeCompare(b.duelist.name);
  });

  rows.forEach((row, index) => {
    row.rank = index + 1;
  });

  return rows;
}

export function computeSeasonLeaderboard(
  season: Season,
  duelists: Duelist[],
  throughRoundNumber?: number,
): LeaderboardRow[] {
  const sortedRounds = [...season.rounds]
    .filter((r) =>
      throughRoundNumber === undefined ? true : r.number <= throughRoundNumber,
    )
    .sort((a, b) => a.number - b.number);

  if (sortedRounds.length === 0) {
    return [];
  }

  const currentSnapshot = buildRankedSnapshot(
    sortedRounds,
    duelists,
    season.scoring,
  );

  // Build cumulative per-round snapshots for rank deltas and progression charts
  const perRoundSnapshots = sortedRounds.map((_, idx) => {
    const slice = sortedRounds.slice(0, idx + 1);
    const snap = buildRankedSnapshot(slice, duelists, season.scoring);
    return new Map(snap.map((r) => [r.duelist.id, r]));
  });

  const prevSnapshotMap =
    perRoundSnapshots.length > 1
      ? perRoundSnapshots[perRoundSnapshots.length - 2]
      : null;

  return currentSnapshot.map((row) => {
    const prevRow = prevSnapshotMap?.get(row.duelist.id) ?? null;
    const previousRank = prevRow ? prevRow.rank : null;
    const rankDelta = previousRank !== null ? previousRank - row.rank : null;

    const cumulativeHistory = sortedRounds.map((round, idx) => {
      const snapRow = perRoundSnapshots[idx].get(row.duelist.id);
      const cell = row.roundBreakdown[round.id];
      return {
        roundId: round.id,
        roundNumber: round.number,
        roundName: round.name,
        participated: Boolean(cell),
        roundPoints: cell ? (cell.dropped ? 0 : cell.points) : 0,
        cumulativePoints: snapRow ? snapRow.totalPoints : 0,
        rank: snapRow ? snapRow.rank : null,
      };
    });

    return {
      ...row,
      previousRank,
      rankDelta,
      cumulativeHistory,
    };
  });
}

export function computeDeckMetaStats(rounds: Round[]): DeckMetaStat[] {
  const stats = new Map<string, DeckMetaStat>();

  for (const round of rounds) {
    for (const entry of round.entries) {
      const deckName = entry.deck.trim() || 'Unknown Deck';
      const existing = stats.get(deckName) ?? {
        deck: deckName,
        entries: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winPct: 0,
        topPlacements: 0,
      };
      existing.entries += 1;
      existing.wins += entry.wins;
      existing.losses += entry.losses;
      existing.draws += entry.draws;
      if (entry.placement !== undefined && entry.placement <= 3) {
        existing.topPlacements += 1;
      }
      stats.set(deckName, existing);
    }
  }

  const list = Array.from(stats.values()).map((d) => {
    const totalMatches = d.wins + d.losses + d.draws;
    return {
      ...d,
      winPct: totalMatches > 0 ? ((d.wins + d.draws * 0.5) / totalMatches) * 100 : 0,
    };
  });

  return list.sort((a, b) => {
    if (b.entries !== a.entries) return b.entries - a.entries;
    return b.winPct - a.winPct;
  });
}
