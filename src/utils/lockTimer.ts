import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface LockTimerPlugin {
  show(options: { endsAt: number; week: number; round: number }): Promise<void>;
  hide(): Promise<void>;
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  addListener(eventName: 'openTimer', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

const LockTimer = registerPlugin<LockTimerPlugin>('LockTimer');

export function isLockTimerAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LockTimer');
}

export async function requestAndShowLockTimer(options: {
  endsAt: number;
  week: number;
  round: number;
}): Promise<boolean> {
  if (!isLockTimerAvailable()) return false;
  try {
    const { granted } = await LockTimer.checkPermission();
    if (!granted) {
      const res = await LockTimer.requestPermission();
      if (!res.granted) return false;
    }
    await LockTimer.show(options);
    return true;
  } catch {
    return false;
  }
}

export async function showLockTimer(options: {
  endsAt: number;
  week: number;
  round: number;
}): Promise<void> {
  if (!isLockTimerAvailable()) return;
  try {
    await LockTimer.show(options);
  } catch {
    // Ignore if permission was revoked.
  }
}

export async function hideLockTimer(): Promise<void> {
  if (!isLockTimerAvailable()) return;
  try {
    await LockTimer.hide();
  } catch {
    // Ignore.
  }
}

export function listenOpenTimer(onOpen: () => void): () => void {
  if (!isLockTimerAvailable()) return () => {};
  let handle: PluginListenerHandle | undefined;
  void LockTimer.addListener('openTimer', onOpen).then((h) => {
    handle = h;
  });
  return () => {
    void handle?.remove();
  };
}
