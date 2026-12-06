import {
  BarChart3,
  CalendarDays,
  Cloud,
  CloudOff,
  Crown,
  Download,
  RefreshCw,
  FileDown,
  FileUp,
  Home,
  Lock,
  Monitor,
  MonitorOff,
  Plus,
  RotateCcw,
  Star,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DuelistProfileModal } from './components/DuelistProfileModal';
import { BottomNav, type MainTab } from './components/BottomNav';
import { FullScreenTimer } from './components/FullScreenTimer';
import { initAdminPush, unregisterAdminPush } from './utils/adminPush';
import { listenOpenTimer } from './utils/lockTimer';
import { HallOfFameScreen } from './components/HallOfFameScreen';
import { JudgeCallBanner } from './components/JudgeCallBanner';
import { LeaderboardTable } from './components/LeaderboardTable';
import { MetaAnalytics } from './components/MetaAnalytics';
import { PodiumShowcase } from './components/PodiumShowcase';
import { RoundsManager } from './components/RoundsManager';
import {
  CreateSeasonModal,
  QuickAddDuelistModal,
  RosterManager,
} from './components/SeasonAndRosterModals';
import { StartScreen } from './components/StartScreen';
import cornishLogo from './assets/cornish-logo.jpg';
import type { AppRole, TopScreen } from './components/StartScreen';
import {
  computeDeckMetaStats,
  computeSeasonLeaderboard,
} from './engine/leaderboard';
import type { Duelist, LeaderboardRow, Round, Season, StoreAppState } from './types';
import {
  fetchRemoteState,
  fetchRemoteUpdatedAt,
  hasActiveAdminSession,
  isCloudConfigured,
  pushRemoteState,
  signOutAdmin,
  subscribeAuthExpiry,
  subscribeRemoteState,
} from './utils/cloud';
import {
  acceptJudgeCall,
  appendJudgeLog,
  clearAllJudgeCalls,
  clearJudgeLog,
  fetchJudgeCalls,
  finishJudgeCall,
  loadJudgeLog,
  playJudgeAlert,
  subscribeJudgeCalls,
  type JudgeCall,
  type JudgeLogEntry,
} from './utils/judgeCalls';
import { shareTextFile } from './utils/files';
import {
  clearStoreState,
  exportLeaderboardCsv,
  loadStoreState,
  parseStoreDataFile,
  saveStoreState,
  serializeStoreData,
} from './utils/storage';

type ActiveTab = 'leaderboard' | 'rounds' | 'meta' | 'roster';

export function App() {
  const [state, setState] = useState<StoreAppState>(() => loadStoreState());
  const [role, setRole] = useState<AppRole>('viewer');
  const [mainTab, setMainTab] = useState<MainTab>('home');
  const [leaderboardSubTab, setLeaderboardSubTab] = useState<'season' | 'hall'>('season');
  const [homeOverlayOpen, setHomeOverlayOpen] = useState(false);
  const [screen, setScreen] = useState<TopScreen>('start');
  const [cloudStatus, setCloudStatus] = useState<'connecting' | 'live' | 'offline'>(
    isCloudConfigured ? 'connecting' : 'offline',
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('leaderboard');
  const [throughRoundNumber, setThroughRoundNumber] = useState<number | null>(null);
  const [selectedDuelistId, setSelectedDuelistId] = useState<string | null>(null);
  const [showCreateSeason, setShowCreateSeason] = useState(false);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [judgeCalls, setJudgeCalls] = useState<JudgeCall[]>([]);
  const [judgeLog, setJudgeLog] = useState<JudgeLogEntry[]>(() => loadJudgeLog());
  const [judgeToast, setJudgeToast] = useState<string | null>(null);
  const seenWaitingIdsRef = useRef<Set<string>>(new Set());
  const [followedIds, setFollowedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cornish_ots_followed_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const toggleFollow = (duelistId: string) => {
    setFollowedIds((prev) => {
      const next = prev.includes(duelistId)
        ? prev.filter((id) => id !== duelistId)
        : [...prev, duelistId];
      try {
        localStorage.setItem('cornish_ots_followed_ids', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [tvMode, setTvMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastSyncedJsonRef = useRef<string | null>(null);
  const lastUpdatedAtRef = useRef<string | null>(null);
  const manualSignOutRef = useRef(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const remoteHydratedRef = useRef(!isCloudConfigured);
  const stateJsonRef = useRef('');
  const canEdit = role === 'admin';

  useEffect(() => {
    saveStoreState(state);
    stateJsonRef.current = JSON.stringify(state);
  }, [state]);

  useEffect(() => {
    if (!isCloudConfigured) return;
    let cancelled = false;
    let channelClosed = false;
    let wasOffline = false;

    void hasActiveAdminSession().then((active) => {
      if (!cancelled && active) setRole('admin');
    });

    const applyRemote = (remote: { state: StoreAppState; updatedAt: string | null } | null) => {
      if (cancelled) return;
      remoteHydratedRef.current = true;
      if (remote) {
        lastUpdatedAtRef.current = remote.updatedAt;
        lastSyncedJsonRef.current = JSON.stringify(remote.state);
        setState(remote.state);
      }
      setLastRefreshedAt(new Date());
      setCloudStatus('live');
    };

    const refreshNow = () =>
      fetchRemoteState()
        .then(applyRemote)
        .catch(() => {
          if (!cancelled) setCloudStatus('offline');
        });

    const createSub = () =>
      subscribeRemoteState(
        (remote, updatedAt) => {
          lastUpdatedAtRef.current = updatedAt;
          setLastRefreshedAt(new Date());
          const json = JSON.stringify(remote);
          if (json === lastSyncedJsonRef.current || json === stateJsonRef.current) return;
          lastSyncedJsonRef.current = json;
          setState(remote);
        },
        (status) => {
          if (status === 'closed') {
            channelClosed = true;
            wasOffline = true;
            setCloudStatus('offline');
            return;
          }
          if (status === 'offline') {
            wasOffline = true;
            setCloudStatus('offline');
            return;
          }
          if (status === 'live') {
            setCloudStatus('live');
            if (wasOffline) {
              wasOffline = false;
              void refreshNow();
            }
          }
        },
      );

    let unsubscribe = createSub();
    void refreshNow();

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (channelClosed) {
        channelClosed = false;
        unsubscribe();
        unsubscribe = createSub();
      }
      void refreshNow();
    };
    const onOnline = () => void refreshNow();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    const pollId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchRemoteUpdatedAt()
        .then((remoteUpdatedAt) => {
          if (remoteUpdatedAt && remoteUpdatedAt !== lastUpdatedAtRef.current) {
            return refreshNow();
          }
        })
        .catch(() => {});
    }, 60_000);

    return () => {
      cancelled = true;
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    if (!isCloudConfigured) return;
    return subscribeAuthExpiry(() => {
      if (manualSignOutRef.current) {
        manualSignOutRef.current = false;
        return;
      }
      setRole((prev) => {
        if (prev === 'admin') {
          setSyncBanner('Session expired - sign in again');
          return 'viewer';
        }
        return prev;
      });
    });
  }, []);

  useEffect(() => {
    if (!isCloudConfigured || !canEdit || !remoteHydratedRef.current) return;
    const json = JSON.stringify(state);
    if (json === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      pushRemoteState(state, lastUpdatedAtRef.current)
        .then((nextUpdatedAt) => {
          lastUpdatedAtRef.current = nextUpdatedAt;
          lastSyncedJsonRef.current = json;
          setLastRefreshedAt(new Date());
          setCloudStatus('live');
        })
        .catch((err: unknown) => {
          if (err instanceof Error && err.message === 'CONFLICT') {
            setSyncBanner('Data changed on another device - please retry');
            void fetchRemoteState().then((remote) => {
              if (remote) {
                lastUpdatedAtRef.current = remote.updatedAt;
                lastSyncedJsonRef.current = JSON.stringify(remote.state);
                setState(remote.state);
                setLastRefreshedAt(new Date());
              }
            });
          } else {
            setCloudStatus('offline');
          }
        });
    }, 800);

    return () => window.clearTimeout(timer);
  }, [state, canEdit]);

  const activeSeason = useMemo(
    () =>
      state.seasons.find((s) => s.id === state.activeSeasonId) ?? state.seasons[0],
    [state.seasons, state.activeSeasonId],
  );

  const leaderboard = useMemo(
    () =>
      computeSeasonLeaderboard(
        activeSeason,
        state.duelists,
        throughRoundNumber ?? undefined,
      ),
    [activeSeason, state.duelists, throughRoundNumber],
  );

  const selectedDuelistRow: LeaderboardRow | null = useMemo(
    () => leaderboard.find((r) => r.duelist.id === selectedDuelistId) ?? null,
    [leaderboard, selectedDuelistId],
  );

  const kpiStats = useMemo(() => {
    const includedRounds = activeSeason.rounds.filter((r) =>
      throughRoundNumber === null ? true : r.number <= throughRoundNumber,
    );
    const totalMatches = includedRounds.reduce(
      (sum, r) =>
        sum +
        r.entries.reduce((es, e) => es + e.wins + e.losses + e.draws, 0) / 2,
      0,
    );
    const totalPacks = includedRounds.reduce(
      (sum, r) =>
        sum + r.entries.reduce((es, e) => es + (e.otsPacksWon ?? 0), 0),
      0,
    );
    const meta = computeDeckMetaStats(includedRounds);
    return {
      roundsCount: includedRounds.length,
      totalMatches: Math.round(totalMatches),
      totalPacks,
      topDeck: meta[0] ?? null,
      leader: leaderboard[0] ?? null,
    };
  }, [activeSeason.rounds, leaderboard, throughRoundNumber]);

  const handleSeasonChange = (seasonId: string) => {
    setState((prev) => ({ ...prev, activeSeasonId: seasonId }));
    setThroughRoundNumber(null);
    setSelectedDuelistId(null);
  };

  const handleSaveRound = (savedRound: Round) => {
    setState((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) => {
        if (s.id !== activeSeason.id) return s;
        const exists = s.rounds.some((r) => r.id === savedRound.id);
        const nextRounds = exists
          ? s.rounds.map((r) => (r.id === savedRound.id ? savedRound : r))
          : [...s.rounds, savedRound];
        return { ...s, rounds: nextRounds };
      }),
    }));
  };

  const handleDeleteRound = (roundId: string) => {
    setState((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) =>
        s.id === activeSeason.id
          ? { ...s, rounds: s.rounds.filter((r) => r.id !== roundId) }
          : s,
      ),
    }));
  };

  const handleAddDuelist = (duelist: Duelist) => {
    setState((prev) => ({
      ...prev,
      duelists: [...prev.duelists, duelist],
    }));
  };

  const handleUpdateDuelist = (updated: Duelist) => {
    setState((prev) => ({
      ...prev,
      duelists: prev.duelists.map((d) => (d.id === updated.id ? updated : d)),
    }));
  };

  const handleDeleteDuelist = (duelistId: string) => {
    setState((prev) => ({
      ...prev,
      duelists: prev.duelists.filter((d) => d.id !== duelistId),
    }));
  };

  const handleCreateSeason = (season: Season) => {
    setState((prev) => ({
      ...prev,
      seasons: [season, ...prev.seasons],
      activeSeasonId: season.id,
    }));
    setThroughRoundNumber(null);
    setShowCreateSeason(false);
    setActiveTab('rounds');
  };

  const handleExportCsv = async () => {
    const csv = exportLeaderboardCsv(activeSeason, leaderboard);
    const fileName = `${activeSeason.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-standings.csv`;
    try {
      await shareTextFile(fileName, 'text/csv;charset=utf-8;', csv);
    } catch {
      window.alert('Could not export the standings file on this device.');
    }
  };

  const handleBackupData = async () => {
    const fileName = `cornish-ots-data-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      await shareTextFile(fileName, 'application/json', serializeStoreData(state));
    } catch {
      window.alert('Could not export the backup file on this device.');
    }
  };

  const handleLoadDataFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const imported = parseStoreDataFile(await file.text());
    if (!imported) {
      window.alert('That file is not a valid Cornish OTS data backup.');
      return;
    }
    if (
      !window.confirm(
        `Load "${file.name}"? This replaces all seasons, rounds and duelists on this device.`,
      )
    ) {
      return;
    }
    setState(imported);
    setThroughRoundNumber(null);
    setSelectedDuelistId(null);
    setActiveTab('leaderboard');
  };

  const handleResetAll = () => {
    const typed = window.prompt(
      'Type RESET to erase all seasons, events, and duelists:',
    );
    if (typed === 'RESET') {
      const fresh = clearStoreState();
      setState(fresh);
      setThroughRoundNumber(null);
      setSelectedDuelistId(null);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      setMainTab('home');
      setScreen('start');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToScreen = (next: TopScreen) => {
    if (next === 'start') setMainTab('home');
    else if (next === 'leaderboard') {
      setMainTab('leaderboard');
      setLeaderboardSubTab('season');
    } else if (next === 'hall') {
      setMainTab('leaderboard');
      setLeaderboardSubTab('hall');
    } else if (next === 'timer') {
      setMainTab('timer');
    }
    if (next !== 'start' && screen === 'start') {
      window.history.pushState({ screen: next }, '');
    }
    setScreen(next);
  };

  const handleEnter = (
    nextRole: AppRole,
    target: Exclude<TopScreen, 'start'> = 'leaderboard',
  ) => {
    setRole(nextRole);
    navigateToScreen(target);
  };

  const handleLock = () => {
    manualSignOutRef.current = true;
    void unregisterAdminPush().finally(() => signOutAdmin());
    setRole('viewer');
  };

  useEffect(() => {
    return listenOpenTimer(() => {
      setMainTab('timer');
      setScreen('timer');
    });
  }, []);

  useEffect(() => {
    if (!canEdit || !isCloudConfigured) return;
    let cleanup: (() => void) | undefined;
    void initAdminPush(() => {
      setMainTab('timer');
      setScreen('timer');
      void fetchRemoteState().then((remote) => {
        if (remote) {
          lastUpdatedAtRef.current = remote.updatedAt;
          lastSyncedJsonRef.current = JSON.stringify(remote.state);
          setState(remote.state);
          setLastRefreshedAt(new Date());
        }
      });
      void fetchJudgeCalls().then(setJudgeCalls);
    }).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [canEdit]);

  useEffect(() => {
    if (!isCloudConfigured) return;
    return subscribeJudgeCalls((calls) => {
      setJudgeCalls(calls);
      if (canEdit) {
        for (const c of calls) {
          if (c.status === 'waiting' && !seenWaitingIdsRef.current.has(c.id)) {
            seenWaitingIdsRef.current.add(c.id);
            playJudgeAlert();
          }
        }
      }
    });
  }, [canEdit]);

  const waitingJudgeCalls = useMemo(
    () => judgeCalls.filter((c) => c.status === 'waiting'),
    [judgeCalls],
  );

  const handleAcceptJudgeCall = (call: JudgeCall) => {
    void acceptJudgeCall(call.id).catch(() => {});
  };

  const handleDismissJudgeCall = (call: JudgeCall) => {
    void finishJudgeCall(call.id).catch(() => {});
  };

  const handleEndJudgeCall = (
    call: JudgeCall,
    seconds: number,
    swissRound: number,
  ) => {
    void finishJudgeCall(call.id).catch(() => {});
    const nextLog = appendJudgeLog({
      playerName: call.player_name,
      seconds,
      timerRound: swissRound,
      eventLabel: call.event_label,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: Date.now(),
    });
    setJudgeLog(nextLog);
    const mins = Math.max(1, Math.round(seconds / 60));
    setJudgeToast(`${call.player_name} · ${mins} min`);
    window.setTimeout(() => setJudgeToast(null), 4000);
  };

  const handleClearJudgeEvent = () => {
    clearJudgeLog();
    setJudgeLog([]);
    void clearAllJudgeCalls().catch(() => {});
  };

  const judgeBanner = canEdit ? (
    <JudgeCallBanner
      waitingCalls={waitingJudgeCalls}
      toastMessage={judgeToast}
      onAccept={handleAcceptJudgeCall}
      onDismiss={handleDismissJudgeCall}
    />
  ) : null;

  if (mainTab === 'store' || mainTab === 'profile') {
    const title = mainTab === 'store' ? 'Store' : 'Profile';
    return (
      <>
        {judgeBanner}
        <div
          style={{
            minHeight: '100dvh',
            background: '#080B11',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px 18px 80px',
          }}
        >
          <div
            style={{
              background: '#0F1624',
              border: '1px solid #1D3347',
              borderRadius: 16,
              padding: '24px 28px',
              textAlign: 'center',
              width: '100%',
              maxWidth: 340,
            }}
          >
            <h2 style={{ margin: '0 0 6px', fontSize: 18, color: '#f1f5f9' }}>{title}</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#A7ADBA' }}>Coming soon</p>
          </div>
        </div>
        <BottomNav
          active={mainTab}
          onChange={(t) => {
            setMainTab(t);
            setScreen(t === 'home' ? 'start' : t === 'timer' ? 'timer' : 'leaderboard');
          }}
        />
      </>
    );
  }

  if (mainTab === 'home') {
    return (
      <>
        {judgeBanner}
      {syncBanner && (
        <div
          style={{
            background: '#7f1d1d',
            color: '#fecaca',
            padding: '8px 14px',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{syncBanner}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSyncBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}
        <StartScreen
          onEnter={handleEnter}
          isAdmin={role === 'admin'}
          duelists={state.duelists}
          leaderboard={leaderboard}
          nextEvent={state.nextEvent}
          onUpdateNextEvent={(nextEvent) =>
            setState((prev) => ({
              ...prev,
              nextEvent,
            }))
          }
          onSignOut={handleLock}
          onAdminTool={(tool) => {
            setRole('admin');
            setScreen('leaderboard');
            if (tool === 'record' || tool === 'import') setActiveTab('rounds');
            else if (tool === 'addPlayer') setShowAddPlayer(true);
          }}
          onOverlayChange={setHomeOverlayOpen}
          waitingJudgeCount={canEdit ? waitingJudgeCalls.length : 0}
        />
        {!homeOverlayOpen && (
          <BottomNav
            active={mainTab}
            onChange={(t) => {
              setMainTab(t);
              setScreen(t === 'home' ? 'start' : t === 'timer' ? 'timer' : 'leaderboard');
            }}
          />
        )}
      </>
    );
  }

  if (mainTab === 'leaderboard' && leaderboardSubTab === 'hall') {
    return (
      <>
        {judgeBanner}
      <div
        style={{
          margin: '8px 16px',
          height: 40,
          background: '#101622',
          borderRadius: 999,
          padding: 3,
          display: 'flex',
        }}
      >
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('season')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: '#E0B84C',
            color: '#080B11',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Season
        </button>
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('hall')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: 'transparent',
            color: '#A7ADBA',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Hall of Fame
        </button>
      </div>
      {syncBanner && (
        <div
          style={{
            background: '#7f1d1d',
            color: '#fecaca',
            padding: '8px 14px',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{syncBanner}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSyncBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}
        <HallOfFameScreen
          seasons={state.seasons}
          duelists={state.duelists}
          canEdit={canEdit}
          onHome={() => setScreen('start')}
          onUpdateSeasonPhoto={(seasonId, photoUrl) =>
            setState((prev) => ({
              ...prev,
              seasons: prev.seasons.map((s) =>
                s.id === seasonId ? { ...s, championPhotoUrl: photoUrl } : s,
              ),
            }))
          }
          onAddCompletedSeason={(newSeason) =>
            setState((prev) => ({
              ...prev,
              seasons: [...prev.seasons, newSeason],
            }))
          }
          onUpdateCompletedSeason={(updated) =>
            setState((prev) => ({
              ...prev,
              seasons: prev.seasons.map((s) =>
                s.id === updated.id ? updated : s,
              ),
            }))
          }
          onDeleteCompletedSeason={(seasonId) =>
            setState((prev) => {
              const remaining = prev.seasons.filter((s) => s.id !== seasonId);
              return {
                ...prev,
                seasons: remaining.length > 0 ? remaining : prev.seasons,
                activeSeasonId:
                  prev.activeSeasonId === seasonId && remaining.length > 0
                    ? remaining[0].id
                    : prev.activeSeasonId,
              };
            })
          }
        />
      </>
    );
  }

  if (mainTab === 'timer') {
    const latestRound = activeSeason.rounds[activeSeason.rounds.length - 1];
    return (
      <>
        {judgeBanner}
      <div
        style={{
          margin: '8px 16px',
          height: 40,
          background: '#101622',
          borderRadius: 999,
          padding: 3,
          display: 'flex',
        }}
      >
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('season')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: '#E0B84C',
            color: '#080B11',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Season
        </button>
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('hall')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: 'transparent',
            color: '#A7ADBA',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Hall of Fame
        </button>
      </div>
      {syncBanner && (
        <div
          style={{
            background: '#7f1d1d',
            color: '#fecaca',
            padding: '8px 14px',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{syncBanner}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSyncBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}
        <FullScreenTimer
          timer={state.timer}
          eventTitle={latestRound?.name ?? activeSeason.name}
          canEdit={canEdit}
          duelists={state.duelists}
          judgeCalls={judgeCalls}
          judgeLog={judgeLog}
          onHome={() => setScreen('start')}
          onUpdateTimer={(nextTimer) =>
            setState((prev) => ({
              ...prev,
              timer: nextTimer,
            }))
          }
          onJudgeCallCreated={() => {
            void fetchJudgeCalls().then(setJudgeCalls);
          }}
          onJudgeCallEnd={handleEndJudgeCall}
          onClearJudgeEvent={handleClearJudgeEvent}
        />
      </>
    );
  }

  return (
    <div className={`app-shell ${tvMode ? 'tv-mode' : ''}`}>
      {judgeBanner}
      <div
        style={{
          margin: '8px 16px',
          height: 40,
          background: '#101622',
          borderRadius: 999,
          padding: 3,
          display: 'flex',
        }}
      >
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('season')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: '#E0B84C',
            color: '#080B11',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Season
        </button>
        <button
          type="button"
          onClick={() => setLeaderboardSubTab('hall')}
          style={{
            flex: 1,
            border: 'none',
            borderRadius: 999,
            background: 'transparent',
            color: '#A7ADBA',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Hall of Fame
        </button>
      </div>
      {syncBanner && (
        <div
          style={{
            background: '#7f1d1d',
            color: '#fecaca',
            padding: '8px 14px',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{syncBanner}</span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSyncBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-emblem desktop-only">
            <img src={cornishLogo} alt="Cornish Store OTS" className="brand-logo-img" />
          </div>
          <div className="brand-text-wrap">
            <h1 className="brand-title">
              <span className="brand-wordmark-desktop">{state.storeName}</span>
              <span className="brand-wordmark-mobile">CORNISH</span>
              <span className="ots-pill desktop-only">OFFICIAL TOURNAMENT STORE</span>
              <span className="ots-pill mobile-only">OTS</span>
              <span className={`status-badge desktop-only status-${activeSeason.status}`}>
                {activeSeason.status}
              </span>
              <span className={`role-badge desktop-only role-${role}`}>
                {canEdit ? 'ADMIN' : 'VIEW ONLY'}
              </span>
              {isCloudConfigured && (
                <span
                  className={`cloud-badge desktop-only cloud-${cloudStatus}`}
                  title={
                    cloudStatus === 'live'
                      ? 'Connected to the store server'
                      : cloudStatus === 'connecting'
                        ? 'Connecting to the store server'
                        : 'Offline — showing saved data'
                  }
                >
                  {cloudStatus === 'offline' ? (
                    <CloudOff size={11} />
                  ) : (
                    <Cloud size={11} />
                  )}
                  {cloudStatus === 'live'
                    ? 'LIVE'
                    : cloudStatus === 'connecting'
                      ? 'SYNCING'
                      : 'OFFLINE'}
                </span>
              )}
              {isCloudConfigured && lastRefreshedAt && (
                <span className="desktop-only" style={{ fontSize: 11, opacity: 0.85 }}>
                  Updated {String(lastRefreshedAt.getHours()).padStart(2, '0')}:
                  {String(lastRefreshedAt.getMinutes()).padStart(2, '0')}
                  {cloudStatus === 'offline' ? ' · Offline' : ''}
                </span>
              )}
              {isCloudConfigured && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label="Refresh"
                  title="Refresh"
                  onClick={() => {
                    void fetchRemoteState()
                      .then((remote) => {
                        if (remote) {
                          lastUpdatedAtRef.current = remote.updatedAt;
                          lastSyncedJsonRef.current = JSON.stringify(remote.state);
                          setState(remote.state);
                        }
                        setLastRefreshedAt(new Date());
                        setCloudStatus('live');
                      })
                      .catch(() => setCloudStatus('offline'));
                  }}
                  style={{ padding: '4px 6px' }}
                >
                  <RefreshCw size={14} />
                </button>
              )}
            </h1>
            <p className="brand-subtitle desktop-only">
              {activeSeason.name} • {activeSeason.subtitle}
            </p>
          </div>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setMainTab('home');
              setScreen('start');
            }}
            title="Return to Start screen"
          >
            <Home size={15} />
            Home
          </button>
          <select
            className="select-input season-select-chip"
            aria-label="Select Season"
            value={activeSeason.id}
            onChange={(e) => handleSeasonChange(e.target.value)}
          >
            {state.seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {!tvMode && canEdit && (
            <>
              <button
                type="button"
                className="btn desktop-only"
                onClick={() => setShowAddPlayer(true)}
              >
                <UserPlus size={15} />
                Add Player
              </button>
              <button
                type="button"
                className="btn btn-gold desktop-only"
                onClick={() => setShowCreateSeason(true)}
              >
                <Plus size={15} />
                New Season
              </button>
              <button
                type="button"
                className="btn desktop-only"
                onClick={handleExportCsv}
                title="Export standings to CSV"
              >
                <Download size={15} />
                CSV
              </button>
              <button
                type="button"
                className="btn desktop-only"
                onClick={handleBackupData}
                title="Export a backup file to share with other devices"
              >
                <FileDown size={15} />
                Backup
              </button>
              <button
                type="button"
                className="btn btn-ghost desktop-only"
                onClick={handleLock}
                title="Lock admin mode and return to view-only"
              >
                <Lock size={15} />
              </button>
            </>
          )}

          {!tvMode && !canEdit && (
            <button
              type="button"
              className="btn desktop-only"
              onClick={() => fileInputRef.current?.click()}
              title="Load the store data file shared by the admin"
            >
              <FileUp size={15} />
              Load Data
            </button>
          )}

          <button
            type="button"
            className={`btn desktop-only ${tvMode ? 'btn-gold' : ''}`}
            onClick={() => {
              setTvMode((v) => !v);
              setActiveTab('leaderboard');
            }}
            title="Toggle clean Store Monitor / TV Display mode"
          >
            {tvMode ? <MonitorOff size={15} /> : <Monitor size={15} />}
            {tvMode ? 'Exit TV Mode' : 'TV Display'}
          </button>
        </div>
      </header>

      {!tvMode && (() => {
        const totalRounds = Math.max(activeSeason.rounds.length, 6);
        const currentCount = activeSeason.rounds.length;
        const latestRound = activeSeason.rounds[activeSeason.rounds.length - 1];
        const updatedLabel = latestRound?.date
          ? new Date(latestRound.date).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })
          : 'No events yet';
        return (
          <div className="round-progress-strip" aria-label="Season event progress">
            <div className="round-progress-text">
              <span className="round-progress-count tabular-nums">
                Event {currentCount} of {totalRounds}
              </span>
              <span className="round-progress-updated">Updated {updatedLabel}</span>
            </div>
            <div className="round-progress-segments" role="progressbar" aria-valuenow={currentCount} aria-valuemin={0} aria-valuemax={totalRounds}>
              {Array.from({ length: totalRounds }).map((_, idx) => (
                <span
                  key={idx}
                  className={`round-progress-seg ${idx < currentCount ? 'filled' : ''}`}
                />
              ))}
            </div>
          </div>
        );
      })()}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={handleLoadDataFile}
      />

      {!tvMode && (
        <nav className="nav-bar" aria-label="Main sections">
          <div className="tab-group">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'leaderboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('leaderboard')}
            >
              <Trophy size={15} />
              Season Leaderboard
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'rounds' ? 'active' : ''}`}
              onClick={() => setActiveTab('rounds')}
            >
              <CalendarDays size={15} />
              Events ({activeSeason.rounds.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'meta' ? 'active' : ''}`}
              onClick={() => setActiveTab('meta')}
            >
              <BarChart3 size={15} />
              Deck Meta & Rules
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'roster' ? 'active' : ''}`}
              onClick={() => setActiveTab('roster')}
            >
              <Users size={15} />
              Duelist Roster ({state.duelists.length})
            </button>
          </div>

          <div
            className="font-mono"
            style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}
          >
            Scoring: {activeSeason.scoring.pointsPerWin}W /{' '}
            {activeSeason.scoring.pointsPerDraw}D /{' '}
            {activeSeason.scoring.pointsPerLoss}L • +
            {activeSeason.scoring.participationPoints} Participation
          </div>
        </nav>
      )}

      {/* KPI Cards (Leaderboard tab only) */}
      {activeTab === 'leaderboard' && (
      <section className="kpi-grid" aria-label="Season Summary">
        <div className="kpi-card">
          <div className="kpi-label">
            Season Leader
            <Crown size={14} style={{ color: 'var(--gold-400)' }} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.18rem', fontFamily: 'var(--font-sans)' }}>
            {kpiStats.leader ? kpiStats.leader.duelist.name : 'TBD'}
          </div>
          <div className="kpi-sub">
            {kpiStats.leader
              ? `${kpiStats.leader.totalPoints} pts • ${kpiStats.leader.activeDeck}`
              : 'Record Event 1 to begin'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Events Completed
            <CalendarDays size={14} style={{ color: 'var(--cyan-400)' }} />
          </div>
          <div className="kpi-value tabular-nums">{kpiStats.roundsCount}</div>
          <div className="kpi-sub">
            {throughRoundNumber !== null
              ? `Viewing snapshot through R${throughRoundNumber}`
              : `${activeSeason.startDate} → ${activeSeason.endDate}`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Ranked Duelists
            <Swords size={14} style={{ color: 'var(--emerald-400)' }} />
          </div>
          <div className="kpi-value tabular-nums">{leaderboard.length}</div>
          <div className="kpi-sub">
            {kpiStats.totalMatches} matches recorded
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Top Store Archetype
            <BarChart3 size={14} style={{ color: 'var(--violet-400)' }} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.12rem', fontFamily: 'var(--font-sans)' }}>
            {kpiStats.topDeck ? kpiStats.topDeck.deck : '—'}
          </div>
          <div className="kpi-sub">
            {kpiStats.topDeck
              ? `${kpiStats.topDeck.entries} entries • ${kpiStats.topDeck.winPct.toFixed(1)}% win rate`
              : 'No deck entries yet'}
          </div>
        </div>
      </section>
      )}

      {activeTab === 'leaderboard' && (
        <>
          {!tvMode && (() => {
            const myRow = leaderboard.find((r) => followedIds.includes(r.duelist.id));
            if (!myRow) return null;
            const leader = leaderboard[0];
            const ptsBehind = leader ? Math.max(0, leader.totalPoints - myRow.totalPoints) : 0;
            const statusText =
              myRow.rank === 1
                ? 'leading'
                : `${ptsBehind} pts behind #1`;
            const visibleRounds =
              throughRoundNumber !== null
                ? activeSeason.rounds.filter((r) => r.number <= throughRoundNumber)
                : activeSeason.rounds;
            return (
              <section className="my-season-card" aria-label="My Season">
                <div className="my-season-header">
                  <div className="my-season-title-row">
                    <Star size={16} fill="currentColor" />
                    <span className="my-season-kicker">MY SEASON</span>
                    <span className="my-season-name">{myRow.duelist.name}</span>
                  </div>
                  <span className="my-season-rank tabular-nums">#{myRow.rank}</span>
                </div>
                <div className="my-season-stats">
                  <span className="my-season-pts tabular-nums">{myRow.totalPoints} pts</span>
                  <span className="my-season-record tabular-nums">
                    {myRow.wins}-{myRow.losses}-{myRow.draws}
                  </span>
                  <span className="my-season-gap">{statusText}</span>
                </div>
                {visibleRounds.length > 0 && (
                  <div className="my-season-rounds">
                    {visibleRounds.map((round) => {
                      const res = myRow.roundBreakdown[round.id];
                      const label = !res
                        ? '—'
                        : res.wins > res.losses
                          ? 'Win'
                          : res.losses > res.wins
                            ? 'Loss'
                            : 'Draw';
                      const cls = !res
                        ? 'absent'
                        : res.wins > res.losses
                          ? 'win'
                          : res.losses > res.wins
                            ? 'loss'
                            : 'draw';
                      return (
                        <span key={round.id} className={`my-round-chip ${cls}`}>
                          R{round.number} {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          <PodiumShowcase
            topThree={leaderboard.slice(0, 3)}
            onSelectDuelist={(row) => setSelectedDuelistId(row.duelist.id)}
            showKcgnId={canEdit}
          />
          <LeaderboardTable
            rows={leaderboard}
            rounds={activeSeason.rounds}
            throughRoundNumber={throughRoundNumber}
            onThroughRoundChange={setThroughRoundNumber}
            onSelectDuelist={(row) => setSelectedDuelistId(row.duelist.id)}
            tvMode={tvMode}
            showKcgnId={canEdit}
            followedIds={followedIds}
            onToggleFollow={toggleFollow}
          />
        </>
      )}

      {!tvMode && activeTab === 'rounds' && (
        <RoundsManager
          season={activeSeason}
          duelists={state.duelists}
          onSaveRound={handleSaveRound}
          onDeleteRound={handleDeleteRound}
          onAddDuelist={handleAddDuelist}
          readOnly={!canEdit}
        />
      )}

      {!tvMode && activeTab === 'meta' && <MetaAnalytics season={activeSeason} />}

      {!tvMode && activeTab === 'roster' && (
        <>
          <RosterManager
            duelists={state.duelists}
            seasons={state.seasons}
            onAddDuelist={handleAddDuelist}
            onUpdateDuelist={handleUpdateDuelist}
            onDeleteDuelist={handleDeleteDuelist}
            readOnly={!canEdit}
            showKcgnId={canEdit}
          />
          {canEdit && (
            <div className="panel" style={{ marginTop: 16, borderColor: 'rgba(251, 113, 133, 0.35)' }}>
              <div className="panel-header" style={{ marginBottom: 0 }}>
                <div>
                  <h3 className="panel-title" style={{ color: 'var(--rose-400)', fontSize: '0.98rem' }}>
                    <RotateCcw size={16} />
                    Danger Zone
                  </h3>
                  <div className="tiebreak-note">
                    Erase all seasons, events, and duelists and start with an empty season.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{ borderColor: 'rgba(251, 113, 133, 0.5)', color: 'var(--rose-400)' }}
                  onClick={handleResetAll}
                >
                  <RotateCcw size={15} />
                  Reset All Data
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <DuelistProfileModal
        row={selectedDuelistRow}
        onClose={() => setSelectedDuelistId(null)}
        showKcgnId={canEdit}
      />

      {showAddPlayer && (
        <QuickAddDuelistModal
          onClose={() => setShowAddPlayer(false)}
          onAddDuelist={handleAddDuelist}
        />
      )}

      {showCreateSeason && (
        <CreateSeasonModal
          storeName={state.storeName}
          onClose={() => setShowCreateSeason(false)}
          onCreateSeason={handleCreateSeason}
        />
      )}

      {!tvMode && (
        <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
          <button
            type="button"
            className={`mobile-nav-item ${activeTab === 'leaderboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('leaderboard')}
          >
            <Trophy size={24} />
            <span>Leaderboard</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-item ${activeTab === 'rounds' ? 'active' : ''}`}
            onClick={() => setActiveTab('rounds')}
          >
            <CalendarDays size={24} />
            <span>Events</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-item ${activeTab === 'meta' ? 'active' : ''}`}
            onClick={() => setActiveTab('meta')}
          >
            <BarChart3 size={24} />
            <span>Decks</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-item ${activeTab === 'roster' ? 'active' : ''}`}
            onClick={() => setActiveTab('roster')}
          >
            <Users size={24} />
            <span>Players</span>
          </button>
        </nav>
      )}
      <BottomNav
        active={mainTab}
        onChange={(t) => {
          setMainTab(t);
          setScreen(t === 'home' ? 'start' : t === 'timer' ? 'timer' : 'leaderboard');
        }}
      />
    </div>
  );
}

export default App;
