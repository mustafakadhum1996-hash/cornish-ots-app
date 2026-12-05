import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface LockScreenTimerArgs {
  weekLabel: string;
  roundLabel: string;
  endsAt: number;
}

interface LockScreenTimerPlugin {
  show(options: LockScreenTimerArgs): Promise<void>;
  update(options: LockScreenTimerArgs): Promise<void>;
  hide(): Promise<void>;
  addListener(eventName: 'openTimer', listenerFunc: () => void): Promise<PluginListenerHandle>;
}

const LockScreenTimer = registerPlugin<LockScreenTimerPlugin>('LockScreenTimer');

export function isLockTimerAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LockScreenTimer');
}

export async function requestAndShowLockTimer(options: LockScreenTimerArgs): Promise<boolean> {
  if (!isLockTimerAvailable()) return false;
  try {
    await LockScreenTimer.show(options);
    return true;
  } catch {
    return false;
  }
}

export async function showLockTimer(options: LockScreenTimerArgs): Promise<void> {
  if (!isLockTimerAvailable()) return;
  try {
    await LockScreenTimer.update(options);
  } catch {
    // Ignore if permission was revoked.
  }
}

export async function hideLockTimer(): Promise<void> {
  if (!isLockTimerAvailable()) return;
  try {
    await LockScreenTimer.hide();
  } catch {
    // Ignore.
  }
}

export function listenOpenTimer(onOpen: () => void): () => void {
  if (!isLockTimerAvailable()) return () => {};
  let handle: PluginListenerHandle | undefined;
  void LockScreenTimer.addListener('openTimer', onOpen).then((h) => {
    handle = h;
  });
  return () => {
    void handle?.remove();
  };
}
