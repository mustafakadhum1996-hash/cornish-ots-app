import { BellRing } from 'lucide-react';
import type { JudgeCall } from '../utils/judgeCalls';

interface JudgeCallBannerProps {
  waitingCalls: JudgeCall[];
  toastMessage?: string | null;
  onAccept: (call: JudgeCall) => void;
  onDismiss: (call: JudgeCall) => void;
}

export function JudgeCallBanner({
  waitingCalls,
  toastMessage,
  onAccept,
  onDismiss,
}: JudgeCallBannerProps) {
  if (waitingCalls.length === 0 && !toastMessage) return null;
  const nextCall = waitingCalls[0];

  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 70,
        padding: '10px 14px',
        background: nextCall
          ? 'linear-gradient(135deg, rgba(251, 191, 36, 0.22), rgba(16, 22, 34, 0.98))'
          : 'linear-gradient(135deg, rgba(56, 189, 248, 0.18), rgba(16, 22, 34, 0.98))',
        borderBottom: '1px solid var(--border-strong)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap',
      }}
    >
      {nextCall ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <BellRing size={16} style={{ color: 'var(--amber-400)' }} />
            <span>
              Judge call: {nextCall.player_name}
              {waitingCalls.length > 1 ? ` (+${waitingCalls.length - 1} waiting)` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-gold"
              style={{ minHeight: 38, padding: '6px 12px' }}
              onClick={() => onAccept(nextCall)}
            >
              Accept
            </button>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 38, padding: '6px 12px' }}
              onClick={() => onDismiss(nextCall)}
            >
              Dismiss
            </button>
          </div>
        </>
      ) : (
        <div style={{ fontWeight: 700, color: 'var(--cyan-400)' }}>{toastMessage}</div>
      )}
    </div>
  );
}
