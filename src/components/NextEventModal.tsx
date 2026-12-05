import { Share } from '@capacitor/share';
import { ArrowLeft, Calendar, Edit2, ExternalLink, MapPin, Share2, Trash2 } from 'lucide-react';
import { Component, useRef, useState, type ReactNode } from 'react';
import type { ImageFocus, NextEvent, NextEventStatus } from '../types';
import { deleteEventImageByUrl, uploadEventImage } from '../utils/cloud';
import { DEFAULT_IMAGE_FOCUS, EventImageView } from './EventImageView';

interface NextEventModalProps {
  mode: 'view' | 'edit';
  event: NextEvent | null | undefined;
  isAdmin: boolean;
  onClose: () => void;
  onSwitchToEdit: () => void;
  onSave: (next: NextEvent | null) => void;
}

const STATUS_LABELS: Record<NextEventStatus, string> = {
  open: 'Open',
  full: 'Full',
  cancelled: 'Cancelled',
  postponed: 'Postponed',
};

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatEventDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

async function resizeToJpegBlob(file: File, maxWidth = 1200): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not read image'));
      i.src = url;
    });
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Encoding failed'))),
        'image/jpeg',
        0.82,
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

class EventErrorBoundary extends Component<
  { onClose: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Event modal render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="home-modal-backdrop">
          <div className="home-modal-sheet">
            <div style={{ fontSize: 14, color: '#ef4444' }}>
              Something went wrong. Your event was not changed.
            </div>
            <button type="button" className="btn btn-gold" onClick={this.props.onClose}>
              Close
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function NextEventModal(props: NextEventModalProps) {
  return (
    <EventErrorBoundary onClose={props.onClose}>
      <NextEventModalInner {...props} />
    </EventErrorBoundary>
  );
}

function NextEventModalInner({
  mode,
  event,
  isAdmin,
  onClose,
  onSwitchToEdit,
  onSave,
}: NextEventModalProps) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [startsAtLocal, setStartsAtLocal] = useState(() => toLocalDatetimeInput(event?.startsAt));
  const [location, setLocation] = useState(event?.location ?? '');
  const [entryFee, setEntryFee] = useState(event?.entryFee ?? '');
  const [prizes, setPrizes] = useState(event?.prizes ?? '');
  const [notes, setNotes] = useState(event?.notes ?? '');
  const [spots, setSpots] = useState(event?.spots != null ? String(event.spots) : '');
  const [status, setStatus] = useState<NextEventStatus>(event?.status ?? 'open');
  const [registerUrl, setRegisterUrl] = useState(event?.registerUrl ?? '');
  const [imageUrl, setImageUrl] = useState(event?.imageUrl ?? '');
  const [imageFocus, setImageFocus] = useState<ImageFocus>(
    () => event?.imageFocus ?? DEFAULT_IMAGE_FOCUS,
  );
  const liveFocusRef = useRef<ImageFocus>(event?.imageFocus ?? DEFAULT_IMAGE_FOCUS);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (mode === 'view') {
    if (!event) return null;
    const dateStr = formatEventDateTime(event.startsAt);
    const shareText = [
      event.title,
      dateStr,
      event.location ? `Location: ${event.location}` : '',
      event.entryFee ? `Entry: ${event.entryFee}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const handleShare = async () => {
      try {
        await Share.share({ title: event.title, text: shareText });
      } catch {
        if (navigator.share) {
          await navigator.share({ title: event.title, text: shareText }).catch(() => {});
        }
      }
    };

    const hasImage = Boolean(event.imageUrl) && !imgError;

    return (
      <div className="home-modal-backdrop">
        <div
          className="home-modal-sheet"
          style={hasImage ? { padding: 0, overflow: 'hidden' } : undefined}
        >
          {hasImage ? (
            <div style={{ position: 'relative', width: '100%' }}>
              <EventImageView
                src={event.imageUrl!}
                alt={event.title}
                focus={event.imageFocus}
                borderRadius="16px 16px 0 0"
                onError={() => setImgError(true)}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(10px + env(safe-area-inset-top, 0px))',
                  left: 10,
                  right: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: 'rgba(8,11,17,0.72)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: 999,
                    padding: '6px 12px',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                  }}
                >
                  <ArrowLeft size={15} /> Back
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    style={{
                      background: 'rgba(8,11,17,0.72)',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: 999,
                      padding: '6px 12px',
                      fontSize: 13,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    <Share2 size={15} /> Share
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onSwitchToEdit}
                      style={{
                        background: '#E4B93F',
                        color: '#2A1F00',
                        border: 'none',
                        borderRadius: 999,
                        padding: '6px 12px',
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        cursor: 'pointer',
                      }}
                    >
                      <Edit2 size={14} /> Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="home-modal-bar">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                <ArrowLeft size={16} /> Back
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleShare()}>
                  <Share2 size={16} /> Share
                </button>
                {isAdmin && (
                  <button type="button" className="btn btn-gold btn-sm" onClick={onSwitchToEdit}>
                    <Edit2 size={15} /> Edit
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            style={
              hasImage
                ? { padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }
                : { display: 'flex', flexDirection: 'column', gap: 10 }
            }
          >

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>{event.title}</h2>
            <span className="status-badge" style={{ flexShrink: 0 }}>
              {STATUS_LABELS[event.status ?? 'open']}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, color: '#cbd5e1' }}>
            {dateStr && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={15} color="#38bdf8" /> {dateStr}
              </div>
            )}
            {event.location && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={15} color="#38bdf8" /> {event.location}
              </div>
            )}
            {event.entryFee && <div><b>Entry fee:</b> {event.entryFee}</div>}
            {event.spots != null && <div><b>Spots:</b> {event.spots}</div>}
          </div>

          {event.prizes && (
            <div>
              <div className="home-kicker" style={{ marginBottom: 4 }}>PRIZES</div>
              <div style={{ whiteSpace: 'pre-line', fontSize: 14, color: '#e2e8f0' }}>{event.prizes}</div>
            </div>
          )}

          {event.notes && (
            <div>
              <div className="home-kicker" style={{ marginBottom: 4 }}>NOTES</div>
              <div style={{ whiteSpace: 'pre-line', fontSize: 14, color: '#cbd5e1' }}>{event.notes}</div>
            </div>
          )}

          {event.registerUrl && event.status === 'open' && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ width: '100%', height: 48 }}
              onClick={() => window.open(event.registerUrl, '_blank', 'noopener,noreferrer')}
            >
              Join <ExternalLink size={16} />
            </button>
          )}
          </div>
        </div>
      </div>
    );
  }

  const saveForm = async (skipImage: boolean) => {
    if (busy) return;
    setError(null);
    setUploadError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Event name is required.');
      return;
    }
    const parsedDate = new Date(startsAtLocal);
    if (!startsAtLocal || Number.isNaN(parsedDate.getTime())) {
      setError('Valid date and time are required.');
      return;
    }
    const trimmedUrl = registerUrl.trim();
    if (trimmedUrl && !trimmedUrl.startsWith('https://')) {
      setError('Registration link must start with https://');
      return;
    }
    const parsedSpots = spots.trim() ? Number(spots.trim()) : undefined;
    if (parsedSpots !== undefined && (!Number.isInteger(parsedSpots) || parsedSpots < 0)) {
      setError('Spots must be a whole number.');
      return;
    }

    setBusy(true);
    let finalImageUrl = skipImage ? undefined : imageUrl.trim() || undefined;
    if (!skipImage && pendingFile) {
      try {
        const blob = await resizeToJpegBlob(pendingFile, 1200);
        finalImageUrl = await uploadEventImage(blob);
        if (event?.imageUrl && event.imageUrl !== finalImageUrl) {
          void deleteEventImageByUrl(event.imageUrl);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? 'Image upload failed');
        setUploadError(msg);
        setBusy(false);
        return;
      }
    } else if (!finalImageUrl && event?.imageUrl) {
      void deleteEventImageByUrl(event.imageUrl);
    }

    onSave({
      title: trimmedTitle,
      startsAt: parsedDate.toISOString(),
      location: location.trim() || undefined,
      entryFee: entryFee.trim() || undefined,
      prizes: prizes.trim() || undefined,
      notes: notes.trim() || undefined,
      spots: parsedSpots,
      status,
      registerUrl: trimmedUrl || undefined,
      imageUrl: finalImageUrl,
      imageFocus: finalImageUrl ? imageFocus : undefined,
    });
    setBusy(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void saveForm(false);
  };

  return (
    <div className="home-modal-backdrop">
      <form className="home-modal-sheet" onSubmit={handleSubmit}>
        <div className="home-modal-bar">
          <h3 style={{ margin: 0, fontSize: 17 }}>Edit Next Event</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
        </div>

        <label className="field-label">Name *</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />

        <label className="field-label">Date and time *</label>
        <input
          className="input"
          type="datetime-local"
          value={startsAtLocal}
          onChange={(e) => setStartsAtLocal(e.target.value)}
          required
        />

        <label className="field-label">Location</label>
        <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />

        <label className="field-label">Entry fee</label>
        <input className="input" value={entryFee} onChange={(e) => setEntryFee(e.target.value)} />

        <label className="field-label">Spots</label>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          value={spots}
          onChange={(e) => setSpots(e.target.value)}
        />

        <label className="field-label">Status</label>
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value as NextEventStatus)}
        >
          <option value="open">Open</option>
          <option value="full">Full</option>
          <option value="cancelled">Cancelled</option>
          <option value="postponed">Postponed</option>
        </select>

        <label className="field-label">Registration link (https://...)</label>
        <input
          className="input"
          type="url"
          placeholder="https://..."
          value={registerUrl}
          onChange={(e) => setRegisterUrl(e.target.value)}
        />

        <label className="field-label">Prizes</label>
        <textarea className="input" rows={3} value={prizes} onChange={(e) => setPrizes(e.target.value)} />

        <label className="field-label">Notes</label>
        <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />

        <label className="field-label">Image</label>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setPendingFile(f);
            setUploadError(null);
            setPendingPreview(f ? URL.createObjectURL(f) : null);
            if (f) setImageFocus(DEFAULT_IMAGE_FOCUS);
          }}
        />
        {(pendingPreview || imageUrl) && (
          <div
            style={{
              background: '#080b11',
              border: '1px solid rgba(148,163,184,0.2)',
              borderRadius: 12,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#f1f5f9' }}>Adjust photo</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setImageFocus(DEFAULT_IMAGE_FOCUS)}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setImageUrl('');
                    setPendingFile(null);
                    setPendingPreview(null);
                    setUploadError(null);
                    setImageFocus(DEFAULT_IMAGE_FOCUS);
                  }}
                >
                  Remove image
                </button>
              </div>
            </div>
            <div
              style={{ touchAction: 'none', cursor: 'grab', userSelect: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                const cx = e.clientX;
                const cy = e.clientY;
                if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture is unsupported or inactive.
                }
                const cur = liveFocusRef.current;
                dragRef.current = {
                  pointerId: e.pointerId,
                  startX: cx,
                  startY: cy,
                  origX: Number.isFinite(cur.x) ? cur.x : 50,
                  origY: Number.isFinite(cur.y) ? cur.y : 50,
                };
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag) return;
                const cx = e.clientX;
                const cy = e.clientY;
                if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const dx = ((cx - drag.startX) / rect.width) * 100;
                const dy = ((cy - drag.startY) / rect.height) * 100;
                if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
                const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
                const nextX = clamp(drag.origX - dx);
                const nextY = clamp(drag.origY - dy);
                const zoom = Math.max(1, Math.min(2, liveFocusRef.current.zoom));
                liveFocusRef.current = { x: nextX, y: nextY, zoom };
                if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
                rafRef.current = requestAnimationFrame(() => {
                  const img = previewImgRef.current;
                  if (!img) return;
                  img.style.objectPosition = `${nextX}% ${nextY}%`;
                  img.style.transformOrigin = `${nextX}% ${nextY}%`;
                });
              }}
              onPointerUp={(e) => {
                if (!dragRef.current) return;
                try {
                  e.currentTarget.releasePointerCapture(dragRef.current.pointerId);
                } catch {
                  // Ignore if pointer is no longer active.
                }
                dragRef.current = null;
                setImageFocus({ ...liveFocusRef.current });
              }}
              onPointerCancel={() => {
                if (!dragRef.current) return;
                dragRef.current = null;
                setImageFocus({ ...liveFocusRef.current });
              }}
              onLostPointerCapture={() => {
                if (!dragRef.current) return;
                dragRef.current = null;
                setImageFocus({ ...liveFocusRef.current });
              }}
            >
              <EventImageView
                imgRef={previewImgRef}
                src={pendingPreview || imageUrl}
                alt="Adjust preview"
                focus={imageFocus}
                borderRadius="10px"
              />
            </div>
            <span style={{ fontSize: 11, color: '#a9b6c8' }}>
              Drag the photo to choose what is visible
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, color: '#a9b6c8' }}>Zoom</span>
              <input
                type="range"
                min="1"
                max="2"
                step="0.05"
                value={imageFocus.zoom}
                onChange={(e) => {
                  const z = Math.max(1, Math.min(2, Number(e.target.value) || 1));
                  liveFocusRef.current = { ...liveFocusRef.current, zoom: z };
                  setImageFocus((prev) => ({ ...prev, zoom: z }));
                }}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 12, color: '#f1f5f9', minWidth: 38, textAlign: 'right' }}>
                {imageFocus.zoom.toFixed(2)}x
              </span>
            </div>
          </div>
        )}
        {uploadError && (
          <div style={{ color: '#ef4444', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span>{uploadError}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void saveForm(true)}
            >
              Save without image
            </button>
          </div>
        )}

        {error && <div style={{ color: '#ef4444', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', marginTop: 6 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onSave(null);
              onClose();
            }}
          >
            <Trash2 size={15} /> Clear event
          </button>
          <button type="submit" className="btn btn-gold" disabled={busy}>
            {busy ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
