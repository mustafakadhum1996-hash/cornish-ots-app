import { getSupabaseClient, isCloudConfigured } from './cloud';

export const CURRENCY_LABEL = 'IQD';
export const LOW_STOCK_AT = 3;

const CACHE_KEY = 'cornish_store_items_cache_v1';

export type StoreItemKind = 'preorder' | 'stock' | 'deck' | 'single';

export interface StoreItem {
  id: string;
  kind: StoreItemKind;
  name: string;
  subtype?: string | null;
  price?: number | null;
  qty: number;
  release_date?: string | null;
  spots_total?: number | null;
  set_code?: string | null;
  rarity?: string | null;
  item_condition?: string | null;
  is_new: boolean;
  is_staple: boolean;
  note?: string | null;
  image_url?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export function formatStorePrice(price?: number | null): string {
  if (price == null || !Number.isFinite(Number(price))) return '';
  return `${Number(price).toLocaleString('en-US')} ${CURRENCY_LABEL}`;
}

export function loadCachedStoreItems(): StoreItem[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedStoreItems(items: StoreItem[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors.
  }
}

export async function fetchStoreItems(): Promise<StoreItem[]> {
  if (!isCloudConfigured) return loadCachedStoreItems();
  const client = getSupabaseClient();
  if (!client) return loadCachedStoreItems();
  const { data, error } = await client
    .from('store_items')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as StoreItem[];
  saveCachedStoreItems(rows);
  return rows;
}

export async function upsertStoreItem(
  item: Omit<StoreItem, 'created_at' | 'updated_at'>,
): Promise<StoreItem> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Cloud sync is not configured.');
  const { data, error } = await client
    .from('store_items')
    .upsert({ ...item, updated_at: new Date().toISOString() })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as StoreItem;
}

export async function updateStoreItemQty(id: string, qty: number): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Cloud sync is not configured.');
  const { error } = await client
    .from('store_items')
    .update({ qty: Math.max(0, qty), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteStoreItem(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Cloud sync is not configured.');
  const { error } = await client.from('store_items').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function uploadStoreItemImage(itemId: string, blob: Blob): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Cloud sync is not configured.');
  const path = `items/${itemId}-${Date.now()}.jpg`;
  const { error } = await client.storage.from('store-items').upload(path, blob, {
    upsert: true,
    contentType: 'image/jpeg',
  });
  if (error) throw error;
  const { data } = client.storage.from('store-items').getPublicUrl(path);
  return `${data.publicUrl}?t=${Date.now()}`;
}

export async function deleteStoreItemImageByUrl(url?: string | null): Promise<void> {
  if (!url || !isCloudConfigured) return;
  try {
    const client = getSupabaseClient();
    if (!client) return;
    const marker = '/store-items/';
    const idx = url.indexOf(marker);
    if (idx === -1) return;
    const path = url.slice(idx + marker.length).split('?')[0];
    if (!path) return;
    await client.storage.from('store-items').remove([path]);
  } catch {
    // Ignore delete errors.
  }
}
