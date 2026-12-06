import { MessageCircle, X } from 'lucide-react';
import { useState } from 'react';
import { formatStorePrice, type StoreItem } from '../utils/storeItems';

export const FACEBOOK_PAGE = 'Cornish.store';
export const FACEBOOK_CHAT_URL = FACEBOOK_PAGE ? `https://m.me/${FACEBOOK_PAGE}` : '';

interface ReserveSheetProps {
  item: StoreItem;
  onClose: () => void;
}

export function ReserveSheet({ item, onClose }: ReserveSheetProps) {
  const [qty, setQty] = useState(1);
  const [toast, setToast] = useState('');
  const priceStr = formatStorePrice(item.price);

  const handleOpenMessenger = () => {
    if (!FACEBOOK_CHAT_URL) {
      setToast('Messenger link not set yet');
      return;
    }
    window.open(FACEBOOK_CHAT_URL, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <div className="home-modal-backdrop" onClick={onClose}>
      <div
        className="home-modal-sheet"
        style={{ paddingBottom: 'calc(76px + env(safe-area-inset-bottom, 0px))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="home-modal-bar">
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#F3F4F6' }}>
            Reserve item
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#A7ADBA',
              cursor: 'pointer',
              padding: 6,
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#F3F4F6' }}>{item.name}</div>
            <div style={{ fontSize: 13, color: '#A7ADBA', marginTop: 2 }}>
              {item.release_date ? `Releases ${item.release_date}` : ''}
              {item.release_date && priceStr ? ' · ' : ''}
              {priceStr || ''}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 14, color: '#D1D5DB' }}>Quantity</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  border: '1px solid #2A354D',
                  background: '#11192A',
                  color: '#F3F4F6',
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                -
              </button>
              <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 700, color: '#F3F4F6' }}>
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  border: '1px solid #2A354D',
                  background: '#11192A',
                  color: '#F3F4F6',
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                +
              </button>
            </div>
          </div>

          {toast && (
            <div style={{ fontSize: 13, color: '#FBBF24', textAlign: 'center' }}>{toast}</div>
          )}

          <button
            type="button"
            onClick={handleOpenMessenger}
            style={{
              minHeight: 44,
              borderRadius: 10,
              border: 'none',
              background: '#E0B84C',
              color: '#080B11',
              fontWeight: 700,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <MessageCircle size={18} />
            Message on Messenger
          </button>
        </div>
      </div>
    </div>
  );
}
