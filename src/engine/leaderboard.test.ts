import { describe, expect, it } from 'vitest';
import { SEED_DUELISTS, SEED_SEASONS } from '../data/seedData';
import type { Duelist, Season } from '../types';
import {
  computeDeckMetaStats,
  computeRoundEntryPoints,
  computeSeasonLeaderboard,
} from './leaderboard';

describe('OTS Season Leaderboard Engine', () => {
  const duelists: Duelist[] = [
    {
      id: 'p1',
      name: 'Alice',
      kcgnId: '0000000001',
      favoriteDeck: 'Ryzeal',
      attribute: 'LIGHT',
      joinedDate: '2026-01-01',
    },
    {
      id: 'p2',
      name: 'Bob',
      kcgnId: '0000000002',
      favoriteDeck: 'Maliss',
      attribute: 'DARK',
      joinedDate: '2026-01-01',
    },
    {
      id: 'p3',
      name: 'Charlie',
      kcgnId: '0000000003',
      favoriteDeck: 'Labrynth',
      attribute: 'DARK',
      joinedDate: '2026-01-01',
    },
  ];

  const baseSeason: Season = {
    id: 'test-season',
    name: 'Test Season',
    storeName: 'Test OTS',
    subtitle: 'Test',
    startDate: '2026-01-01',
    endDate: '2026-03-01',
    status: 'active',
    scoring: {
      pointsPerWin: 3,
      pointsPerDraw: 1,
      pointsPerLoss: 0,
      participationPoints: 1,
      dropWorstRounds: 0,
    },
    rounds: [
      {
        id: 'r1',
        number: 1,
        name: 'Round 1',
        date: '2026-01-01',
        format: 'Advanced',
        entries: [
          { duelistId: 'p1', wins: 3, losses: 1, draws: 0, deck: 'Ryzeal', bonusPoints: 1, placement: 2 },
          { duelistId: 'p2', wins: 4, losses: 0, draws: 0, deck: 'Maliss', bonusPoints: 2, placement: 1 },
          { duelistId: 'p3', wins: 1, losses: 3, draws: 0, deck: 'Labrynth' },
        ],
        matches: [
          { id: 'm1', playerAId: 'p2', playerBId: 'p1', playerAGames: 2, playerBGames: 1, winnerId: 'p2' },
          { id: 'm2', playerAId: 'p1', playerBId: 'p3', playerAGames: 2, playerBGames: 0, winnerId: 'p1' },
        ],
      },
      {
        id: 'r2',
        number: 2,
        name: 'Round 2',
        date: '2026-01-08',
        format: 'Advanced',
        entries: [
          { duelistId: 'p1', wins: 4, losses: 0, draws: 0, deck: 'Ryzeal', bonusPoints: 3, placement: 1 },
          { duelistId: 'p2', wins: 2, losses: 2, draws: 0, deck: 'Maliss' },
          { duelistId: 'p3', wins: 2, losses: 2, draws: 0, deck: 'Labrynth' },
        ],
      },
    ],
  };

  it('calculates round entry points with participation and bonus points', () => {
    const res = computeRoundEntryPoints(
      { duelistId: 'p1', wins: 3, losses: 1, draws: 0, deck: 'Ryzeal', bonusPoints: 2 },
      baseSeason.scoring,
    );
    expect(res.basePoints).toBe(10); // 3*3 + 1 participation
    expect(res.bonusPoints).toBe(2);
    expect(res.total).toBe(12);
  });

  it('ranks players across multiple rounds and computes rank deltas', () => {
    const board = computeSeasonLeaderboard(baseSeason, duelists);
    expect(board).toHaveLength(3);

    // Round 1: p2 had 15 pts (#1), p1 had 11 pts (#2)
    // Round 2: p1 gets 4*3+1+3 = 16 pts -> 27 total; p2 gets 2*3+1 = 7 pts -> 22 total
    expect(board[0].duelist.id).toBe('p1');
    expect(board[0].rank).toBe(1);
    expect(board[0].previousRank).toBe(2);
    expect(board[0].rankDelta).toBe(1); // Moved up +1
    expect(board[0].totalPoints).toBe(27);

    expect(board[1].duelist.id).toBe('p2');
    expect(board[1].rank).toBe(2);
    expect(board[1].previousRank).toBe(1);
    expect(board[1].rankDelta).toBe(-1); // Moved down -1
    expect(board[1].totalPoints).toBe(22);
  });

  it('supports scrubbing standings through a specific round number', () => {
    const r1Board = computeSeasonLeaderboard(baseSeason, duelists, 1);
    expect(r1Board[0].duelist.id).toBe('p2');
    expect(r1Board[0].totalPoints).toBe(15);
    expect(r1Board[0].previousRank).toBeNull();
  });

  it('drops worst round when dropWorstRounds is enabled', () => {
    const dropSeason: Season = {
      ...baseSeason,
      scoring: { ...baseSeason.scoring, dropWorstRounds: 1 },
    };
    const board = computeSeasonLeaderboard(dropSeason, duelists);
    const p2 = board.find((r) => r.duelist.id === 'p2')!;
    expect(p2.roundBreakdown['r2'].dropped).toBe(true);
    expect(p2.totalPoints).toBe(15);
  });

  it('computes OMW% floored at 33.3% when match logs exist', () => {
    const board = computeSeasonLeaderboard(baseSeason, duelists, 1);
    const p1 = board.find((r) => r.duelist.id === 'p1')!;
    // p1 played p2 (100% win rate in R1) and p3 (25% win rate in R1, floored to 33.3%)
    expect(p1.omwPct).not.toBeNull();
    expect(p1.omwPct!).toBeCloseTo((100 + 33.3) / 2, 1);
  });

  it('produces valid standings and deck meta stats on seed data', () => {
    const season = SEED_SEASONS[0];
    const board = computeSeasonLeaderboard(season, SEED_DUELISTS);
    expect(board.length).toBe(12);
    expect(board[0].rank).toBe(1);
    expect(board[0].totalPoints).toBeGreaterThan(board[11].totalPoints);

    const meta = computeDeckMetaStats(season.rounds);
    expect(meta.length).toBeGreaterThan(5);
    expect(meta[0].entries).toBeGreaterThan(0);
  });
});
