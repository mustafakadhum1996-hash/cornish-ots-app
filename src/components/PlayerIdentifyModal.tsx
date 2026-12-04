import { X } from 'lucide-react';
import { useState } from 'react';
import type { Duelist } from '../types';
import { findDuelistByKonamiId, setCurrentPlayerId } from '../utils/playerIdentity';

interface PlayerIdentifyModalProps {
  duelists: Duelist[];
  onClose: () => void;
  onIdentified: (duelist: Duelist) => void;
}

export function PlayerIdentifyModal({
  duelists,
  onClose,
  onIdentified,
}: PlayerIdentifyModalProps) {
  const [konamiId, setKonamiId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = findDuelistByKonamiId(konamiId, duelists);
    if (!matched) {
      setError('You have no ID identified yet, ask your organiser for registration');
      return;
    }
    setCurrentPlayerId(matched.id);
    onIdentified(matched);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <form
        className="modal-card"
        style={{ maxWidth: 420 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Player Identification</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field-label">
            Enter your Card Game ID
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              className="text-input"
              placeholder="Enter your Card Game ID"
              value={konamiId}
              onChange={(e) => {
                setKonamiId(e.target.value);
                setError(null);
              }}
            />
          </label>
          {error && (
            <div className="start-login-error" style={{ fontSize: '0.86rem' }}>
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold" disabled={!konamiId.trim()}>
            Confirm
          </button>
        </div>
      </form>
    </div>
  );
}
