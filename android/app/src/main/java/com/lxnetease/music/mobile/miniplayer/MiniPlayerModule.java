package com.lxnetease.music.mobile.miniplayer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;

import com.guichaguri.trackplayer.module.MusicEvents;
import com.guichaguri.trackplayer.service.Utils;
import com.lxnetease.music.mobile.ImmersiveLyricsService;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.common.LifecycleState;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.UIManagerModule;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.uimanager.events.TouchEventType;

/**
 * 迷你播放器 RN 桥接模块
 * 架构:唯一的窗口管理者是 MiniPlayerService,本模块只做转发
 */
public class MiniPlayerModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
  private static final String TAG = "[MiniPlayer]";
  private final ReactApplicationContext reactContext;
  private final MiniPlayerEvent miniPlayerEvent;
  private final PlaybackIsland playbackIsland;
  private android.content.BroadcastReceiver serviceBtnReceiver = null;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final BroadcastReceiver playbackReceiver = new BroadcastReceiver() {
    @Override public void onReceive(Context context, Intent intent) {
      String event = intent.getStringExtra("event");
      if (!MusicEvents.PLAYBACK_STATE.equals(event) && !MusicEvents.PLAYBACK_ERROR.equals(event)) return;
      Bundle state = intent.getBundleExtra("data");
      boolean playing = MusicEvents.PLAYBACK_STATE.equals(event)
          && state != null && state.getInt("state") == PlaybackState.STATE_PLAYING;
      MiniPlayerService.setPlaybackActive(reactContext, playing);
      ImmersiveLyricsService.setPlaybackActive(reactContext, playing);
      playbackIsland.setPlaying(playing);
    }
  };
  private final Runnable screensaverIdle = this::emitScreensaverIdle;
  private int screensaverDelay;
  private boolean screensaverTouching;
  private EventDispatcher screensaverDispatcher;
  private final EventDispatcherListener screensaverInput = event -> {
    if (event instanceof TouchEvent) {
      TouchEvent touch = (TouchEvent) event;
      TouchEventType type = touch.getTouchEventType();
      boolean down = type != TouchEventType.CANCEL && (type != TouchEventType.END || touch.getMotionEvent().getPointerCount() > 1);
      UiThreadUtil.runOnUiThread(() -> { screensaverTouching = down; scheduleScreensaver(); });
    } else if ("topChange".equals(event.getEventName())) {
      UiThreadUtil.runOnUiThread(this::scheduleScreensaver);
    }
  };

  public MiniPlayerModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    this.miniPlayerEvent = new MiniPlayerEvent(reactContext);
    this.playbackIsland = new PlaybackIsland(reactContext, miniPlayerEvent);
  }

  @Override
  public String getName() { return "MiniPlayerModule"; }

  @Override public void initialize() {
    super.initialize();
    LocalBroadcastManager.getInstance(reactContext).registerReceiver(playbackReceiver, new IntentFilter(Utils.EVENT_INTENT));
    reactContext.addLifecycleEventListener(this);
  }

  @Override public void onHostResume() { main.post(() -> playbackIsland.setOutside(false)); }
  @Override public void onHostPause() { main.post(() -> playbackIsland.setOutside(true)); }
  @Override public void onHostDestroy() { main.post(() -> playbackIsland.setOutside(false)); }

  @ReactMethod
  public void configurePlaybackIsland(boolean enabled) {
    main.post(() -> playbackIsland.configure(enabled, reactContext.getLifecycleState() != LifecycleState.RESUMED));
  }

  @ReactMethod
  public void updatePlaybackIsland(String title, String artist, String artwork) {
    main.post(() -> playbackIsland.updateTrack(title, artist, artwork));
  }

  @ReactMethod
  public void configureImmersiveLyrics(boolean enabled, int delayMs) {
    com.lxnetease.music.mobile.ImmersiveLyricsService.configure(reactContext, enabled, delayMs);
  }

  @ReactMethod
  public void configureOutsideImmersiveLyrics(boolean enabled, int delayMs) {
    com.lxnetease.music.mobile.ImmersiveLyricsService.configureOutside(reactContext, enabled, delayMs);
  }

  @ReactMethod
  public void hideScreensaverSystemBars(int viewTag) {
    UIManagerModule ui = reactContext.getNativeModule(UIManagerModule.class);
    if (ui == null) return;
    UiThreadUtil.runOnUiThread(() -> {
      android.app.Activity activity = getCurrentActivity();
      if (activity == null) return;
      View view;
      try { view = ui.resolveView(viewTag); }
      catch (IllegalViewOperationException error) { return; }
      View decor = view.getRootView();
      if (!decor.isAttachedToWindow() || decor == activity.getWindow().getDecorView()) return;
      if (Build.VERSION.SDK_INT >= 30) {
        WindowInsetsController insets = decor.getWindowInsetsController();
        if (insets != null) {
          insets.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
          insets.hide(WindowInsets.Type.systemBars());
        }
      } else {
        decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
      }
    });
  }

  @ReactMethod
  public void configureImmersiveScreensaver(int delayMs) {
    main.post(() -> {
      screensaverDelay = delayMs > 0 ? Math.max(1000, Math.min(30000, delayMs)) : 0;
      screensaverTouching = false;
      if (screensaverDelay > 0 && screensaverDispatcher == null) {
        UIManagerModule ui = reactContext.getNativeModule(UIManagerModule.class);
        if (ui != null) {
          screensaverDispatcher = ui.getEventDispatcher();
          screensaverDispatcher.addListener(screensaverInput);
        }
      } else if (screensaverDelay == 0 && screensaverDispatcher != null) {
        screensaverDispatcher.removeListener(screensaverInput);
        screensaverDispatcher = null;
      }
      scheduleScreensaver();
    });
  }

  private void scheduleScreensaver() {
    main.removeCallbacks(screensaverIdle);
    if (screensaverDelay > 0 && !screensaverTouching && screensaverDispatcher != null) main.postDelayed(screensaverIdle, screensaverDelay);
  }

  private void emitScreensaverIdle() {
    if (reactContext.hasActiveReactInstance() && reactContext.getLifecycleState() == LifecycleState.RESUMED) {
      reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("ImmersiveScreensaverIdle", null);
    }
  }

  @Override public void invalidate() {
    LocalBroadcastManager.getInstance(reactContext).unregisterReceiver(playbackReceiver);
    reactContext.removeLifecycleEventListener(this);
    main.post(() -> {
      playbackIsland.configure(false, false);
      MiniPlayerService.stop(reactContext);
      MiniPlayerService.setPlaybackActive(reactContext, false);
      ImmersiveLyricsService.setPlaybackActive(reactContext, false);
    });
    stopServiceButtonListener(null);
    configureImmersiveScreensaver(0);
    super.invalidate();
  }

  @ReactMethod
  public void addListener(String eventName) {}

  @ReactMethod
  public void removeListeners(Integer count) {}

  // ===== 权限 =====

  @ReactMethod
  public void hasOverlayPermission(Promise promise) {
    try {
      promise.resolve(Settings.canDrawOverlays(reactContext));
    } catch (Exception e) { promise.resolve(false); }
  }

  @ReactMethod
  public void openOverlaySettings(Promise promise) {
    try {
      Intent intent = new Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        android.net.Uri.parse("package:" + reactContext.getPackageName())
      );
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      reactContext.startActivity(intent);
      promise.resolve(true);
    } catch (Exception e) { promise.reject("ERROR", e.getMessage()); }
  }

  // ===== 窗口控制(全部委托 Service)=====

  @ReactMethod
  public void show(int width, int height, Promise promise) {
    main.post(() -> {
      try {
        MiniPlayerService.start(reactContext, width, height);
        playbackIsland.refresh();
        promise.resolve(true);
      } catch (Exception e) {
        Log.e(TAG, "show失败", e);
        promise.reject("SHOW_ERROR", e.getMessage());
      }
    });
  }

  @ReactMethod
  public void hide(Promise promise) {
    main.post(() -> {
      try {
        MiniPlayerService.stop(reactContext);
        playbackIsland.refresh();
        promise.resolve(true);
      } catch (Exception e) { promise.reject("HIDE_ERROR", e.getMessage()); }
    });
  }

  @ReactMethod
  public void isServiceRunning(Promise promise) {
    main.post(() -> promise.resolve(MiniPlayerService.hasView()));
  }

  // ===== 数据更新(全部委托 Service)=====

  @ReactMethod
  public void updateCover(String coverPath, Promise promise) {
    main.post(() -> MiniPlayerService.updateCover(coverPath));
    promise.resolve(true);
  }

  @ReactMethod
  public void updatePlaybackInfo(String title, String artist, boolean playing, int progress, int maxProgress, Promise promise) {
    main.post(() -> MiniPlayerService.updatePlaybackInfo(title, artist, playing, progress, maxProgress));
    promise.resolve(true);
  }

  @ReactMethod
  public void updateLrc(String text, Promise promise) {
    main.post(() -> MiniPlayerService.updateLrc(text));
    promise.resolve(true);
  }

  @ReactMethod
  public void setLyricOffset(int offsetMs, Promise promise) {
    main.post(() -> MiniPlayerService.setLyricOffset(offsetMs));
    promise.resolve(true);
  }
  @ReactMethod
  public void setAuroraColors(String hexList, Promise promise) {
    main.post(() -> MiniPlayerService.setAuroraColors(hexList));
    promise.resolve(true);
  }

  @ReactMethod
  public void setLiked(boolean liked, Promise promise) {
    main.post(() -> MiniPlayerService.setLiked(liked));
    promise.resolve(true);
  }

  @ReactMethod
  public void getNativePlayMode(Promise promise) {
    main.post(() -> {
      int idx = MiniPlayerService.getNativeModeIdx();
      String[] MODES = {"listLoop", "random", "list", "singleLoop", "none"};
      promise.resolve(idx >= 0 && idx < MODES.length ? MODES[idx] : "listLoop");
    });
  }

  @ReactMethod
  public void setStyle(int bgColor, int lyricLines, String highlightColor, int fontSize, int lineSpacing, Promise promise) {
    main.post(() -> MiniPlayerService.setStyle(bgColor, lyricLines, highlightColor, fontSize, lineSpacing));
    promise.resolve(true);
  }

  // ===== Service 按钮事件监听 =====

  @ReactMethod
  public void startServiceButtonListener(Promise promise) {
    try {
      if (serviceBtnReceiver == null) {
        serviceBtnReceiver = new android.content.BroadcastReceiver() {
          @Override
          public void onReceive(android.content.Context context, Intent intent) {
            String action = intent.getStringExtra(MiniPlayerService.EXTRA_ACTION);
            if (action != null && miniPlayerEvent != null) {
              com.facebook.react.bridge.WritableMap p = com.facebook.react.bridge.Arguments.createMap();
              p.putString("action", action);
              if ("seek".equals(action) && intent.hasExtra("ratio")) {
                p.putDouble("ratio", intent.getDoubleExtra("ratio", 0));
              }
              if ("nativePlayMode".equals(action) && intent.hasExtra("mode")) {
                p.putString("mode", intent.getStringExtra("mode"));
              }
              miniPlayerEvent.sendEvent("onMiniPlayerAction", p);
            }
          }
        };
        android.content.IntentFilter filter = new android.content.IntentFilter(MiniPlayerService.ACTION_BUTTON);
        if (android.os.Build.VERSION.SDK_INT >= 33) {
          reactContext.registerReceiver(serviceBtnReceiver, filter, android.content.Context.RECEIVER_EXPORTED);
        } else {
          reactContext.registerReceiver(serviceBtnReceiver, filter);
        }
      }
      promise.resolve(true);
    } catch (Exception e) { promise.reject("ERROR", e.getMessage()); }
  }

  @ReactMethod
  public void stopServiceButtonListener(Promise promise) {
    try {
      if (serviceBtnReceiver != null) {
        reactContext.unregisterReceiver(serviceBtnReceiver);
        serviceBtnReceiver = null;
      }
    } catch (Exception e) { Log.w(TAG, "Could not unregister overlay controls", e); }
    if (promise != null) promise.resolve(true);
  }
}
