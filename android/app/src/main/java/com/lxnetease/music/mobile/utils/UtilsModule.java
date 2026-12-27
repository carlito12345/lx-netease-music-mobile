package com.lxnetease.music.mobile.utils;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.app.DownloadManager;
import android.database.Cursor;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.provider.Settings;
import android.graphics.Rect;
import android.graphics.Color;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.app.UiModeManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Environment;
import android.util.Log;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowManager;

import androidx.core.app.LocaleManagerCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.os.LocaleListCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.MetadataRetriever;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeArray;
import com.facebook.react.uimanager.UIManagerModule;
import com.facebook.react.views.modal.ReactModalHostView;
import com.lxnetease.music.mobile.ComfortDisplay;

import java.io.File;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.HashMap;
import java.util.concurrent.TimeUnit;

public class UtilsModule extends ReactContextBaseJavaModule {
  private static final String ACTION_VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";
  private static final String EXTRA_VOLUME_STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE";
  private static final String EXTRA_VOLUME_STREAM_VALUE = "android.media.EXTRA_VOLUME_STREAM_VALUE";
  private static final String EXTRA_PREV_VOLUME_STREAM_VALUE = "android.media.EXTRA_PREV_VOLUME_STREAM_VALUE";

  private final ReactApplicationContext reactContext;

  @ReactMethod
  public void getAppDisplayScale(Promise promise) {
    WritableMap value = Arguments.createMap();
    value.putDouble("saved", Math.round(ComfortDisplay.savedScale(reactContext) * 100) / 100.0);
    value.putDouble("running", Math.round(ComfortDisplay.runningScale(reactContext) * 100) / 100.0);
    promise.resolve(value);
  }
  @ReactMethod
  public void setAppDisplayScale(double scale, Promise promise) {
    try {
      if (!ComfortDisplay.saveScale(reactContext, scale)) { promise.reject("E_DISPLAY", "显示大小保存失败"); return; }
      getAppDisplayScale(promise);
    } catch (RuntimeException error) { promise.reject("E_DISPLAY", "请选择有效的显示大小"); }
  }

  private int listenerCount = 0;

  UtilsEvent utilsEvent;

  UtilsModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    utilsEvent = new UtilsEvent(reactContext);
    registerScreenBroadcastReceiver();
    registerMediaVolumeBroadcastReceiver();
  }

  @Override
  public String getName() {
    return "UtilsModule";
  }

  @ReactMethod
  public void probeAudioUrl(String url, ReadableMap headers, double expectedSeconds, Promise promise) {
    new Thread(() -> {
      HttpURLConnection connection = null;
      try {
        URL target = new URL(url);
        if (!"https".equals(target.getProtocol()) && !"http".equals(target.getProtocol())) {
          promise.resolve("ok");
          return;
        }
        connection = (HttpURLConnection) target.openConnection();
        connection.setConnectTimeout(2500);
        connection.setReadTimeout(2500);
        connection.setRequestProperty("Range", "bytes=0-8191");
        connection.setRequestProperty("Accept-Encoding", "identity");
        HashMap<String, String> requestHeaders = new HashMap<>();
        if (headers != null) {
          ReadableMapKeySetIterator keys = headers.keySetIterator();
          while (keys.hasNextKey()) {
            String key = keys.nextKey();
            String value = headers.getString(key);
            requestHeaders.put(key, value);
            connection.setRequestProperty(key, value);
          }
        }
        int status = connection.getResponseCode();
        String type = connection.getContentType();
        type = type == null ? "" : type.toLowerCase(Locale.ROOT);
        boolean errorPage = type.startsWith("text/html") || type.contains("json") || type.contains("xml");
        boolean success = status == 200 || status == 206;
        boolean invalid = success ? errorPage || connection.getContentLengthLong() == 0
            : status == 401 || status == 403 || status == 404 || status == 410;
        connection.disconnect();
        connection = null;
        if (invalid) { promise.resolve("invalid"); return; }
        if (success && expectedSeconds >= 30) {
          DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
              .setDefaultRequestProperties(requestHeaders).setConnectTimeoutMs(2200).setReadTimeoutMs(2200);
          try (MetadataRetriever retriever = new MetadataRetriever.Builder(reactContext, MediaItem.fromUri(url))
              .setMediaSourceFactory(new DefaultMediaSourceFactory(http)).build()) {
            double seconds = retriever.retrieveDurationUs().get(3500, TimeUnit.MILLISECONDS) / 1000000.0;
            if (seconds > 0 && seconds < expectedSeconds * 0.5 && expectedSeconds - seconds > 10) {
              promise.resolve("preview");
              return;
            }
          }
        }
        promise.resolve("ok");
      } catch (Exception ignored) {
        promise.resolve("ok");
      } finally {
        if (connection != null) connection.disconnect();
      }
    }, "LX-audio-probe").start();
  }

  @ReactMethod
  public void setStartOnBoot(boolean enabled) {
    reactContext.getSharedPreferences("launch_preferences", Context.MODE_PRIVATE)
      .edit().putBoolean("start_on_boot", enabled).apply();
  }

  @ReactMethod
  public void getNavigationBottomInset(Promise promise) {
    UiThreadUtil.runOnUiThread(() -> {
      Activity activity = getCurrentActivity();
      if (activity == null) { promise.resolve(0); return; }
      WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
      int bottom = insets == null ? 0 : insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.navigationBars()).bottom;
      promise.resolve(bottom / (double) reactContext.getResources().getDisplayMetrics().density);
    });
  }

  @ReactMethod
  public void setNavigationBarLight(boolean light) {
    Activity activity = getCurrentActivity();
    if (activity == null) return;
    UiThreadUtil.runOnUiThread(() -> {
      Window window = activity.getWindow();
      WindowCompat.getInsetsController(window, window.getDecorView())
          .setAppearanceLightNavigationBars(light);
    });
  }

  @ReactMethod
  public void setModalNavigationBarStyle(int viewTag, String background, boolean light) {
    UIManagerModule manager = reactContext.getNativeModule(UIManagerModule.class);
    if (manager == null) return;
    manager.addUIBlock(hierarchy -> {
      // A React Native Modal owns a Dialog window. Styling the Activity window
      // alone leaves that dialog's navigation bar black and can hide its icons.
      View view;
      try { view = hierarchy.resolveView(viewTag); }
      catch (RuntimeException ignored) { return; } // Modal closed before this block.
      if (!(view instanceof ReactModalHostView)) return;
      Dialog dialog = ((ReactModalHostView) view).getDialog();
      if (dialog == null || dialog.getWindow() == null) return;
      Window window = dialog.getWindow();
      window.setNavigationBarColor(Color.parseColor(background));
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.setNavigationBarContrastEnforced(false);
      WindowCompat.getInsetsController(window, window.getDecorView()).setAppearanceLightNavigationBars(light);
    });
  }

  @ReactMethod
  public void setLoudnessNormalization(boolean enabled, Promise promise) {
    try {
      Class.forName("com.guichaguri.trackplayer.service.LxLoudnessAudioProcessor")
          .getMethod("setEnabled", boolean.class).invoke(null, enabled);
    } catch (ReflectiveOperationException | LinkageError | SecurityException error) {
      // Optional processing must not prevent TrackPlayer from starting.
      Log.w("Utils", "Loudness normalization unavailable; starting without it", error);
    }
    promise.resolve(null);
  }

  @ReactMethod
  public void addListener(String eventName) {
    if (listenerCount == 0) {
      // Set up any upstream listeners or background tasks as necessary
    }

    listenerCount += 1;
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    listenerCount -= count;
    if (listenerCount == 0) {
      // Remove upstream listeners, stop unnecessary background tasks
    }
  }

  private void registerScreenBroadcastReceiver() {
    final IntentFilter theFilter = new IntentFilter();
    /** System Defined Broadcast */
    theFilter.addAction(Intent.ACTION_SCREEN_ON);
    theFilter.addAction(Intent.ACTION_SCREEN_OFF);

    BroadcastReceiver screenOnOffReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String strAction = intent.getAction();

        WritableMap params = Arguments.createMap();

        switch (Objects.requireNonNull(strAction)) {
          case Intent.ACTION_SCREEN_OFF:

            params.putString("state", "OFF");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
          case Intent.ACTION_SCREEN_ON:
            params.putString("state", "ON");
            utilsEvent.sendEvent(utilsEvent.SCREEN_STATE, params);
            break;
        }
      }
    };

    reactContext.registerReceiver(screenOnOffReceiver, theFilter);
  }

  private void registerMediaVolumeBroadcastReceiver() {
    final IntentFilter filter = new IntentFilter(ACTION_VOLUME_CHANGED);

    BroadcastReceiver mediaVolumeReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        if (!ACTION_VOLUME_CHANGED.equals(intent.getAction())) return;

        int streamType = intent.getIntExtra(EXTRA_VOLUME_STREAM_TYPE, -1);
        if (streamType != AudioManager.STREAM_MUSIC) return;

        AudioManager audioManager = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;

        WritableMap params = Arguments.createMap();
        params.putInt("volume", intent.getIntExtra(
          EXTRA_VOLUME_STREAM_VALUE,
          audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        ));
        params.putInt("prevVolume", intent.getIntExtra(EXTRA_PREV_VOLUME_STREAM_VALUE, -1));
        params.putInt("maxVolume", audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        utilsEvent.sendEvent(utilsEvent.MEDIA_VOLUME_CHANGED, params);
      }
    };

    reactContext.registerReceiver(mediaVolumeReceiver, filter);
  }

  @ReactMethod
  public void exitApp() {
    // https://github.com/wumke/react-native-exit-app/blob/master/android/src/main/java/com/github/wumke/RNExitApp/RNExitAppModule.java
    // android.os.Process.killProcess(android.os.Process.myPid());

    // https://stackoverflow.com/questions/6330200/how-to-quit-android-application-programmatically
    Activity currentActivity = reactContext.getCurrentActivity();
    Log.d("Utils", "Exit app...");
    if (currentActivity == null) {
      Log.d("Utils", "killProcess");
      android.os.Process.killProcess(android.os.Process.myPid());
    } else {
      currentActivity.finishAndRemoveTask();
      System.exit(0);
    }
  }

  @ReactMethod
  public void getSupportedAbis(Promise promise) {
    // https://github.com/react-native-device-info/react-native-device-info/blob/ff8f672cb08fa39a887567d6e23e2f08778e8340/android/src/main/java/com/learnium/RNDeviceInfo/RNDeviceModule.java#L877
    WritableArray array = new WritableNativeArray();
    for (String abi : Build.SUPPORTED_ABIS) {
      array.pushString(abi);
    }
    promise.resolve(array);
  }

  @ReactMethod
  public void enqueueAppUpdate(String url, String name, Promise promise) {
    // 复用 Android DownloadManager：https://developer.android.com/reference/android/app/DownloadManager。
    try {
      if (!url.startsWith("https://") || !new File(name).getName().equals(name)) throw new IllegalArgumentException();
      File folder = new File(reactContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "updates");
      if (!folder.isDirectory() && !folder.mkdirs()) throw new java.io.IOException();
      File file = new File(folder, name);
      if (file.exists() && !file.delete()) throw new java.io.IOException();
      DownloadManager manager = (DownloadManager) reactContext.getSystemService(Context.DOWNLOAD_SERVICE);
      DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
          .setTitle("LX Music 更新").setDescription("下载完成后返回应用安装")
          .setMimeType("application/vnd.android.package-archive")
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationUri(Uri.fromFile(file));
      WritableMap result = Arguments.createMap();
      result.putDouble("id", manager.enqueue(request));
      result.putString("path", file.getAbsolutePath());
      promise.resolve(result);
    } catch (Exception error) {
      promise.reject("UPDATE_DOWNLOAD", "暂时无法开始下载，请稍后重试", error);
    }
  }

  @ReactMethod
  public void appUpdateProgress(double id, Promise promise) {
    DownloadManager manager = (DownloadManager) reactContext.getSystemService(Context.DOWNLOAD_SERVICE);
    try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById((long) id))) {
      if (cursor == null || !cursor.moveToFirst()) throw new java.io.IOException();
      WritableMap result = Arguments.createMap();
      result.putInt("status", cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)));
      result.putDouble("total", Math.max(0, cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))));
      result.putDouble("current", cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
      promise.resolve(result);
    } catch (Exception error) {
      promise.reject("UPDATE_DOWNLOAD", "下载任务已结束，请重试", error);
    }
  }

  @ReactMethod
  public void cancelAppUpdate(double id, Promise promise) {
    DownloadManager manager = (DownloadManager) reactContext.getSystemService(Context.DOWNLOAD_SERVICE);
    try { manager.remove((long) id); promise.resolve(null); }
    catch (Exception error) { promise.reject("UPDATE_DOWNLOAD", "暂时无法取消下载", error); }
  }

  @ReactMethod
  public void verifyUpdateApk(String path, double versionCode, Promise promise) {
    new Thread(() -> {
      try {
        PackageManager manager = reactContext.getPackageManager();
        PackageInfo candidate = manager.getPackageArchiveInfo(path, PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo current = manager.getPackageInfo(reactContext.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        if (candidate == null || !current.packageName.equals(candidate.packageName)
            || candidate.getLongVersionCode() != (long) versionCode
            || candidate.getLongVersionCode() < current.getLongVersionCode()
            || candidate.signingInfo == null || current.signingInfo == null) {
          throw new IllegalArgumentException("安装包与当前应用不匹配，请重新下载");
        }
        Signature[] actual = candidate.signingInfo.getApkContentsSigners();
        Signature[] expected = current.signingInfo.getApkContentsSigners();
        if (actual.length == 0 || !java.util.Arrays.equals(actual, expected)) {
          throw new IllegalArgumentException("安装包签名不匹配，请重新下载");
        }
        promise.resolve(null);
      } catch (Exception error) {
        promise.reject("UPDATE_APK", error.getMessage(), error);
      }
    }, "lx-update-package").start();
  }

  @ReactMethod
  public void installApk(String filePath, String fileProviderAuthority, Promise promise) {
    // https://github.com/mikehardy/react-native-update-apk/blob/master/android/src/main/java/net/mikehardy/rnupdateapk/RNUpdateAPK.java
    File file = new File(filePath);
    if (!file.exists()) {
      Log.e("Utils", "installApk: file doe snot exist '" + filePath + "'");
      // FIXME this should take a promise and fail it
      promise.reject("Utils", "installApk: file doe snot exist '" + filePath + "'");
      return;
    }

    if (Build.VERSION.SDK_INT >= 24) {
      if (Build.VERSION.SDK_INT >= 26 && !reactContext.getPackageManager().canRequestPackageInstalls()) {
        Intent permission = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + reactContext.getPackageName()));
        permission.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { reactContext.startActivity(permission); promise.resolve(false); }
        catch (Exception error) { promise.reject("UPDATE_PERMISSION", "请在系统设置中允许 LX Music 安装应用", error); }
        return;
      }
      // API24 and up has a package installer that can handle FileProvider content:// URIs
      Uri contentUri;
      try {
        contentUri = FileProvider.getUriForFile(getReactApplicationContext(), fileProviderAuthority, file);
      } catch (Exception e) {
        // FIXME should be a Promise.reject really
        Log.e("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'", e);
        promise.reject("Utils", "installApk exception with authority name '" + fileProviderAuthority + "'");
        return;
        // throw e;
      }
      Intent installApp = new Intent(Intent.ACTION_INSTALL_PACKAGE);
      installApp.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      installApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      installApp.setData(contentUri);
      installApp.putExtra(Intent.EXTRA_INSTALLER_PACKAGE_NAME, reactContext.getApplicationInfo().packageName);
      reactContext.startActivity(installApp);
      promise.resolve(null);
    } else {
      // Old APIs do not handle content:// URIs, so use an old file:// style
      String cmd = "chmod 777 " + file;
      try {
        Runtime.getRuntime().exec(cmd);
      } catch (Exception e) {
        // e.printStackTrace();
        Log.e("Utils", "installApk exception : " + e.getMessage(), e);
        promise.reject("Utils", e.getMessage());
      }
      Intent intent = new Intent(Intent.ACTION_VIEW);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      intent.setDataAndType(Uri.parse("file://" + file), "application/vnd.android.package-archive");
      reactContext.startActivity(intent);
      promise.resolve(null);
    }
  }

  @ReactMethod
  public void screenkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  @ReactMethod
  public void screenUnkeepAwake() {
    // https://github.com/corbt/react-native-keep-awake/blob/master/android/src/main/java/com/corbt/keepawake/KCKeepAwake.java
    final Activity activity = getCurrentActivity();

    if (activity != null) {
      activity.runOnUiThread(() -> {
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }
  }

  /**
   Gets the device's WiFi interface IP address
   @return device's WiFi IP if connected to WiFi, else '0.0.0.0'
   */
  @ReactMethod
  public void getWIFIIPV4Address(final Promise promise) throws Exception {
    // https://github.com/pusherman/react-native-network-info/blob/master/android/src/main/java/com/pusherman/networkinfo/RNNetworkInfo.java
    WifiManager wifi = (WifiManager) reactContext.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    new Thread(new Runnable() {
      public void run() {
        try {
          WifiInfo info = wifi.getConnectionInfo();
          int ipAddress = info.getIpAddress();
          @SuppressLint("DefaultLocale") String stringip = String.format("%d.%d.%d.%d", (ipAddress & 0xff), (ipAddress >> 8 & 0xff),
            (ipAddress >> 16 & 0xff), (ipAddress >> 24 & 0xff));
          promise.resolve(stringip);
        }catch (Exception e) {
          promise.resolve(null);
        }
      }
    }).start();
  }

  // https://stackoverflow.com/a/26117646
  @ReactMethod
  public void getDeviceName(final Promise promise) {
    String manufacturer = Build.MANUFACTURER;
    String model = Build.MODEL;
    if (model.startsWith(manufacturer)) {
      promise.resolve(capitalize(model));
    } else {
      promise.resolve(capitalize(manufacturer) + " " + model);
    }
  }
  private String capitalize(String s) {
    if (s == null || s.length() == 0) {
      return "";
    }
    char first = s.charAt(0);
    if (Character.isUpperCase(first)) {
      return s;
    } else {
      return Character.toUpperCase(first) + s.substring(1);
    }
  }

  // 通知权限检查: 只看应用级通知总开关
  // 修复: 移除 channel 级 IMPORTANCE_NONE 检查 —— 只要 app 存在任一静默 channel
  // (如不重要的通知类型), 即使用户已开启通知也会被误判为"不允许"
  // https://stackoverflow.com/a/57769424
  @ReactMethod
  public void isNotificationsEnabled(final Promise promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationManager manager = (NotificationManager) reactContext.getSystemService(Context.NOTIFICATION_SERVICE);
      promise.resolve(manager.areNotificationsEnabled());
    } else {
      promise.resolve(NotificationManagerCompat.from(reactContext).areNotificationsEnabled());
    }
  }

  // https://blog.51cto.com/u_15298568/3121162
  @ReactMethod
  public void openNotificationPermissionActivity(Promise promise) {
    Intent intent = new Intent();
    String packageName = reactContext.getApplicationContext().getPackageName();

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) { // 8.0及以上
      intent.setAction("android.settings.APP_NOTIFICATION_SETTINGS");
      intent.putExtra("android.provider.extra.APP_PACKAGE", packageName);
    } else { // android 5.0-7.0
      intent.setAction("android.settings.APP_NOTIFICATION_SETTINGS");
      intent.putExtra("app_package", packageName);
      intent.putExtra("app_uid", reactContext.getApplicationContext().getApplicationInfo().uid);
    }
    intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    try {
      reactContext.startActivity(intent);
      promise.resolve(true);
    } catch (Exception ignore) {
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void shareText(String shareTitle, String title, String text) {
    Intent shareIntent = new Intent(Intent.ACTION_SEND);
    shareIntent.setType("text/plain");
    shareIntent.putExtra(Intent.EXTRA_TEXT,text);
    shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
    Objects.requireNonNull(reactContext.getCurrentActivity()).startActivity(Intent.createChooser(shareIntent, shareTitle));
  }

  // https://stackoverflow.com/questions/73463341/in-per-app-language-how-to-get-app-locale-in-api-33-if-system-locale-is-diffe
  @ReactMethod
  public void getSystemLocales(Promise promise) {
    Locale locale = null;
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      LocaleListCompat list = LocaleManagerCompat.getSystemLocales(reactContext);
      if (list.size() > 0) {
        locale = list.get(0);

      } else promise.resolve(null);
    } else {
      locale = Locale.getDefault();
    }
    if (locale == null) {
      promise.resolve("");
    } else {
      promise.resolve(locale.toString());
    }
  }

  // https://github.com/Anthonyzou/react-native-full-screen/blob/master/android/src/main/java/com/rn/full/screen/FullScreen.java
  //  @ReactMethod
  //  public void onFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //          | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION // hide nav bar
  //          | View.SYSTEM_UI_FLAG_FULLSCREEN // hide status bar
  //          | View.SYSTEM_UI_FLAG_IMMERSIVE
  //      );
  //    });
  //  }
  //  @ReactMethod
  //  public void offFullScreen() {
  //    UiThreadUtil.runOnUiThread(() -> {
  //      Activity currentActivity = reactContext.getCurrentActivity();
  //      if (currentActivity == null) return;
  //      currentActivity.getWindow().getDecorView().setSystemUiVisibility(
  //        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
  //          | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
  //          | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
  //      );
  //    });
  //  }

  @ReactMethod
  public void getWindowSize(Promise promise) {
    WritableMap params = Arguments.createMap();

    Activity currentActivity = reactContext.getCurrentActivity();
    if (currentActivity == null) {
      params.putInt("width", 0);
      params.putInt("height", 0);
      promise.resolve(params);
      return;
    }
    // 获取当前应用可用区域大小
    Window window = currentActivity.getWindow();
    Rect rect = new Rect();
    window.getDecorView().getWindowVisibleDisplayFrame(rect);
    // View decorView = window.getDecorView();
    // int width = decorView.getMeasuredWidth();
    // int height = decorView.getMeasuredHeight();
    params.putInt("width", rect.width());
    params.putInt("height", rect.height());
    promise.resolve(params);
  }

  @ReactMethod
  public void isIgnoringBatteryOptimization(Promise promise) {
    promise.resolve(BatteryOptimizationUtil.isIgnoringBatteryOptimization(reactContext.getApplicationContext(), reactContext.getPackageName()));
  }

  @ReactMethod
  public void requestIgnoreBatteryOptimization(Promise promise) {
    promise.resolve(BatteryOptimizationUtil.requestIgnoreBatteryOptimization(reactContext.getApplicationContext(), reactContext.getPackageName()));
  }

  @ReactMethod
  public void getUiMode(Promise promise) {
    UiModeManager uiModeManager = (UiModeManager) reactContext.getSystemService(Context.UI_MODE_SERVICE);
    if (uiModeManager != null) {
      promise.resolve(uiModeManager.getCurrentModeType());
    } else {
      promise.resolve(1); // Configuration.UI_MODE_TYPE_NORMAL
    }
  }

  @ReactMethod
  public void adjustSystemMediaVolume(String direction, Promise promise) {
    AudioManager audioManager = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
    if (audioManager == null) {
      promise.reject("Utils", "AudioManager unavailable");
      return;
    }

    int adjustDirection;
    switch (direction) {
      case "up":
        adjustDirection = AudioManager.ADJUST_RAISE;
        break;
      case "down":
        adjustDirection = AudioManager.ADJUST_LOWER;
        break;
      default:
        promise.reject("Utils", "Invalid media volume direction: " + direction);
        return;
    }

    audioManager.adjustStreamVolume(
      AudioManager.STREAM_MUSIC,
      adjustDirection,
      AudioManager.FLAG_SHOW_UI
    );
    promise.resolve(null);
  }
}

