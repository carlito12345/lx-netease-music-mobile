package com.lxnetease.music.mobile.oneos;

import android.content.Context;
import android.content.Intent;
import android.content.ComponentName;
import android.content.ServiceConnection;
import android.content.pm.ResolveInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import com.guichaguri.trackplayer.service.MusicManager;
import java.lang.reflect.Method;

/** Keep the OEM audio-status service informed independently of a desktop widget. */
public final class OemPlaybackStatus {
    private static OemPlaybackStatus instance;
    private final Context context;
    private final Handler worker;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable send = this::sendLatest;
    private volatile Bundle lx;
    private boolean bound;
    private boolean disabled;
    private long retryAfter;
    private Object service;
    private Method notify;
    private String submitted;

    private static synchronized OemPlaybackStatus get(Context context) {
        if (instance == null) instance = new OemPlaybackStatus(context.getApplicationContext());
        return instance;
    }

    private OemPlaybackStatus(Context context) {
        this.context = context;
        HandlerThread thread = new HandlerThread("lx-oem-audio-status");
        thread.start();
        worker = new Handler(thread.getLooper());
    }

    public static void lx(Context context, Bundle info) {
        OemPlaybackStatus status = get(context);
        Bundle value = info == null ? status.lx : info;
        if (value != null) {
            value = new Bundle(value);
            if (info == null) value.putBoolean("playing", false);
        }
        status.lx = value;
        status.schedule();
    }

    private void schedule() {
        worker.removeCallbacks(send);
        worker.post(send);
    }

    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            worker.post(() -> {
                try {
                    Class<?> stub = VehicleSdk.load(context, "com.autolink.adapterbinder.IAudioExtService$Stub");
                    Class<?> api = VehicleSdk.load(context, "com.autolink.adapterbinder.IAudioExtService");
                    service = VehicleSdk.invoke(stub.getMethod("asInterface", IBinder.class), null, binder);
                    notify = api.getMethod("notifyMediaStatusChanged", int.class, String.class);
                    submitted = null;
                    sendLatest();
                } catch (ReflectiveOperationException | RuntimeException | LinkageError error) {
                    disabled = true;
                    Log.w("LxOemMedia", "OEM audio-status interface unavailable", error);
                }
            });
        }
        @Override public void onServiceDisconnected(ComponentName name) {
            worker.post(() -> { service = null; submitted = null; });
        }
        @Override public void onBindingDied(ComponentName name) {
            main.post(() -> { try { context.unbindService(this); } catch (IllegalArgumentException ignored) { } });
            worker.post(() -> { bound = false; service = null; submitted = null; schedule(); });
        }
        @Override public void onNullBinding(ComponentName name) { onBindingDied(name); }
    };

    private void sendLatest() {
        if (disabled) return;
        if (MusicManager.isLxFactoryMediaActive()) { submitted = null; return; }
        Bundle info = lx;
        if (info == null) return;
        if (service == null) {
            if (bound || SystemClock.elapsedRealtime() < retryAfter) return;
            bound = true;
            retryAfter = SystemClock.elapsedRealtime() + 10000;
            main.post(() -> {
                Intent intent = new Intent("com.autolink.audioextservice.AudioExtService")
                        .setPackage("com.autolink.audioextservice");
                try {
                    ResolveInfo resolved = context.getPackageManager().resolveService(intent, 0);
                    if (resolved == null || resolved.serviceInfo == null || !resolved.serviceInfo.exported) {
                        worker.post(() -> { bound = false; disabled = true; });
                        return;
                    }
                    String permission = resolved.serviceInfo.permission;
                    if (permission != null && context.checkPermission(permission, Process.myPid(), Process.myUid())
                            != PackageManager.PERMISSION_GRANTED) throw new SecurityException(permission);
                    if (!context.bindService(intent, connection, Context.BIND_AUTO_CREATE)) {
                        worker.post(() -> { bound = false; });
                    }
                } catch (RuntimeException error) {
                    worker.post(() -> { bound = false; });
                    Log.w("LxOemMedia", "Could not bind OEM audio-status service", error);
                }
            });
            return;
        }
        int playing = info.getBoolean("playing") ? 1 : 0;
        String id = info.getString("id", "lx");
        String key = playing + ":" + id;
        if (key.equals(submitted)) return;
        try {
            if (MusicManager.isLxFactoryMediaActive() || info != lx) return;
            VehicleSdk.invoke(notify, service, playing, id);
            submitted = key;
            Log.i("LxOemMedia", "AudioExt state=" + playing + ", owner=lx");
        } catch (ReflectiveOperationException | RuntimeException | LinkageError error) {
            Log.w("LxOemMedia", "OEM audio-status update failed", error);
        }
    }
}
