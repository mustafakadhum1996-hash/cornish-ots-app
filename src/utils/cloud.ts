import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { StoreAppState } from '../types';
import { normalizeStoreState } from './storage';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  return getClient();
}

function getClient(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Cloud sync is not configured.');
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

function withTimeout<T>(promise: PromiseLike<T>, ms = 10000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('The server did not respond in time.')), ms),
    ),
  ]);
}

export async function signInAdmin(email: string, password: string): Promise<void> {
  const { error } = await withTimeout(
    getClient().auth.signInWithPassword({ email, password }),
  );
  if (error) throw new Error(error.message);
}

export async function signOutAdmin(): Promise<void> {
  if (!isCloudConfigured || !client) return;
  try {
    await client.auth.signOut();
  } catch {
    // Signing out locally should never block locking the app.
  }
}

export async function fetchRemoteState(): Promise<StoreAppState | null> {
  const { data, error } = await withTimeout(
    getClient().from('store_state').select('state').eq('id', 1).maybeSingle(),
  );
  if (error) throw new Error(error.message);
  if (!data) return null;
  return normalizeStoreState((data as { state: unknown }).state);
}

export async function pushRemoteState(state: StoreAppState): Promise<void> {
  const { error } = await withTimeout(
    getClient()
      .from('store_state')
      .upsert({ id: 1, state, updated_at: new Date().toISOString() }),
  );
  if (error) throw new Error(error.message);
}

export function subscribeRemoteState(
  onState: (state: StoreAppState) => void,
  onStatus?: (status: 'live' | 'offline') => void,
): () => void {
  if (!isCloudConfigured) return () => {};

  const supabase = getClient();
  const channel = supabase
    .channel('store-state-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'store_state' },
      (payload) => {
        const next = normalizeStoreState(
          (payload.new as { state?: unknown } | null)?.state,
        );
        if (next) onState(next);
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onStatus?.('live');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onStatus?.('offline');
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function uploadChampionPhoto(
  seasonId: string,
  blob: Blob,
): Promise<string> {
  const supabase = getClient();
  const path = `${seasonId}.jpg`;
  const { error } = await withTimeout(
    supabase.storage.from('champions').upload(path, blob, {
      upsert: true,
      contentType: 'image/jpeg',
    }),
    15000,
  );
  if (error) throw error;
  const { data } = supabase.storage.from('champions').getPublicUrl(path);
  return `${data.publicUrl}?t=${Date.now()}`;
}
