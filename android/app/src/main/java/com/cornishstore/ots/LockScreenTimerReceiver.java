package com.cornishstore.ots;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class LockScreenTimerReceiver extends BroadcastReceiver {
    public static final String ACTION_UPDATE = "com.cornishstore.ots.LOCK_TIMER_UPDATE";
    public static final String ACTION_HIDE = "com.cornishstore.ots.LOCK_TIMER_HIDE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (ACTION_HIDE.equals(action)) {
            LockScreenTimerPlugin.cancelNotification(context);
            return;
        }
        if (ACTION_UPDATE.equals(action)) {
            String weekLabel = intent.getStringExtra("weekLabel");
            String roundLabel = intent.getStringExtra("roundLabel");
            long endsAt = intent.getLongExtra("endsAt", 0L);
            if (endsAt > 0L) {
                try {
                    LockScreenTimerPlugin.postNotification(context, weekLabel, roundLabel, endsAt);
                } catch (Throwable t) {
                    Log.e("LockScreenTimer", "Receiver postNotification failed", t);
                }
            }
        }
    }
}
