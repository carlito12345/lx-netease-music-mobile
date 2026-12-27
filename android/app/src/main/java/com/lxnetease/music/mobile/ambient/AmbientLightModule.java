package com.lxnetease.music.mobile.ambient;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.session.PlaybackState;
import android.os.Bundle;
import android.util.Log;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.common.LifecycleState;
import com.guichaguri.trackplayer.module.MusicEvents;
import com.guichaguri.trackplayer.service.MusicManager;
import com.guichaguri.trackplayer.service.Utils;
import java.util.concurrent.Callable;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.FutureTask;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

final class AmbientLightModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
  private final ReactApplicationContext context;
  private final ThreadPoolExecutor worker = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(4));
  private final ScheduledThreadPoolExecutor watchdog = new ScheduledThreadPoolExecutor(1);
  private OemAmbientLight lights;
  private ScheduledFuture<?> restoreTimer;
  private String outputMode;
  private volatile boolean playing;
  private volatile boolean closed;
  private boolean restoreQueued;
  private long requestId;
  private long frameRevision;
  private final BroadcastReceiver playbackReceiver = new BroadcastReceiver() {
    @Override public void onReceive(Context sender, Intent intent) {
      String event = intent.getStringExtra("event");
      if (!MusicEvents.PLAYBACK_STATE.equals(event) && !MusicEvents.PLAYBACK_ERROR.equals(event)) return;
      Bundle state = intent.getBundleExtra("data");
      playing = MusicEvents.PLAYBACK_STATE.equals(event)
          && state != null && state.getInt("state") == PlaybackState.STATE_PLAYING;
      if (!playing) release();
    }
  };

  AmbientLightModule(ReactApplicationContext context) {
    super(context);
    this.context = context;
    watchdog.setRemoveOnCancelPolicy(true);
    context.addLifecycleEventListener(this);
  }

  @Override public String getName() {
    return "AmbientLightControl";
  }

  @Override public void initialize() {
    super.initialize();
    LocalBroadcastManager.getInstance(context).registerReceiver(playbackReceiver, new IntentFilter(Utils.EVENT_INTENT));
  }

  @ReactMethod
  public void connect(Promise result) {
    run("connect", result, () -> {
      if (lights == null) lights = new OemAmbientLight(context);
      return lights.snapshot();
    });
  }

  @ReactMethod
  public void command(int operation, int value, Promise result) {
    run("command", result, () -> {
      if (!canWrite() || !lights.command(operation, value)) throw new IllegalStateException("原车未确认灯光操作");
      return null;
    });
  }

  @ReactMethod
  public void frame(int color, boolean preferFactoryRhythm, Promise result) {
    synchronized (worker) {
      long lease = ++frameRevision;
      cancelRestore();
      run("frame", result, () -> {
        boolean factory = MusicManager.isLxFactoryMediaActive();
        if (factory || !playing) {
          release();
          return factory ? "factory" : false;
        }
        if (lights != null) {
          if (!lights.frame(color)) {
            release();
            return lights.wasRelinquished() ? "released" : false;
          }
          cancelRestore();
          synchronized (this) {
            restoreTimer = watchdog.schedule(() -> {
              synchronized (worker) { if (lease == frameRevision) release(); }
            }, 1500, TimeUnit.MILLISECONDS);
          }
          String mode = "running";
          if (!mode.equals(outputMode)) {
            outputMode = mode;
            Log.i("LxAmbient", "Light output=" + mode + ", factoryMedia=" + factory);
          }
          return mode;
        } else {
          release();
          return false;
        }
      });
    }
  }

  private void run(String operation, Promise result, Callable<?> action) {
    AtomicBoolean settled = new AtomicBoolean();
    AtomicReference<ScheduledFuture<?>> expiry = new AtomicReference<>();
    long start = System.nanoTime();
    long id;
    synchronized (worker) { id = ++requestId; }
    FutureTask<Void> task = new FutureTask<>(() -> {
      OemAmbientLight.beginRequest(start + TimeUnit.SECONDS.toNanos(4));
      try {
        OemAmbientLight.checkRequest();
        if (closed) throw new IllegalStateException("原车灯光连接已关闭");
        Object value = action.call();
        OemAmbientLight.checkRequest();
        if (settled.compareAndSet(false, true)) result.resolve(value);
      } catch (Exception | LinkageError error) {
        release();
        Log.w("LxAmbient", "Request " + id + " " + operation + " failed", error);
        String message = error instanceof ClassNotFoundException ? "设备未提供原车氛围灯接口"
            : error instanceof SecurityException ? "原车系统未授予 LX 氛围灯控制权限"
            : error instanceof IllegalStateException ? error.getMessage() : "原车氛围灯接口暂不可用，正在重试";
        if (settled.compareAndSet(false, true)) result.reject(
            error instanceof SecurityException ? "LIGHT_PERMISSION" : "LIGHT_UNAVAILABLE", message);
      } finally {
        OemAmbientLight.endRequest();
        ScheduledFuture<?> timer = expiry.get();
        if (timer != null) timer.cancel(false);
        long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        if (!operation.equals("frame") || elapsed >= 1000) {
          Log.i("LxAmbient", "Request " + id + " " + operation + " finished ms=" + elapsed);
        }
      }
      return null;
    });
    synchronized (worker) {
      // Reserve one queue slot for durable cleanup after an OEM call returns.
      if (closed || worker.getQueue().size() >= 3) {
        result.reject("LIGHT_BUSY", "原车灯光服务忙，正在等待恢复");
        return;
      }
      try {
        expiry.set(watchdog.schedule(() -> {
          if (!settled.compareAndSet(false, true)) return;
          task.cancel(true);
          worker.remove(task);
          Log.w("LxAmbient", "Request " + id + " " + operation + " timed out; late writes discarded");
          // Queue old-request cleanup before notifying a caller that may immediately retry.
          release();
          result.reject("LIGHT_TIMEOUT", "原车灯光响应超时，正在重试");
        }, 4, TimeUnit.SECONDS));
        worker.execute(task);
      } catch (RejectedExecutionException error) {
        task.cancel(false);
        ScheduledFuture<?> timer = expiry.get();
        if (timer != null) timer.cancel(false);
        if (settled.compareAndSet(false, true)) result.reject("LIGHT_BUSY", "原车灯光连接已关闭");
      }
    }
  }

  private boolean canWrite() {
    return lights != null && !MusicManager.isLxFactoryMediaActive() && context.getLifecycleState() == LifecycleState.RESUMED;
  }

  private synchronized void cancelRestore() {
    if (restoreTimer != null) {
      restoreTimer.cancel(false);
      restoreTimer = null;
    }
  }

  private void restore() {
    cancelRestore();
    outputMode = null;
    if (lights == null) return;
    try {
      lights.release();
    } catch (Exception | LinkageError error) {
      Log.w("LxAmbient", "OEM lighting restore deferred", error);
    }
  }

  @ReactMethod
  public void release() {
    cancelRestore();
    synchronized (worker) {
      if (closed || restoreQueued) return;
      restoreQueued = true;
      worker.execute(() -> {
        ScheduledFuture<?> expiry = null;
        Thread current = Thread.currentThread();
        OemAmbientLight.beginRequest(System.nanoTime() + TimeUnit.SECONDS.toNanos(4));
        try {
          if (!watchdog.isShutdown()) expiry = watchdog.schedule(() -> {
            Log.w("LxAmbient", "OEM restore timed out; journal retained for retry");
            current.interrupt();
          }, 4, TimeUnit.SECONDS);
          restore();
        } finally {
          if (expiry != null) expiry.cancel(false);
          OemAmbientLight.endRequest();
          synchronized (worker) { restoreQueued = false; }
        }
      });
    }
  }

  @Override public void onHostResume() {}
  @Override public void onHostPause() { if (!playing) release(); }
  @Override public void onHostDestroy() { if (!playing) release(); }

  @Override public void invalidate() {
    LocalBroadcastManager.getInstance(context).unregisterReceiver(playbackReceiver);
    context.removeLifecycleEventListener(this);
    release();
    synchronized (worker) {
      closed = true;
      worker.shutdown();
    }
    watchdog.shutdown();
    super.invalidate();
  }
}
