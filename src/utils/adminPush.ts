import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getSupabaseClient } from './cloud';

const TOKEN_STORAGE_KEY = 'admin_push_token';

export type PushPermissionState = 'granted' | 'denied' | 'prompt' | 'unavailable';

export interface PushDebugState {
  permission: PushPermissionState;
  channel: string;
  registration: string;
  save: string;
}

let debugState: PushDebugState = {
  permission: 'unavailable',
  channel: 'pending',
  registration: 'pending',
  save: 'pending',
};

const listeners = new Set<(s: PushDebugState) => void>();

function updateDebug(patch: Partial<PushDebugState>): void {
  debugState = { ...debugState, ...patch };
  listeners.forEach((fn) => fn(debugState));
}

export function getPushDebugState(): PushDebugState {
  return debugState;
}

export function subscribePushDebug(fn: (s: PushDebugState) => void): () => void {
  listeners.add(fn);
  fn(debugState);
  return () => listeners.delete(fn);
}

function shortErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? 'unknown error');
  return msg.slice(0, 60);
}

function mapPermStatus(receive: string): PushPermissionState {
  if (receive === 'granted') return 'granted';
  if (receive === 'denied') return 'denied';
  return 'prompt';
}

export async function getPushPermissionStatus(): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  try {
    const perm = await PushNotifications.checkPermissions();
    const mapped = mapPermStatus(perm.receive);
    updateDebug({ permission: mapped });
    return mapped;
  } catch {
    updateDebug({ permission: 'unavailable' });
    return 'unavailable';
  }
}

async function ensureJudgeCallsChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') {
    updateDebug({ channel: 'ok' });
    return;
  }
  try {
    await PushNotifications.createChannel({
      id: 'judge_calls',
      name: 'Judge calls',
      importance: 4,
      sound: 'default',
      vibration: true,
    });
    updateDebug({ channel: 'ok' });
  } catch (err) {
    updateDebug({ channel: shortErr(err) });
  }
}

export async function requestAndRegisterAdminPush(): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) {
    updateDebug({ permission: 'unavailable' });
    return 'unavailable';
  }
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions();
    }
    const mapped = mapPermStatus(perm.receive);
    updateDebug({ permission: mapped });
    if (mapped !== 'granted') return mapped;

    await ensureJudgeCallsChannel();

    try {
      await PushNotifications.register();
    } catch (err) {
      updateDebug({ registration: shortErr(err) });
    }
    return mapped;
  } catch (err) {
    updateDebug({ registration: shortErr(err) });
    return 'unavailable';
  }
}

export async function initAdminPush(
  onNotificationTap: () => void,
  onStatusChange?: (status: PushPermissionState) => void,
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    updateDebug({ permission: 'unavailable' });
    return () => {};
  }

  updateDebug({ channel: 'pending', registration: 'pending', save: 'pending' });

  const regHandle = await PushNotifications.addListener('registration', async (token) => {
    updateDebug({ registration: 'ok' });
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token.value);
      const client = getSupabaseClient();
      if (!client) {
        updateDebug({ save: 'no supabase client' });
        return;
      }
      const { error } = await client
        .from('admin_push_tokens')
        .upsert(
          { token: token.value, updated_at: new Date().toISOString() },
          { onConflict: 'token' },
        );
      if (error) {
        updateDebug({ save: shortErr(error.message) });
      } else {
        updateDebug({ save: 'ok' });
      }
    } catch (err) {
      updateDebug({ save: shortErr(err) });
    }
  });

  const regErrHandle = await PushNotifications.addListener('registrationError', (err) => {
    updateDebug({ registration: shortErr(err?.error ?? err) });
  });

  const actionHandle = await PushNotifications.addListener(
    'pushNotificationActionPerformed',
    () => {
      onNotificationTap();
    },
  );

  const status = await requestAndRegisterAdminPush();
  onStatusChange?.(status);

  return () => {
    void regHandle.remove();
    void regErrHandle.remove();
    void actionHandle.remove();
  };
}

export async function unregisterAdminPush(): Promise<void> {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    const client = getSupabaseClient();
    if (!client) return;
    await client.from('admin_push_tokens').delete().eq('token', token);
  } catch {
    // Signing out locally should never be blocked.
  }
}
