import { getSupabaseClient } from './cloud';

export interface JudgeCall {
  id: string;
  player_id: string;
  player_name: string;
  status: 'waiting' | 'accepted' | 'done';
  event_label: string;
  created_at: string;
  accepted_at: string | null;
}

export interface JudgeLogEntry {
  playerName: string;
  seconds: number;
  timerRound: number;
  eventLabel: string;
  time: string;
  createdAtMs: number;
}

const JUDGE_LOG_KEY = 'cornish_ots_judge_log';
const DAY_MS = 24 * 60 * 60 * 1000;

let sharedAudioCtx: AudioContext | null = null;
export function unlockJudgeAudio(): void {
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx?.state === 'suspended') void sharedAudioCtx.resume();
  } catch {
    // ignore
  }
}

export function playJudgeAlert(): void {
  try {
    navigator.vibrate?.([200, 100, 200]);
    unlockJudgeAudio();
    if (!sharedAudioCtx) return;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.14;
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + 0.2);
  } catch {
    // ignore
  }
}

export async function fetchJudgeCalls(): Promise<JudgeCall[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('judge_calls')
    .select('*')
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return data as JudgeCall[];
}

export async function createJudgeCall(
  playerId: string,
  playerName: string,
  eventLabel: string,
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Cloud sync is not configured.');
  const { error } = await sb.from('judge_calls').insert({
    player_id: playerId,
    player_name: playerName,
    status: 'waiting',
    event_label: eventLabel,
  });
  if (error) throw error;
}

export async function acceptJudgeCall(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb
    .from('judge_calls')
    .update({ status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function finishJudgeCall(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('judge_calls').update({ status: 'done' }).eq('id', id);
  await sb.from('judge_calls').delete().eq('id', id);
}

export async function clearAllJudgeCalls(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from('judge_calls').delete().neq('id', '00000000-0000-0000-0000-000000000000');
}

export function subscribeJudgeCalls(onChange: (calls: JudgeCall[]) => void): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};
  const refresh = () => {
    void fetchJudgeCalls().then(onChange);
  };
  refresh();
  const channel = sb
    .channel('judge_calls_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'judge_calls' },
      refresh,
    )
    .subscribe();
  const poll = window.setInterval(refresh, 5000);
  return () => {
    window.clearInterval(poll);
    void sb.removeChannel(channel);
  };
}

export function loadJudgeLog(): JudgeLogEntry[] {
  try {
    const raw = window.localStorage.getItem(JUDGE_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as JudgeLogEntry[];
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - DAY_MS;
    const fresh = parsed.filter((e) => typeof e.createdAtMs === 'number' && e.createdAtMs >= cutoff);
    if (fresh.length !== parsed.length) {
      window.localStorage.setItem(JUDGE_LOG_KEY, JSON.stringify(fresh));
    }
    return fresh;
  } catch {
    return [];
  }
}

export function appendJudgeLog(entry: JudgeLogEntry): JudgeLogEntry[] {
  const next = [entry, ...loadJudgeLog()];
  try {
    window.localStorage.setItem(JUDGE_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearJudgeLog(): void {
  try {
    window.localStorage.removeItem(JUDGE_LOG_KEY);
  } catch {
    // ignore
  }
}
