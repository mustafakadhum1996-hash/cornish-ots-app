import {
  BarChart3,
  CalendarDays,
  Cloud,
  CloudOff,
  Crown,
  Download,
  FileDown,
  FileUp,
  Lock,
  Monitor,
  MonitorOff,
  Plus,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DuelistProfileModal } from './components/DuelistProfileModal';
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
import type { AppRole } from './components/StartScreen';
import {
  computeDeckMetaStats,
  computeSeasonLeaderboard,
} from './engine/leaderboard';
import type { Duelist, LeaderboardRow, Round, Season, StoreAppState } from './types';
import {
  fetchRemoteState,
  isCloudConfigured,
  pushRemoteState,
  signOutAdmin,
  subscribeRemoteState,
} from './utils/cloud';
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
  const [role, setRole] = useState<AppRole | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'connecting' | 'live' | 'offline'>(
    isCloudConfigured ? 'connecting' : 'offline',
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('leaderboard');
  const [throughRoundNumber, setThroughRoundNumber] = useState<number | null>(null);
  const [selectedDuelistId, setSelectedDuelistId] = useState<string | null>(null);
  const [showCreateSeason, setShowCreateSeason] = useState(false);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [tvMode, setTvMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastSyncedJsonRef = useRef<string | null>(null);
  const stateJsonRef = useRef('');
  const canEdit = role === 'admin';

  useEffect(() => {
    saveStoreState(state);
    stateJsonRef.current = JSON.stringify(state);
  }, [state]);

  useEffect(() => {
    if (!isCloudConfigured) return;
    let cancelled = false;

    const unsubscribe = subscribeRemoteState(
      (remote) => {
        const json = JSON.stringify(remote);
        if (json === lastSyncedJsonRef.current || json === stateJsonRef.current) return;
        lastSyncedJsonRef.current = json;
        setState(remote);
      },
      (status) => setCloudStatus(status),
    );

    fetchRemoteState()
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          lastSyncedJsonRef.current = JSON.stringify(remote);
          setState(remote);
        }
        setCloudStatus('live');
      })
      .catch(() => {
        if (!cancelled) setCloudStatus('offline');
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isCloudConfigured || !canEdit) return;
    const json = JSON.stringify(state);
    if (json === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      pushRemoteState(state)
        .then(() => {
          lastSyncedJsonRef.current = json;
          setCloudStatus('live');
        })
        .catch(() => setCloudStatus('offline'));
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

  const handleResetDemo = () => {
    if (
      window.confirm(
        'Reset all seasons, rounds, and duelists back to the initial OTS demo dataset?',
      )
    ) {
      const fresh = clearStoreState();
      setState(fresh);
      setThroughRoundNumber(null);
      setSelectedDuelistId(null);
    }
  };

  const handleEnter = (nextRole: AppRole) => {
    if (nextRole === 'viewer') void signOutAdmin();
    setRole(nextRole);
  };

  const handleLock = () => {
    void signOutAdmin();
    setRole('viewer');
  };

  if (!role) {
    return <StartScreen onEnter={handleEnter} />;
  }

  return (
    <div className={`app-shell ${tvMode ? 'tv-mode' : ''}`}>
      <header className="top-header">
        <div className="brand-group">
          <div className="brand-emblem">
            <Shield size={24} />
          </div>
          <div>
            <h1 className="brand-title">
              {state.storeName}
              <span className="ots-pill">OFFICIAL TOURNAMENT STORE</span>
              <span className={`status-badge status-${activeSeason.status}`}>
                {activeSeason.status}
              </span>
              <span className={`role-badge role-${role}`}>
                {canEdit ? 'ADMIN' : 'VIEW ONLY'}
              </span>
              {isCloudConfigured && (
                <span
                  className={`cloud-badge cloud-${cloudStatus}`}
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
            </h1>
            <p className="brand-subtitle">
              {activeSeason.name} • {activeSeason.subtitle}
            </p>
          </div>
        </div>

        <div className="header-controls">
          <select
            className="select-input"
            aria-label="Select Season"
            value={activeSeason.id}
            onChange={(e) => handleSeasonChange(e.target.value)}
          >
            {state.seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.rounds.length} Rounds)
              </option>
            ))}
          </select>

          {!tvMode && canEdit && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => setShowAddPlayer(true)}
              >
                <UserPlus size={15} />
                Add Player
              </button>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => setShowCreateSeason(true)}
              >
                <Plus size={15} />
                New Season
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleExportCsv}
                title="Export standings to CSV"
              >
                <Download size={15} />
                CSV
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleBackupData}
                title="Export a backup file to share with other devices"
              >
                <FileDown size={15} />
                Backup
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleResetDemo}
                title="Reset Demo Data"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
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
              className="btn"
              onClick={() => fileInputRef.current?.click()}
              title="Load the store data file shared by the admin"
            >
              <FileUp size={15} />
              Load Data
            </button>
          )}

          <button
            type="button"
            className={`btn ${tvMode ? 'btn-gold' : ''}`}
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
              Rounds ({activeSeason.rounds.length})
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

      {/* KPI Cards */}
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
              : 'Record round 1 to begin'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            Rounds Completed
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
            {kpiStats.totalMatches} matches • {kpiStats.totalPacks} OTS packs awarded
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

      {activeTab === 'leaderboard' && (
        <>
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
        <RosterManager
          duelists={state.duelists}
          seasons={state.seasons}
          onAddDuelist={handleAddDuelist}
          onUpdateDuelist={handleUpdateDuelist}
          onDeleteDuelist={handleDeleteDuelist}
          readOnly={!canEdit}
          showKcgnId={canEdit}
        />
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
    </div>
  );
}

export default App;
