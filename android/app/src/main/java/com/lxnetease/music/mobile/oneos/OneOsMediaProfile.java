package com.lxnetease.music.mobile.oneos;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;

import com.facebook.react.bridge.WritableMap;

final class OneOsMediaProfile {
  private static final String TUNER_PACKAGE = "com.geely.radio.service";
  private static final String YUNTING_SERVICE = "com.geely.yunting";
  private static final String YUNTING_APP = "com.edog.car";
  private static final String OEM_PLAYER = "com.tencent.wecarflow";
  private static final String OEM_WIDGET = "com.geely.mediawidget";
  private static final String CN_WIDGET = "1.0.20260509G(5d)";
  private final Context context;
  private long nextCheck;
  private boolean tunerInstalled;
  private boolean networkInstalled;
  private boolean domesticWidget;
  private boolean networkBrowser;
  private boolean networkSeen;
  private String model;

  OneOsMediaProfile(Context context) {
    this.context = context;
  }

  void write(WritableMap state, boolean tunerResponds, boolean networkActive) {
    refresh();
    networkSeen |= networkActive;
    boolean tuner = tunerInstalled || tunerResponds;
    boolean showTuner = tuner && !domesticWidget;
    boolean showNetwork = domesticWidget || networkSeen || networkInstalled && !showTuner;
    state.putBoolean("tuner", showTuner);
    state.putBoolean("networkRadio", showNetwork);
    state.putBoolean("networkRadioBrowser", showNetwork && networkBrowser);
    if (model != null) state.putString("vehicleModel", model);
  }

  boolean usesDomesticWidget() {
    refresh();
    return domesticWidget;
  }

  Intent radioIntent() {
    PackageManager packages = context.getPackageManager();
    Intent intent = packages.getLaunchIntentForPackage(OEM_PLAYER);
    if (intent != null) return intent.putExtra("jumpView", "yunting");
    intent = packages.getLaunchIntentForPackage(YUNTING_APP);
    return intent != null ? intent : packages.getLaunchIntentForPackage(YUNTING_SERVICE);
  }

  private void refresh() {
    long now = SystemClock.elapsedRealtime();
    if (now < nextCheck) return;
    nextCheck = now + 15_000;
    tunerInstalled = systemApp(TUNER_PACKAGE);
    networkInstalled = systemApp(YUNTING_SERVICE) || systemApp(YUNTING_APP);
    domesticWidget = false;
    if (systemApp(OEM_WIDGET)) {
      try {
        domesticWidget = CN_WIDGET.equals(context.getPackageManager().getPackageInfo(OEM_WIDGET, 0).versionName);
      } catch (PackageManager.NameNotFoundException | SecurityException ignored) {
        // The widget may have changed since the package check.
      }
    }
    networkBrowser = radioIntent() != null;
    readVehicle();
  }

  private boolean systemApp(String name) {
    try {
      ApplicationInfo info = context.getPackageManager().getApplicationInfo(name, 0);
      return info.enabled && (info.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0;
    } catch (PackageManager.NameNotFoundException | SecurityException ignored) {
      return false;
    }
  }

  private void readVehicle() {
    try {
      Class<?> api = VehicleSdk.load(context, "com.ecarx.xui.adaptapi.device.Device");
      Object device = VehicleSdk.invoke(api.getMethod("create", Context.class), null, context);
      model = value(api, device, "getVehicleType");
    } catch (ReflectiveOperationException | RuntimeException | LinkageError ignored) {
      // Android Automotive can supply a head-unit model without the OneOS SDK.
    }
    if (model == null && context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_AUTOMOTIVE)
        && !Build.UNKNOWN.equals(Build.MODEL)) {
      model = Build.MODEL;
    }
  }

  private static String value(Class<?> api, Object device, String method) {
    try {
      Object value = VehicleSdk.invoke(api.getMethod(method), device);
      if (value instanceof String) {
        String text = ((String) value).trim();
        if (!text.isEmpty() && !"-1".equals(text) && !"unknown".equalsIgnoreCase(text)) return text;
      }
    } catch (ReflectiveOperationException | RuntimeException | LinkageError ignored) {}
    return null;
  }
}
