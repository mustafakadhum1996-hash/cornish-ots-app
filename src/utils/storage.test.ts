import { describe, expect, it } from 'vitest';
import { createInitialStoreState } from '../data/seedData';
import { parseStoreDataFile, serializeStoreData } from './storage';

describe('store data backup files', () => {
  it('round-trips the full store state', () => {
    const state = createInitialStoreState();
    const parsed = parseStoreDataFile(serializeStoreData(state));
    expect(parsed).not.toBeNull();
    expect(parsed!.seasons).toHaveLength(state.seasons.length);
    expect(parsed!.duelists).toHaveLength(state.duelists.length);
    expect(parsed!.activeSeasonId).toBe(state.activeSeasonId);
  });

  it('accepts a raw state object without the wrapper', () => {
    const state = createInitialStoreState();
    expect(parseStoreDataFile(JSON.stringify(state))).not.toBeNull();
  });

  it('rejects non-JSON content', () => {
    expect(parseStoreDataFile('not a backup')).toBeNull();
  });

  it('rejects state without seasons', () => {
    expect(
      parseStoreDataFile(JSON.stringify({ state: { duelists: [] } })),
    ).toBeNull();
  });

  it('falls back to the first season when the active id is unknown', () => {
    const state = createInitialStoreState();
    const parsed = parseStoreDataFile(
      JSON.stringify({ ...state, activeSeasonId: 'missing-season' }),
    );
    expect(parsed!.activeSeasonId).toBe(state.seasons[0].id);
  });
});
