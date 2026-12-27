package com.lxnetease.music.mobile.plugins;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.*;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.facebook.react.uimanager.ViewManager;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PluginPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext context) { return Collections.singletonList(new Module(context)); }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext context) { return Collections.singletonList(new PluginDownloadBoardManager()); }
  static final class Module extends ReactContextBaseJavaModule {
    private final PluginStore store;
    private final ExecutorService worker = Executors.newFixedThreadPool(3);
    private final ExecutorService resources = Executors.newSingleThreadExecutor();
    private final ExecutorService previews = Executors.newSingleThreadExecutor();
    private final java.util.function.Consumer<String> retry = id -> event("lxPluginRetry", id);
    Module(ReactApplicationContext context) { super(context); store = PluginStore.get(context); PluginDownloadTasks.retry = retry; }
    @Override public String getName() { return "LxPlugins"; }
    @Override public Map<String, Object> getConstants() {
      try { store.installBundled(); } catch (Exception error) { android.util.Log.e("LxPlugins", "内置功能加载失败", error); }
      return Collections.singletonMap("snapshot", store.snapshot());
    }
    interface Work { String run() throws Exception; }
    private void event(String name, Object value) { if (getReactApplicationContext().hasActiveReactInstance()) getReactApplicationContext().getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit(name, value); }
    private void progress(String id, String phase, double fraction) {
      if (!PluginDownloadTasks.progress(id, phase, fraction)) return;
      WritableMap value = Arguments.createMap(); value.putString("id", id); value.putString("phase", phase); value.putDouble("fraction", fraction); event("lxPluginProgress", value);
    }
    private String failureMessage(Exception error) {
      String message = error.getMessage();
      if (error instanceof java.security.GeneralSecurityException || error instanceof org.json.JSONException) return "插件校验失败，请查看插件仓库说明";
      if (error instanceof java.net.SocketTimeoutException) return "插件下载超时，请重试或导入本地插件";
      if (error instanceof java.net.UnknownHostException || error instanceof javax.net.ssl.SSLException) return "暂时连不上插件仓库，已安装插件仍可离线使用";
      return message == null || message.length() > 300 ? "插件操作失败，可查看插件仓库说明" : message;
    }
    private void run(Promise promise, Work work) { run(promise, null, work); }
    private void run(Promise promise, String id, Work work) { worker.execute(() -> {
      if (id != null) progress(id, "prepare", 0);
      try { String value = work.run(); event("lxPluginsChanged", value); promise.resolve(value); }
      catch (Exception error) {
        String message = failureMessage(error);
        if (id != null) PluginDownloadTasks.failed(id, message);
        promise.reject("LX_PLUGIN", message);
      }
    }); }
    @ReactMethod public void list(Promise promise) { run(promise, () -> { store.installBundled(); store.cleanupRetired(); return store.snapshot(); }); }
    @ReactMethod public void refresh(Promise promise) { run(promise, store::refresh); }
    @ReactMethod public void install(String id, Promise promise) {
      final String title;
      try { title = store.downloadTitle(id); }
      catch (Exception error) { promise.reject("LX_PLUGIN", failureMessage(error)); return; }
      PluginDownloadTasks.begin(id, title);
      run(promise, id, () -> store.install(id, this::progress));
    }
    @ReactMethod public void importFile(String uri, Promise promise) { run(promise, () -> store.importFile(uri, this::progress)); }
    @ReactMethod public void remove(String id, Promise promise) { run(promise, () -> store.remove(id)); }
    @ReactMethod public void rollback(String id, Promise promise) { run(promise, () -> store.rollback(id)); }
    @ReactMethod public void loadFont(String id, Promise promise) { resources.execute(() -> {
      try { promise.resolve(store.loadFont(id)); } catch (Exception error) { promise.reject("LX_PLUGIN_FONT", "字体不可用，请重新安装字体插件"); }
    }); }
    @ReactMethod public void fontPreview(String id, Promise promise) { previews.execute(() -> {
      try { promise.resolve(store.fontPreview(id)); } catch (Exception error) { promise.reject("LX_FONT_PREVIEW", "预览暂未加载，可重试；已下载字体仍可使用"); }
    }); }
    @ReactMethod public void loadRuntime(String id, Promise promise) { resources.execute(() -> {
      try {
        final java.io.File code = store.runtimeFile(id);
        if (!getReactApplicationContext().hasActiveReactInstance()) { promise.reject("LX_PLUGIN_RUNTIME", "播放器正在重新载入，请稍后重试"); return; }
        getReactApplicationContext().runOnJSQueueThread(() -> {
          try {
            getReactApplicationContext().getCatalystInstance().loadSplitBundleFromFile(code.getAbsolutePath(), "lxpack://" + id + "/runtime.js");
            promise.resolve(true);
          } catch (Exception error) { promise.reject("LX_PLUGIN_RUNTIME", "插件暂时无法打开，可重试或回退上一版"); }
        });
      } catch (Exception error) { promise.reject("LX_PLUGIN_RUNTIME", "插件界面校验失败，请更新或重新下载插件"); }
    }); }
    @ReactMethod public void addListener(String event) { }
    @ReactMethod public void removeListeners(double count) { }
    @Override public void invalidate() { if (PluginDownloadTasks.retry == retry) PluginDownloadTasks.retry = null; worker.shutdownNow(); resources.shutdownNow(); previews.shutdownNow(); super.invalidate(); }
  }
}
