package com.lxnetease.music.mobile.miniplayer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.Log;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContext;
import com.lxnetease.music.mobile.MainApplication;
import static com.lxnetease.music.mobile.logger.NativeLoggerModule.write;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class MiniPlayerService extends Service implements MiniPlayerView.MiniPlayerCallback {
  private static final String TAG = "[MiniPlayerSvc]";
  private static final String CHANNEL_ID = "mini_player_channel";
  private static final int NOTIFY_ID = 1001;
  public static final String ACTION_BUTTON = "com.lxnetease.music.mobile.MINI_PLAYER_BUTTON";
  public static final String EXTRA_ACTION = "button_action";

  private static MiniPlayerView miniPlayerView = null;
  private static boolean playbackActive;
  private static boolean requested;
  private static int requestedWidth = 500, requestedHeight = 900;
  private boolean foreground;
  private MiniPlayerEvent events;

  @Override
  public void onCreate() {
    super.onCreate();
    Log.d(TAG, "Service onCreate"); write("MiniSvc", "INFO", "Service onCreate");
    try {
      createNotificationChannel();
      startForeground(NOTIFY_ID, buildNotification());
      foreground = true;
    } catch (Exception e) {
      Log.e(TAG, "startForeground FAILED: " + e.getMessage());
    }
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent == null || !"SHOW".equals(intent.getAction()) || !foreground || !shouldShow(this)) {
      stopSelf(startId);
      return START_NOT_STICKY;
    }
    if (miniPlayerView == null) {
      ReactContext react = ((MainApplication) getApplication()).getReactNativeHost()
          .getReactInstanceManager().getCurrentReactContext();
      if (react instanceof ReactApplicationContext) {
        events = new MiniPlayerEvent((ReactApplicationContext) react);
      }
      miniPlayerView = new MiniPlayerView(this, events);
      miniPlayerView.setCallback(this);
      miniPlayerView.show(requestedWidth, requestedHeight);
      if (!miniPlayerView.isShowing()) {
        hideView();
        stopSelf(startId);
      }
    }
    return START_NOT_STICKY;
  }

  @Override
  public void onDestroy() {
    hideView();
    stopForeground(true);
    if (events != null) events.sendEvent("onMiniPlayerClosed", null);
    super.onDestroy();
  }

  @Nullable @Override public IBinder onBind(Intent intent) { return null; }

  @Override
  public void onAction(String action) {
    Intent i = new Intent(ACTION_BUTTON);
    i.putExtra(EXTRA_ACTION, action);
    i.setPackage(getPackageName());
    sendBroadcast(i);
  }

  @Override
  public void onSeek(double ratio) {
    Intent i = new Intent(ACTION_BUTTON);
    i.putExtra(EXTRA_ACTION, "seek");
    i.putExtra("ratio", ratio);
    i.setPackage(getPackageName());
    sendBroadcast(i);
  }

  @Override
  public void onExpand() {
    // 关闭小窗service,拉起App主页
    Log.d(TAG, "Expand: closing service, launching app");
    Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
    if (launchIntent != null) {
      launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(launchIntent);
    }
    stop(this);
  }

  private static void hideView() { if (miniPlayerView != null) { miniPlayerView.hide(); miniPlayerView = null; } }

  public static boolean hasView() {
    return miniPlayerView != null && miniPlayerView.isReallyShowing();
  }

  static boolean isRequested() { return requested; }

  public static void updatePlaybackInfo(String t, String a, boolean p, int progress, int maxP) {
    if (miniPlayerView != null) miniPlayerView.updatePlaybackInfo(t, a, p, progress, maxP);
  }
  public static void updateCover(String path) { if (miniPlayerView != null) miniPlayerView.updateCover(path); }
  public static void updateLrc(String text) { if (miniPlayerView != null) miniPlayerView.updateLrc(text); }
  public static void setStyle(int bg, int lines, String hc) {
    if (miniPlayerView != null) miniPlayerView.setStyle(bg, lines, hc, 15, 6);
  }
  public static void setStyle(int bg, int lines, String hc, int fontSize, int lineSpacing) {
    if (miniPlayerView != null) miniPlayerView.setStyle(bg, lines, hc, fontSize, lineSpacing);
  }
  public static void setAuroraColors(String hexList) {
    if (miniPlayerView != null) miniPlayerView.setAuroraColors(hexList);
  }
  public static void setLiked(boolean liked) {
    if (miniPlayerView != null) miniPlayerView.setLiked(liked);
  }
  public static int getNativeModeIdx() {
    if (miniPlayerView != null) return miniPlayerView.getNativeModeIdx();
    return -1;
  }
  public static void setLyricOffset(int offsetMs) {
    if (miniPlayerView != null) miniPlayerView.setLyricOffset(offsetMs);
  }

  private void createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "迷你播放器", NotificationManager.IMPORTANCE_LOW);
      ch.setDescription("播放音乐时显示迷你播放器");
      ch.setShowBadge(false);
      NotificationManager nm = getSystemService(NotificationManager.class);
      if (nm != null) nm.createNotificationChannel(ch);
    }
  }

  private Notification buildNotification() {
    return new NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("迷你播放器")
      .setContentText("正在运行")
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setOngoing(true).setPriority(NotificationCompat.PRIORITY_LOW)
      .build();
  }

  public static void start(Context ctx, int w, int h) {
    requested = true;
    requestedWidth = w;
    requestedHeight = h;
    showIfEligible(ctx);
  }

  public static void setPlaybackActive(Context ctx, boolean active) {
    if (playbackActive == active) return;
    playbackActive = active;
    if (active) {
      try { showIfEligible(ctx); }
      catch (RuntimeException e) { Log.w(TAG, "Could not resume mini player", e); }
    } else {
      closeWindow(ctx);
    }
  }

  private static boolean shouldShow(Context ctx) {
    return playbackActive && requested && Settings.canDrawOverlays(ctx);
  }

  private static void showIfEligible(Context ctx) {
    if (!shouldShow(ctx) || miniPlayerView != null) return;
    Intent i = new Intent(ctx, MiniPlayerService.class);
    i.setAction("SHOW");
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i);
    else ctx.startService(i);
  }

  public static void stop(Context ctx) {
    requested = false;
    closeWindow(ctx);
  }

  private static void closeWindow(Context ctx) {
    hideView();
    ctx.stopService(new Intent(ctx, MiniPlayerService.class));
  }
}
