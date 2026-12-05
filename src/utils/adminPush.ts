import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { getSupabaseClient } from './cloud';

const TOKEN_STORAGE_KEY = 'admin_push_token';

export type PushPermissionState = 'granted' | 'denied' | 'prompt' | 'unavailable';

function mapPermStatus(receive: string): PushPermissionState {
  if (receive === 'granted') return 'granted';
  if (receive === 'denied') return 'denied';
  return 'prompt';
}

export async function getPushPermissionStatus(): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  try {
    const perm = await PushNotifications.checkPermissions();
    return mapPermStatus(perm.receive);
  } catch {
    return 'unavailable';
  }
}

async function ensureJudgeCallsChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await PushNotifications.createChannel({
      id: 'judge_calls',
      name: 'Judge calls',
      importance: 4,
      sound: 'default',
      vibration: true,
    });
  } catch {
    // Ignore if channel creation is unsupported on this OS version.
  }
}

export async function requestAndRegisterAdminPush(): Promise<PushPermissionState> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions();
    }
    const mapped = mapPermStatus(perm.receive);
    if (mapped === 'granted') {
      await ensureJudgeCallsChannel();
      await PushNotifications.register();
    }
    return mapped;
  } catch {
    return 'unavailable';
  }
}

export async function initAdminPush(
  onNotificationTap: () => void,
  onStatusChange?: (status: PushPermissionState) => void,
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) return () => {};

  const regHandle = await PushNotifications.addListener('registration', async (token) => {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token.value);
      const client = getSupabaseClient();
      if (!client) return;
      await client
        .from('admin_push_tokens')
        .upsert(
          { token: token.value, updated_at: new Date().toISOString() },
          { onConflict: 'token' },
        );
    } catch {
      // Never block app flow if token upsert fails.
    }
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
