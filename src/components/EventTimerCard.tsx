import { Pause, Play, RotateCcw, SkipForward, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EventTimer, Round } from '../types';

interface EventTimerCardProps {
  round?: Round;
  canEdit: boolean;
  tvMode?: boolean;
  onSaveTimer: (round: Round) => void;
}

const DEFAULT_TIMER: EventTimer = {
  durationMin: 40,
  extraTurns: 3,
  swissRound: 1,
  status: 'idle',
};

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function EventTimerCard({
  round,
  canEdit,
  tvMode = false,
  onSaveTimer,
}: EventTimerCardProps) {
  const timer = round?.timer ?? DEFAULT_TIMER;
  const [now, setNow] = useState(() => Date.now());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alertedRef = useRef<Set<number>>(new Set());

  const unlockAudio = () => {
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
    } catch {
      // ignore audio unlock errors
    }
  };

  const playBeep = () => {
    try {
      navigator.vibrate?.([200, 100, 200]);
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.12;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch {
      // ignore audio/vibrate errors
    }
  };

  useEffect(() => {
    if (timer.status !== 'running') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer.status, timer.endsAt]);

  // Keep screen on while running
  useEffect(() => {
    if (timer.status !== 'running') return;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock
      ?.request('screen')
      .then((s) => {
        sentinel = s;
      })
      .catch(() => {});
    return () => {
      try {
        void sentinel?.release?.();
      } catch {
        // ignore
      }
    };
  }, [timer.status]);

  const remainingMs =
    timer.status === 'running' && timer.endsAt
      ? Math.max(0, timer.endsAt - now)
      : timer.status === 'paused' && timer.remainingMs !== undefined
        ? Math.max(0, timer.remainingMs)
        : timer.status === 'extra'
          ? 0
          : timer.durationMin * 60000;

  // Reset alert thresholds when timer is reset/idle or new round
  useEffect(() => {
    if (timer.status === 'idle') {
      alertedRef.current.clear();
    }
  }, [timer.status, timer.swissRound, round?.id]);

  // 10:00, 5:00, 0:00 alerts
  useEffect(() => {
    if (timer.status !== 'running') return;
    const sec = Math.ceil(remainingMs / 1000);
    for (const mark of [600, 300, 0]) {
      if (sec <= mark && !alertedRef.current.has(mark)) {
        alertedRef.current.add(mark);
        playBeep();
      }
    }
  }, [remainingMs, timer.status]);

  if (!round) return null;

  const isTimeUp = remainingMs <= 0 || timer.status === 'extra';
  const colorVar =
    remainingMs <= 5 * 60000 || isTimeUp
      ? 'var(--rose-400)'
      : remainingMs <= 10 * 60000
        ? 'var(--amber-400)'
        : 'var(--emerald-400)';

  const save = (next: EventTimer) => {
    unlockAudio();
    onSaveTimer({ ...round, timer: next });
  };

  const handleStart = () =>
    save({
      ...timer,
      status: 'running',
      endsAt: Date.now() + timer.durationMin * 60000,
      remainingMs: undefined,
    });

  const handlePause = () =>
    save({
      ...timer,
      status: 'paused',
      remainingMs,
      endsAt: undefined,
    });

  const handleResume = () =>
    save({
      ...timer,
      status: 'running',
      endsAt: Date.now() + remainingMs,
      remainingMs: undefined,
    });

  const handleAdjustMin = (deltaMin: number) => {
    const deltaMs = deltaMin * 60000;
    if (timer.status === 'running' && timer.endsAt) {
      save({ ...timer, endsAt: Math.max(Date.now(), timer.endsAt + deltaMs) });
    } else if (timer.status === 'paused') {
      save({ ...timer, remainingMs: Math.max(0, remainingMs + deltaMs) });
    } else {
      save({ ...timer, durationMin: Math.max(1, timer.durationMin + deltaMin) });
    }
  };

  const handleNextRound = () =>
    save({
      ...timer,
      swissRound: timer.swissRound + 1,
      status: 'idle',
      endsAt: undefined,
      remainingMs: undefined,
    });

  const handleReset = () =>
    save({
      ...timer,
      status: 'idle',
      endsAt: undefined,
      remainingMs: undefined,
    });

  return (
    <div
      className="panel"
      style={{
        marginBottom: 14,
        padding: tvMode ? '22px 28px' : '14px 16px',
        borderColor: colorVar,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Timer size={tvMode ? 32 : 22} style={{ color: colorVar }} />
        <div>
          <div style={{ fontSize: tvMode ? '1rem' : '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Round {timer.swissRound} · {timer.status.toUpperCase()}
          </div>
          <div
            className="tabular-nums"
            style={{
              fontSize: tvMode ? '3.4rem' : '2rem',
              fontWeight: 800,
              lineHeight: 1.05,
              color: colorVar,
            }}
          >
            {isTimeUp ? `TIME - ${timer.extraTurns} extra turns` : formatClock(remainingMs)}
          </div>
        </div>
      </div>

      {canEdit && !tvMode && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {timer.status === 'idle' || timer.status === 'extra' ? (
            <button type="button" className="btn btn-gold" onClick={handleStart}>
              <Play size={15} /> Start
            </button>
          ) : timer.status === 'running' ? (
            <button type="button" className="btn" onClick={handlePause}>
              <Pause size={15} /> Pause
            </button>
          ) : (
            <button type="button" className="btn btn-gold" onClick={handleResume}>
              <Play size={15} /> Resume
            </button>
          )}
          <button type="button" className="btn" onClick={() => handleAdjustMin(-1)}>
            -1m
          </button>
          <button type="button" className="btn" onClick={() => handleAdjustMin(1)}>
            +1m
          </button>
          <button type="button" className="btn" onClick={handleNextRound}>
            <SkipForward size={15} /> Next Round
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleReset} title="Reset timer">
            <RotateCcw size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
