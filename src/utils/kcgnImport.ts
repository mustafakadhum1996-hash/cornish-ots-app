export interface ParsedTournamentPlayer {
  id: string;
  fileName: string;
  rank: number;
  dropReason: string;
  dropRound: string;
}

export interface ParsedTournamentMatch {
  index: number;
  round: number;
  table: string;
  p1: string;
  p2: string;
  winner: string;
  status: string;
  playoffMatch: string;
}

export interface ParsedTournament {
  id: string;
  name: string;
  date: string;
  finalized: boolean;
  players: ParsedTournamentPlayer[];
  matches: ParsedTournamentMatch[];
  needsReview: ParsedTournamentMatch[];
}

export function digitsOnly(val: string): string {
  return val.replace(/\D+/g, '');
}

function directText(parent: Element, tag: string): string {
  for (const child of Array.from(parent.children)) {
    if (child.tagName === tag) return (child.textContent ?? '').trim();
  }
  return '';
}

function cleanName(first: string, last: string): string {
  return `${first} ${last}`.replace(/\s+/g, ' ').trim();
}

export function parseKcgnXml(xmlText: string): ParsedTournament {
  const trimmed = xmlText.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  const doc = new DOMParser().parseFromString(trimmed, 'text/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Could not parse XML. Please select a valid KCGN tournament file.');
  }

  const tournament = doc.querySelector('Tournament');
  if (!tournament) {
    throw new Error('Missing <Tournament> element. This does not look like a KCGN tournament file.');
  }

  const id = directText(tournament, 'ID');
  const name = directText(tournament, 'Name') || 'Imported Event';
  const rawDate = directText(tournament, 'Date');
  const date = rawDate ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const finalized = directText(tournament, 'Finalized').toLowerCase() === 'true';

  const players: ParsedTournamentPlayer[] = Array.from(
    tournament.querySelectorAll('TournamentPlayers > TournPlayer'),
  ).map((tp) => {
    const playerEl = tp.querySelector('Player');
    const rawId = playerEl ? directText(playerEl, 'ID') : directText(tp, 'ID');
    const first = playerEl ? directText(playerEl, 'FirstName') : '';
    const last = playerEl ? directText(playerEl, 'LastName') : '';
    const rank = Number(directText(tp, 'Rank')) || 0;
    const dropReason = directText(tp, 'DropReason') || 'Active';
    const dropRound = directText(tp, 'DropRound');
    return {
      id: digitsOnly(rawId),
      fileName: cleanName(first, last) || rawId || 'Unknown',
      rank,
      dropReason,
      dropRound,
    };
  });

  if (players.length === 0) {
    throw new Error('No players found in <TournamentPlayers>.');
  }

  const matches: ParsedTournamentMatch[] = Array.from(
    tournament.querySelectorAll('Matches > TournMatch'),
  ).map((tm, index) => {
    const pEls = Array.from(tm.children).filter((c) => c.tagName === 'Player');
    const p1 = digitsOnly(pEls[0]?.textContent ?? '');
    const p2 = digitsOnly(pEls[1]?.textContent ?? '');
    const round = Number(directText(tm, 'Round')) || 1;
    const table = directText(tm, 'Table');
    const status = directText(tm, 'Status');
    const winner = digitsOnly(directText(tm, 'Winner'));
    const playoffMatch = directText(tm, 'PlayoffMatch');
    return { index, round, table, p1, p2, winner, status, playoffMatch };
  });

  const needsReview = matches.filter((m) => m.status !== 'Winner');

  return {
    id,
    name,
    date,
    finalized,
    players: players.sort((a, b) => (a.rank || 9999) - (b.rank || 9999)),
    matches,
    needsReview,
  };
}
