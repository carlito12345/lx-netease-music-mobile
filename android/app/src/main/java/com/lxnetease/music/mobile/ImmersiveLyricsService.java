package com.lxnetease.music.mobile;

import android.app.KeyguardManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import androidx.core.app.NotificationCompat;

/** Keeps the immersive entry available during a live playback session. */
public final class ImmersiveLyricsService extends Service {
    private static final String CHANNEL = "immersive_lyrics";
    private static final int NOTIFICATION_ID = 1043;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static boolean visible;
    private static boolean enabled;
    private static int wakeDelay;
    private static ImmersiveLyricsService running;

    private final Runnable wake = () -> {
        if (visible || !enabled || wakeDelay <= 0) return;
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) return;
        KeyguardManager keyguard = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (keyguard != null && keyguard.isKeyguardLocked()) return;
        try {
            startActivity(lyricsIntent());
        } catch (RuntimeException error) {
            Log.w(CHANNEL, "Automatic lyrics entry is unavailable", error);
        }
    };

    public static void setActivityVisible(boolean value) {
        visible = value;
        if (running != null) running.schedule();
    }

    public static void configure(Context context, boolean enable, int delayMs) {
        MAIN.post(() -> {
            boolean changed = enabled != enable || wakeDelay != delayMs;
            enabled = enable;
            wakeDelay = delayMs;
            Intent service = new Intent(context, ImmersiveLyricsService.class);
            if (!enable) {
                if (running != null) running.schedule();
                context.stopService(service);
            } else if (running != null) {
                if (changed) running.schedule();
            } else if (visible) {
                try {
                    // The activity is visible here. A regular start avoids a foreground-start
                    // deadline if the view closes or the renderer stalls before onCreate runs.
                    context.startService(service);
                } catch (RuntimeException error) {
                    Log.w(CHANNEL, "Could not start lyrics service", error);
                }
            }
        });
    }

    private Intent lyricsIntent() {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("lxmusic://player/immersive"), this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    @Override public void onCreate() {
        super.onCreate();
        if (!enabled) {
            stopSelf();
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(new NotificationChannel(CHANNEL, "沉浸歌词", NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent open = PendingIntent.getActivity(this, NOTIFICATION_ID, lyricsIntent(), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            startForeground(NOTIFICATION_ID, new NotificationCompat.Builder(this, CHANNEL)
                    .setContentTitle("打开沉浸歌词").setContentText("返回当前歌曲和歌词")
                    .setSmallIcon(android.R.drawable.ic_media_play).setContentIntent(open)
                    .setOngoing(true).setOnlyAlertOnce(true).setPriority(NotificationCompat.PRIORITY_LOW).build());
            running = this;
        } catch (RuntimeException error) {
            Log.w(CHANNEL, "Could not promote lyrics service", error);
            stopSelf();
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (running == this && enabled && VinActivationModule.hasActiveLease()) schedule();
        else stopSelf(startId);
        return START_NOT_STICKY;
    }

    private void schedule() {
        MAIN.removeCallbacks(wake);
        if (enabled && !visible && wakeDelay > 0) MAIN.postDelayed(wake, wakeDelay);
    }

    @Override public void onDestroy() {
        MAIN.removeCallbacks(wake);
        if (running == this) running = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
