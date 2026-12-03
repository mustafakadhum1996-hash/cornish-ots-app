import { ArrowLeft, Camera, ChevronRight, Edit3, Home, Plus, Trash2, Trophy, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { computeSeasonLeaderboard } from '../engine/leaderboard';
import type { Duelist, ManualTopEntry, Season } from '../types';
import { uploadChampionPhoto } from '../utils/cloud';

interface HallOfFameScreenProps {
  seasons: Season[];
  duelists: Duelist[];
  canEdit: boolean;
  onHome: () => void;
  onUpdateSeasonPhoto: (seasonId: string, photoUrl: string) => void;
  onAddCompletedSeason: (season: Season) => void;
  onUpdateCompletedSeason: (season: Season) => void;
  onDeleteCompletedSeason: (seasonId: string) => void;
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

function getSeasonTop3(season: Season, duelists: Duelist[]): ManualTopEntry[] {
  if (season.manualTop3 && season.manualTop3.length > 0) {
    return season.manualTop3;
  }
  return computeSeasonLeaderboard(season, duelists)
    .slice(0, 3)
    .map((row) => ({
      rank: row.rank as 1 | 2 | 3,
      name: row.duelist.name,
      deck: row.activeDeck,
      points: row.totalPoints,
    }));
}

export function HallOfFameScreen({
  seasons,
  duelists,
  canEdit,
  onHome,
  onUpdateSeasonPhoto,
  onAddCompletedSeason,
  onUpdateCompletedSeason,
  onDeleteCompletedSeason,
}: HallOfFameScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSeason, setEditingSeason] = useState<Season | null>(null);
  const [seasonName, setSeasonName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [firstDeck, setFirstDeck] = useState('');
  const [firstPts, setFirstPts] = useState('0');
  const [secondName, setSecondName] = useState('');
  const [secondPts, setSecondPts] = useState('0');
  const [thirdName, setThirdName] = useState('');
  const [thirdPts, setThirdPts] = useState('0');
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

  const openAddModal = () => {
    setEditingSeason(null);
    setSeasonName('');
    setFirstName('');
    setFirstDeck('');
    setFirstPts('0');
    setSecondName('');
    setSecondPts('0');
    setThirdName('');
    setThirdPts('0');
    setShowAddModal(true);
  };

  const openEditModal = (season: Season) => {
    const top3 = getSeasonTop3(season, duelists);
    setEditingSeason(season);
    setSeasonName(season.name);
    setFirstName(top3[0]?.name ?? '');
    setFirstDeck(top3[0]?.deck ?? '');
    setFirstPts(String(top3[0]?.points ?? 0));
    setSecondName(top3[1]?.name ?? '');
    setSecondPts(String(top3[1]?.points ?? 0));
    setThirdName(top3[2]?.name ?? '');
    setThirdPts(String(top3[2]?.points ?? 0));
    setShowAddModal(true);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seasonName.trim() || !firstName.trim()) return;
    const manualTop3: ManualTopEntry[] = [
      {
        rank: 1,
        name: firstName.trim(),
        deck: firstDeck.trim() || 'Unknown',
        points: Number(firstPts) || 0,
      },
    ];
    if (secondName.trim()) {
      manualTop3.push({ rank: 2, name: secondName.trim(), points: Number(secondPts) || 0 });
    }
    if (thirdName.trim()) {
      manualTop3.push({ rank: 3, name: thirdName.trim(), points: Number(thirdPts) || 0 });
    }
    if (editingSeason) {
      onUpdateCompletedSeason({
        ...editingSeason,
        name: seasonName.trim(),
        manualTop3,
      });
    } else {
      const today = new Date().toISOString().slice(0, 10);
      onAddCompletedSeason({
        id: `hof-${Date.now()}`,
        name: seasonName.trim(),
        storeName: 'Cornish Store OTS',
        subtitle: 'Hall of Fame',
        startDate: today,
        endDate: today,
        status: 'completed',
        scoring: {
          pointsPerWin: 3,
          pointsPerDraw: 1,
          pointsPerLoss: 0,
          participationPoints: 1,
          dropWorstRounds: 0,
        },
        rounds: [],
        manualTop3,
      });
    }
    setEditingSeason(null);
    setShowAddModal(false);
  };

  const modalElement = showAddModal ? (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setShowAddModal(false)}>
      <form
        className="modal-card"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleAddSubmit}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
            {editingSeason ? 'Edit Season' : 'Add Previous Season'}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddModal(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field-label">
            Season Name
            <input
              type="text"
              className="text-input"
              required
              placeholder="e.g., Summer 2026 OTS League"
              value={seasonName}
              onChange={(e) => setSeasonName(e.target.value)}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px', gap: 8 }}>
            <label className="field-label">
              1st Name
              <input
                type="text"
                className="text-input"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </label>
            <label className="field-label">
              Deck
              <input
                type="text"
                className="text-input"
                value={firstDeck}
                onChange={(e) => setFirstDeck(e.target.value)}
              />
            </label>
            <label className="field-label">
              Pts
              <input
                type="number"
                className="number-input"
                value={firstPts}
                onChange={(e) => setFirstPts(e.target.value)}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
            <label className="field-label">
              2nd Place Name
              <input
                type="text"
                className="text-input"
                value={secondName}
                onChange={(e) => setSecondName(e.target.value)}
              />
            </label>
            <label className="field-label">
              Pts
              <input
                type="number"
                className="number-input"
                value={secondPts}
                onChange={(e) => setSecondPts(e.target.value)}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
            <label className="field-label">
              3rd Place Name
              <input
                type="text"
                className="text-input"
                value={thirdName}
                onChange={(e) => setThirdName(e.target.value)}
              />
            </label>
            <label className="field-label">
              Pts
              <input
                type="number"
                className="number-input"
                value={thirdPts}
                onChange={(e) => setThirdPts(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={() => setShowAddModal(false)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold">
            Save Season
          </button>
        </div>
      </form>
    </div>
  ) : null;

  if (selectedSeason) {
    const top3 = getSeasonTop3(selectedSeason, duelists);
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
              <button
                type="button"
                className="btn"
                onClick={() => openEditModal(selectedSeason)}
              >
                <Edit3 size={15} />
                Edit
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ color: 'var(--rose-400)' }}
                onClick={() => {
                  if (window.confirm(`Delete "${selectedSeason.name}" from Hall of Fame?`)) {
                    onDeleteCompletedSeason(selectedSeason.id);
                    setSelectedId(null);
                  }
                }}
              >
                <Trash2 size={15} />
                Delete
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
                  <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{champ.name}</div>
                  {champ.deck && (
                    <span className="deck-tag" style={{ marginTop: 4, display: 'inline-block' }}>
                      {champ.deck}
                    </span>
                  )}
                </div>
                <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--gold-400)' }}>
                  {champ.points} pts
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {top3.slice(1).map((row) => (
              <div
                key={row.rank}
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
                  <span style={{ fontWeight: 700 }}>{row.name}</span>
                </div>
                <span className="tabular-nums" style={{ fontWeight: 700 }}>
                  {row.points} pts
                </span>
              </div>
            ))}
          </div>
        </div>
        {modalElement}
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
        {canEdit && (
          <button
            type="button"
            className="btn btn-gold"
            onClick={openAddModal}
          >
            <Plus size={15} />
            Add Season
          </button>
        )}
      </header>

      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {completed.length === 0 ? (
          <div className="panel empty-state">No champions yet</div>
        ) : (
          completed.map((season) => {
            const champ = getSeasonTop3(season, duelists)[0];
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
                    {champ ? champ.name : 'No champion'}
                  </div>
                </div>
                {champ && (
                  <div className="tabular-nums" style={{ fontWeight: 800, color: 'var(--gold-400)' }}>
                    {champ.points} pts
                  </div>
                )}
                <ChevronRight size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              </button>
            );
          })
        )}
      </div>

      {modalElement}
    </div>
  );
}
