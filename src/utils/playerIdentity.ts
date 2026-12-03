import type { Duelist } from '../types';
import { loadStoreState } from './storage';

const PLAYER_ID_KEY = 'cornish_ots_player_id';

export function normalizeKonamiId(value: string): string {
  return value.replace(/[\s-]+/g, '').trim();
}

export function setCurrentPlayerId(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(PLAYER_ID_KEY, id);
    else window.localStorage.removeItem(PLAYER_ID_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getCurrentPlayer(duelists?: Duelist[]): Duelist | null {
  try {
    const savedId = window.localStorage.getItem(PLAYER_ID_KEY);
    if (!savedId) return null;
    const list = duelists ?? loadStoreState().duelists;
    return list.find((d) => d.id === savedId) ?? null;
  } catch {
    return null;
  }
}

export function findDuelistByKonamiId(
  konamiId: string,
  duelists: Duelist[],
): Duelist | null {
  const target = normalizeKonamiId(konamiId);
  if (!target) return null;
  return (
    duelists.find(
      (d) => d.kcgnId && normalizeKonamiId(d.kcgnId) === target,
    ) ?? null
  );
}
