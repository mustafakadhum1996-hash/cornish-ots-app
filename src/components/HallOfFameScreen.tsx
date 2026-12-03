import { ArrowLeft, Camera, ChevronRight, Home, Trophy } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { computeSeasonLeaderboard } from '../engine/leaderboard';
import type { Duelist, Season } from '../types';
import { uploadChampionPhoto } from '../utils/cloud';

interface HallOfFameScreenProps {
  seasons: Season[];
  duelists: Duelist[];
  canEdit: boolean;
  onHome: () => void;
  onUpdateSeasonPhoto: (seasonId: string, photoUrl: string) => void;
}

async function resizeToJpeg(file: File, maxWidth = 600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encode failed'))),
      'image/jpeg',
      0.8,
    );
  });
}

export function HallOfFameScreen({
  seasons,
  duelists,
  canEdit,
  onHome,
  onUpdateSeasonPhoto,
}: HallOfFameScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const completed = useMemo(
    () =>
      seasons
        .filter((s) => s.status === 'completed')
        .sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate)),
    [seasons],
  );

  const selectedSeason = completed.find((s) => s.id === selectedId) ?? null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedSeason) return;
    setUploading(true);
    setUploadError(null);
    try {
      const blob = await resizeToJpeg(file, 600);
      const url = await uploadChampionPhoto(selectedSeason.id, blob);
      onUpdateSeasonPhoto(selectedSeason.id, url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  if (selectedSeason) {
    const top3 = computeSeasonLeaderboard(selectedSeason, duelists).slice(0, 3);
    const champ = top3[0];
    return (
      <div className="app-shell">
        <header className="top-header">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setSelectedId(null);
              setUploadError(null);
            }}
          >
            <ArrowLeft size={15} />
            Back
          </button>
          <h1 className="brand-title" style={{ margin: 0, fontSize: '1.05rem' }}>
            {selectedSeason.name}
          </h1>
          <button type="button" className="btn" onClick={onHome}>
            <Home size={15} />
            Home
          </button>
        </header>

        <div className="panel" style={{ marginTop: 14 }}>
          <div
            style={{
              width: '100%',
              maxHeight: 340,
              borderRadius: 12,
              overflow: 'hidden',
              background: 'rgba(8, 11, 17, 0.7)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 180,
              marginBottom: 14,
            }}
          >
            {selectedSeason.championPhotoUrl ? (
              <img
                src={selectedSeason.championPhotoUrl}
                alt={`${selectedSeason.name} champion`}
                style={{ width: '100%', maxHeight: 340, objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <Trophy size={54} style={{ color: 'var(--gold-400)', opacity: 0.45 }} />
            )}
          </div>

          {canEdit && (
            <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="btn btn-gold"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Camera size={15} />
                {uploading ? 'Uploading…' : 'Change photo'}
              </button>
              {uploadError && (
                <span style={{ color: 'var(--rose-400)', fontSize: '0.85rem' }}>
                  {uploadError}
                </span>
              )}
            </div>
          )}

          {champ && (
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'rgba(212, 175, 55, 0.1)',
                border: '1px solid var(--border-strong)',
                marginBottom: 10,
              }}
            >
              <div className="ots-pill" style={{ marginBottom: 6 }}>1ST • CHAMPION</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{champ.duelist.name}</div>
                  <span className="deck-tag" style={{ marginTop: 4, display: 'inline-block' }}>
                    {champ.activeDeck}
                  </span>
                </div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--gold-400)' }}>
                  {champ.totalPoints} pts
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {top3.slice(1).map((row) => (
              <div
                key={row.duelist.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-muted)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular-nums" style={{ fontWeight: 800, color: 'var(--text-secondary)' }}>
                    {row.rank === 2 ? '2nd' : '3rd'}
                  </span>
                  <span style={{ fontWeight: 700 }}>{row.duelist.name}</span>
                </div>
                <span className="tabular-nums" style={{ fontWeight: 700 }}>
                  {row.totalPoints} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-header">
        <button type="button" className="btn" onClick={onHome}>
          <Home size={15} />
          Home
        </button>
        <h1 className="brand-title" style={{ margin: 0 }}>
          <Trophy size={18} style={{ color: 'var(--gold-400)' }} />
          Hall of fame
        </h1>
      </header>

      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {completed.length === 0 ? (
          <div className="panel empty-state">No champions yet</div>
        ) : (
          completed.map((season) => {
            const champ = computeSeasonLeaderboard(season, duelists)[0];
            return (
              <button
                key={season.id}
                type="button"
                className="panel"
                onClick={() => setSelectedId(season.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  textAlign: 'left',
                  cursor: 'pointer',
                  width: '100%',
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {season.championPhotoUrl ? (
                    <img
                      src={season.championPhotoUrl}
                      alt={season.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Trophy size={22} style={{ color: 'var(--gold-400)' }} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {season.name}
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {champ ? champ.duelist.name : 'No champion'}
                  </div>
                </div>
                {champ && (
                  <div className="tabular-nums" style={{ fontWeight: 800, color: 'var(--gold-400)' }}>
                    {champ.totalPoints} pts
                  </div>
                )}
                <ChevronRight size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
