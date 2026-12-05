import { createInitialStoreState } from '../data/seedData';
import type { LeaderboardRow, Season, StoreAppState } from '../types';

const STORAGE_KEY = 'yugioh_ots_store_app_v1';
const DATA_FILE_MARKER = 'cornish-ots-data';

const DEMO_SEASON_IDS = new Set(['season-winter-2026', 'season-autumn-2026']);
const DEMO_SEASON_NAMES = new Set([
  'Winter 2026 OTS Championship League',
  'Autumn 2026 — Duelist Nexus League',
]);

export function normalizeStoreState(value: unknown): StoreAppState | null {
  if (!value || typeof value !== 'object') return null;
  const parsed = value as StoreAppState;
  if (
    !Array.isArray(parsed.seasons) ||
    !Array.isArray(parsed.duelists) ||
    parsed.seasons.length === 0
  ) {
    return null;
  }
  const filteredSeasons = parsed.seasons.filter(
    (s) => !DEMO_SEASON_IDS.has(s.id) && !DEMO_SEASON_NAMES.has(s.name),
  );
  const seasonsBase =
    filteredSeasons.length > 0
      ? filteredSeasons
      : createInitialStoreState().seasons;
  const activeSeasonId = seasonsBase.some((s) => s.id === parsed.activeSeasonId)
    ? parsed.activeSeasonId
    : seasonsBase[0].id;
  return {
    ...parsed,
    activeSeasonId,
    storeName:
      !parsed.storeName || parsed.storeName === 'Millennium Vault OTS'
        ? 'Cornish Store OTS'
        : parsed.storeName,
    seasons: seasonsBase.map((s) => ({
      ...s,
      storeName:
        !s.storeName || s.storeName === 'Millennium Vault OTS'
          ? 'Cornish Store OTS'
          : s.storeName,
    })),
    nextEvent: parsed.nextEvent ?? undefined,
  };
}

export function loadStoreState(): StoreAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStoreState();
    return normalizeStoreState(JSON.parse(raw)) ?? createInitialStoreState();
  } catch {
    return createInitialStoreState();
  }
}

export function serializeStoreData(state: StoreAppState): string {
  return JSON.stringify(
    {
      app: DATA_FILE_MARKER,
      version: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2,
  );
}

export function parseStoreDataFile(text: string): StoreAppState | null {
  try {
    const parsed = JSON.parse(text) as { state?: unknown } | unknown;
    const candidate =
      parsed && typeof parsed === 'object' && 'state' in parsed
        ? (parsed as { state: unknown }).state
        : parsed;
    return normalizeStoreState(candidate);
  } catch {
    return null;
  }
}

export function saveStoreState(state: StoreAppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export function clearStoreState(): StoreAppState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return createInitialStoreState();
}

export function exportLeaderboardCsv(
  season: Season,
  rows: LeaderboardRow[],
): string {
  const sortedRounds = [...season.rounds].sort((a, b) => a.number - b.number);
  const headers = [
    'Rank',
    'Duelist',
    'Card Game ID',
    'Active Deck',
    'Total Points',
    'Wins',
    'Losses',
    'Draws',
    'Match Win %',
    'OMW %',
    'Events Played',
    ...sortedRounds.map((r) => `R${r.number} Pts`),
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCsv).join(',')];
  for (const row of rows) {
    const cols: (string | number)[] = [
      row.rank,
      row.duelist.name,
      row.duelist.kcgnId || '',
      row.activeDeck,
      row.totalPoints,
      row.wins,
      row.losses,
      row.draws,
      row.matchWinPct.toFixed(1),
      row.omwPct !== null ? row.omwPct.toFixed(1) : 'N/A',
      row.roundsPlayed,
      ...sortedRounds.map((r) => {
        const cell = row.roundBreakdown[r.id];
        if (!cell) return '-';
        return cell.dropped ? `${cell.points} (Dropped)` : cell.points;
      }),
    ];
    lines.push(cols.map(escapeCsv).join(','));
  }

  return lines.join('\n');
}
