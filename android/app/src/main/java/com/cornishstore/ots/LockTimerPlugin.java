package com.cornishstore.ots;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "LockTimer",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class LockTimerPlugin extends Plugin {
    private static final String CHANNEL_ID = "lock_timer_v1";
    private static final int NOTIFICATION_ID = 9001;
    private static final long AUTO_REMOVE_AFTER_MS = 90L * 60L * 1000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable overtimeRunnable;

    @Override
    public void load() {
        createChannel();
        checkOpenTimerIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        checkOpenTimerIntent(intent);
    }

    private void checkOpenTimerIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra("open_timer", false)) {
            intent.removeExtra("open_timer");
            notifyListeners("openTimer", new JSObject(), true);
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Match Timer",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setSound(null, null);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasNotificationPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (hasNotificationPermission()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "permissionCallback");
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void show(PluginCall call) {
        if (!hasNotificationPermission()) {
            call.reject("Notification permission not granted");
            return;
        }
        long endsAt = call.getLong("endsAt", 0L);
        int week = call.getInt("week", 1);
        int round = call.getInt("round", 1);

        cancelOvertimeTask();
        renderNotification(endsAt, week, round);

        long remaining = endsAt - System.currentTimeMillis();
        if (remaining > 0) {
            // Android Chronometer in countdown mode keeps counting past 0:00 as "-mm:ss" in the same color.
            // Schedule a single inexact main-thread update at endsAt to switch to "+mm:ss" red overtime mode.
            overtimeRunnable = () -> renderNotification(endsAt, week, round);
            handler.postDelayed(overtimeRunnable, remaining);
        }
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        cancelOvertimeTask();
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIFICATION_ID);
        }
        call.resolve();
    }

    private void cancelOvertimeTask() {
        if (overtimeRunnable != null) {
            handler.removeCallbacks(overtimeRunnable);
            overtimeRunnable = null;
        }
    }

    private void renderNotification(long endsAt, int week, int round) {
        Context ctx = getContext();
        createChannel();

        long now = System.currentTimeMillis();
        long remaining = endsAt - now;
        boolean isOvertime = remaining <= 0;

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.lock_timer_notification);
        views.setTextViewText(R.id.lock_timer_title, "Cornish OTS - Week " + week);
        views.setTextViewText(R.id.lock_timer_round, "ROUND " + round);

        if (isOvertime) {
            long elapsedOver = now - endsAt;
            long base = SystemClock.elapsedRealtime() - elapsedOver;
            views.setChronometerCountDown(R.id.lock_timer_chronometer, false);
            views.setChronometer(R.id.lock_timer_chronometer, base, "+%s", true);
            views.setTextColor(R.id.lock_timer_chronometer, Color.parseColor("#EF4444"));
            views.setTextViewText(R.id.lock_timer_subline, "TIME - 3 extra turns");
        } else {
            long base = SystemClock.elapsedRealtime() + remaining;
            views.setChronometerCountDown(R.id.lock_timer_chronometer, true);
            views.setChronometer(R.id.lock_timer_chronometer, base, null, true);
            views.setTextColor(R.id.lock_timer_chronometer, Color.parseColor("#D4AF37"));
            views.setTextViewText(R.id.lock_timer_subline, "Tap to open the timer");
        }

        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra("open_timer", true);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            ctx,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        long timeoutAfter = Math.max(60_000L, remaining + AUTO_REMOVE_AFTER_MS);

        Notification notification = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(views)
            .setContentIntent(pendingIntent)
            .setTimeoutAfter(timeoutAfter)
            .build();

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIFICATION_ID, notification);
        }
    }
}
