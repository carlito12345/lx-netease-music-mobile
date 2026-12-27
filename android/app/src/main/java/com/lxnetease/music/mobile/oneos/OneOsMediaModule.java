package com.lxnetease.music.mobile.oneos;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.Binder;
import android.os.Parcel;
import android.os.Process;
import android.os.RemoteException;
import android.os.SystemClock;
import android.graphics.Bitmap;
import android.util.Base64;
import android.util.Log;

import com.guichaguri.trackplayer.service.MusicManager;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.PromiseImpl;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.FutureTask;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.io.ByteArrayOutputStream;
import java.util.Objects;

/** OneOS MediaCenter wire contract verified against the G636 firmware. */
public final class OneOsMediaModule extends ReactContextBaseJavaModule {
  private static final ComponentName SERVICE = new ComponentName(
      "com.geely.mediacenterservice", "com.geely.mediacenterservice.MainService");
  private static final String BIND_ACTION = "android.intent.action.GEELY_MEDIACENTER_SERVICE";
  private static final String CENTER = "com.geely.lib.oneosapi.mediacenter.IMediaCenter";
  private static final String SOURCE_LISTENER = "com.geely.lib.oneosapi.mediacenter.listener.ISourceStateListener";
  private static final String MUSIC = "com.geely.lib.oneosapi.mediacenter.IMusicManager";
  private static final String RADIO = "com.geely.lib.oneosapi.mediacenter.IRadioManager";
  private static final int GET_SOURCE = 1;
  private static final int REQUEST_SOURCE = 3;
  private static final int ADD_SOURCE_LISTENER = 4;
  private static final int GET_MUSIC_MANAGER = 5;
  private static final int GET_RADIO_MANAGER = 6;
  private static final int IS_REAR_AUDIO_SOURCE = 10;
  private static final int MUSIC_STATE = 15;
  private static final int MUSIC_METADATA = 17;
  private static final int MUSIC_POSITION = 16;
  private static final int MUSIC_SEEK = 8;
  private static final int MUSIC_QUEUE = 11;
  private static final int MUSIC_DEVICES = 18;
  private static final int USB_SCAN_PATH = 22;
  private static final int USB_PATH_FILES = 23;
  private static final int BT_CONNECTED_DEVICE = 29;
  private static final int MUSIC_PLAY_ITEM = 3;
  private static final int RADIO_SET_BAND = 3;
  private static final int RADIO_TUNE = 4;
  private static final int RADIO_SCAN = 6;
  private static final int RADIO_STOP_SCAN = 7;
  private static final int RADIO_SCAN_LIST = 14;
  private static final int RADIO_PRESETS = 16;
  private static final int RADIO_SAVE_PRESET = 20;
  private static final int RADIO_TUNE_PRESET = 31;
  private static final int RADIO_BAND = 12;
  private static final int RADIO_FREQUENCY = 13;
  private static final int RADIO_STATE = 21;
  private static final int RADIO_STATION = 30;
  private static final int RADIO_PLAYING = 0x1001;
  private static final int RADIO_SCANNING = 0x4000;
  private static final int USB = 1;
  private static final int BLUETOOTH = 2;
  private static final int TUNER = 3;
  private static final int NETWORK_RADIO = 6;
  private static final int APP_SOURCE_UNKNOWN = 0;

  private enum Command {
    PLAY(4, 18), PAUSE(5, 19), PREVIOUS(6, 5), NEXT(7, 5);

    final int music;
    final int radio;

    Command(int music, int radio) {
      this.music = music;
      this.radio = radio;
    }
  }

  private final ReactApplicationContext context;
  private final OneOsMediaProfile profile;
  private final OneOsMediaSession mirror;
  private static final ThreadLocal<Long> deadline = new ThreadLocal<>();
  private final ThreadPoolExecutor worker = queue();
  private final ThreadPoolExecutor queries = queue();
  private final ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
  private volatile IBinder sourceListenerCenter;
  private final Binder sourceListener = new Binder() {
    { attachInterface(null, SOURCE_LISTENER); }

    @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) throws RemoteException {
      if (code < 1 || code > 3) return super.onTransact(code, data, reply, flags);
      data.enforceInterface(SOURCE_LISTENER);
      if (code == 1 && center != null && center == sourceListenerCenter) {
        int selected = data.readInt();
        data.readInt(); // appSource, from the verified ISourceStateListener contract.
        if (selected == USB || selected == BLUETOOTH || selected == TUNER || selected == NETWORK_RADIO) {
          MusicManager.onLxFactorySourceSelected();
        }
        emitSourceChanged();
      }
      if (reply != null) reply.writeNoException();
      return true;
    }
  };
  private Connection connection;
  private volatile IBinder center;
  private volatile boolean closed;
  private volatile String connectionIssue = "正在连接原车媒体中心…";
  private String artworkKey;
  private String artworkData;
  private IBinder probedTunerCenter;
  private long nextTunerProbe;
  private boolean tunerResponds;
  private IBinder fileFormatCenter;
  private Boolean domesticFiles;
  private IBinder trackFormatCenter;
  private Boolean domesticTracks;
  OneOsMediaModule(ReactApplicationContext context) {
    super(context);
    this.context = context;
    this.profile = new OneOsMediaProfile(context);
    this.mirror = findService() == null ? null : new OneOsMediaSession(context, (source, command) ->
        control(source, command, new PromiseImpl(args -> {}, args ->
            Log.w("LxOneOsSession", "Factory transport request was not accepted"))));
  }

  @Override
  public String getName() {
    return "OneOsMediaBridge";
  }

  @Override
  public java.util.Map<String, Object> getConstants() {
    return java.util.Collections.singletonMap("available", findService() != null);
  }

  private ComponentName findService() {
    try {
      PackageManager packages = context.getPackageManager();
      packages.getApplicationInfo(SERVICE.getPackageName(), 0);
      ResolveInfo resolved = packages.resolveService(new Intent(BIND_ACTION).setPackage(SERVICE.getPackageName()), 0);
      ServiceInfo service = resolved != null && resolved.serviceInfo != null ? resolved.serviceInfo
          : packages.getServiceInfo(SERVICE, PackageManager.MATCH_DISABLED_COMPONENTS);
      if (!service.enabled || !service.applicationInfo.enabled) {
        connectionIssue = "原车媒体服务已停用，请在系统设置中启用后重试";
      } else if (!service.exported) {
        connectionIssue = "原车媒体服务未开放给其他应用";
      } else if (service.permission != null && context.checkPermission(
          service.permission, Process.myPid(), Process.myUid()) != PackageManager.PERMISSION_GRANTED) {
        connectionIssue = "原车媒体服务需要系统权限 " + service.permission;
      } else {
        return new ComponentName(service.packageName, service.name);
      }
    } catch (PackageManager.NameNotFoundException e) {
      connectionIssue = "未找到原车媒体中心，当前固件可能使用其他媒体服务";
    } catch (SecurityException e) {
      connectionIssue = "系统拒绝访问原车媒体中心";
    }
    return null;
  }

  @ReactMethod
  public void setListening(boolean enabled) {
    UiThreadUtil.runOnUiThread(() -> {
      if (!enabled || closed) {
        disconnect();
      } else if (connection == null) {
        ComponentName service = findService();
        if (service == null) return;
        connectionIssue = "正在连接原车媒体中心…";
        Connection candidate = new Connection();
        connection = candidate;
        try {
          Intent intent = new Intent(BIND_ACTION).setComponent(service);
          if (!context.bindService(intent, candidate, Context.BIND_AUTO_CREATE)) {
            disconnect();
            connectionIssue = "原车媒体服务未接受连接，请重试";
          }
        } catch (SecurityException e) {
          disconnect();
          connectionIssue = "系统拒绝绑定原车媒体服务";
        }
      }
    });
  }

  private final class Connection implements ServiceConnection {
    @Override
    public void onServiceConnected(ComponentName name, IBinder binder) {
      if (connection != this || closed) return;
      center = binder;
      observeSource(binder);
      emitSourceChanged();
    }

    @Override
    public void onServiceDisconnected(ComponentName name) {
      if (connection == this) {
        center = null;
        connectionIssue = "原车媒体服务连接中断，正在等待重连";
      }
    }

    @Override
    public void onBindingDied(ComponentName name) {
      if (connection == this) {
        disconnect();
        connectionIssue = "原车媒体服务已更新，请重新连接";
      }
    }

    @Override
    public void onNullBinding(ComponentName name) {
      if (connection == this) {
        disconnect();
        connectionIssue = "原车媒体服务未提供控制接口";
      }
    }
  }

  private void observeSource(IBinder binder) {
    try {
      queries.execute(() -> {
        if (closed || center != binder || sourceListenerCenter == binder) return;
        try {
          requireInterface(binder, CENTER);
          callWithPayload(binder, CENTER, ADD_SOURCE_LISTENER,
              request -> request.writeStrongBinder(sourceListener), reply -> null);
          sourceListenerCenter = binder;
        } catch (RemoteException | RuntimeException ignored) {
          // Older media centers are read through the existing snapshot poll.
        }
      });
    } catch (RejectedExecutionException ignored) { }
  }

  private void emitSourceChanged() {
    if (!closed && context.hasActiveReactInstance()) {
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
          .emit("lx-oneos-source-changed", null);
    }
  }

  private void disconnect() {
    Connection previous = connection;
    connection = null;
    center = null;
    if (mirror != null) mirror.submit(null);
    if (previous != null) {
      try {
        context.unbindService(previous);
      } catch (IllegalArgumentException ignored) {
        // A failed bind can leave no registered connection.
      }
    }
  }

  @ReactMethod
  public void snapshot(Promise promise) {
    run(queries, promise, () -> {
      IBinder binder = center;
      if (binder == null || !binder.isBinderAlive()) {
        WritableMap disconnected = Arguments.createMap();
        disconnected.putInt("source", 0);
        disconnected.putBoolean("connected", false);
        disconnected.putBoolean("lxOwnsTransport", MusicManager.isLxTransportOwner());
        disconnected.putDouble("lxOwnerRevision", MusicManager.getLxOwnerRevision());
        disconnected.putString("message", connectionIssue);
        profile.write(disconnected, false, false);
        if (mirror != null) mirror.submit(Arguments.toBundle(disconnected));
        return disconnected;
      }
      requireInterface(binder, CENTER);
      int source = call(binder, CENTER, GET_SOURCE, Parcel::readInt);
      WritableMap state = Arguments.createMap();
      state.putBoolean("connected", true);
      state.putInt("source", isMediaSource(source) ? source : 0);
      profile.write(state, source == TUNER || hasTuner(binder), source == NETWORK_RADIO);
      if (isMediaSource(source)) {
        try {
          if (source == TUNER) readRadio(manager(binder, true), state);
          else readMusic(manager(binder, false), source, state);
          state.putBoolean("controlsAvailable", true);
        } catch (RemoteException | IllegalStateException | SecurityException e) {
          // An unavailable source must not prevent switching to another one.
          state.putBoolean("controlsAvailable", false);
        }
      }
      // MODE can change the source while metadata is being read.
      if (center != binder || call(binder, CENTER, GET_SOURCE, Parcel::readInt) != source) return null;
      state.putBoolean("lxOwnsTransport", MusicManager.isLxTransportOwner());
      state.putDouble("lxOwnerRevision", MusicManager.getLxOwnerRevision());
      if (mirror != null) mirror.submit(Arguments.toBundle(state));
      return state;
    });
  }

  // Handover must not wait for artwork, directory scans or station metadata.
  @ReactMethod
  public void playbackState(Promise promise) {
    run(promise, () -> {
      IBinder binder = center;
      requireInterface(binder, CENTER);
      int source = call(binder, CENTER, GET_SOURCE, Parcel::readInt);
      WritableMap state = Arguments.createMap();
      state.putBoolean("connected", true);
      state.putInt("source", isMediaSource(source) ? source : 0);
      if (isMediaSource(source)) {
        IBinder player = manager(binder, source == TUNER);
        int status = source == TUNER ? call(player, RADIO, RADIO_STATE, Parcel::readInt)
            : call(player, MUSIC, MUSIC_STATE, Parcel::readInt, source);
        if (source == TUNER ? status > 0 : status >= 0 && status <= 2) {
          state.putBoolean("playing", source == TUNER ? status == RADIO_PLAYING : status == 0);
        }
        state.putBoolean("controlsAvailable", true);
      }
      if (center != binder || call(binder, CENTER, GET_SOURCE, Parcel::readInt) != source) return null;
      return state;
    });
  }

  private void modeSources(Promise promise) {
    run(queries, promise, () -> {
      IBinder binder = center;
      requireInterface(binder, CENTER);
      WritableArray sources = Arguments.createArray();
      try {
        IBinder music = manager(binder, false);
        if (hasModeDevice(music, USB, MUSIC_DEVICES)) sources.pushInt(USB);
        if (hasModeDevice(music, BLUETOOTH, BT_CONNECTED_DEVICE)) sources.pushInt(BLUETOOTH);
      } catch (RemoteException | IllegalStateException | SecurityException ignored) {
        // The tuner can work even when the music manager is unavailable.
      }
      int current = call(binder, CENTER, GET_SOURCE, Parcel::readInt);
      WritableMap capabilities = Arguments.createMap();
      profile.write(capabilities, current == TUNER || hasTuner(binder), current == NETWORK_RADIO);
      if (capabilities.getBoolean("tuner")) sources.pushInt(TUNER);
      if (capabilities.getBoolean("networkRadio")) sources.pushInt(NETWORK_RADIO);
      return sources;
    });
  }

  private boolean hasModeDevice(IBinder music, int source, int operation) {
    try {
      return call(music, MUSIC, operation, reply -> reply.readInt() > 0, source);
    } catch (RemoteException | IllegalStateException | SecurityException ignored) {
      return false;
    }
  }

  private boolean hasTuner(IBinder binder) {
    long now = SystemClock.elapsedRealtime();
    if (probedTunerCenter != binder || now >= nextTunerProbe) {
      probedTunerCenter = binder;
      nextTunerProbe = now + 15_000;
      try {
        IBinder tuner = manager(binder, true);
        int band = call(tuner, RADIO, RADIO_BAND, Parcel::readInt);
        int frequency = call(tuner, RADIO, RADIO_FREQUENCY, Parcel::readInt);
        tunerResponds = band >= 0 && band <= 2 && frequency > 0;
      } catch (RemoteException | RuntimeException ignored) {
        tunerResponds = false;
      }
    }
    return tunerResponds;
  }

  private void openNetworkRadio(Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      try {
        Intent intent = profile.radioIntent();
        if (intent == null) throw new IllegalStateException("车机未提供可打开的网络电台");
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        promise.resolve(null);
      } catch (RuntimeException error) {
        promise.reject("ONEOS_NETWORK_RADIO", error);
      }
    });
  }

  private void readMusic(IBinder manager, int source, WritableMap state) throws RemoteException {
    int playback = call(manager, MUSIC, MUSIC_STATE, Parcel::readInt, source);
    if (playback >= 0 && playback <= 2) state.putBoolean("playing", playback == 0);
    call(manager, MUSIC, MUSIC_METADATA, reply -> {
      if (reply.readInt() != 0) {
        String id = reply.readString();
        String artist = reply.readString();
        String title = reply.readString();
        state.putString("id", id);
        state.putString("subtitle", artist);
        state.putString("title", title);
        state.putDouble("duration", Math.max(0L, reply.readLong()));
        String uri = reply.readString();
        if (source == USB && uri != null) state.putString("usbPath", uri);
        Bitmap bitmap = reply.readParcelable(Bitmap.class.getClassLoader());
        String key = source + ":" + id + ":" + title + ":" + artist;
        if (!Objects.equals(key, artworkKey)) {
          artworkKey = key;
          artworkData = null;
        }
        if (bitmap != null) {
          try {
            if (artworkData == null) artworkData = encodeArtwork(bitmap);
          } finally {
            bitmap.recycle();
          }
        }
        state.putString("artwork", artworkData);
      }
      return null;
    }, source);
    state.putDouble("position", Math.max(0L, call(manager, MUSIC, MUSIC_POSITION, Parcel::readLong, source)));
  }

  private static String encodeArtwork(Bitmap bitmap) {
    float scale = Math.min(1f, 384f / Math.max(bitmap.getWidth(), bitmap.getHeight()));
    Bitmap scaled = scale == 1 ? bitmap : Bitmap.createScaledBitmap(bitmap,
        Math.max(1, Math.round(bitmap.getWidth() * scale)), Math.max(1, Math.round(bitmap.getHeight() * scale)), true);
    try {
      ByteArrayOutputStream output = new ByteArrayOutputStream();
      return scaled.compress(Bitmap.CompressFormat.JPEG, 82, output)
          ? "data:image/jpeg;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP) : null;
    } finally {
      if (scaled != bitmap) scaled.recycle();
    }
  }

  private void seek(double position, Promise promise) {
    run(promise, () -> {
      if (!Double.isFinite(position) || position < 0) throw new IllegalArgumentException("播放进度无效");
      return callWithPayload(currentManager(USB), MUSIC, MUSIC_SEEK, request -> {
        request.writeInt(USB);
        request.writeLong((long) position);
      }, reply -> null);
    });
  }

  private void browse(int source, String view, String path, Promise promise) {
    run(queries, promise, () -> {
      if (source == TUNER) throw new IllegalArgumentException("请选择音乐音源");
      IBinder player = currentManager(source);
      switch (view) {
        case "queue":
          return readQueue(player, source);
        case "devices":
          if (source != USB) break;
          return call(player, MUSIC, MUSIC_DEVICES, reply -> readList(reply, OneOsMediaModule::readDevice), source);
        case "folder":
          if (source != USB) break;
          if (path != null) {
            if (!path.startsWith("/") || path.length() > 4096) throw new IllegalArgumentException("U 盘路径无效");
            callWithPayload(player, MUSIC, USB_SCAN_PATH, request -> {
              request.writeInt(source);
              request.writeString(path);
            }, reply -> null);
          }
          IBinder binder = center;
          return call(player, MUSIC, USB_PATH_FILES, reply -> {
            if (fileFormatCenter != binder) {
              fileFormatCenter = binder;
              domesticFiles = null;
            }
            return readCompatibleMusicList(reply, false);
          }, source);
      }
      throw new IllegalArgumentException("车机未提供该曲库");
    });
  }

  private WritableArray readQueue(IBinder player, int source) throws RemoteException {
    IBinder binder = center;
    if (trackFormatCenter != binder) {
      trackFormatCenter = binder;
      domesticTracks = null;
    }
    return call(player, MUSIC, MUSIC_QUEUE, reply -> readCompatibleMusicList(reply, true), source);
  }

  private void playItem(int source, String id, String path, String title, String artist, double duration, Promise promise) {
    run(promise, () -> {
      if (source != USB && source != NETWORK_RADIO) throw new IllegalArgumentException("当前音源不支持从原车队列点播");
      if (source == USB && (path == null || !(path.startsWith("/") || path.startsWith("file://") || path.startsWith("content://")) || path.length() > 4096)) {
        throw new IllegalArgumentException("该 U 盘曲目没有可播放的路径");
      }
      if (source == NETWORK_RADIO) {
        try {
          if (id == null || Long.parseLong(id) <= 0) throw new NumberFormatException();
        } catch (NumberFormatException e) {
          throw new IllegalArgumentException("原车播放列表没有可用的电台编号");
        }
      }
      IBinder player = currentManager(source);
      Boolean trackLayout = trackFormatCenter == center ? domesticTracks : null;
      Boolean fileLayout = fileFormatCenter == center ? domesticFiles : null;
      boolean domestic = trackLayout != null ? trackLayout : source == USB && fileLayout != null ? fileLayout : profile.usesDomesticWidget();
      return callWithPayload(player, MUSIC, MUSIC_PLAY_ITEM, request -> {
        request.writeInt(source);
        request.writeInt(1);
        request.writeString(id);
        request.writeString(artist);
        request.writeString(title);
        request.writeLong(Math.max(0L, (long) duration));
        request.writeString(path);
        request.writeParcelable(null, 0);
        request.writeString(null);
        request.writeString(null);
        request.writeInt(source);
        for (int i = 0; i < (domestic ? 5 : 8); i++) request.writeInt(0);
      }, reply -> null);
    });
  }

  private void radioStations(boolean presets, Promise promise) {
    run(queries, promise, () -> call(currentManager(TUNER), RADIO, presets ? RADIO_PRESETS : RADIO_SCAN_LIST,
        reply -> readList(reply, OneOsMediaModule::readStation)));
  }

  private void tuneRadio(int band, int frequency, Promise promise) {
    run(promise, () -> {
      if ((band == 1 && (frequency < 87500 || frequency > 108000))
          || (band == 0 && (frequency < 520 || frequency > 1710))
          || (band != 0 && band != 1)) throw new IllegalArgumentException("频率超出当前波段");
      IBinder radio = currentManager(TUNER);
      if (call(radio, RADIO, RADIO_BAND, Parcel::readInt) != band) {
        throw new IllegalStateException("请先切换到对应波段");
      }
      radioCommand(radio, RADIO_TUNE, frequency);
      return null;
    });
  }

  private void radioBand(int band, Promise promise) {
    run(promise, () -> {
      if (band != 0 && band != 1) throw new IllegalArgumentException("不支持此收音机波段");
      radioCommand(currentManager(TUNER), RADIO_SET_BAND, band);
      return null;
    });
  }

  private void playRadioPreset(boolean presets, int band, int frequency, String selector, Promise promise) {
    run(promise, () -> {
      IBinder radio = currentManager(TUNER);
      Parcel station = Parcel.obtain();
      try {
        boolean found = call(radio, RADIO, presets ? RADIO_PRESETS : RADIO_SCAN_LIST, reply -> {
          int size = Math.min(reply.readInt(), 5000);
          for (int index = 0; index < size; index++) {
            if (reply.readInt() == 0) continue;
            int start = reply.dataPosition();
            int value = reply.readInt();
            int mode = reply.readInt();
            String candidate = readStationDetails(reply, null);
            if (value == frequency && mode == band && (band != 2 || Objects.equals(selector, candidate))) {
              station.appendFrom(reply, start, reply.dataPosition() - start);
              return true;
            }
          }
          return false;
        });
        if (!found) throw new IllegalStateException("电台列表已更新，请刷新后重试");
        int accepted = callWithPayload(radio, RADIO, RADIO_TUNE_PRESET, request -> {
          request.writeInt(1);
          request.appendFrom(station, 0, station.dataSize());
        }, Parcel::readInt);
        if (accepted == 0) throw new IllegalStateException("收音机未接受该电台");
      } finally {
        station.recycle();
      }
      return null;
    });
  }

  private void scanRadio(boolean start, Promise promise) {
    run(promise, () -> {
      radioCommand(currentManager(TUNER), start ? RADIO_SCAN : RADIO_STOP_SCAN);
      return null;
    });
  }

  private void saveRadioPreset(int band, int frequency, boolean remove, Promise promise) {
    run(promise, () -> {
      IBinder radio = currentManager(TUNER);
      // Forward the factory station record so RDS fields and station identity are preserved.
      Parcel station = Parcel.obtain();
      try {
        boolean found = call(radio, RADIO, RADIO_STATION, reply -> {
          if (reply.readInt() == 0) return false;
          int start = reply.dataPosition();
          if (reply.readInt() != frequency || reply.readInt() != band) return false;
          station.appendFrom(reply, start, reply.dataSize() - start);
          return true;
        }, band);
        if (!found) throw new IllegalStateException("车机尚未确认当前电台，请稍后重试");
        int accepted = callWithPayload(radio, RADIO, RADIO_SAVE_PRESET, request -> {
          request.writeInt(1);
          request.appendFrom(station, 0, station.dataSize());
          request.writeInt(remove ? 1 : 0);
        }, Parcel::readInt);
        if (accepted == 0) throw new IllegalStateException("车机未保存电台预设");
      } finally {
        station.recycle();
      }
      return null;
    });
  }

  private static WritableArray readList(Parcel reply, ReadReply<WritableMap> item) {
    WritableArray items = Arguments.createArray();
    int size = Math.min(reply.readInt(), 5000);
    for (int index = 0; index < size; index++) {
      if (reply.readInt() != 0) items.pushMap(item.read(reply));
    }
    return items;
  }

  // Both firmware families share the transaction codes but use different typed-list parcels.
  private WritableArray readCompatibleMusicList(Parcel reply, boolean tracks) {
    int start = reply.dataPosition();
    Boolean known = tracks ? domesticTracks : domesticFiles;
    boolean domestic = known != null ? known : profile.usesDomesticWidget();
    WritableArray result;
    try {
      result = readMusicList(reply, tracks, domestic);
    } catch (RuntimeException mismatch) {
      reply.setDataPosition(start);
      domestic = !domestic;
      result = readMusicList(reply, tracks, domestic);
    }
    if (result.size() > 0) {
      if (tracks) domesticTracks = domestic;
      else domesticFiles = domestic;
    }
    return result;
  }

  private static WritableArray readMusicList(Parcel reply, boolean tracks, boolean domestic) {
    WritableArray items = Arguments.createArray();
    int size = reply.readInt();
    if (size < -1 || size > reply.dataAvail() / 4) throw new IllegalStateException("原车曲库列表大小无效");
    int limit = Math.min(size, 5000);
    for (int i = 0; i < limit; i++) {
      if (reply.dataAvail() < 4) throw new IllegalStateException("原车曲库数据不完整");
      int present = reply.readInt();
      if (present == 1) {
        items.pushMap(tracks ? readTrack(reply, domestic) : readFile(reply, domestic));
      } else if (present != 0) {
        throw new IllegalStateException("原车曲库数据格式不兼容");
      }
    }
    if (size <= limit && reply.dataAvail() != 0) throw new IllegalStateException("原车曲库数据格式不兼容");
    return items;
  }

  private static WritableMap readTrack(Parcel reply, boolean domestic) {
    WritableMap item = Arguments.createMap();
    item.putString("id", reply.readString());
    item.putString("artist", reply.readString());
    item.putString("title", reply.readString());
    item.putDouble("duration", reply.readLong());
    item.putString("path", reply.readString());
    Bitmap artwork = reply.readParcelable(Bitmap.class.getClassLoader());
    if (artwork != null) artwork.recycle();
    reply.readString();
    item.putString("album", reply.readString());
    int fields = domestic ? 6 : 9;
    if (reply.dataAvail() < 4 * fields) throw new IllegalStateException("原车曲目数据不完整");
    for (int i = 0; i < fields; i++) reply.readInt();
    return item;
  }

  private static WritableMap readFile(Parcel reply, boolean domestic) {
    WritableMap item = Arguments.createMap();
    item.putBoolean("folder", reply.readInt() != 0);
    item.putString("title", reply.readString());
    item.putString("path", reply.readString());
    item.putInt("count", reply.readInt());
    item.putString("artist", reply.readString());
    item.putDouble("duration", reply.readLong());
    if (domestic) {
      if (reply.dataAvail() < 4) throw new IllegalStateException("原车目录数据不完整");
      reply.readString(); // Album-cover URI belongs to the OEM media provider.
    }
    return item;
  }

  private static WritableMap readDevice(Parcel reply) {
    WritableMap item = Arguments.createMap();
    reply.readInt();
    item.putString("title", reply.readString());
    item.putString("path", reply.readString());
    reply.readString();
    reply.readInt();
    item.putBoolean("folder", true);
    return item;
  }

  private static WritableMap readStation(Parcel reply) {
    WritableMap item = Arguments.createMap();
    item.putInt("frequency", reply.readInt());
    item.putInt("band", reply.readInt());
    item.putString("selector", readStationDetails(reply, item));
    return item;
  }

  private static String readStationDetails(Parcel reply, WritableMap item) {
    reply.readString(); // Ensemble.
    String name = reply.readString();
    if (item != null) item.putString("name", name);
    reply.readString(); // Programme type.
    reply.readInt();
    reply.readInt();
    String selector = reply.readString();
    reply.readInt();
    return selector;
  }

  private void readRadio(IBinder manager, WritableMap state) throws RemoteException {
    int band = call(manager, RADIO, RADIO_BAND, Parcel::readInt);
    int playback = call(manager, RADIO, RADIO_STATE, Parcel::readInt);
    state.putInt("band", band);
    state.putBoolean("scanning", playback == RADIO_SCANNING);
    if (playback > 0) state.putBoolean("playing", playback == RADIO_PLAYING);
    int frequency = call(manager, RADIO, RADIO_STATION, reply -> {
      if (reply.readInt() == 0) return 0;
      int current = reply.readInt();
      state.putInt("band", reply.readInt());
      state.putString("subtitle", reply.readString()); // Ensemble.
      state.putString("title", reply.readString()); // Station.
      return current;
    }, band);
    state.putInt("frequency", frequency > 0 ? frequency
        : call(manager, RADIO, RADIO_FREQUENCY, Parcel::readInt));
  }

  private void selectSource(int source, Promise promise) {
    run(promise, () -> {
      IBinder binder = requireSource(source);
      int current = call(binder, CENTER, GET_SOURCE, Parcel::readInt);
      if (center != binder) throw new IllegalStateException("原车媒体连接已关闭");
      if (current != source) {
        call(binder, CENTER, REQUEST_SOURCE, reply -> null, source, APP_SOURCE_UNKNOWN);
      }
      return null;
    });
  }

  @ReactMethod
  public void control(int source, String action, Promise promise) {
    long ownerRevision = MusicManager.getLxOwnerRevision();
    run(promise, () -> {
      IBinder binder = requireSource(source);
      Command command = Command.valueOf(action);
      boolean radio = source == TUNER;
      IBinder player = manager(binder, radio);
      if (center != binder || call(binder, CENTER, GET_SOURCE, Parcel::readInt) != source) {
        throw new IllegalStateException("原车音源已切换，请重试");
      }
      if (radio) {
        int[] arguments = command == Command.NEXT || command == Command.PREVIOUS
            ? new int[] { command == Command.NEXT ? 0 : 1 } : new int[0];
        if (call(player, RADIO, command.radio, Parcel::readInt, arguments) == 0) {
          throw new IllegalStateException("收音机未接受这项操作");
        }
      } else {
        call(player, MUSIC, command.music, reply -> null, source);
      }
      if (command == Command.PLAY) UiThreadUtil.runOnUiThread(() -> {
        if (MusicManager.getLxOwnerRevision() == ownerRevision) MusicManager.onLxFactorySourceSelected();
      });
      return null;
    });
  }

  private IBinder requireSource(int source) throws RemoteException {
    if (!isMediaSource(source)) throw new IllegalArgumentException("不支持此原车音源");
    IBinder binder = center;
    requireInterface(binder, CENTER);
    if (call(binder, CENTER, IS_REAR_AUDIO_SOURCE, Parcel::readInt, source, APP_SOURCE_UNKNOWN) != 0) {
      throw new IllegalStateException("此音源已分配给后排，请在原车媒体中切换");
    }
    if (center != binder) throw new IllegalStateException("原车媒体连接已关闭");
    return binder;
  }

  private IBinder currentManager(int source) throws RemoteException {
    IBinder binder = requireSource(source);
    IBinder player = manager(binder, source == TUNER);
    if (center != binder || call(binder, CENTER, GET_SOURCE, Parcel::readInt) != source) {
      throw new IllegalStateException("原车音源已切换，请重试");
    }
    return player;
  }

  private static void radioCommand(IBinder radio, int command, int... args) throws RemoteException {
    if (call(radio, RADIO, command, Parcel::readInt, args) == 0) {
      throw new IllegalStateException("收音机未接受这项操作");
    }
  }

  private static boolean isMediaSource(int source) {
    return source == USB || source == BLUETOOTH || source == TUNER || source == NETWORK_RADIO;
  }

  private static IBinder manager(IBinder binder, boolean radio) throws RemoteException {
    IBinder player = call(binder, CENTER, radio ? GET_RADIO_MANAGER : GET_MUSIC_MANAGER,
        Parcel::readStrongBinder);
    requireInterface(player, radio ? RADIO : MUSIC);
    return player;
  }

  private static void requireInterface(IBinder binder, String descriptor) throws RemoteException {
    if (binder == null || !binder.isBinderAlive() || !descriptor.equals(binder.getInterfaceDescriptor())) {
      throw new IllegalStateException("原车媒体服务未连接或接口不兼容");
    }
  }

  private interface ReadReply<T> {
    T read(Parcel reply);
  }

  private interface WriteRequest {
    void write(Parcel request);
  }

  private static <T> T call(IBinder binder, String descriptor, int code, ReadReply<T> read,
      int... args) throws RemoteException {
    return callWithPayload(binder, descriptor, code, request -> {
      for (int argument : args) request.writeInt(argument);
    }, read);
  }

  private static <T> T callWithPayload(IBinder binder, String descriptor, int code, WriteRequest write,
      ReadReply<T> read) throws RemoteException {
    Long limit = deadline.get();
    if (limit != null && SystemClock.elapsedRealtime() >= limit) {
      throw new RemoteException("原车媒体服务响应超时，请重试");
    }
    Parcel request = Parcel.obtain();
    Parcel reply = Parcel.obtain();
    try {
      request.writeInterfaceToken(descriptor);
      write.write(request);
      if (!binder.transact(code, request, reply, 0)) throw new RemoteException("原车媒体接口不兼容");
      reply.readException();
      return read.read(reply);
    } finally {
      request.recycle();
      reply.recycle();
    }
  }

  private void run(Promise promise, Callable<?> call) {
    run(worker, promise, call);
  }

  private static ThreadPoolExecutor queue() {
    return new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(8));
  }

  private void run(ThreadPoolExecutor executor, Promise promise, Callable<?> call) {
    AtomicBoolean settled = new AtomicBoolean();
    long limit = SystemClock.elapsedRealtime() + 4000;
    FutureTask<Void> task = new FutureTask<>(() -> {
      deadline.set(limit);
      try {
        if (closed) throw new IllegalStateException("原车媒体连接已关闭");
        Object result = call.call();
        if (settled.compareAndSet(false, true)) promise.resolve(result);
      } catch (Exception e) {
        String message = e instanceof SecurityException ? "原车服务拒绝控制权限"
            : e instanceof IllegalStateException || e instanceof IllegalArgumentException
            ? e.getMessage() : "原车媒体服务未能完成操作";
        if (settled.compareAndSet(false, true)) promise.reject("ONE_OS_MEDIA", message);
      } finally {
        deadline.remove();
      }
      return null;
    });
    try {
      watchdog.schedule(() -> {
        if (settled.compareAndSet(false, true)) {
          task.cancel(false);
          executor.remove(task);
          Log.w("LxOneOs", "Media request timed out; late result discarded");
          promise.reject("ONE_OS_TIMEOUT", "原车媒体服务响应超时，请重试");
        }
      }, 4000, TimeUnit.MILLISECONDS);
      executor.execute(task);
    } catch (RejectedExecutionException e) {
      task.cancel(false);
      if (settled.compareAndSet(false, true)) promise.reject("ONE_OS_MEDIA", "原车媒体服务忙，请稍后重试");
    }
  }

  @Override
  public void invalidate() {
    closed = true;
    if (mirror != null) mirror.close();
    center = null;
    UiThreadUtil.runOnUiThread(this::disconnect);
    worker.shutdown();
    queries.shutdown();
    watchdog.shutdownNow();
    super.invalidate();
  }
}
