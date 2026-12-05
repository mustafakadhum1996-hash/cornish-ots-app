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
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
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

export async function hasActiveAdminSession(): Promise<boolean> {
  if (!isCloudConfigured) return false;
  try {
    const { data } = await getClient().auth.getSession();
    return Boolean(data.session);
  } catch {
    return false;
  }
}

export function subscribeAuthExpiry(onExpired: () => void): () => void {
  if (!isCloudConfigured) return () => {};
  const { data } = getClient().auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || (!session && event === 'TOKEN_REFRESHED')) {
      onExpired();
    }
  });
  return () => data.subscription.unsubscribe();
}

export async function fetchRemoteUpdatedAt(): Promise<string | null> {
  const { data, error } = await withTimeout(
    getClient().from('store_state').select('updated_at').eq('id', 1).maybeSingle(),
  );
  if (error) throw new Error(error.message);
  return (data as { updated_at?: string } | null)?.updated_at ?? null;
}

export async function fetchRemoteState(): Promise<{
  state: StoreAppState;
  updatedAt: string | null;
} | null> {
  const { data, error } = await withTimeout(
    getClient().from('store_state').select('state, updated_at').eq('id', 1).maybeSingle(),
  );
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { state: unknown; updated_at?: string | null };
  const normalized = normalizeStoreState(row.state);
  if (!normalized) return null;
  return { state: normalized, updatedAt: row.updated_at ?? null };
}

export async function pushRemoteState(
  state: StoreAppState,
  expectedUpdatedAt: string | null,
): Promise<string> {
  const nextUpdatedAt = new Date().toISOString();
  if (expectedUpdatedAt) {
    const { data, error } = await withTimeout(
      getClient()
        .from('store_state')
        .update({ state, updated_at: nextUpdatedAt })
        .eq('id', 1)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at')
        .maybeSingle(),
    );
    if (error) throw new Error(error.message);
    if (!data) throw new Error('CONFLICT');
    return (data as { updated_at: string }).updated_at;
  }
  const { data, error } = await withTimeout(
    getClient()
      .from('store_state')
      .upsert({ id: 1, state, updated_at: nextUpdatedAt })
      .select('updated_at')
      .single(),
  );
  if (error) throw new Error(error.message);
  return (data as { updated_at: string }).updated_at;
}

export function subscribeRemoteState(
  onState: (state: StoreAppState, updatedAt: string | null) => void,
  onStatus?: (status: 'live' | 'offline' | 'closed') => void,
): () => void {
  if (!isCloudConfigured) return () => {};

  const supabase = getClient();
  const channel = supabase
    .channel('store-state-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'store_state' },
      (payload) => {
        const row = payload.new as { state?: unknown; updated_at?: string | null } | null;
        const next = normalizeStoreState(row?.state);
        if (next) onState(next, row?.updated_at ?? null);
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onStatus?.('live');
      else if (status === 'CLOSED') onStatus?.('closed');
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

export async function uploadEventImage(blob: Blob): Promise<string> {
  const supabase = getClient();
  const path = `events/${Date.now()}.jpg`;
  const { error } = await withTimeout(
    supabase.storage.from('event-images').upload(path, blob, {
      upsert: true,
      contentType: 'image/jpeg',
    }),
    15000,
  );
  if (error) throw error;
  const { data } = supabase.storage.from('event-images').getPublicUrl(path);
  return `${data.publicUrl}?t=${Date.now()}`;
}

export async function deleteEventImageByUrl(url?: string): Promise<void> {
  if (!url || !isCloudConfigured) return;
  try {
    const marker = '/event-images/';
    const idx = url.indexOf(marker);
    if (idx === -1) return;
    const path = url.slice(idx + marker.length).split('?')[0];
    if (!path) return;
    await getClient().storage.from('event-images').remove([path]);
  } catch {
    // Ignore delete errors
  }
}
