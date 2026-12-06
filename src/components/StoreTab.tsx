import { Edit2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReserveSheet } from './ReserveSheet';
import {
  deleteStoreItem,
  deleteStoreItemImageByUrl,
  fetchStoreItems,
  formatStorePrice,
  loadCachedStoreItems,
  LOW_STOCK_AT,
  saveCachedStoreItems,
  updateStoreItemQty,
  uploadStoreItemImage,
  upsertStoreItem,
  type StoreItem,
  type StoreItemKind,
} from '../utils/storeItems';

interface StoreTabProps {
  isAdmin: boolean;
  onFormOpenChange?: (open: boolean) => void;
}

const KIND_CHIPS: Array<{ id: StoreItemKind; label: string }> = [
  { id: 'preorder', label: 'Preorders' },
  { id: 'stock', label: 'In stock' },
  { id: 'deck', label: 'Decks & Cores' },
  { id: 'single', label: 'Singles' },
];

async function resizeTo800Jpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read image'));
      i.src = url;
    });
    const scale = img.width > 800 ? 800 / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Encoding failed'))),
        'image/jpeg',
        0.8,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ItemThumb({
  src,
  alt,
  size = 64,
  fullWidth = false,
}: {
  src?: string | null;
  alt: string;
  size?: number;
  fullWidth?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        style={{
          width: fullWidth ? '100%' : size,
          height: fullWidth ? 160 : size,
          borderRadius: fullWidth ? '12px' : '10px',
          background: '#161E2E',
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{
        width: fullWidth ? '100%' : size,
        height: fullWidth ? 160 : size,
        objectFit: 'cover',
        borderRadius: fullWidth ? '12px' : '10px',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}

export function StoreTab({ isAdmin, onFormOpenChange }: StoreTabProps) {
  const [items, setItems] = useState<StoreItem[]>(() => loadCachedStoreItems());
  const [loading, setLoading] = useState(() => loadCachedStoreItems().length === 0);
  const [offline, setOffline] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [kind, setKind] = useState<StoreItemKind>('preorder');
  const [stockFilter, setStockFilter] = useState<'all' | 'new' | 'low'>('all');
  const [singlesFilter, setSinglesFilter] = useState<'all' | 'staples' | 'new'>('all');
  const [search, setSearch] = useState('');
  const [singlesLimit, setSinglesLimit] = useState(30);
  const [editing, setEditing] = useState<{ item: StoreItem | null; defaultKind: StoreItemKind } | null>(null);
  const [reserveItem, setReserveItem] = useState<StoreItem | null>(null);

  const qtyTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    onFormOpenChange?.(editing !== null);
  }, [editing, onFormOpenChange]);

  const refresh = useCallback(async () => {
    try {
      const rows = await fetchStoreItems();
      setItems(rows);
      setOffline(false);
      setUpdatedAt(new Date());
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onOnline = () => void refresh();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.clearInterval(poll);
    };
  }, [refresh]);

  const handleQtyDelta = (item: StoreItem, delta: number) => {
    const nextQty = Math.max(0, item.qty + delta);
    setItems((prev) => {
      const next = prev.map((x) => (x.id === item.id ? { ...x, qty: nextQty } : x));
      saveCachedStoreItems(next);
      return next;
    });
    if (qtyTimersRef.current[item.id]) {
      window.clearTimeout(qtyTimersRef.current[item.id]);
    }
    qtyTimersRef.current[item.id] = window.setTimeout(() => {
      void updateStoreItemQty(item.id, nextQty).catch(() => {});
    }, 350);
  };

  const visibleItems = useMemo(() => {
    const base = items.filter((i) => i.kind === kind && (isAdmin || i.is_active));
    if (kind === 'preorder') {
      return [...base].sort((a, b) =>
        (a.release_date ?? '9999-12-31').localeCompare(b.release_date ?? '9999-12-31'),
      );
    }
    if (kind === 'stock') {
      return base.filter((i) => {
        if (stockFilter === 'new') return i.is_new;
        if (stockFilter === 'low') return i.qty > 0 && i.qty <= LOW_STOCK_AT;
        return true;
      });
    }
    if (kind === 'single') {
      const q = search.trim().toLowerCase();
      return base
        .filter((i) => {
          if (singlesFilter === 'staples' && !i.is_staple) return false;
          if (singlesFilter === 'new' && !i.is_new) return false;
          if (q) {
            const nameHit = i.name.toLowerCase().includes(q);
            const codeHit = (i.set_code ?? '').toLowerCase().includes(q);
            if (!nameHit && !codeHit) return false;
          }
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    return base;
  }, [items, kind, isAdmin, stockFilter, singlesFilter, search]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#080B11',
        color: '#ECE8DC',
        padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(84px + env(safe-area-inset-bottom, 0px))',
        maxWidth: 480,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#5BB5EF' }}>
            STORE
          </div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Cornish Store</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {updatedAt && (
            <span style={{ fontSize: 11, color: '#A7ADBA' }}>
              Updated {String(updatedAt.getHours()).padStart(2, '0')}:
              {String(updatedAt.getMinutes()).padStart(2, '0')}
              {offline ? ' · Offline' : ''}
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Refresh store"
            onClick={() => void refresh()}
            style={{ minWidth: 44, minHeight: 44, padding: 0 }}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Store categories"
        style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          paddingBottom: 2,
        }}
      >
        {KIND_CHIPS.map((c) => {
          const active = kind === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setKind(c.id)}
              style={{
                minHeight: 44,
                padding: '0 14px',
                borderRadius: 999,
                border: active ? 'none' : '1px solid #1D3347',
                background: active ? '#E0B84C' : 'transparent',
                color: active ? '#080B11' : '#A7ADBA',
                fontSize: 13,
                fontWeight: active ? 700 : 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {isAdmin && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-gold btn-sm"
            style={{ minHeight: 44 }}
            onClick={() => setEditing({ item: null, defaultKind: kind })}
          >
            <Plus size={15} /> {kind === 'single' ? 'Add single' : 'Add item'}
          </button>
        </div>
      )}

      {kind === 'stock' && (
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'new', 'low'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStockFilter(f)}
              className={`btn btn-sm ${stockFilter === f ? 'btn-gold' : 'btn-ghost'}`}
              style={{ minHeight: 44 }}
            >
              {f === 'all' ? 'All' : f === 'new' ? 'New' : 'Low stock'}
            </button>
          ))}
        </div>
      )}

      {kind === 'single' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              color="#A7ADBA"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Search cards"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input"
              style={{ paddingLeft: 34 }}
            />
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['all', 'staples', 'new'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setSinglesFilter(f)}
                className={`btn btn-sm ${singlesFilter === f ? 'btn-gold' : 'btn-ghost'}`}
                style={{ minHeight: 44 }}
              >
                {f === 'all' ? 'All' : f === 'staples' ? 'Staples' : 'New'}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                height: 88,
                background: '#0F1624',
                border: '1px solid #1D3347',
                borderRadius: 16,
                opacity: 0.6,
              }}
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          style={{
            background: '#0F1624',
            border: '1px solid #1D3347',
            borderRadius: 16,
            padding: 24,
            textAlign: 'center',
            color: '#A7ADBA',
            fontSize: 14,
          }}
        >
          {isAdmin ? 'Nothing here yet. Tap Add item.' : 'Nothing here yet'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(kind === 'single' ? visibleItems.slice(0, singlesLimit) : visibleItems).map((item, idx) => {
            const isFeaturePreorder = kind === 'preorder' && idx === 0;
            const priceStr = formatStorePrice(item.price);
            const soldOut = kind === 'stock' && item.qty === 0;
            const lowStock = kind === 'stock' && item.qty > 0 && item.qty <= LOW_STOCK_AT;

            return (
              <div
                key={item.id}
                style={{
                  background: '#0F1624',
                  border: '1px solid #1D3347',
                  borderRadius: 16,
                  padding: 12,
                  opacity: !item.is_active || soldOut ? 0.6 : 1,
                  display: 'flex',
                  flexDirection: isFeaturePreorder ? 'column' : 'row',
                  gap: 12,
                  alignItems: isFeaturePreorder ? 'stretch' : 'center',
                }}
              >
                <ItemThumb
                  src={item.image_url}
                  alt={item.name}
                  size={64}
                  fullWidth={isFeaturePreorder}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: '#ECE8DC' }}>
                      {item.name}
                    </span>
                    {item.is_new && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          background: '#E0B84C',
                          color: '#080B11',
                          padding: '2px 6px',
                          borderRadius: 999,
                        }}
                      >
                        NEW
                      </span>
                    )}
                    {lowStock && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          background: 'rgba(255,193,7,0.18)',
                          color: '#FFC107',
                          padding: '2px 6px',
                          borderRadius: 999,
                        }}
                      >
                        Low stock
                      </span>
                    )}
                    {!item.is_active && (
                      <span style={{ fontSize: 10, color: '#A7ADBA' }}>Hidden</span>
                    )}
                  </div>

                  {kind === 'preorder' && (
                    <div style={{ fontSize: 13, color: '#A7ADBA', marginTop: 2 }}>
                      {item.release_date ? `Releases ${item.release_date}` : 'Preorder'}
                      {priceStr ? ` · ${priceStr}` : ''}
                      {item.spots_total != null ? ` · Spots: ${item.spots_total}` : ''}
                    </div>
                  )}

                  {kind === 'stock' && (
                    <div style={{ fontSize: 13, color: soldOut ? '#F87171' : '#A7ADBA', marginTop: 2 }}>
                      {soldOut ? 'Sold out' : `Qty ${item.qty} · ready to deliver`}
                      {priceStr ? ` · ${priceStr}` : ''}
                    </div>
                  )}

                  {kind === 'deck' && (
                    <div style={{ fontSize: 13, color: '#A7ADBA', marginTop: 2 }}>
                      {item.subtype === 'core'
                        ? 'Core · key cards of the archetype'
                        : 'Deck · built and ready to play'}
                      {priceStr ? ` · ${priceStr}` : ''}
                    </div>
                  )}

                  {kind === 'single' && (
                    <div style={{ fontSize: 12, color: '#A7ADBA', marginTop: 2 }}>
                      {[item.set_code, item.rarity, item.item_condition].filter(Boolean).join(' · ')}
                      <div>
                        {priceStr ? `${priceStr} · ` : ''}Qty {item.qty}
                      </div>
                    </div>
                  )}
                </div>

                {kind === 'preorder' && !isAdmin && (
                  <button
                    type="button"
                    onClick={() => setReserveItem(item)}
                    style={{
                      minHeight: 44,
                      padding: '0 14px',
                      borderRadius: 10,
                      border: 'none',
                      background: '#E0B84C',
                      color: '#080B11',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Reserve
                  </button>
                )}

                {isAdmin && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      className="btn btn-ghost btn-sm"
                      style={{ minWidth: 36, minHeight: 44, padding: '0 8px' }}
                      onClick={() => handleQtyDelta(item, -1)}
                    >
                      -
                    </button>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      className="btn btn-ghost btn-sm"
                      style={{ minWidth: 36, minHeight: 44, padding: '0 8px' }}
                      onClick={() => handleQtyDelta(item, 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label="Edit item"
                      className="btn btn-ghost btn-sm"
                      style={{ minWidth: 44, minHeight: 44, padding: 0 }}
                      onClick={() => setEditing({ item, defaultKind: kind })}
                    >
                      <Edit2 size={15} color="#5BB5EF" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {kind === 'single' && visibleItems.length > singlesLimit && (
            <button
              type="button"
              onClick={() => setSinglesLimit((n) => n + 30)}
              style={{
                minHeight: 44,
                borderRadius: 10,
                border: '1px solid #2A354D',
                background: '#11192A',
                color: '#E0B84C',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Show more ({visibleItems.length - singlesLimit} remaining)
            </button>
          )}
        </div>
      )}

      {editing && (
        <StoreItemForm
          item={editing.item}
          defaultKind={editing.defaultKind}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setItems((prev) => {
              const exists = prev.some((x) => x.id === saved.id);
              const next = exists
                ? prev.map((x) => (x.id === saved.id ? saved : x))
                : [saved, ...prev];
              saveCachedStoreItems(next);
              return next;
            });
            setEditing(null);
          }}
          onDeleted={(id) => {
            setItems((prev) => {
              const next = prev.filter((x) => x.id !== id);
              saveCachedStoreItems(next);
              return next;
            });
            setEditing(null);
          }}
        />
      )}
      {reserveItem && (
        <ReserveSheet item={reserveItem} onClose={() => setReserveItem(null)} />
      )}
    </div>
  );
}

function StoreItemForm({
  item,
  defaultKind,
  onClose,
  onSaved,
  onDeleted,
}: {
  item: StoreItem | null;
  defaultKind: StoreItemKind;
  onClose: () => void;
  onSaved: (saved: StoreItem) => void;
  onDeleted: (id: string) => void;
}) {
  const [kind, setKind] = useState<StoreItemKind>(item?.kind ?? defaultKind);
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item?.price != null ? String(item.price) : '');
  const [qty, setQty] = useState(String(item?.qty ?? 0));
  const [releaseDate, setReleaseDate] = useState(item?.release_date ?? '');
  const [spotsTotal, setSpotsTotal] = useState(
    item?.spots_total != null ? String(item.spots_total) : '',
  );
  const [subtype, setSubtype] = useState<'deck' | 'core'>(
    item?.subtype === 'core' ? 'core' : 'deck',
  );
  const [setCode, setSetCode] = useState(item?.set_code ?? '');
  const [rarity, setRarity] = useState(item?.rarity ?? '');
  const [condition, setCondition] = useState(item?.item_condition ?? '');
  const [isNew, setIsNew] = useState(item?.is_new ?? false);
  const [isStaple, setIsStaple] = useState(item?.is_staple ?? false);
  const [isActive, setIsActive] = useState(item?.is_active ?? true);
  const [note, setNote] = useState(item?.note ?? '');
  const [imageUrl, setImageUrl] = useState(item?.image_url ?? '');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saveForm = async (skipPhoto: boolean) => {
    if (busy) return;
    setError(null);
    setUploadError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Name is required.');
      return;
    }

    const id = item?.id ?? crypto.randomUUID();
    setBusy(true);
    let finalImageUrl = skipPhoto ? null : imageUrl.trim() || null;

    if (!skipPhoto && pendingFile) {
      try {
        const blob = await resizeTo800Jpeg(pendingFile);
        finalImageUrl = await uploadStoreItemImage(id, blob);
        if (item?.image_url && item.image_url !== finalImageUrl) {
          void deleteStoreItemImageByUrl(item.image_url);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? 'Photo upload failed');
        setUploadError(
          msg.toLowerCase().includes('bucket') ? 'Photo upload not ready yet' : msg,
        );
        setBusy(false);
        return;
      }
    } else if (!finalImageUrl && item?.image_url) {
      void deleteStoreItemImageByUrl(item.image_url);
    }

    try {
      const saved = await upsertStoreItem({
        id,
        kind,
        name: trimmedName,
        subtype: kind === 'deck' ? subtype : null,
        price: price.trim() ? Number(price.trim()) : null,
        qty: Math.max(0, parseInt(qty, 10) || 0),
        release_date: kind === 'preorder' && releaseDate ? releaseDate : null,
        spots_total: kind === 'preorder' && spotsTotal.trim() ? parseInt(spotsTotal, 10) : null,
        set_code: kind === 'single' ? setCode.trim() || null : null,
        rarity: kind === 'single' ? rarity.trim() || null : null,
        item_condition: kind === 'single' ? condition.trim() || null : null,
        is_new: isNew,
        is_staple: kind === 'single' ? isStaple : false,
        note: note.trim() || null,
        image_url: finalImageUrl,
        is_active: isActive,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="home-modal-backdrop">
      <form
        className="home-modal-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          void saveForm(false);
        }}
      >
        <div className="home-modal-bar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          <h3 style={{ margin: 0, fontSize: 16 }}>{item ? 'Edit item' : 'Add item'}</h3>
          <button type="submit" className="btn btn-gold btn-sm" disabled={busy}>
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>

        <label className="field-label">Type</label>
        <select
          className="input"
          value={kind}
          onChange={(e) => setKind(e.target.value as StoreItemKind)}
        >
          <option value="preorder">Preorder</option>
          <option value="stock">In stock</option>
          <option value="deck">Deck & Core</option>
          <option value="single">Single</option>
        </select>

        <label className="field-label">Name *</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />

        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label className="field-label">Price</label>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div style={{ flex: 1 }}>
            <label className="field-label">Quantity</label>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </div>
        </div>

        {kind === 'preorder' && (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label className="field-label">Release date</label>
              <input
                className="input"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="field-label">Spots</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                value={spotsTotal}
                onChange={(e) => setSpotsTotal(e.target.value)}
              />
            </div>
          </div>
        )}

        {kind === 'deck' && (
          <>
            <label className="field-label">Subtype</label>
            <select
              className="input"
              value={subtype}
              onChange={(e) => setSubtype(e.target.value as 'deck' | 'core')}
            >
              <option value="deck">Deck</option>
              <option value="core">Core</option>
            </select>
          </>
        )}

        {kind === 'single' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Set code"
              value={setCode}
              onChange={(e) => setSetCode(e.target.value)}
            />
            <input
              className="input"
              placeholder="Rarity"
              value={rarity}
              onChange={(e) => setRarity(e.target.value)}
            />
            <input
              className="input"
              placeholder="Condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            />
          </div>
        )}

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} />
            NEW
          </label>
          {kind === 'single' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={isStaple}
                onChange={(e) => setIsStaple(e.target.checked)}
              />
              Staple
            </label>
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={!isActive}
              onChange={(e) => setIsActive(!e.target.checked)}
            />
            Hidden
          </label>
        </div>

        <label className="field-label">Note</label>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />

        <label className="field-label">Photo</label>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setPendingFile(f);
            setUploadError(null);
            setPendingPreview(f ? URL.createObjectURL(f) : null);
          }}
        />
        {(pendingPreview || imageUrl) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src={pendingPreview || imageUrl}
              alt="Preview"
              style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setImageUrl('');
                setPendingFile(null);
                setPendingPreview(null);
                setUploadError(null);
              }}
            >
              Remove photo
            </button>
          </div>
        )}
        {uploadError && (
          <div style={{ color: '#F87171', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span>{uploadError}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void saveForm(true)}
            >
              Save without photo
            </button>
          </div>
        )}

        {error && <div style={{ color: '#F87171', fontSize: 13 }}>{error}</div>}

        {item && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: '#F87171', marginTop: 6 }}
            onClick={() => {
              if (!window.confirm('Delete this item?')) return;
              void deleteStoreItem(item.id).then(() => {
                void deleteStoreItemImageByUrl(item.image_url);
                onDeleted(item.id);
              });
            }}
          >
            <Trash2 size={15} /> Delete item
          </button>
        )}
      </form>
    </div>
  );
}
