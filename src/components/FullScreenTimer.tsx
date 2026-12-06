import { ArrowLeft, BellRing, Minus, Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Duelist, EventTimer } from '../types';
import {
  createJudgeCall,
  finishJudgeCall,
  type JudgeCall,
  type JudgeLogEntry,
} from '../utils/judgeCalls';
import { getCurrentPlayer } from '../utils/playerIdentity';
import {
  getPushDebugState,
  requestAndRegisterAdminPush,
  subscribePushDebug,
  type PushDebugState,
} from '../utils/adminPush';
import {
  hideLockTimer,
  isLockTimerAvailable,
  requestAndShowLockTimer,
  showLockTimer,
} from '../utils/lockTimer';
import { PlayerIdentifyModal } from './PlayerIdentifyModal';

interface FullScreenTimerProps {
  timer?: EventTimer;
  eventTitle: string;
  canEdit: boolean;
  duelists?: Duelist[];
  judgeCalls?: JudgeCall[];
  judgeLog?: JudgeLogEntry[];
  onHome: () => void;
  onUpdateTimer: (next: EventTimer) => void;
  onJudgeCallCreated?: () => void;
  onJudgeCallEnd?: (call: JudgeCall, seconds: number, swissRound: number) => void;
  onClearJudgeEvent?: () => void;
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

function formatOvertime(ms: number): string {
  const cappedSec = Math.min(99 * 60 + 59, Math.max(0, Math.floor(-ms / 1000)));
  const m = Math.floor(cappedSec / 60);
  const s = cappedSec % 60;
  return `+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FullScreenTimer({
  timer: propTimer,
  eventTitle,
  canEdit,
  duelists = [],
  judgeCalls = [],
  judgeLog = [],
  onHome,
  onUpdateTimer,
  onJudgeCallCreated,
  onJudgeCallEnd,
  onClearJudgeEvent,
}: FullScreenTimerProps) {
  const [pushDebug, setPushDebug] = useState<PushDebugState>(() => getPushDebugState());
  const [showPushDetails, setShowPushDetails] = useState(false);
  const [lockTimerOn, setLockTimerOn] = useState(false);
  const [lockTimerErr, setLockTimerErr] = useState<string | null>(null);
  const showLockBtn = isLockTimerAvailable();
  const weekMatch = eventTitle.match(/(\d+)/);
  const weekNum = weekMatch ? Number(weekMatch[1]) : 1;

  useEffect(() => {
    if (!canEdit) return;
    return subscribePushDebug(setPushDebug);
  }, [canEdit]);

  const timer = propTimer ?? DEFAULT_TIMER;

  useEffect(() => {
    if (!lockTimerOn) return;
    const syncLockTimer = () => {
      if (timer.status === 'running' && timer.endsAt) {
        void showLockTimer({
          weekLabel: `Week ${weekNum}`,
          roundLabel: `ROUND ${timer.swissRound ?? 1}`,
          endsAt: timer.endsAt,
        });
      } else {
        void hideLockTimer();
      }
    };
    syncLockTimer();
    const onVis = () => {
      if (document.visibilityState === 'visible') syncLockTimer();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lockTimerOn, timer.status, timer.endsAt, timer.swissRound, weekNum]);
  const [now, setNow] = useState(() => Date.now());
  const [player, setPlayer] = useState<Duelist | null>(() => getCurrentPlayer(duelists));
  const [showIdentify, setShowIdentify] = useState(false);
  const [cancelledCallIds, setCancelledCallIds] = useState<string[]>([]);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);
  const hadOpenCallRef = useRef(false);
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
      ? timer.endsAt - now
      : timer.status === 'paused' && timer.remainingMs !== undefined
        ? timer.remainingMs
        : timer.status === 'extra'
          ? 0
          : totalMs;

  useEffect(() => {
    if (timer.status === 'idle') alertedRef.current.clear();
  }, [timer.status, timer.swissRound]);

  const myOpenCall = !canEdit && player
    ? judgeCalls.find(
        (c) =>
          c.player_id === player.id &&
          c.status !== 'done' &&
          !cancelledCallIds.includes(c.id),
      ) ?? null
    : null;

  const acceptedCall = canEdit
    ? judgeCalls.find((c) => c.status === 'accepted') ?? null
    : null;

  useEffect(() => {
    if (myOpenCall) {
      hadOpenCallRef.current = true;
    } else if (hadOpenCallRef.current) {
      hadOpenCallRef.current = false;
      setCooldownUntil(Date.now() + 60000);
    }
  }, [myOpenCall]);

  useEffect(() => {
    if (!acceptedCall && cooldownUntil <= now) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [acceptedCall, cooldownUntil, now]);

  const cooldownSec = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  const submitJudgeCall = async (targetPlayer: Duelist) => {
    setCallError(null);
    try {
      await createJudgeCall(targetPlayer.id, targetPlayer.name, eventTitle);
      onJudgeCallCreated?.();
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not send judge call.';
      setCallError(msg);
    }
  };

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

  const progressPct = isTimeUp
    ? 100
    : Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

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

  const handleReset = () => {
    setLockTimerOn(false);
    void hideLockTimer();
    save({
      ...timer,
      status: 'idle',
      endsAt: undefined,
      remainingMs: undefined,
    });
  };

  return (
    <div
      onClick={unlockAudio}
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '16px 18px calc(80px + env(safe-area-inset-bottom, 0px))',
        background: 'var(--bg-obsidian)',
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <button type="button" className="btn" onClick={onHome}>
          <ArrowLeft size={16} />
          Back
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
          {isTimeUp ? formatOvertime(remainingMs) : formatClock(remainingMs)}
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

        {!canEdit && timer.status !== 'idle' && (
          <div style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
            {myOpenCall ? (
              <div
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: myOpenCall.status === 'accepted' ? 'var(--cyan-bg)' : 'rgba(251, 191, 36, 0.14)',
                  border: `1px solid ${myOpenCall.status === 'accepted' ? 'var(--cyan-border)' : 'var(--border-strong)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span style={{ fontWeight: 700 }}>
                  {myOpenCall.status === 'accepted'
                    ? 'Judge accepted your call'
                    : 'Waiting for judge...'}
                </span>
                {myOpenCall.status === 'waiting' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelledCallIds((prev) => [...prev, myOpenCall.id]);
                      void finishJudgeCall(myOpenCall.id).catch(() => {});
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-gold"
                disabled={cooldownSec > 0}
                onClick={() => {
                  const p = player ?? getCurrentPlayer(duelists);
                  if (!p) {
                    setShowIdentify(true);
                    return;
                  }
                  void submitJudgeCall(p);
                }}
              >
                <BellRing size={16} />
                {cooldownSec > 0 ? `Judge call (${cooldownSec}s)` : 'Judge call'}
              </button>
            )}
            {callError && (
              <div style={{ fontSize: '0.84rem', color: 'var(--rose-400)' }}>{callError}</div>
            )}
          </div>
        )}
      {showLockBtn && timer.status === 'running' && timer.endsAt && (
        <div style={{ marginTop: 8, textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              if (lockTimerOn) {
                setLockTimerOn(false);
                setLockTimerErr(null);
                void hideLockTimer();
              } else {
                setLockTimerErr(null);
                void requestAndShowLockTimer({
                  weekLabel: `Week ${weekNum}`,
                  roundLabel: `ROUND ${timer.swissRound ?? 1}`,
                  endsAt: timer.endsAt!,
                }).then((res) => {
                  if (res.ok) {
                    setLockTimerOn(true);
                  } else {
                    setLockTimerErr(res.error);
                  }
                });
              }
            }}
          >
            {lockTimerOn ? 'Hide from lock screen' : 'Show on lock screen'}
          </button>
          {lockTimerErr && (
            <div style={{ marginTop: 4, fontSize: 11, color: '#ef4444' }}>
              {lockTimerErr}
            </div>
          )}
        </div>
      )}
      </footer>

      {canEdit && pushDebug.permission !== 'unavailable' && (() => {
        const allOk =
          pushDebug.permission === 'granted' &&
          pushDebug.channel === 'ok' &&
          pushDebug.registration === 'ok' &&
          pushDebug.save === 'ok';
        const permFailed = pushDebug.permission !== 'granted';
        const saveFailed = pushDebug.save !== 'pending' && pushDebug.save !== 'ok';
        const setupFailed =
          (pushDebug.channel !== 'pending' && pushDebug.channel !== 'ok') ||
          (pushDebug.registration !== 'pending' && pushDebug.registration !== 'ok');
        const techLine = `perm: ${pushDebug.permission} | ch: ${pushDebug.channel} | reg: ${pushDebug.registration} | save: ${pushDebug.save}`;

        return (
          <div
            style={{
              marginTop: 10,
              textAlign: 'center',
              fontSize: 12,
              color: 'var(--text-muted, #9ca3af)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {allOk ? (
              <span>Judge call alerts: On</span>
            ) : permFailed ? (
              <>
                <span>Judge call alerts: Off — Allow notifications for this app in phone settings</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void requestAndRegisterAdminPush()}
                >
                  Enable
                </button>
              </>
            ) : saveFailed || setupFailed ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>
                    Judge call alerts: Off —{' '}
                    {saveFailed ? 'Could not save. Sign out and in again' : 'Alerts setup failed'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPushDetails((v) => !v)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'inherit',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      fontSize: 11,
                    }}
                  >
                    Details
                  </button>
                </div>
                {showPushDetails && (
                  <span style={{ fontSize: 11, opacity: 0.85 }}>{techLine}</span>
                )}
              </>
            ) : (
              <span>Judge call alerts: setting up...</span>
            )}
          </div>
        );
      })()}

      {canEdit && (acceptedCall || judgeLog.length > 0) && (
        <div
          className="panel"
          style={{
            marginTop: 14,
            padding: 12,
            maxWidth: 520,
            width: '100%',
            marginLeft: 'auto',
            marginRight: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {acceptedCall && (() => {
            const startedMs = acceptedCall.accepted_at ? new Date(acceptedCall.accepted_at).getTime() : now;
            const elapsedSec = Math.max(0, Math.floor((now - startedMs) / 1000));
            const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
            const ss = String(elapsedSec % 60).padStart(2, '0');
            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--cyan-bg)',
                  border: '1px solid var(--cyan-border)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--cyan-400)', fontWeight: 700 }}>
                    ACTIVE JUDGE CALL
                  </div>
                  <div style={{ fontWeight: 700 }}>
                    {acceptedCall.player_name} · <span className="tabular-nums">{mm}:{ss}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onJudgeCallEnd?.(acceptedCall, elapsedSec, timer.swissRound)}
                >
                  End
                </button>
              </div>
            );
          })()}

          {judgeLog.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Judge calls this event
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.78rem', color: 'var(--rose-400)' }}
                  onClick={() => {
                    if (window.confirm('Clear judge call log and remove any open judge calls?')) {
                      onClearJudgeEvent?.();
                    }
                  }}
                >
                  End event
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {judgeLog.map((entry, idx) => {
                  const mm = String(Math.floor(entry.seconds / 60)).padStart(2, '0');
                  const ss = String(entry.seconds % 60).padStart(2, '0');
                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.85rem',
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <span>{entry.playerName}</span>
                      <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {mm}:{ss}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {showIdentify && (
        <PlayerIdentifyModal
          duelists={duelists}
          onClose={() => setShowIdentify(false)}
          onIdentified={(d) => {
            setPlayer(d);
            void submitJudgeCall(d);
          }}
        />
      )}
    </div>
  );
}
