package com.cornishstore.ots;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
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
    name = "LockScreenTimer",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class LockScreenTimerPlugin extends Plugin {
    private static final String CHANNEL_ID = "timer_lockscreen_v1";
    private static final int NOTIFICATION_ID = 9002;
    private static final int REQ_10M = 9101;
    private static final int REQ_5M = 9102;
    private static final int REQ_0M = 9103;
    private static final int REQ_HIDE = 9104;

    @Override
    public void load() {
        createChannel(getContext());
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

    private static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Lock-screen Round Timer",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setSound(null, null);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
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
    public void show(PluginCall call) {
        if (!hasNotificationPermission()) {
            requestPermissionForAlias("notifications", call, "showPermissionCallback");
            return;
        }
        applyShow(call);
    }

    @PermissionCallback
    private void showPermissionCallback(PluginCall call) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            applyShow(call);
        } else {
            call.reject("Notification permission denied");
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        if (!hasNotificationPermission()) {
            call.resolve();
            return;
        }
        applyShow(call);
    }

    @PluginMethod
    public void hide(PluginCall call) {
        cancelAllAlarms(getContext());
        cancelNotification(getContext());
        call.resolve();
    }

    private void applyShow(PluginCall call) {
        String weekLabel = call.getString("weekLabel", "Week 1");
        String roundLabel = call.getString("roundLabel", "ROUND 1");
        long endsAt = call.getLong("endsAt", 0L);
        if (endsAt <= 0L) {
            call.reject("endsAt is required");
            return;
        }

        Context ctx = getContext();
        cancelAllAlarms(ctx);
        postNotification(ctx, weekLabel, roundLabel, endsAt);
        scheduleTransitions(ctx, weekLabel, roundLabel, endsAt);
        call.resolve();
    }

    public static void cancelNotification(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIFICATION_ID);
        }
    }

    public static void postNotification(Context ctx, String weekLabel, String roundLabel, long endsAt) {
        createChannel(ctx);
        long now = System.currentTimeMillis();
        long remaining = endsAt - now;

        String w = (weekLabel != null && !weekLabel.isEmpty()) ? weekLabel : "Week 1";
        String r = (roundLabel != null && !roundLabel.isEmpty()) ? roundLabel : "ROUND 1";

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.lock_screen_timer);
        views.setTextViewText(R.id.lst_header, "Cornish OTS - " + w + " · " + r);

        if (remaining <= 0L) {
            // Overtime: #7F0000 with 3dp white border, white +mm:ss count-up, bold white subline
            views.setInt(R.id.lst_root, "setBackgroundResource", R.drawable.lock_timer_overtime_bg);
            views.setTextColor(R.id.lst_header, Color.WHITE);
            long base = SystemClock.elapsedRealtime() - (now - endsAt);
            views.setChronometerCountDown(R.id.lst_chronometer, false);
            views.setChronometer(R.id.lst_chronometer, base, "+%s", true);
            views.setTextColor(R.id.lst_chronometer, Color.WHITE);
            views.setTextViewText(R.id.lst_subline, "TIME - 3 extra turns");
            views.setTextColor(R.id.lst_subline, Color.WHITE);
            views.setInt(R.id.lst_subline, "setTypeface", Typeface.BOLD);
            views.setImageViewResource(R.id.lst_icon, android.R.drawable.ic_dialog_alert);
            views.setInt(R.id.lst_icon, "setColorFilter", Color.WHITE);
        } else if (remaining <= 5L * 60L * 1000L) {
            // 5 min or less: #D32F2F, digits #FFFFFF, small text #FFE3E3, alarm icon
            views.setInt(R.id.lst_root, "setBackgroundColor", Color.parseColor("#D32F2F"));
            views.setTextColor(R.id.lst_header, Color.parseColor("#FFE3E3"));
            long base = SystemClock.elapsedRealtime() + remaining;
            views.setChronometerCountDown(R.id.lst_chronometer, true);
            views.setChronometer(R.id.lst_chronometer, base, null, true);
            views.setTextColor(R.id.lst_chronometer, Color.WHITE);
            views.setTextViewText(R.id.lst_subline, "Tap to open the timer");
            views.setTextColor(R.id.lst_subline, Color.parseColor("#FFE3E3"));
            views.setImageViewResource(R.id.lst_icon, android.R.drawable.ic_lock_idle_alarm);
            views.setInt(R.id.lst_icon, "setColorFilter", Color.WHITE);
        } else if (remaining <= 10L * 60L * 1000L) {
            // 10 min or less: #FFB300, digits #000000, small text #2B1B00, alarm icon
            views.setInt(R.id.lst_root, "setBackgroundColor", Color.parseColor("#FFB300"));
            views.setTextColor(R.id.lst_header, Color.parseColor("#2B1B00"));
            long base = SystemClock.elapsedRealtime() + remaining;
            views.setChronometerCountDown(R.id.lst_chronometer, true);
            views.setChronometer(R.id.lst_chronometer, base, null, true);
            views.setTextColor(R.id.lst_chronometer, Color.BLACK);
            views.setTextViewText(R.id.lst_subline, "Tap to open the timer");
            views.setTextColor(R.id.lst_subline, Color.parseColor("#2B1B00"));
            views.setImageViewResource(R.id.lst_icon, android.R.drawable.ic_lock_idle_alarm);
            views.setInt(R.id.lst_icon, "setColorFilter", Color.BLACK);
        } else {
            // > 10 min: #0B7A3B, digits #FFFFFF, small text #D9F5E3, clock icon
            views.setInt(R.id.lst_root, "setBackgroundColor", Color.parseColor("#0B7A3B"));
            views.setTextColor(R.id.lst_header, Color.parseColor("#D9F5E3"));
            long base = SystemClock.elapsedRealtime() + remaining;
            views.setChronometerCountDown(R.id.lst_chronometer, true);
            views.setChronometer(R.id.lst_chronometer, base, null, true);
            views.setTextColor(R.id.lst_chronometer, Color.WHITE);
            views.setTextViewText(R.id.lst_subline, "Tap to open the timer");
            views.setTextColor(R.id.lst_subline, Color.parseColor("#D9F5E3"));
            views.setImageViewResource(R.id.lst_icon, android.R.drawable.ic_menu_recent_history);
            views.setInt(R.id.lst_icon, "setColorFilter", Color.WHITE);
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

        Notification notification = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCustomContentView(views)
            .setCustomBigContentView(views)
            .setContentIntent(pendingIntent)
            .build();

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIFICATION_ID, notification);
        }
    }

    private static void scheduleTransitions(Context ctx, String weekLabel, String roundLabel, long endsAt) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();

        scheduleOne(ctx, am, REQ_10M, endsAt - 10L * 60L * 1000L, now, LockScreenTimerReceiver.ACTION_UPDATE, weekLabel, roundLabel, endsAt);
        scheduleOne(ctx, am, REQ_5M, endsAt - 5L * 60L * 1000L, now, LockScreenTimerReceiver.ACTION_UPDATE, weekLabel, roundLabel, endsAt);
        scheduleOne(ctx, am, REQ_0M, endsAt, now, LockScreenTimerReceiver.ACTION_UPDATE, weekLabel, roundLabel, endsAt);
        scheduleOne(ctx, am, REQ_HIDE, endsAt + 90L * 60L * 1000L, now, LockScreenTimerReceiver.ACTION_HIDE, weekLabel, roundLabel, endsAt);
    }

    private static void scheduleOne(
        Context ctx,
        AlarmManager am,
        int reqCode,
        long triggerAt,
        long now,
        String action,
        String weekLabel,
        String roundLabel,
        long endsAt
    ) {
        if (triggerAt <= now) return;
        Intent i = new Intent(ctx, LockScreenTimerReceiver.class);
        i.setAction(action);
        i.putExtra("weekLabel", weekLabel);
        i.putExtra("roundLabel", roundLabel);
        i.putExtra("endsAt", endsAt);
        PendingIntent pi = PendingIntent.getBroadcast(
            ctx,
            reqCode,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        if (canExact) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }
    }

    private static void cancelAllAlarms(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int[] codes = { REQ_10M, REQ_5M, REQ_0M, REQ_HIDE };
        String[] actions = {
            LockScreenTimerReceiver.ACTION_UPDATE,
            LockScreenTimerReceiver.ACTION_UPDATE,
            LockScreenTimerReceiver.ACTION_UPDATE,
            LockScreenTimerReceiver.ACTION_HIDE,
        };
        for (int idx = 0; idx < codes.length; idx++) {
            Intent i = new Intent(ctx, LockScreenTimerReceiver.class);
            i.setAction(actions[idx]);
            PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                codes[idx],
                i,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
    }
}
