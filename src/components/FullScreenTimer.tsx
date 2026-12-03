import { Home, Minus, Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EventTimer } from '../types';

interface FullScreenTimerProps {
  timer?: EventTimer;
  eventTitle: string;
  canEdit: boolean;
  onHome: () => void;
  onUpdateTimer: (next: EventTimer) => void;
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

export function FullScreenTimer({
  timer: propTimer,
  eventTitle,
  canEdit,
  onHome,
  onUpdateTimer,
}: FullScreenTimerProps) {
  const timer = propTimer ?? DEFAULT_TIMER;
  const [now, setNow] = useState(() => Date.now());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alertedRef = useRef<Set<number>>(new Set());

  const unlockAudio = () => {
    try {
      if (!audioCtxRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
    } catch {
      // ignore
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
      gain.gain.value = 0.14;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (timer.status !== 'running') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer.status, timer.endsAt]);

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

  const totalMs = Math.max(1, timer.durationMin * 60000);
  const remainingMs =
    timer.status === 'running' && timer.endsAt
      ? Math.max(0, timer.endsAt - now)
      : timer.status === 'paused' && timer.remainingMs !== undefined
        ? Math.max(0, timer.remainingMs)
        : timer.status === 'extra'
          ? 0
          : totalMs;

  useEffect(() => {
    if (timer.status === 'idle') alertedRef.current.clear();
  }, [timer.status, timer.swissRound]);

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

  const isTimeUp = remainingMs <= 0 || timer.status === 'extra';
  const colorVar =
    remainingMs <= 5 * 60000 || isTimeUp
      ? 'var(--rose-400)'
      : remainingMs <= 10 * 60000
        ? 'var(--amber-400)'
        : 'var(--emerald-400)';

  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  const save = (next: EventTimer) => {
    unlockAudio();
    onUpdateTimer(next);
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

  const handlePlusOneMin = () => {
    if (timer.status === 'running' && timer.endsAt) {
      save({ ...timer, endsAt: timer.endsAt + 60000 });
    } else if (timer.status === 'paused') {
      save({ ...timer, remainingMs: remainingMs + 60000 });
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
      onClick={unlockAudio}
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '16px 18px 28px',
        background: 'var(--bg-obsidian)',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <button type="button" className="btn" onClick={onHome}>
          <Home size={16} />
          Home
        </button>
        <div
          style={{
            fontSize: '0.9rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            textAlign: 'right',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '60%',
          }}
        >
          {eventTitle}
        </div>
      </header>

      <main style={{ textAlign: 'center', padding: '20px 0' }}>
        <div
          className="font-display"
          style={{
            fontSize: '1.15rem',
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: 'var(--gold-400)',
            marginBottom: 10,
          }}
        >
          ROUND {timer.swissRound}
        </div>

        <div
          className="tabular-nums"
          style={{
            fontSize: isTimeUp ? 'clamp(2rem, 9vw, 4rem)' : 'clamp(4.2rem, 19vw, 8.5rem)',
            fontWeight: 800,
            lineHeight: 1.02,
            color: colorVar,
          }}
        >
          {isTimeUp ? `TIME - ${timer.extraTurns} extra turns` : formatClock(remainingMs)}
        </div>

        <div style={{ marginTop: 12, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
          Then {timer.extraTurns} extra turns
        </div>

        <div
          style={{
            margin: '18px auto 0',
            maxWidth: 420,
            height: 6,
            borderRadius: 999,
            background: 'rgba(148, 163, 184, 0.18)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: colorVar,
              transition: 'width 0.4s linear',
            }}
          />
        </div>
      </main>

      <footer style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', minHeight: 52 }}>
        {canEdit && timer.status === 'idle' && (
          <>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                aria-label="Decrease duration"
                onClick={() => save({ ...timer, durationMin: Math.max(5, timer.durationMin - 5) })}
              >
                <Minus size={16} />
              </button>
              <span className="tabular-nums" style={{ fontWeight: 700, minWidth: 58, textAlign: 'center' }}>
                {timer.durationMin}m
              </span>
              <button
                type="button"
                className="btn"
                aria-label="Increase duration"
                onClick={() => save({ ...timer, durationMin: Math.min(120, timer.durationMin + 5) })}
              >
                <Plus size={16} />
              </button>
            </div>
            <button type="button" className="btn btn-gold" onClick={handleStart}>
              <Play size={16} />
              Start
            </button>
          </>
        )}

        {canEdit && timer.status !== 'idle' && (
          <>
            {timer.status === 'running' ? (
              <button type="button" className="btn" aria-label="Pause" onClick={handlePause}>
                <Pause size={18} />
              </button>
            ) : (
              <button type="button" className="btn btn-gold" aria-label="Resume" onClick={handleResume}>
                <Play size={18} />
              </button>
            )}
            <button type="button" className="btn" aria-label="Add 1 minute" onClick={handlePlusOneMin}>
              <Plus size={18} />
            </button>
            <button type="button" className="btn" aria-label="Next round" onClick={handleNextRound}>
              <SkipForward size={18} />
            </button>
            <button type="button" className="btn btn-ghost" aria-label="Reset timer" onClick={handleReset}>
              <RotateCcw size={18} />
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
