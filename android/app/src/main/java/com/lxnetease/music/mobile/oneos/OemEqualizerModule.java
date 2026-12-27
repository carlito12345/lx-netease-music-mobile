package com.lxnetease.music.mobile.oneos;

import static com.lxnetease.music.mobile.oneos.VehicleSdk.invoke;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import java.util.Arrays;
import java.util.Objects;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.function.Predicate;
import org.json.JSONArray;
import org.json.JSONObject;

/** OneOS audio controls through the vehicle's own XUI SDK. */
final class OemEqualizerModule extends ReactContextBaseJavaModule {
  private static final String AUDIO = "com.ecarx.xui.adaptapi.audio.audiofx.";
  private static final String GRAPHIC = "graphic";
  private static final String HARMAN = "harman";
  private static final int HARMAN_SETTING_BAND_LEVEL = 8195;
  private static final int HARMAN_BAND_LOW = 1;
  private static final int HARMAN_BAND_COUNT = 3;
  private final Context context;
  private final SharedPreferences saved;
  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private Equalizer equalizer;

  OemEqualizerModule(ReactApplicationContext context) {
    super(context);
    this.context = context.getApplicationContext();
    saved = this.context.getSharedPreferences("lx_oem_equalizer", Context.MODE_PRIVATE);
  }

  @Override public String getName() {
    return "OemEqualizer";
  }

  @ReactMethod
  public void snapshot(Promise promise) {
    run(promise, () -> {
      Equalizer eq = equalizer();
      return eq.toMap(eq.read());
    });
  }

  @ReactMethod
  public void setBand(int band, int level, Promise promise) {
    run(promise, () -> {
      Equalizer eq = equalizer();
      if (band < 0 || band >= eq.frequencies.length || level < eq.minimum || level > eq.maximum) {
        throw new IllegalArgumentException("超出原车 EQ 调节范围");
      }
      return change(eq, () -> eq.setBand(band, level), state -> state.levels[band] == level);
    });
  }

  @ReactMethod
  public void usePreset(int preset, Promise promise) {
    run(promise, () -> {
      Equalizer eq = equalizer();
      if (preset < 0 || preset >= eq.presets.length) throw new IllegalArgumentException("原车未提供此预设");
      return change(eq, () -> eq.usePreset(preset), state -> state.preset == preset);
    });
  }

  @ReactMethod
  public void setBass(boolean enabled, Promise promise) {
    run(promise, () -> {
      Equalizer eq = equalizer();
      if (!eq.bassSupported) throw new UnsupportedOperationException("当前车型未提供重低音开关");
      return change(eq, () -> eq.setBass(enabled), state -> Boolean.valueOf(enabled).equals(state.bass));
    });
  }

  @ReactMethod
  public void restore(Promise promise) {
    run(promise, () -> {
      String snapshot = saved.getString("original", null);
      if (snapshot == null) return null;
      if (Build.FINGERPRINT.equals(saved.getString("firmware", ""))) {
        JSONObject data = new JSONObject(snapshot);
        String backend = data.optString("backend", GRAPHIC);
        Equalizer eq = equalizer != null && equalizer.backend.equals(backend)
            ? equalizer : Equalizer.connect(context, backend);
        JSONArray levels = data.getJSONArray("levels");
        if (levels.length() != eq.frequencies.length) throw new IllegalStateException("原车频段已变化，无法自动恢复");
        int[] values = new int[levels.length()];
        for (int i = 0; i < values.length; i++) {
          values[i] = levels.getInt(i);
          if (values[i] < eq.minimum || values[i] > eq.maximum) throw new IllegalStateException("原车增益范围已变化，无法自动恢复");
        }
        eq.restore(new State(values, data.getInt("preset"), data.has("bass") ? data.getBoolean("bass") : null));
      }
      if (!saved.edit().clear().commit()) throw new IllegalStateException("无法清除原车 EQ 恢复记录");
      return null;
    });
  }

  private Equalizer equalizer() throws ReflectiveOperationException {
    if (equalizer == null) equalizer = Equalizer.connect(context, null);
    return equalizer;
  }

  private WritableMap change(Equalizer eq, Callable<?> write, Predicate<State> applied) throws Exception {
    State before = eq.read();
    if (applied.test(before)) return eq.toMap(before);
    String snapshot = saved.getString("original", null);
    if (snapshot == null || !Build.FINGERPRINT.equals(saved.getString("firmware", ""))) {
      JSONArray levels = new JSONArray();
      for (int level : before.levels) levels.put(level);
      JSONObject data = new JSONObject().put("backend", eq.backend).put("levels", levels).put("preset", before.preset);
      if (before.bass != null) data.put("bass", before.bass.booleanValue());
      if (!saved.edit().putString("original", data.toString()).putString("firmware", Build.FINGERPRINT).commit()) {
        throw new IllegalStateException("无法保存原车 EQ 设置");
      }
    } else if (!eq.backend.equals(new JSONObject(snapshot).optString("backend", GRAPHIC))) {
      throw new IllegalStateException("请先切回 LX 均衡器，恢复此前的原车音效设置");
    }
    try {
      write.call();
      return eq.toMap(eq.confirm(applied));
    } catch (Exception | LinkageError error) {
      try {
        eq.restore(before);
      } catch (Exception | LinkageError rollback) {
        Log.w("LxOemEqualizer", "Original equalizer state saved for recovery", rollback);
        throw new IllegalStateException("原车未确认修改，切回 LX 前请重试恢复");
      }
      throw error;
    }
  }

  private void run(Promise promise, Callable<?> action) {
    try {
      worker.execute(() -> {
        try {
          promise.resolve(action.call());
        } catch (ClassNotFoundException error) {
          promise.reject("OEM_EQ_UNAVAILABLE", "此设备没有原车音效接口");
        } catch (SecurityException error) {
          equalizer = null;
          promise.reject("OEM_EQ_PERMISSION", "原车系统未授予 LX 音效控制权限");
        } catch (IllegalArgumentException | IllegalStateException | UnsupportedOperationException error) {
          promise.reject("OEM_EQ_UNAVAILABLE", error.getMessage());
        } catch (Exception | LinkageError error) {
          equalizer = null;
          Log.w("LxOemEqualizer", "Vehicle audio interface unavailable", error);
          promise.reject("OEM_EQ_UNAVAILABLE", "暂时无法读取原车音效，请重试");
        }
      });
    } catch (RejectedExecutionException error) {
      promise.reject("OEM_EQ_UNAVAILABLE", "原车音效连接已关闭");
    }
  }

  @Override public void invalidate() {
    worker.shutdown();
    super.invalidate();
  }

  private static final class Equalizer {
    final Object device;
    final Class<?> api;
    final String backend;
    final int[] frequencies;
    final String[] presets;
    final int minimum, maximum;
    final boolean bassSupported;

    static Equalizer connect(Context context, String requiredBackend) throws ReflectiveOperationException {
      Class<?> audio = VehicleSdk.load(context, AUDIO + "Audio");
      Object factory = invoke(audio.getMethod("create", Context.class), null, context);
      if (factory == null) throw new IllegalStateException("原车音效服务尚未就绪");
      String graphicStatus = "未提供";
      if (requiredBackend == null || GRAPHIC.equals(requiredBackend)) {
        try {
          Object device = invoke(audio.getMethod("getEqualizer"), factory);
          if (device != null) {
            Class<?> api = VehicleSdk.load(context, AUDIO + "IEqualizer");
            Object status = invoke(api.getMethod("isEqualizerSupported"), device);
            if (isActive(status)) return new Equalizer(device, api, GRAPHIC);
            graphicStatus = describe(status);
          }
        } catch (ClassNotFoundException | NoSuchMethodException | UnsupportedOperationException ignored) {
          // Firmware may expose only the three-band controls.
        }
      }
      String toneStatus = "未提供";
      if (requiredBackend == null || HARMAN.equals(requiredBackend)) {
        try {
          Object device = invoke(audio.getMethod("getHarmanEqualizer"), factory);
          if (device != null) {
            Class<?> api = VehicleSdk.load(context, AUDIO + "IHarmanEqualizer");
            toneStatus = toneSupport(audio, factory, api, device);
            if (toneStatus == null) return new Equalizer(device, api, HARMAN);
          }
        } catch (ClassNotFoundException | NoSuchMethodException | UnsupportedOperationException ignored) {
          // Older firmware may expose only the graphic equalizer.
        }
      }
      if (requiredBackend != null) {
        throw new UnsupportedOperationException("此前使用的原车音效接口暂不可用，请重新检测后恢复");
      }
      throw new UnsupportedOperationException("原车音效暂不可用（标准均衡器：" + graphicStatus + "，三段调节：" + toneStatus + "）");
    }

    private static boolean isActive(Object status) {
      return status instanceof Enum<?> && "active".equals(((Enum<?>) status).name());
    }

    private static String toneSupport(Class<?> audio, Object factory, Class<?> api, Object device)
        throws ReflectiveOperationException {
      try {
        // The factory Sound settings uses this capability before opening its low/mid/high panel.
        return Boolean.TRUE.equals(invoke(audio.getMethod("isSurroundSoundLevelSupported"), factory)) ? null : "不支持";
      } catch (NoSuchMethodException | UnsupportedOperationException ignored) {
        Object status = invoke(api.getMethod("isHarmanSettingSupported", int.class), device, HARMAN_SETTING_BAND_LEVEL);
        return isActive(status) ? null : describe(status);
      }
    }

    private static String describe(Object status) {
      if (status instanceof Enum<?>) {
        switch (((Enum<?>) status).name()) {
          case "notactive": return "未启用";
          case "notavailable": return "不支持";
          case "error": return "服务异常";
        }
      }
      return "无状态";
    }

    private Equalizer(Object device, Class<?> api, String backend) throws ReflectiveOperationException {
      this.device = device;
      this.api = api;
      this.backend = backend;
      boolean harman = HARMAN.equals(backend);
      int count = harman ? HARMAN_BAND_COUNT : ((Number) read("getNumberOfBands")).intValue();
      short[] range = (short[]) read("getBandLevelRange");
      if (count < 1 || count > 32 || range == null || range.length < 2 ||
          range[0] < Byte.MIN_VALUE || range[1] > Byte.MAX_VALUE || range[0] >= range[1]) {
        throw new IllegalStateException("原车未返回有效的 EQ 频段或增益范围");
      }
      minimum = range[0];
      maximum = range[1];
      frequencies = new int[count];
      if (harman) {
        presets = new String[0];
        bassSupported = false;
        return;
      }
      for (short band = 0; band < count; band++) {
        frequencies[band] = ((Number) invoke(api.getMethod("getCenterFreq", short.class), device, band)).intValue();
      }
      int presetCount = ((Number) read("getNumberOfPresets")).intValue();
      // The last OneOS preset slot represents the editable custom curve.
      presets = new String[Math.max(0, Math.min(32, presetCount - 1))];
      for (short i = 0; i < presets.length; i++) {
        presets[i] = (String) invoke(api.getMethod("getPresetName", short.class), device, i);
      }
      boolean bass = false;
      try {
        bass = Boolean.TRUE.equals(read("isMaxBassSupported"));
      } catch (NoSuchMethodException | UnsupportedOperationException ignored) {
        // Older firmware only exposes the equalizer.
      }
      bassSupported = bass;
    }

    private Object read(String name) throws ReflectiveOperationException {
      return invoke(api.getMethod(name), device);
    }

    State read() throws ReflectiveOperationException {
      boolean harman = HARMAN.equals(backend);
      int[] levels = new int[frequencies.length];
      for (short band = 0; band < levels.length; band++) {
        Object level = harman
            ? invoke(api.getMethod("getBandLevel", int.class), device, band + HARMAN_BAND_LOW)
            : invoke(api.getMethod("getBandLevel", short.class), device, band);
        levels[band] = ((Number) level).intValue();
        if (levels[band] < minimum || levels[band] > maximum) throw new IllegalStateException("原车返回的 EQ 值超出范围");
      }
      int preset = harman ? -1 : ((Number) read("getCurrentPreset")).intValue();
      return new State(levels, preset, bassSupported ? (Boolean) read("isMaxBassOn") : null);
    }

    Object setBand(int band, int level) throws ReflectiveOperationException {
      if (HARMAN.equals(backend)) {
        return invoke(api.getMethod("setBandLevel", int.class, short.class), device, band + HARMAN_BAND_LOW, (short) level);
      }
      return invoke(api.getMethod("setBandLevel", short.class, short.class), device, (short) band, (short) level);
    }

    Object usePreset(int preset) throws ReflectiveOperationException {
      return invoke(api.getMethod("usePreset", short.class), device, (short) preset);
    }

    Object setBass(boolean enabled) throws ReflectiveOperationException {
      return invoke(api.getMethod("setMaxBassOn", boolean.class), device, enabled);
    }

    State confirm(Predicate<State> matches) throws ReflectiveOperationException {
      for (int attempt = 0; attempt < 7; attempt++) {
        State state = read();
        if (matches.test(state)) return state;
        if (attempt < 6) SystemClock.sleep(75);
      }
      throw new IllegalStateException("原车音效服务未确认修改");
    }

    void restore(State original) throws ReflectiveOperationException {
      State current = read();
      boolean knownPreset = original.preset >= 0 && original.preset < presets.length;
      if (knownPreset && current.preset != original.preset) {
        usePreset(original.preset);
        current = confirm(state -> state.preset == original.preset);
      }
      for (int i = 0; i < original.levels.length; i++) {
        if (current.levels[i] != original.levels[i]) setBand(i, original.levels[i]);
      }
      if (original.bass != null && !original.bass.equals(current.bass)) setBass(original.bass);
      confirm(state -> Arrays.equals(state.levels, original.levels) && Objects.equals(state.bass, original.bass));
    }

    WritableMap toMap(State state) {
      WritableArray bands = Arguments.createArray();
      int unit = Arrays.stream(frequencies).max().orElse(0) > 192000 ? 1000 : 1;
      for (int i = 0; i < frequencies.length; i++) {
        WritableMap band = Arguments.createMap();
        band.putDouble("frequency", (double) frequencies[i] / unit);
        band.putInt("level", state.levels[i]);
        bands.pushMap(band);
      }
      WritableArray names = Arguments.createArray();
      for (String name : presets) names.pushString(name);
      WritableMap result = Arguments.createMap();
      result.putString("backend", backend);
      result.putArray("bands", bands);
      result.putInt("minimum", minimum);
      result.putInt("maximum", maximum);
      result.putArray("presets", names);
      result.putInt("preset", state.preset);
      if (state.bass != null) result.putBoolean("bass", state.bass);
      return result;
    }
  }

  private static final class State {
    final int[] levels;
    final int preset;
    final Boolean bass;

    State(int[] levels, int preset, Boolean bass) {
      this.levels = levels;
      this.preset = preset;
      this.bass = bass;
    }
  }
}
