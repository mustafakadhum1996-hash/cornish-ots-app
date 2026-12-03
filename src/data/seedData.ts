import type { Duelist, Season, StoreAppState } from '../types';

export const SEED_DUELISTS: Duelist[] = [];

export const SEED_SEASONS: Season[] = [
  {
    id: 'season-1',
    name: 'Cornish Store OTS — Season 1',
    storeName: 'Cornish Store OTS',
    subtitle: 'Official Tournament Store Season',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
    status: 'active',
    scoring: {
      pointsPerWin: 3,
      pointsPerDraw: 1,
      pointsPerLoss: 0,
      participationPoints: 1,
      dropWorstRounds: 0,
    },
    rounds: [],
  },
];

export function createInitialStoreState(): StoreAppState {
  return {
    storeName: 'Cornish Store OTS',
    duelists: SEED_DUELISTS,
    seasons: SEED_SEASONS,
    activeSeasonId: SEED_SEASONS[0].id,
  };
}
