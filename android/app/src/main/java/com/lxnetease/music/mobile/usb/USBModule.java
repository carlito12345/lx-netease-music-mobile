package com.lxnetease.music.mobile.usb;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Environment;
import android.os.Build;
import android.os.FileObserver;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

public class USBModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext reactContext;
  private boolean isListening = false;
  private final ExecutorService watchWorker = Executors.newSingleThreadExecutor();
  private final HashMap<String, FileObserver> musicObservers = new HashMap<>();
  private Set<String> musicRoots = new HashSet<>();
  private volatile boolean closed;
  private static final int MUSIC_EVENTS = FileObserver.CLOSE_WRITE | FileObserver.CREATE
      | FileObserver.DELETE | FileObserver.MOVED_FROM | FileObserver.MOVED_TO
      | FileObserver.DELETE_SELF | FileObserver.MOVE_SELF;

  @ReactMethod
  public void watchMusicDirectories(ReadableArray paths, boolean force, Promise promise) {
    Set<String> roots = new HashSet<>();
    for (int i = 0; i < paths.size(); i++) {
      if (paths.getType(i) != ReadableType.String) continue;
      String path = paths.getString(i);
      if (path != null && path.startsWith("/")) roots.add(path);
    }
    if (closed) { promise.resolve(false); return; }
    if (!enqueueWatch(() -> {
      if (closed) { promise.resolve(false); return; }
      try {
        boolean intact = !force && roots.equals(musicRoots);
        for (String root : roots) if (new File(root).isDirectory() && !musicObservers.containsKey(root)) intact = false;
        if (!intact) {
          for (FileObserver observer : musicObservers.values()) observer.stopWatching();
          musicObservers.clear();
          musicRoots = roots;
          for (String root : roots) observeTree(new File(root));
          Log.d("LocalMusicWatch", "watching directories=" + musicObservers.size());
        }
        promise.resolve(true);
      } catch (Exception error) { promise.reject("MUSIC_WATCH", error); }
    })) promise.resolve(false);
  }

  private boolean enqueueWatch(Runnable action) {
    if (closed) return false;
    try { watchWorker.execute(action); return true; }
    catch (RejectedExecutionException ignored) { return false; }
  }

  private void observeTree(File root) throws Exception {
    ArrayDeque<File> pending = new ArrayDeque<>();
    Set<String> visited = new HashSet<>();
    pending.add(root);
    while (!pending.isEmpty() && !closed) {
      File directory = pending.removeFirst();
      if (!directory.isDirectory() || !visited.add(directory.getCanonicalPath())) continue;
      String path = directory.getAbsolutePath();
      if (musicObservers.containsKey(path)) continue;
      FileObserver observer = new FileObserver(path, MUSIC_EVENTS) {
        @Override public void onEvent(int event, String name) {
          if (closed) return;
          int kind = event & FileObserver.ALL_EVENTS;
          String changed = name == null ? path : new File(path, name).getAbsolutePath();
          boolean folder = name == null || (event & 0x40000000) != 0;
          if (kind == FileObserver.CREATE && !folder) return; // Wait for CLOSE_WRITE, not a partially copied file.
          enqueueWatch(() -> {
            if (closed || musicObservers.get(path) != this) return;
            try {
              if (folder) {
                if ((kind & (FileObserver.DELETE | FileObserver.MOVED_FROM | FileObserver.DELETE_SELF | FileObserver.MOVE_SELF)) != 0) {
                  for (String key : new HashSet<>(musicObservers.keySet())) {
                    if (key.equals(changed) || key.startsWith(changed + "/")) musicObservers.remove(key).stopWatching();
                  }
                } else observeTree(new File(changed));
              }
              WritableMap value = Arguments.createMap();
              value.putString("path", changed);
              sendEvent("onLocalMusicFilesChanged", value);
            } catch (Exception error) { Log.d("LocalMusicWatch", "Directory changed during observation", error); }
          });
        }
      };
      observer.startWatching();
      musicObservers.put(path, observer);
      File[] children = directory.listFiles();
      if (children != null) for (File child : children) if (child.isDirectory()) pending.add(child);
    }
  }

  @Override public void invalidate() {
    if (closed) return;
    closed = true;
    if (isListening) {
      try { reactContext.unregisterReceiver(usbReceiver); } catch (RuntimeException ignored) { }
      isListening = false;
    }
    watchWorker.execute(() -> {
      for (FileObserver observer : musicObservers.values()) observer.stopWatching();
      musicObservers.clear();
    });
    watchWorker.shutdown();
    super.invalidate();
  }

  USBModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
  }

  @Override
  public String getName() {
    return "USBModule";
  }

  @ReactMethod
  public void startListening(Promise promise) {
    if (isListening) {
      promise.resolve(true);
      return;
    }
    try {
      IntentFilter filter = new IntentFilter();
      filter.addAction(Intent.ACTION_MEDIA_MOUNTED);
      filter.addAction(Intent.ACTION_MEDIA_UNMOUNTED);
      filter.addAction(Intent.ACTION_MEDIA_EJECT);
      filter.addDataScheme("file");
      reactContext.registerReceiver(usbReceiver, filter);
      isListening = true;
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("USB_ERROR", e.getMessage());
    }
  }

  @ReactMethod
  public void stopListening(Promise promise) {
    try {
      if (isListening) {
        reactContext.unregisterReceiver(usbReceiver);
        isListening = false;
      }
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("USB_ERROR", e.getMessage());
    }
  }

  @ReactMethod
  public void getExternalStoragePaths(Promise promise) {
    try {
      WritableArray paths = Arguments.createArray();
      StorageManager storageManager = (StorageManager) reactContext.getSystemService(Context.STORAGE_SERVICE);
      if (storageManager != null) {
        List<StorageVolume> volumes = storageManager.getStorageVolumes();
        for (StorageVolume volume : volumes) {
          try {
            if (!volume.isRemovable()) continue;
            String state = volume.getState();
            if (!Environment.MEDIA_MOUNTED.equals(state) && !Environment.MEDIA_MOUNTED_READ_ONLY.equals(state)) continue;
            File volumeFile = Build.VERSION.SDK_INT >= 30 ? volume.getDirectory()
                : volume.getUuid() == null ? null : new File("/storage", volume.getUuid());
            if (volumeFile != null && !volumeFile.getAbsolutePath().startsWith("/emulated/")
                && !volumeFile.getAbsolutePath().equals(Environment.getExternalStorageDirectory().getAbsolutePath())) {
              paths.pushString(volumeFile.getAbsolutePath());
            }
          } catch (Exception | LinkageError e) {}
        }
      }
      // Prefer the platform's public path to alternate mounts of the same drive.
      if (paths.size() > 0) { promise.resolve(paths); return; }
      // Fallback: check common mount points
      String[] mountPoints = {"/mnt/media_rw", "/storage", "/mnt/usb"};
      for (String base : mountPoints) {
        File dir = new File(base);
        if (dir.exists() && dir.isDirectory() && !isPrimaryStorage(dir)) {
          if (base.equals("/mnt/usb") && !isInPaths(paths, base)) paths.pushString(base);
          File[] children = dir.listFiles();
          if (children == null) continue;
          for (File f : children) {
            String p = f.getAbsolutePath();
            if (!p.contains("emulated") && !p.contains("self") && f.isDirectory() && !isPrimaryStorage(f)) {
              if (!isInPaths(paths, p)) {
                paths.pushString(p);
              }
            }
          }
        }
      }
      promise.resolve(paths);
    } catch (Exception | LinkageError e) {
      promise.reject("USB_ERROR", e.getMessage());
    }
  }

  private boolean isPrimaryStorage(File directory) {
    try {
      String path = directory.getCanonicalPath();
      String primary = Environment.getExternalStorageDirectory().getCanonicalPath();
      return path.equals(primary) || path.startsWith(primary + File.separator);
    } catch (Exception error) { return true; }
  }

  private boolean isInPaths(WritableArray paths, String path) {
    for (int i = 0; i < paths.size(); i++) {
      String root = paths.getString(i);
      if (root != null && (path.equals(root) || path.startsWith(root + "/"))) return true;
    }
    return false;
  }

  private final BroadcastReceiver usbReceiver = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      String action = intent.getAction();
      String path = intent.getData() != null ? intent.getData().getPath() : "";

      WritableMap params = Arguments.createMap();
      params.putString("action", action);
      params.putString("path", path);

      if (Intent.ACTION_MEDIA_MOUNTED.equals(action)) {
        Log.d("[USB]", "Mounted: " + path);
        sendEvent("onUSBMounted", params);
      } else if (Intent.ACTION_MEDIA_UNMOUNTED.equals(action) || Intent.ACTION_MEDIA_EJECT.equals(action)) {
        Log.d("[USB]", "Unmounted: " + path);
        sendEvent("onUSBUnmounted", params);
      }
    }
  };

  private void sendEvent(String eventName, WritableMap params) {
    if (reactContext.hasActiveReactInstance()) {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit(eventName, params);
    }
  }

  @ReactMethod
  public void addListener(String eventName) {}
  @ReactMethod
  public void removeListeners(Integer count) {}
}
