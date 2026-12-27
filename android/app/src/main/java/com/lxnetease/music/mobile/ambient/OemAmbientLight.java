package com.lxnetease.music.mobile.ambient;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.lxnetease.music.mobile.oneos.VehicleSdk;
import static com.lxnetease.music.mobile.oneos.VehicleSdk.invoke;
import java.lang.reflect.Method;

/** Uses the same XUI lighting functions as the factory settings app, under LX's own UID. */
final class OemAmbientLight {
  private static final ThreadLocal<Long> deadline = new ThreadLocal<>();
  private static final int GLOBAL = Integer.MIN_VALUE;
  private static final int ALL_ZONES = 0x200a0100;
  private static final int POWER = 0x21051000;
  private static final int MODE = 0x200a0200;
  private static final int MODE_THEME = 0x200a0201;
  private static final int MODE_COLOR = 0x200a0203;
  private static final int MODE_MUSIC = 0x200a0204;
  private static final int MODE_WEATHER = 0x200a0208;
  private static final int COLOR = 0x200a0900;
  private static final int EFFECT = 0x2a080100;
  private static final int SOLID = 0x2a080101;
  private static final int THEME = 0x2a010200;
  private static final int[] THEMES = {0x2a010201, 0x2a010202, 0x2a010203, 0x2a010206, 0x2a010207};

  private final Object functions;
  private final Method readZoned, readGlobal, writeZoned, writeGlobal, supports;
  private final SharedPreferences journal;
  private State original;
  private boolean running;
  private boolean relinquished;
  private int lastColor = -1;
  private long lastTrace;

  static void beginRequest(long limit) { deadline.set(limit); }
  static void endRequest() { deadline.remove(); }
  static void checkRequest() {
    Long limit = deadline.get();
    if (Thread.currentThread().isInterrupted() || limit != null && System.nanoTime() >= limit) {
      throw new IllegalStateException("原车灯光响应超时，正在重试");
    }
  }

  OemAmbientLight(Context context) throws ReflectiveOperationException {
    Context app = context.getApplicationContext();
    Class<?> carApi = VehicleSdk.load(app, "com.ecarx.xui.adaptapi.car.Car");
    Object car = invoke(carApi.getMethod("create", Context.class), null, app);
    checkRequest();
    if (car == null) throw new IllegalStateException("Vehicle SDK did not create a connection");
    Class<?> carInterface = VehicleSdk.load(app, "com.ecarx.xui.adaptapi.car.ICar");
    functions = invoke(carInterface.getMethod("getICarFunction"), car);
    checkRequest();
    if (functions == null) throw new IllegalStateException("Vehicle SDK did not provide ICarFunction");
    Class<?> api = VehicleSdk.load(app, "com.ecarx.xui.adaptapi.car.base.ICarFunction");
    readZoned = api.getMethod("getFunctionValue", int.class, int.class);
    readGlobal = api.getMethod("getFunctionValue", int.class);
    writeZoned = api.getMethod("setFunctionValue", int.class, int.class, int.class);
    writeGlobal = api.getMethod("setFunctionValue", int.class, int.class);
    supports = api.getMethod("isFunctionSupported", int.class, int.class);
    journal = app.getSharedPreferences("lx_ambient_restore", Context.MODE_PRIVATE);
    if (Build.FINGERPRINT.equals(journal.getString("firmware", ""))) {
      State saved = new State(journal.getInt("power", -1), journal.getInt("powerZone", GLOBAL),
          journal.getInt("mode", -1), journal.getInt("color", -1), journal.getInt("theme", -1),
          journal.getInt("effect", -1));
      if (saved.recoverable()) original = saved;
    } else if (journal.contains("firmware")) {
      journal.edit().clear().apply();
    }
  }

  WritableMap snapshot() throws ReflectiveOperationException {
    State state = original;
    if (!running) {
      if (!release()) throw new IllegalStateException("Previous lamp state could not be restored");
      state = readState();
    }
    trace("connect", state.color);
    boolean colorControl = state.color >= 0 || supported(COLOR, ALL_ZONES);
    boolean themeControl = themeIndex(state.theme) >= 0 || supported(THEME, GLOBAL);
    if (state.power < 0 && !colorControl && !themeControl) {
      throw new UnsupportedOperationException("Vehicle did not expose ambient lighting");
    }
    WritableMap result = Arguments.createMap();
    if (state.power >= 0) result.putBoolean("power", state.power == 1);
    if (state.color >= 0) result.putInt("rgb", state.color);
    int theme = themeIndex(state.theme);
    if (theme >= 0) result.putInt("theme", theme);
    result.putBoolean("colorControl", colorControl);
    result.putBoolean("themeControl", themeControl);
    result.putBoolean("dynamic", colorControl && state.recoverable() &&
        (state.effect >= SOLID || !supported(EFFECT, GLOBAL)));
    return result;
  }

  boolean command(int operation, int value) throws ReflectiveOperationException {
    if (!release()) return false;
    State before = readState();
    if (operation == 0 && value == 0) {
      return before.power >= 0 && (before.power == 0 || write(POWER, before.powerZone, 0))
          && confirmed(POWER, before.powerZone, 0);
    }
    boolean color = operation == 1 && validColor(value);
    boolean theme = operation == 2 && value >= 0 && value < THEMES.length;
    if (!color && !theme) return false;
    if (color && before.color < 0 && !supported(COLOR, ALL_ZONES)) return false;
    if (theme && themeIndex(before.theme) < 0 && !supported(THEME, GLOBAL)) return false;
    boolean applied = false;
    try {
      applied = color ? prepareColor(before) && write(COLOR, ALL_ZONES, value) && confirmed(COLOR, ALL_ZONES, value)
          : powerOn(before) && (before.mode == MODE_THEME || write(MODE, GLOBAL, MODE_THEME))
              && write(THEME, GLOBAL, THEMES[value]) && confirmed(THEME, GLOBAL, THEMES[value]);
      return applied;
    } finally {
      if (!applied) restore(before);
    }
  }

  boolean useFactoryRhythm() throws ReflectiveOperationException {
    // Audio ownership alone does not mean the car has enabled its music lights.
    return read(MODE, GLOBAL) == MODE_MUSIC && release();
  }

  boolean frame(int color) throws ReflectiveOperationException {
    relinquished = false;
    if (!validColor(color)) return false;
    if (running && lastColor >= 0 && relinquishIfModeChanged()) return false;
    if (!running) {
      if (!release()) return false;
      State before = readState();
      if (!before.recoverable() || (before.effect < SOLID && supported(EFFECT, GLOBAL))) return false;
      if (!journal.edit().putString("firmware", Build.FINGERPRINT).putInt("power", before.power)
          .putInt("powerZone", before.powerZone).putInt("mode", before.mode).putInt("color", before.color)
          .putInt("theme", before.theme).putInt("effect", before.effect).commit()) return false;
      original = before;
      if (!prepareColor(before)) return false;
      running = true;
    }
    if (lastColor != color && !write(COLOR, ALL_ZONES, color)) return false;
    if (!confirmed(COLOR, ALL_ZONES, color)) return false;
    lastColor = color;
    if (System.nanoTime() - lastTrace >= 2000000000L) trace("frame", color);
    return true;
  }

  boolean wasRelinquished() { return relinquished; }

  boolean release() throws ReflectiveOperationException {
    if (running && lastColor >= 0 && relinquishIfModeChanged()) return true;
    running = false;
    lastColor = -1;
    if (original == null) return true;
    if (!restore(original)) return false;
    original = null;
    journal.edit().clear().commit();
    return true;
  }

  private boolean relinquishIfModeChanged() throws ReflectiveOperationException {
    int mode = read(MODE, GLOBAL);
    int effect = read(EFFECT, GLOBAL);
    if ((mode < MODE_THEME || mode == MODE_COLOR) && effect <= SOLID) return false;
    // The car has already selected a different effect. Keep its new setting.
    relinquished = true;
    Log.i("LxAmbient", "OEM effect changed; yielding RGB output mode=" + Integer.toHexString(mode)
        + " effect=" + Integer.toHexString(effect));
    running = false;
    lastColor = -1;
    original = null;
    journal.edit().clear().commit();
    return true;
  }

  private boolean prepareColor(State before) throws ReflectiveOperationException {
    return powerOn(before) && (before.mode == MODE_COLOR || write(MODE, GLOBAL, MODE_COLOR))
        && (before.effect == SOLID || (before.effect < SOLID && !supported(EFFECT, GLOBAL)) || write(EFFECT, GLOBAL, SOLID));
  }

  private boolean powerOn(State before) throws ReflectiveOperationException {
    if (before.power == 1) return true;
    if (write(POWER, before.powerZone, 1)) return true;
    return before.power < 0 && (write(POWER, ALL_ZONES, 1) || before.mode >= MODE_THEME);
  }

  private boolean restore(State state) throws ReflectiveOperationException {
    boolean ok = state.color < 0 || restoreValue(COLOR, ALL_ZONES, state.color);
    if (state.effect >= SOLID) ok = restoreValue(EFFECT, GLOBAL, state.effect) && ok;
    if (themeIndex(state.theme) >= 0) ok = restoreValue(THEME, GLOBAL, state.theme) && ok;
    if (state.mode >= MODE_THEME) ok = restoreValue(MODE, GLOBAL, state.mode) && ok;
    if (state.power >= 0) ok = restoreValue(POWER, state.powerZone, state.power) && ok;
    return ok;
  }

  private boolean restoreValue(int property, int zone, int value) throws ReflectiveOperationException {
    return read(property, zone) == value || write(property, zone, value) && confirmed(property, zone, value);
  }

  private State readState() throws ReflectiveOperationException {
    int power = read(POWER, GLOBAL);
    int zone = GLOBAL;
    if (power != 0 && power != 1) {
      power = read(POWER, ALL_ZONES);
      if (power == 0 || power == 1) zone = ALL_ZONES;
      else power = -1;
    }
    int mode = read(MODE, GLOBAL);
    int color = read(COLOR, ALL_ZONES);
    int theme = read(THEME, GLOBAL);
    int effect = read(EFFECT, GLOBAL);
    return new State(power, zone, mode >= MODE_THEME && mode <= MODE_WEATHER ? mode : -1,
        validColor(color) ? color : -1, themeIndex(theme) >= 0 ? theme : -1,
        effect >= SOLID && effect <= SOLID + 2 ? effect : -1);
  }

  private int read(int property, int zone) throws ReflectiveOperationException {
    checkRequest();
    try {
      int value = (int) invoke(readZoned, functions, property, zone);
      checkRequest();
      if (zone != GLOBAL || value != 255 && value != -1) return value;
    } catch (UnsupportedOperationException unsupported) {
      if (zone != GLOBAL) return -1;
    }
    try {
      int value = (int) invoke(readGlobal, functions, property);
      checkRequest();
      return value;
    } catch (UnsupportedOperationException unsupported) {
      return -1;
    }
  }

  private boolean write(int property, int zone, int value) throws ReflectiveOperationException {
    checkRequest();
    try {
      boolean accepted = Boolean.TRUE.equals(invoke(writeZoned, functions, property, zone, value));
      checkRequest();
      if (accepted) return true;
    } catch (UnsupportedOperationException unsupported) {
      if (zone != GLOBAL) return false;
    }
    if (zone != GLOBAL) return false;
    try {
      boolean accepted = Boolean.TRUE.equals(invoke(writeGlobal, functions, property, value));
      checkRequest();
      return accepted;
    } catch (UnsupportedOperationException unsupported) {
      return false;
    }
  }

  private boolean supported(int property, int zone) throws ReflectiveOperationException {
    checkRequest();
    try {
      Object status = invoke(supports, functions, property, zone);
      checkRequest();
      if (!(status instanceof Enum<?>)) return false;
      String name = ((Enum<?>) status).name();
      return name.equals("active") || name.equals("notactive");
    } catch (UnsupportedOperationException unsupported) {
      return false;
    }
  }

  private boolean confirmed(int property, int zone, int value) throws ReflectiveOperationException {
    int actual = -1;
    for (int attempt = 0; attempt < 5; attempt++) {
      actual = read(property, zone);
      if (actual == value) return true;
      if (attempt < 4) SystemClock.sleep(75);
    }
    Log.w("LxAmbient", "Readback mismatch property=" + Integer.toHexString(property)
        + " expected=" + Integer.toHexString(value) + " actual=" + Integer.toHexString(actual));
    return false;
  }

  private void trace(String operation, int color) {
    lastTrace = System.nanoTime();
    try {
      Log.i("LxAmbient", operation + " rgb=" + Integer.toHexString(color)
        + " mode=" + Integer.toHexString(read(MODE, GLOBAL))
        + " effect=" + Integer.toHexString(read(EFFECT, GLOBAL))
        + " music=" + read(0x2a050f00, GLOBAL) + " passengerMusic=" + read(0x2a080a00, GLOBAL));
    } catch (ReflectiveOperationException | SecurityException error) {
      Log.i("LxAmbient", operation + " rgb=" + Integer.toHexString(color) + " optional diagnostics unavailable");
    }
  }

  private static boolean validColor(int color) {
    return color >= 0 && color <= 0xffffff && color != 255;
  }

  private static int themeIndex(int theme) {
    for (int index = 0; index < THEMES.length; index++) if (THEMES[index] == theme) return index;
    return -1;
  }

  private static final class State {
    final int power, powerZone, mode, color, theme, effect;

    State(int power, int powerZone, int mode, int color, int theme, int effect) {
      this.power = power;
      this.powerZone = powerZone;
      this.mode = mode;
      this.color = color;
      this.theme = theme;
      this.effect = effect;
    }

    boolean recoverable() {
      return (power == 0 || power == 1) && (powerZone == GLOBAL || powerZone == ALL_ZONES)
          && mode >= MODE_THEME && mode <= MODE_WEATHER && validColor(color)
          && (mode != MODE_THEME || themeIndex(theme) >= 0)
          && (effect == -1 || effect >= SOLID && effect <= SOLID + 2);
    }
  }
}
