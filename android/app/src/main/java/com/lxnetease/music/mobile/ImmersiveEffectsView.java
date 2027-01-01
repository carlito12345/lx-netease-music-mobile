package com.lxnetease.music.mobile;

import android.app.ActivityManager;
import android.app.UiModeManager;
import android.content.pm.PackageManager;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.RCTEventEmitter;
import com.lxnetease.music.mobile.logger.NativeLoggerModule;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.File;
import java.io.FileInputStream;
import java.net.URL;
import java.net.URLConnection;
import java.util.Collections;
import org.json.JSONObject;

/** Offline renderer for the two separately licensed visual engines. */
final class ImmersiveEffectsView extends WebView {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final int MAX_ARTWORK = 6 * 1024 * 1024;
    private final ThemedReactContext reactContext;
    private final boolean lowPower;
    private String scene;
    private String pluginId;
    private int pluginVersion;
    private volatile String artwork;
    private volatile boolean externalBackground;
    private volatile String fontPlugin;
    private String snapshot;
    private boolean active;
    private boolean reduced;
    private boolean ready;
    private int hudLyricRows;
    private String rendererBackend;
    private boolean rendererGone;
    private boolean recovering;
    private int sequence;
    private Object port;
    java.util.function.BiConsumer<String, String> stateListener;
    private final Runnable readyTimeout = this::onReadyTimeout;

    private void onReadyTimeout() {
        Log.w("ImmersiveEffects", scene + " first-frame timeout: port=" + (port != null)
                + " ready=" + ready + " backend=" + rendererBackend + " size=" + getWidth() + "x" + getHeight()
                + " hardwareAccelerated=" + isHardwareAccelerated());
        report("fault", "视效引擎未能启动，请重试或选择其他样式");
    }

    ImmersiveEffectsView(ThemedReactContext context) {
        super(context);
        reactContext = context;
        lowPower = useLowPower(context);
        setBackgroundColor(Color.TRANSPARENT);
        getSettings().setJavaScriptEnabled(true);
        getSettings().setAllowFileAccess(false);
        getSettings().setAllowContentAccess(false);
        getSettings().setDomStorageEnabled(true);
        getSettings().setMediaPlaybackRequiresUserGesture(true);
        setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR && message.sourceId().startsWith(ORIGIN + "/effects/")) {
                    Log.w("ImmersiveEffects", scene + " script error at " + message.lineNumber() + ": " + message.message());
                    NativeLoggerModule.write("ImmersiveEffects", "error", pluginId + " v" + pluginVersion + " " + message.sourceId()
                            + ":" + message.lineNumber() + " " + message.message().substring(0, Math.min(4096, message.message().length())));
                }
                return true;
            }
        });
        setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() || !canLoadFrame(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return !canLoadFrame(Uri.parse(url)); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) { return asset(request.getUrl()); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, String url) { return asset(Uri.parse(url)); }
            @Override public void onPageFinished(WebView view, String url) {
                if (port == null && url.equals(entry()) && Build.VERSION.SDK_INT >= 23) openPort();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                rendererGone = true;
                removeCallbacks(readyTimeout);
                closePort();
                report("fault", "视效渲染进程已退出");
                return true;
            }
        });
    }

    private static boolean useLowPower(ThemedReactContext context) {
        ActivityManager activity = context.getSystemService(ActivityManager.class);
        UiModeManager modes = context.getSystemService(UiModeManager.class);
        PackageManager packages = context.getPackageManager();
        if ((activity != null && activity.isLowRamDevice())
                || (modes != null && modes.getCurrentModeType() == Configuration.UI_MODE_TYPE_CAR)
                || packages.hasSystemFeature(PackageManager.FEATURE_AUTOMOTIVE)) return true;
        try {
            packages.getApplicationInfo("com.geely.mediacenterservice", 0);
            return true;
        } catch (PackageManager.NameNotFoundException ignored) {
            return false;
        }
    }

    private String entry() { return ORIGIN + "/effects/" + scene + "/index.html?plugin=" + Uri.encode(pluginId == null ? "" : pluginId) + "&v=" + pluginVersion + (hudLyricRows == 0 ? "" : "&outputPurpose=hudLyrics"); }

    void setScene(String value) {
        if (value == null || value.equals(scene) || !"folia".equals(value) && !"mineradio".equals(value)) return;
        scene = value;
        closePort();
        if (Build.VERSION.SDK_INT < 23) {
            post(() -> report("fault", "此 Android 版本不支持外部视效引擎"));
            return;
        }
        removeCallbacks(readyTimeout);
        postDelayed(readyTimeout, 30000);
        if (Build.VERSION.SDK_INT >= 26) {
            PackageInfo provider = WebView.getCurrentWebViewPackage();
            Log.d("ImmersiveEffects", scene + " WebView " + (provider == null ? "unknown" : provider.packageName + " " + provider.versionName)
                    + " model=" + Build.MODEL);
            NativeLoggerModule.write("ImmersiveEffects", "info", "start " + pluginId + " v" + pluginVersion
                    + " host=" + BuildConfig.VERSION_CODE + " WebView=" + (provider == null ? "unknown" : provider.packageName + " " + provider.versionName)
                    + " model=" + Build.MODEL + " lowPower=" + lowPower + " hardware=" + isHardwareAccelerated());
        }
        if (pluginId != null) loadUrl(entry());
    }

    void setPluginId(String value) {
        if (value == null || !value.matches("visual\\.(mineradio|folia)\\.[a-z][a-z0-9-]+")) return;
        int version = com.lxnetease.music.mobile.plugins.PluginStore.get(getContext()).installedVersion(value);
        if (value.equals(pluginId) && version == pluginVersion) return;
        pluginId = value;
        pluginVersion = version;
        if (scene != null) { closePort(); removeCallbacks(readyTimeout); postDelayed(readyTimeout, 30000); loadUrl(entry()); }
    }

    void setHudLyricRows(int rows) {
        if (rows != 0 && rows != 1 && rows != 3) throw new IllegalArgumentException("Invalid HUD lyric rows");
        if (rows == hudLyricRows) return;
        boolean purposeChanged = (hudLyricRows == 0) != (rows == 0);
        hudLyricRows = rows;
        if (purposeChanged && scene != null) {
            closePort();
            removeCallbacks(readyTimeout);
            postDelayed(readyTimeout, 30000);
            loadUrl(entry());
        } else sendLayout();
    }

    void setArtwork(String value) { artwork = value; }
    void setFontPlugin(String value) { fontPlugin = value != null && value.matches("font\\.[a-zA-Z0-9._-]+") ? value : null; }
    void setExternalBackground(boolean value) { externalBackground = value; }
    void setSnapshot(String value) {
        if (snapshot == null && value != null) Log.d("ImmersiveEffects", "Received track state, " + value.length() + " characters");
        snapshot = value;
        if (value != null) send("control", "snapshot", value);
    }
    void setActive(boolean value) { if (active == value) return; active = value; sendLifecycle(); }
    void setReduced(boolean value) { if (reduced == value) return; reduced = value; sendLifecycle(); }

    void sendFrame(String frame) { if (active && !reduced) send("spectrum", "spectrum", frame); }

    void sendPointer(String phase, double x, double y) {
        if (reduced || !"mineradio".equals(scene) || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
        if (!"start".equals(phase) && !"move".equals(phase) && !"end".equals(phase) && !"cancel".equals(phase)) return;
        send("control", "pointer", "{\"phase\":\"" + phase + "\",\"x\":" + x + ",\"y\":" + y + "}");
    }

    private void sendLifecycle() {
        send("control", "lifecycle", "{\"renderMode\":\"" + (active ? "active" : "ambient")
                + "\",\"reducedMotion\":" + reduced + ",\"lowPower\":" + lowPower + "}");
    }

    private void sendLayout() {
        float density = getResources().getDisplayMetrics().density;
        int w = Math.max(1, Math.round(getWidth() / density)), h = Math.max(1, Math.round(getHeight() / density));
        int x = Math.min(44, w / 12), y = Math.min(72, h / 8);
        send("control", "layout", "{\"widthCssPx\":" + w + ",\"heightCssPx\":" + h
                + (hudLyricRows == 0 ? "" : ",\"outputPurpose\":\"hudLyrics\",\"rows\":" + hudLyricRows)
                + ",\"lyricSafeRect\":{\"x\":" + x + ",\"y\":" + y + ",\"width\":" + (w - 2 * x) + ",\"height\":" + (h - 2 * y) + "}}");
    }

    @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        sendLayout();
    }

    @android.annotation.TargetApi(23)
    private void openPort() {
        closePort();
        WebMessagePort[] ports = createWebMessageChannel();
        port = ports[0];
        ports[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort source, WebMessage message) {
                if (port != source) return;
                try {
                    JSONObject data = new JSONObject(message.getData());
                    String type = data.optString("type");
                    if ("ready".equals(type) && !ready) {
                        ready = true;
                        rendererBackend = data.optString("webgl");
                        Log.d("ImmersiveEffects", scene + " connected " + rendererBackend + " hardwareAccelerated=" + isHardwareAccelerated());
                        if ("folia".equals(scene)) {
                            removeCallbacks(readyTimeout);
                            postDelayed(readyTimeout, 45000);
                        }
                        sendLayout();
                        sendLifecycle();
                        if (snapshot != null) send("control", "snapshot", snapshot);
                    } else if ("painted".equals(type) && ready) {
                        if (hudLyricRows != 0 && !"hudLyrics".equals(data.optString("outputPurpose"))) return;
                        removeCallbacks(readyTimeout);
                        NativeLoggerModule.write("ImmersiveEffects", "info", pluginId + " v" + pluginVersion + " " + data);
                        if (data.has("mode")) Log.d("ImmersiveEffects", scene + " painted " + data.optString("mode")
                                + " quality=" + data.optString("quality") + " compatibility=" + data.optBoolean("compatibility"));
                        if (data.has("viewport")) Log.d("ImmersiveEffects", scene + " viewport " + data.optString("viewport") + " buffer " + data.optString("buffer"));
                        report("ready", data.optBoolean("compatibility") ? "compatibility" : rendererBackend);
                    } else if ("hudLyricsUnavailable".equals(type) && hudLyricRows != 0) {
                        removeCallbacks(readyTimeout);
                        report("fault", "Selected plugin has no transparent lyric layer");
                    } else if ("stats".equals(type)) {
                        NativeLoggerModule.write("ImmersiveEffects", "info", pluginId + " v" + pluginVersion + " " + data);
                    } else if ("recovering".equals(type) && ready) {
                        recovering = true;
                        Log.w("ImmersiveEffects", "Folia recovery: " + data.optString("code"));
                        removeCallbacks(readyTimeout);
                        postDelayed(readyTimeout, 12000);
                    } else if ("fault".equals(type)) {
                        removeCallbacks(readyTimeout);
                        NativeLoggerModule.write("ImmersiveEffects", "error", pluginId + " v" + pluginVersion + " backend=" + rendererBackend + " " + data);
                        String detail = data.optString("detail", data.optString("code", "视效渲染失败")).split("\\r?\\n", 2)[0];
                        report(type, detail.substring(0, Math.min(160, detail.length())));
                    }
                } catch (Exception ignored) { /* The local renderer can be recreated during a surface change. */ }
            }
        });
        postWebMessage(new WebMessage("music-wallpaper-port", new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
    }

    private void send(String stream, String type, String payload) {
        if (!ready || port == null || Build.VERSION.SDK_INT < 23) return;
        String packet = "{\"schemaVersion\":1,\"stream\":\"" + stream + "\",\"type\":\"" + type
                + "\",\"sequence\":" + (++sequence) + ",\"payload\":" + payload + "}";
        try { ((WebMessagePort) port).postMessage(new WebMessage(packet)); }
        catch (IllegalStateException error) {
            closePort();
            Log.w("ImmersiveEffects", "Could not send " + type + " to " + scene, error);
            report("fault", "视效引擎连接已关闭");
        }
    }

    private void report(String state, String detail) {
        if ("fault".equals(state)) NativeLoggerModule.write("ImmersiveEffects", "error", pluginId + " v" + pluginVersion + " " + detail);
        if (stateListener != null) { stateListener.accept(state, detail); return; }
        Log.d("ImmersiveEffects", scene + " " + state + " " + detail);
        WritableMap event = Arguments.createMap();
        event.putString("state", state);
        event.putString("detail", detail);
        reactContext.getJSModule(RCTEventEmitter.class).receiveEvent(getId(), "topImmersiveEffectState", event);
    }

    private void closePort() {
        ready = false;
        recovering = false;
        rendererBackend = null;
        sequence = 0;
        if (Build.VERSION.SDK_INT >= 23 && port != null) {
            try { ((WebMessagePort) port).close(); } catch (IllegalStateException ignored) { }
        }
        port = null;
    }

    void dispose() {
        removeCallbacks(readyTimeout);
        closePort();
        if (!rendererGone) stopLoading();
        destroy();
    }

    private WebResourceResponse asset(Uri uri) {
        String path = uri.getPath();
        if (externalBackground && "https".equals(uri.getScheme()) && !HOST.equals(uri.getHost())) return null;
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) || path == null || path.contains("..")) return missing();
        if (path.startsWith("/music-wallpaper-media/artwork/")) return cover();
        if (path.startsWith("/music-wallpaper-media/font/")) {
            try {
                String id = path.substring("/music-wallpaper-media/font/".length());
                if (!id.equals(fontPlugin)) return missing();
                com.lxnetease.music.mobile.plugins.PluginStore store = com.lxnetease.music.mobile.plugins.PluginStore.get(getContext());
                JSONObject descriptor = store.descriptor(id);
                File file = descriptor == null ? null : store.asset(id, descriptor.optString("file"));
                return file == null ? missing() : new WebResourceResponse("font/ttf", null, new FileInputStream(file));
            } catch (Exception ignored) { return missing(); }
        }
        if (!path.startsWith("/effects/") || path.endsWith(".lxenc")) return missing();
        try {
            String mime;
            if (path.endsWith(".js") || path.endsWith(".mjs")) mime = "text/javascript";
            else if (path.endsWith(".css")) mime = "text/css";
            else if (path.endsWith(".woff2")) mime = "font/woff2";
            else mime = URLConnection.guessContentTypeFromName(path);
            String[] location = path.substring("/effects/".length()).split("/", 2);
            if (location.length != 2 || (!location[0].equals("folia") && !location[0].equals("mineradio"))) return missing();
            if (pluginId == null || !pluginId.startsWith("visual." + location[0] + ".") || !location[0].equals(scene)) return missing();
            File file = com.lxnetease.music.mobile.plugins.PluginStore.get(getContext()).asset(pluginId, location[1]);
            if (file == null) return missing();
            return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, null, 200, "OK",
                    path.endsWith(".html") ? Collections.singletonMap("Cache-Control", "no-store") : Collections.emptyMap(), new FileInputStream(file));
        } catch (Exception ignored) { return missing(); }
    }

    private boolean canLoadFrame(Uri uri) {
        return "https".equals(uri.getScheme()) && (HOST.equals(uri.getHost()) ? uri.toString().startsWith(ORIGIN + "/effects/") : externalBackground);
    }

    private WebResourceResponse cover() {
        String url = artwork;
        if (url == null || url.isEmpty()) return missing();
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            InputStream stream;
            if ("file".equals(scheme) || "content".equals(scheme)) {
                stream = getContext().getContentResolver().openInputStream(uri);
            } else if ("https".equals(scheme) || "http".equals(scheme)) {
                URLConnection connection = new URL(url).openConnection();
                connection.setConnectTimeout(3500);
                connection.setReadTimeout(3500);
                if (connection.getContentLength() > MAX_ARTWORK) return missing();
                stream = connection.getInputStream();
            } else return missing();
            if (stream == null) return missing();
            try (InputStream input = stream; ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] block = new byte[8192];
                int n;
                while ((n = input.read(block)) != -1) {
                    if (bytes.size() + n > MAX_ARTWORK) return missing();
                    bytes.write(block, 0, n);
                }
                return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(bytes.toByteArray()));
            }
        } catch (Exception ignored) { return missing(); }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
