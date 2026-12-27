package com.lxnetease.music.mobile;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.PixelFormat;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import androidx.core.app.NotificationCompat;

/** Runs the lyrics screensaver alongside a live playback session. */
public final class ImmersiveLyricsService extends Service {
    private static final String CHANNEL = "immersive_lyrics";
    private static final int NOTIFICATION_ID = 1043;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static boolean visible;
    private static final java.util.Set<android.app.Activity> visibleActivities = java.util.Collections.newSetFromMap(new java.util.WeakHashMap<android.app.Activity, Boolean>());
    private static boolean playbackActive;
    private static boolean enabled;
    private static boolean outsideEnabled;
    private static int outsideDelayMs = 15000;
    private static int wakeDelay;
    private static ImmersiveLyricsService running;
    private View touchObserver;
    private FrameLayout overlay;
    private NativeImmersiveView overlayLyrics;
    private WindowManager windowManager;
    private boolean screenReceiverRegistered;

    private final Runnable outsideIdle = this::showOverlay;
    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            updateOutsideObserver();
        }
    };

    private final Runnable wake = () -> {
        if (visible || !enabled || outsideEnabled || wakeDelay <= 0 || !shouldRun()) return;
        if (!canDrawOverlay() || locked()) return;
        try {
            NativeImmersiveSession.open(this);
        } catch (RuntimeException error) {
            Log.w(CHANNEL, "Automatic lyrics entry is unavailable", error);
        }
    };

    public static void setActivityVisible(Context context, boolean value) {
        if (context instanceof android.app.Activity) {
            if (value) visibleActivities.add((android.app.Activity) context);
            else visibleActivities.remove(context);
            visible = !visibleActivities.isEmpty();
        } else visible = value;
        reconcile(context);
    }

    public static void setPlaybackActive(Context context, boolean value) {
        if (playbackActive == value) return;
        playbackActive = value;
        reconcile(context);
    }

    public static void configure(Context context, boolean enable, int delayMs) {
        MAIN.post(() -> {
            if (enabled == enable && wakeDelay == delayMs) return;
            enabled = enable;
            wakeDelay = delayMs;
            reconcile(context);
        });
    }

    public static void configureOutside(Context context, boolean enable, int delayMs) {
        MAIN.post(() -> {
            int delay = Math.max(1000, Math.min(30000, delayMs));
            if (outsideEnabled == enable && outsideDelayMs == delay) return;
            outsideEnabled = enable;
            outsideDelayMs = delay;
            reconcile(context);
            if (running != null) running.resetOutsideIdle();
        });
    }

    private static boolean shouldRun() { return playbackActive && (enabled || outsideEnabled); }

    private static void reconcile(Context context) {
        Intent service = new Intent(context, ImmersiveLyricsService.class);
        if (!shouldRun()) {
            if (running != null) {
                ImmersiveLyricsService stopping = running;
                running = null;
                stopping.schedule();
                stopping.stopOutsideObserver();
            }
            context.stopService(service);
        } else if (running != null) {
            running.schedule();
            running.updateOutsideObserver();
            NotificationManager manager = (NotificationManager) running.getSystemService(NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(NOTIFICATION_ID, running.notification());
        } else if (visible || outsideEnabled) {
            try { context.startService(service); }
            catch (RuntimeException error) { Log.w(CHANNEL, "Could not start lyrics service", error); }
        }
    }

    private Intent lyricsIntent() {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("lxmusic://player/immersive"), this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    @Override public void onCreate() {
        super.onCreate();
        if (!shouldRun()) {
            stopSelf();
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(new NotificationChannel(CHANNEL, "沉浸歌词", NotificationManager.IMPORTANCE_LOW));
        }
        try {
            startForeground(NOTIFICATION_ID, notification());
            running = this;
            windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
            IntentFilter screenEvents = new IntentFilter(Intent.ACTION_SCREEN_ON);
            screenEvents.addAction(Intent.ACTION_SCREEN_OFF);
            screenEvents.addAction(Intent.ACTION_USER_PRESENT);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenReceiver, screenEvents, Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(screenReceiver, screenEvents);
            screenReceiverRegistered = true;
        } catch (RuntimeException error) {
            Log.w(CHANNEL, "Could not promote lyrics service", error);
            stopSelf();
        }
    }

    private boolean canDrawOverlay() { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this); }

    private boolean locked() {
        KeyguardManager keyguard = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        return keyguard != null && keyguard.isKeyguardLocked();
    }

    private boolean canWatchOutside() {
        if (!outsideEnabled || visible || !shouldRun() || !canDrawOverlay() || locked()) return false;
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        return power != null && power.isInteractive();
    }

    private static int overlayType() {
        return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private Notification notification() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        NotificationCompat.Builder notice = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play).setOngoing(true).setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW);
        if (outsideEnabled) {
            return notice.setContentTitle("沉浸歌词屏保")
                    .setContentText(canDrawOverlay() ? "闲置 " + outsideDelayMs / 1000 + " 秒自动显示，轻触收起" : "应用外显示需要悬浮权限").build();
        }
        PendingIntent open = PendingIntent.getActivity(this, NOTIFICATION_ID, lyricsIntent(), flags);
        return notice.setContentTitle("打开沉浸歌词").setContentText("返回当前歌曲和歌词").setContentIntent(open).build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (running != this || !shouldRun()) stopSelf(startId);
        else {
            schedule();
            updateOutsideObserver();
        }
        return START_NOT_STICKY;
    }

    private void schedule() {
        MAIN.removeCallbacks(wake);
        if (shouldRun() && enabled && !outsideEnabled && !visible && wakeDelay > 0) MAIN.postDelayed(wake, wakeDelay);
    }

    private void updateOutsideObserver() {
        if (!canWatchOutside() || windowManager == null) {
            stopOutsideObserver();
            return;
        }
        if (touchObserver != null) return;

        View observer = new View(this) {
            @Override public boolean dispatchTouchEvent(MotionEvent event) {
                if (event.getActionMasked() != MotionEvent.ACTION_OUTSIDE) return false;
                resetOutsideIdle();
                return true;
            }
        };
        // An empty, untouchable window gets only a copy of the initial outside down.
        // The foreground window continues to receive the complete original gesture.
        WindowManager.LayoutParams params = new WindowManager.LayoutParams(0, 0, overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT);
        params.alpha = 0;
        params.setTitle("LXImmersiveLyricsTouchObserver");
        try {
            windowManager.addView(observer, params);
            touchObserver = observer;
            resetOutsideIdle();
        } catch (RuntimeException error) {
            Log.w(CHANNEL, "Could not observe outside touches", error);
        }
    }

    private void resetOutsideIdle() {
        MAIN.removeCallbacks(outsideIdle);
        if (touchObserver != null && overlay == null) MAIN.postDelayed(outsideIdle, outsideDelayMs);
    }

    private void stopOutsideObserver() {
        MAIN.removeCallbacks(outsideIdle);
        if (touchObserver != null) {
            try {
                windowManager.removeViewImmediate(touchObserver);
            } catch (IllegalArgumentException error) {
                Log.w(CHANNEL, "Touch observer was already detached", error);
            }
            touchObserver = null;
        }
        hideOverlay();
    }

    private void showOverlay() {
        if (overlay != null || touchObserver == null) return;
        if (!canWatchOutside()) {
            stopOutsideObserver();
            return;
        }
        try {
            overlayLyrics = ImmersiveLyricsRoot.create(this);
            if (overlayLyrics == null) {
                resetOutsideIdle();
                return;
            }
            overlayLyrics.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            overlay = new FrameLayout(this);
            overlay.addView(overlayLyrics, new FrameLayout.LayoutParams(-1, -1));
            View close = new View(this);
            close.setContentDescription("收起沉浸歌词屏保");
            close.setOnClickListener(view -> {
                hideOverlay();
                resetOutsideIdle();
            });
            overlay.addView(close, new FrameLayout.LayoutParams(-1, -1));
            WindowManager.LayoutParams window = new WindowManager.LayoutParams(-1, -1, overlayType(),
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                    PixelFormat.OPAQUE);
            if (Build.VERSION.SDK_INT >= 30) {
                window.setFitInsetsTypes(0);
                window.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            } else {
                overlay.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
                if (Build.VERSION.SDK_INT >= 28) {
                    window.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                }
            }
            window.setTitle("LXImmersiveLyricsOverlay");
            windowManager.addView(overlay, window);
        } catch (RuntimeException error) {
            hideOverlay();
            Log.w(CHANNEL, "Could not show the lyrics overlay", error);
        }
    }

    private void hideOverlay() {
        try {
            if (overlay != null) windowManager.removeViewImmediate(overlay);
        } catch (IllegalArgumentException error) {
            Log.w(CHANNEL, "Lyrics overlay was already detached", error);
        } finally {
            overlay = null;
            if (overlayLyrics != null) { overlayLyrics.dispose(); overlayLyrics = null; }
        }
    }

    @Override public void onDestroy() {
        MAIN.removeCallbacks(wake);
        stopOutsideObserver();
        if (screenReceiverRegistered) unregisterReceiver(screenReceiver);
        if (running == this) running = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
