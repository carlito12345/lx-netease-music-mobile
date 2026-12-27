package com.lxnetease.music.mobile.logger;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Process;
import android.util.Log;

final class VisualRecovery {
  private static final String[] SCREENS = {"player", "immersive"};
  private final SharedPreferences state;
  private final Context context;
  private boolean checkedPreviousProcess;

  VisualRecovery(Context context) {
    this.context = context;
    state = context.getSharedPreferences("visual-recovery", Context.MODE_PRIVATE);
  }

  synchronized void checkPreviousProcess() {
    if (checkedPreviousProcess) return;
    checkedPreviousProcess = true;
    if (Build.VERSION.SDK_INT < 30) return;
    try {
      ActivityManager manager = context.getSystemService(ActivityManager.class);
      if (manager == null) return;
      long lastLogged = state.getLong("exit.timestamp", 0);
      for (ApplicationExitInfo exit : manager.getHistoricalProcessExitReasons(null, 0, 16)) {
        if (!context.getPackageName().equals(exit.getProcessName()) || exit.getTimestamp() <= lastLogged) continue;
        int reason = exit.getReason();
        String cause = abnormalExit(reason);
        SharedPreferences.Editor edit = state.edit().putLong("exit.timestamp", exit.getTimestamp());
        if (cause != null) {
          String report = "上次异常退出：" + cause + "，PID " + exit.getPid() + "，" + new java.util.Date(exit.getTimestamp());
          NativeLoggerModule.write("recovery", "ERROR", report);
          edit.putString("exit.summary", report);
          for (String screen : SCREENS) {
            String effect = state.getString(screen + ".effect", "");
            long started = state.getLong(screen + ".started", 0);
            if (!effect.isEmpty() && exit.getPid() == state.getInt(screen + ".pid", 0)
                && exit.getTimestamp() >= started && exit.getTimestamp() - started <= 20_000) {
              recordFailure(edit, screen, effect);
              edit.remove(screen + ".token").remove(screen + ".effect");
            }
          }
        }
        edit.apply();
        break;
      }
    } catch (RuntimeException error) {
      Log.w("VisualRecovery", "Unable to read process exit history", error);
    }
  }

  private static String abnormalExit(int reason) {
    switch (reason) {
      case ApplicationExitInfo.REASON_CRASH: return "Java 崩溃";
      case ApplicationExitInfo.REASON_CRASH_NATIVE: return "Native 崩溃";
      case ApplicationExitInfo.REASON_ANR: return "应用无响应（ANR）";
      case ApplicationExitInfo.REASON_INITIALIZATION_FAILURE: return "启动失败";
      default: return null;
    }
  }

  synchronized String report() {
    checkPreviousProcess();
    return state.getString("exit.summary", "");
  }

  synchronized void clearReport() {
    checkPreviousProcess();
    state.edit().remove("exit.summary").apply();
  }

  private String failureKey(String screen, String effect) {
    return screen + ".failure." + effect;
  }

  private void recordFailure(SharedPreferences.Editor edit, String screen, String effect) {
    String key = failureKey(screen, effect);
    int failures = state.getInt(key, 0) + 1;
    edit.putInt(key, failures);
    NativeLoggerModule.write("recovery", "WARN", screen + " effect=" + effect + " startup failures=" + failures);
  }

  synchronized boolean begin(String screen, String effect, String token) {
    checkPreviousProcess();
    if (state.getInt(failureKey(screen, effect), 0) >= 2) return false;
    // The marker must be persisted before the bridge allows the renderer to mount.
    return state.edit().putString(screen + ".effect", effect).putString(screen + ".token", token)
        .putLong(screen + ".started", System.currentTimeMillis()).putInt(screen + ".pid", Process.myPid()).commit();
  }

  synchronized void finish(String screen, String token, boolean healthy) {
    if (!token.equals(state.getString(screen + ".token", ""))) return;
    String effect = state.getString(screen + ".effect", "");
    SharedPreferences.Editor edit = state.edit().remove(screen + ".token").remove(screen + ".effect");
    if (healthy) edit.remove(failureKey(screen, effect));
    edit.apply();
  }

  synchronized void retry(String screen, String effect) {
    state.edit().remove(failureKey(screen, effect)).apply();
  }

  synchronized void onReportedCrash() {
    SharedPreferences.Editor edit = state.edit();
    for (String screen : SCREENS) {
      String effect = state.getString(screen + ".effect", "");
      long age = System.currentTimeMillis() - state.getLong(screen + ".started", 0);
      if (!effect.isEmpty() && age >= 0 && age <= 20_000 && state.getInt(screen + ".pid", 0) == Process.myPid()) {
        recordFailure(edit, screen, effect);
        edit.remove(screen + ".token").remove(screen + ".effect");
      }
    }
    edit.commit();
  }
}
