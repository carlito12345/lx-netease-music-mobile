package com.guichaguri.trackplayer.service;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Binder;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.IInterface;
import android.os.Looper;
import android.os.Parcel;
import android.os.RemoteException;
import android.os.SystemClock;
import android.os.Build;
import android.view.KeyEvent;
import dalvik.system.PathClassLoader;
import java.io.File;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.function.IntConsumer;

/** External steering controllers take priority; MODE always remains with the factory. */
final class LxSteeringInput implements ServiceConnection, AutoCloseable {
    static final int MODE = KeyEvent.KEYCODE_BUTTON_MODE;
    private static final String MANAGER = "com.geely.lib.oneosapi.IServiceManager";
    private static final String INPUT = "com.geely.lib.oneosapi.input.IInputManager";
    private static final String LISTENER = "com.geely.lib.oneosapi.input.IInputListener";
    private static final int[] ALL_KEYS = {85, 87, 88, 200085, 200087, 200088, 210005, 210006};
    private static final long DUPLICATE_WINDOW_MS = 220;
    private static final String[] XUI_JARS = {"ecarx.adaptapi.jar", "ecarx.xui.adaptapi.jar", "ecarx.car.jar", "autolink.adapterservice.jar"};
    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final HandlerThread ownerThread = new HandlerThread("lx-steering-owner");
    private final Handler ownerWorker;
    private final IntConsumer transport;
    private final Set<Integer> owned = new HashSet<>();
    private final HashMap<Integer, Delivery> lastDeliveries = new HashMap<>();
    private final HashMap<Integer, EnumSet<Origin>> pressed = new HashMap<>();
    private final HashMap<Integer, EnumSet<Origin>> pairedOrigins = new HashMap<>();
    private final InputListener listener = new InputListener();
    private final Runnable ownerWatch = this::syncOwnership;
    private IBinder input;
    private Object xui, xuiCallback;
    private Method xuiRequest, xuiRelease;
    private boolean registered, bound;
    private boolean requestedEnabled;
    private volatile String externalOwner;
    private boolean checkingOwner;
    private volatile boolean xuiRequested;
    private volatile boolean transportEnabled;
    private volatile boolean closed;

    private enum Origin { ONEOS_RAW, ONEOS_SHORT, XUI, MEDIA_SESSION, ACTIVITY }

    private static final class Delivery {
        final long time;
        final EnumSet<Origin> origins;

        Delivery(long time, Origin origin) {
            this.time = time;
            this.origins = EnumSet.of(origin);
        }
    }

    LxSteeringInput(Context context, IntConsumer transport) {
        this.context = context.getApplicationContext();
        this.transport = transport;
        ownerThread.start();
        ownerWorker = new Handler(ownerThread.getLooper());
    }

    void start() {
        if (closed || !transportEnabled) return;
        String model = (Build.MODEL + " " + Build.DEVICE + " " + Build.PRODUCT).toLowerCase(Locale.ROOT);
        boolean xuiModel = model.contains("g636") || model.contains("fx11_low") || model.contains("galaxy l6");
        if (xuiModel && startXui()) return;
        try {
            bound = context.bindService(new Intent().setClassName("com.geely.service.oneosapi",
                    "com.geely.service.oneosapi.OneOSApiService"), this, Context.BIND_AUTO_CREATE);
        } catch (RuntimeException error) {
            android.util.Log.d("LXSteering", "OneOS input unavailable", error);
        }
        if (!bound && !xuiModel) startXui();
    }

    void setTransportEnabled(boolean enabled) {
        main.post(() -> {
            if (closed) return;
            requestedEnabled = enabled;
            if (enabled) syncOwnership();
            else { main.removeCallbacks(ownerWatch); applyOwnership(externalOwner); }
        });
    }

    private String queryExternalController() {
        // These resident services can receive steering keys with LX in either foreground or background.
        // Their private mapping settings are not public: an enabled, non-stopped controller takes priority.
        for (String name : new String[]{"com.geely.desktop.vehicle.bridge/VehicleBridgeService",
                "com.geely.desktop/VehicleVoiceService"}) {
            String[] parts = name.split("/");
            try {
                ServiceInfo service = context.getPackageManager().getServiceInfo(
                        new ComponentName(parts[0], parts[0] + "." + parts[1]), 0);
                ApplicationInfo app = service.applicationInfo;
                if (service.enabled && app.enabled && (app.flags & ApplicationInfo.FLAG_STOPPED) == 0) return parts[0];
            } catch (PackageManager.NameNotFoundException | RuntimeException ignored) { }
        }
        return null;
    }

    private void syncOwnership() {
        main.removeCallbacks(ownerWatch);
        if (closed || checkingOwner) return;
        checkingOwner = true;
        // PackageManager 的跨进程查询放到工作线程，方控和页面只读取最近结果。
        ownerWorker.post(() -> {
            String owner = queryExternalController();
            main.post(() -> {
                checkingOwner = false;
                if (closed) return;
                applyOwnership(owner);
                if (requestedEnabled) main.postDelayed(ownerWatch, 1000);
            });
        });
    }

    private void applyOwnership(String owner) {
        boolean enabled = requestedEnabled && owner == null;
        if (!java.util.Objects.equals(owner, externalOwner) || enabled != transportEnabled) {
            externalOwner = owner;
            transportEnabled = enabled;
            pressed.clear();
            pairedOrigins.clear();
            lastDeliveries.clear();
            android.util.Log.d("LXSteering", "hardware owner=" + (owner != null ? owner : enabled ? "lx" : "factory"));
            if (enabled && xui == null && !bound) start();
            if (registered) syncOneOsKeys();
            if (enabled && xuiCallback != null) requestXuiKeys();
            else releaseXuiWhenIdle();
        }
    }

    private boolean startXui() {
        StringBuilder paths = new StringBuilder();
        for (String name : XUI_JARS) {
            File jar = new File("/system/framework", name);
            if (!jar.canRead()) continue;
            if (paths.length() > 0) paths.append(File.pathSeparator);
            paths.append(jar);
        }
        ClassLoader parent = context.getClassLoader();
        ClassLoader loader = paths.length() == 0 ? parent : new PathClassLoader(paths.toString(), parent);
        try {
            Class<?> type = Class.forName("com.ecarx.xui.adaptapi.input.Input", true, loader);
            Class<?> callback = Class.forName("com.ecarx.xui.adaptapi.input.IKeyCallback", true, loader);
            xuiRequest = type.getMethod("requestKeysInterception", int[].class, callback);
            xuiRelease = type.getMethod("abandonKeysInterception", callback);
            xui = type.getMethod("create", Context.class).invoke(null, context);
            if (xui == null) return false;
            xuiCallback = Proxy.newProxyInstance(callback.getClassLoader(), new Class<?>[]{callback}, (proxy, method, args) -> {
                switch (method.getName()) {
                    case "equals": return proxy == args[0];
                    case "hashCode": return System.identityHashCode(proxy);
                    case "toString": return "LX media keys";
                    case "onKeyPressed":
                    case "onKeyReleased":
                        if (closed || !xuiRequested || args == null || !(args[0] instanceof Integer)) return false;
                        int key = mediaKey((Integer) args[0]);
                        if (!canDispatch(key)) return false;
                        long time = SystemClock.uptimeMillis();
                        int action = "onKeyPressed".equals(method.getName()) ? KeyEvent.ACTION_DOWN : KeyEvent.ACTION_UP;
                        main.post(() -> phase(key, Origin.XUI, action, time, false));
                        return true;
                    default: return false;
                }
            });
            try { type.getMethod("connect").invoke(xui); } catch (NoSuchMethodException ignored) { }
            requestXuiKeys();
            main.postDelayed(() -> { if (!closed && xuiCallback != null) requestXuiKeys(); }, 1800);
            return true;
        } catch (ReflectiveOperationException | RuntimeException | LinkageError error) {
            android.util.Log.d("LXSteering", "XUI input unavailable", error);
            xuiCallback = null;
            xui = null;
            return false;
        }
    }

    private void requestXuiKeys() {
        if (closed || !transportEnabled || externalOwner != null) return;
        try {
            // Firmware differs on whether the returned array reports accepted or unavailable keys.
            xuiRequest.invoke(xui, ALL_KEYS, xuiCallback);
            xuiRequested = true;
        } catch (ReflectiveOperationException | RuntimeException error) {
            android.util.Log.d("LXSteering", "XUI key request failed", error);
        }
    }

    private void releaseXuiWhenIdle() {
        if (closed || transportEnabled || !xuiRequested) return;
        try {
            if (Boolean.TRUE.equals(xuiRelease.invoke(xui, xuiCallback))) {
                xuiRequested = false;
                return;
            }
        } catch (ReflectiveOperationException | RuntimeException ignored) { }
        main.postDelayed(this::releaseXuiWhenIdle, 1000);
    }

    boolean handleMediaSessionKey(KeyEvent event) {
        return handleKey(event, Origin.MEDIA_SESSION);
    }

    boolean handleActivityKey(KeyEvent event) {
        return handleKey(event, Origin.ACTIVITY);
    }

    private boolean handleKey(KeyEvent event, Origin origin) {
        int key = mediaKey(event.getKeyCode());
        if (closed || !isTransportKey(key)) return false;
        if (externalOwner != null) {
            // Consume raw hardware copies, including factory-session copies. Explicit AMS commands stay usable.
            if (event.getRepeatCount() == 0) {
                long time = event.getEventTime() > 0 ? event.getEventTime() : SystemClock.uptimeMillis();
                main.post(() -> phase(key, origin, event.getAction(), time, event.isCanceled()));
            }
            return true;
        }
        if (!canDispatch(key)) return false;
        if (event.getRepeatCount() == 0) {
            long time = event.getEventTime() > 0 ? event.getEventTime() : SystemClock.uptimeMillis();
            main.post(() -> phase(key, origin, event.getAction(), time, event.isCanceled()));
        }
        return true;
    }

    private static boolean isTransportKey(int key) {
        return key == 85 || key == 87 || key == 88;
    }

    private boolean canDispatch(int key) {
        return !closed && transportEnabled && isTransportKey(key);
    }

    private void phase(int key, Origin source, int action, long time, boolean canceled) {
        if (closed || !requestedEnabled || !isTransportKey(key)) return;
        ownerWorker.post(() -> {
            String owner = queryExternalController();
            main.post(() -> {
                if (closed) return;
                applyOwnership(owner);
                phaseWithOwner(key, source, action, time, canceled);
            });
        });
    }

    private void phaseWithOwner(int key, Origin source, int action, long time, boolean canceled) {
        if (!canDispatch(key)) return;
        if (externalOwner != null) {
            syncOwnership();
            return;
        }
        EnumSet<Origin> down = pressed.computeIfAbsent(key, ignored -> EnumSet.noneOf(Origin.class));
        EnumSet<Origin> paired = pairedOrigins.computeIfAbsent(key, ignored -> EnumSet.noneOf(Origin.class));
        if (action == KeyEvent.ACTION_DOWN) {
            paired.add(source);
            down.add(source);
            return;
        }
        if (action != KeyEvent.ACTION_UP) return;
        boolean hadDown = down.remove(source);
        if (canceled || (paired.contains(source) && !hadDown)) return;
        Delivery last = lastDeliveries.get(key);
        // Paired presses remain responsive; release-only firmware and copies from other routes are coalesced.
        if (last != null && Math.abs(time - last.time) <= DUPLICATE_WINDOW_MS
                && (!hadDown || last.origins.add(source))) return;
        lastDeliveries.put(key, new Delivery(time, source));
        android.util.Log.d("LXSteering", source + " released media key " + key);
        transport.accept(key);
    }

    @Override public void onServiceConnected(ComponentName name, IBinder manager) {
        if (closed) return;
        input = call(manager, MANAGER, 2, request -> request.writeInt(8), Parcel::readStrongBinder);
        registered = Boolean.TRUE.equals(call(input, INPUT, 3, request -> {
            request.writeStrongBinder(listener);
            request.writeString(context.getPackageName());
            request.writeIntArray(ALL_KEYS);
        }, reply -> true));
        if (registered) syncOneOsKeys();
        else onNullBinding(name);
    }

    @Override public void onNullBinding(ComponentName name) {
        if (closed || !bound) return;
        context.unbindService(this);
        bound = false;
        input = null;
        startXui();
    }

    private void syncOneOsKeys() {
        boolean needed = transportEnabled && externalOwner == null;
        for (int key : ALL_KEYS) {
            if (needed && !owned.contains(key) && keyOperation(1, key)) owned.add(key);
            if (!needed && owned.contains(key) && keyOperation(2, key)) owned.remove(key);
        }
    }

    @Override public void onServiceDisconnected(ComponentName name) {
        input = null;
        registered = false;
        owned.clear();
    }

    @Override public void onBindingDied(ComponentName name) {
        onServiceDisconnected(name);
        if (bound) {
            context.unbindService(this);
            bound = false;
        }
        if (!closed) main.postDelayed(() -> { if (!closed) start(); }, 1000);
    }

    private boolean keyOperation(int operation, int key) {
        return Boolean.TRUE.equals(call(input, INPUT, operation, request -> {
            request.writeInt(key);
            request.writeString(context.getPackageName());
        }, reply -> reply.readInt() != 0));
    }

    @Override public void close() {
        closed = true;
        main.removeCallbacks(ownerWatch);
        ownerWorker.removeCallbacksAndMessages(null);
        ownerThread.quitSafely();
        release();
    }

    private void release() {
        if (xuiRequested) {
            try {
                if (!Boolean.TRUE.equals(xuiRelease.invoke(xui, xuiCallback))) {
                    main.postDelayed(this::release, 1000);
                    return;
                }
            } catch (ReflectiveOperationException | RuntimeException ignored) { }
            xuiRequested = false;
        }
        xuiCallback = null;
        xui = null;
        for (int key : new HashSet<>(owned)) if (keyOperation(2, key)) owned.remove(key);
        if (!owned.isEmpty() && input != null && input.isBinderAlive()) {
            main.postDelayed(this::release, 1000);
            return;
        }
        if (registered && input != null) call(input, INPUT, 4, request -> {
            request.writeStrongBinder(listener);
            request.writeString(context.getPackageName());
        }, reply -> true);
        if (bound) {
            context.unbindService(this);
            bound = false;
        }
        input = null;
        registered = false;
        owned.clear();
    }

    private final class InputListener extends Binder implements IInterface {
        InputListener() { attachInterface(this, LISTENER); }
        @Override public IBinder asBinder() { return this; }

        @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) throws RemoteException {
            if (code < 1 || code > 6) return super.onTransact(code, data, reply, flags);
            data.enforceInterface(LISTENER);
            int key = data.readInt();
            int action = code == 1 ? data.readInt() : -1;
            long time = SystemClock.uptimeMillis();
            main.post(() -> {
                int canonical = mediaKey(key);
                if (closed || !transportEnabled
                        || (!owned.contains(key) && !owned.contains(canonical))) return;
                if (code == 1) {
                    phase(canonical, Origin.ONEOS_RAW, action, time, false);
                } else if (code == 2) {
                    phase(canonical, Origin.ONEOS_SHORT, KeyEvent.ACTION_UP, time, false);
                }
            });
            if (reply != null) reply.writeNoException();
            return true;
        }
    }

    private static int mediaKey(int key) {
        if (key == 200110 || key == 210004) return MODE;
        if (key == 200085) return 85;
        if (key == 200087 || key == 210005) return 87;
        if (key == 200088 || key == 210006) return 88;
        return key;
    }

    private interface Read<T> { T read(Parcel reply); }
    private interface Write { void write(Parcel request); }

    private static <T> T call(IBinder binder, String descriptor, int code, Write write, Read<T> read) {
        if (binder == null) return null;
        Parcel request = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            request.writeInterfaceToken(descriptor);
            write.write(request);
            if (!binder.transact(code, request, reply, 0)) return null;
            reply.readException();
            return read.read(reply);
        } catch (RemoteException | RuntimeException error) {
            return null;
        } finally {
            reply.recycle();
            request.recycle();
        }
    }
}
