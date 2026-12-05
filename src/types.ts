export type CardAttribute =
  | 'DARK'
  | 'LIGHT'
  | 'FIRE'
  | 'WATER'
  | 'WIND'
  | 'EARTH'
  | 'DIVINE';

export type TournamentFormat =
  | 'Advanced'
  | 'Edison'
  | 'Goat'
  | 'Time Wizard'
  | 'Speed Duel';

export interface Duelist {
  id: string;
  name: string;
  kcgnId?: string;
  favoriteDeck: string;
  attribute: CardAttribute;
  joinedDate: string;
}

export interface RoundMatch {
  id: string;
  playerAId: string;
  playerBId: string | null; // null = Bye
  playerAGames: number;
  playerBGames: number;
  winnerId: string | 'DRAW' | null;
}

export interface RoundEntry {
  duelistId: string;
  wins: number;
  losses: number;
  draws: number;
  deck: string;
  bonusPoints?: number;
  otsPacksWon?: number;
  placement?: number;
}

export interface EventTimer {
  durationMin: number;
  extraTurns: number;
  swissRound: number;
  status: 'idle' | 'running' | 'paused' | 'extra';
  endsAt?: number;
  remainingMs?: number;
}

export interface Round {
  id: string;
  number: number;
  name: string;
  date: string;
  format: TournamentFormat;
  notes?: string;
  entries: RoundEntry[];
  matches?: RoundMatch[];
  timer?: EventTimer;
  importedFrom?: string;
  importedMatches?: Array<{
    round: number;
    table: string;
    p1: string;
    p2: string;
    winner: string;
  }>;
}

export interface ScoringRules {
  pointsPerWin: number;
  pointsPerDraw: number;
  pointsPerLoss: number;
  participationPoints: number;
  dropWorstRounds: number;
}

export interface ManualTopEntry {
  rank: 1 | 2 | 3;
  name: string;
  deck?: string;
  points: number;
}

export interface Season {
  id: string;
  name: string;
  storeName: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'completed' | 'upcoming';
  scoring: ScoringRules;
  rounds: Round[];
  championPhotoUrl?: string;
  manualTop3?: ManualTopEntry[];
}

export interface RoundBreakdownCell {
  roundId: string;
  roundNumber: number;
  roundName: string;
  points: number;
  basePoints: number;
  bonusPoints: number;
  wins: number;
  losses: number;
  draws: number;
  deck: string;
  placement?: number;
  dropped: boolean;
  otsPacksWon: number;
}

export interface CumulativePoint {
  roundId: string;
  roundNumber: number;
  roundName: string;
  participated: boolean;
  roundPoints: number;
  cumulativePoints: number;
  rank: number | null;
}

export interface LeaderboardRow {
  duelist: Duelist;
  rank: number;
  previousRank: number | null;
  rankDelta: number | null;
  totalPoints: number;
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  roundsPlayed: number;
  matchWinPct: number;
  omwPct: number | null;
  bonusPoints: number;
  otsPacksTotal: number;
  roundWins: number;
  activeDeck: string;
  roundBreakdown: Record<string, RoundBreakdownCell>;
  cumulativeHistory: CumulativePoint[];
}

export interface DeckMetaStat {
  deck: string;
  entries: number;
  wins: number;
  losses: number;
  draws: number;
  winPct: number;
  topPlacements: number;
}

export type NextEventStatus = 'open' | 'full' | 'cancelled' | 'postponed';

export interface ImageFocus {
  x: number;
  y: number;
  zoom: number;
}

export interface NextEvent {
  title: string;
  startsAt: string;
  location?: string;
  entryFee?: string;
  prizes?: string;
  imageUrl?: string;
  imageFocus?: ImageFocus;
  registerUrl?: string;
  notes?: string;
  status: NextEventStatus;
  spots?: number;
}

export interface StoreAppState {
  storeName: string;
  seasons: Season[];
  duelists: Duelist[];
  activeSeasonId: string;
  timer?: EventTimer;
  nextEvent?: NextEvent | null;
}
