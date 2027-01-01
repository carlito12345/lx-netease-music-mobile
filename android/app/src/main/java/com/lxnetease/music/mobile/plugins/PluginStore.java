package com.lxnetease.music.mobile.plugins;

import android.content.Context;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.util.AtomicFile;
import android.util.Base64;
import com.facebook.react.views.text.ReactFontManager;
import com.lxnetease.music.mobile.BuildConfig;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.zip.GZIPInputStream;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** One private resource store. Plugins never own playback, focus, MediaSession or vehicle control. */
public final class PluginStore {
  public static final int SDK = 1;
  private static final long MAX_PACKAGE = 128L * 1024 * 1024, MAX_PLAIN = 160L * 1024 * 1024;
  private static final int MAX_FILE = 64 * 1024 * 1024, MAX_JSON = 2 * 1024 * 1024;
  private static final String CATALOG = BuildConfig.LX_PLUGIN_CATALOG_URL;
  private static final String WENKAI_ID = "font.wenkai", WENKAI_FILE = "LXGWWenKaiScreen.ttf";
  private static final String WENKAI_SHA = "abd13364163e3cd84372b333f2fdcee9efb848634668f1c0ce5788dcd059ee61";
  private static final int WENKAI_BYTES = 26_095_590;
  private static final String WENKAI_SOURCE = "https://github.com/lxgw/LxgwWenKai-Screen/blob/main/OFL.txt";
  private static final byte[] MAGIC = "LXPACK1\n".getBytes(StandardCharsets.US_ASCII);
  private static PluginStore instance;
  private final Context context;
  private final File root;
  private final AtomicFile registryFile, catalogFile;
  private volatile JSONObject registry;
  private JSONObject cachedCatalog, originalFontCatalog;
  private long sequence;
  private final Set<String> bundledIds = new HashSet<>();
  private final PluginMirror mirrors = new PluginMirror();
  private final java.util.concurrent.ConcurrentHashMap<String, Object> previewLocks = new java.util.concurrent.ConcurrentHashMap<>();
  private final java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.FutureTask<String>> installs = new java.util.concurrent.ConcurrentHashMap<>();
  private static final Set<String> RETIRED = new HashSet<>(Arrays.asList("lyrics.stages", "visual.player", "visual.atmosphere", "visual.mineradio", "visual.folia", "equalizer.studio", "theme.classic"));
  private String loadedFontFamily, loadedFontPath, interfaceFontPath;
  public interface Progress { void update(String id, String phase, double fraction); }

  public static synchronized PluginStore get(Context context) {
    if (instance == null) instance = new PluginStore(context.getApplicationContext());
    return instance;
  }
  private PluginStore(Context context) {
    this.context = context; root = new File(context.getFilesDir(), "lx-plugins-v1"); root.mkdirs();
    registryFile = new AtomicFile(new File(root, "registry.json"));
    catalogFile = new AtomicFile(new File(root, "catalog.json"));
    try { registry = new JSONObject(new String(registryFile.readFully(), StandardCharsets.UTF_8)); }
    catch (Exception ignored) { registry = new JSONObject(); }
  }
  private static IOException invalid(String message) { return new IOException(message); }
  public synchronized void installBundled() throws Exception {
    if (BuildConfig.LX_PLUGIN_PUBLIC_KEY.isEmpty() || BuildConfig.LX_PLUGIN_WRAP_KEY.isEmpty()) return;
    String[] files = context.getAssets().list("plugins/builtin");
    if (files == null) return;
    File temporary = new File(context.getCacheDir(), "lx-builtin.lxpack");
    for (String file : files) {
      java.util.regex.Matcher match = java.util.regex.Pattern.compile("([a-z][a-z0-9.-]+)-([0-9]+)\\.lxpack").matcher(file);
      if (!match.matches()) continue;
      String pluginId = match.group(1); int version = Integer.parseInt(match.group(2));
      JSONObject entry = find(pluginId);
      if (!Arrays.asList("lyrics", "equalizer").contains(entry.getString("kind"))) throw invalid("内置插件类型无效");
      bundledIds.add(pluginId);
      JSONObject active = registry.optJSONObject(pluginId);
      if (active != null && active.getInt("version") >= version && asset(pluginId, "plugin.json") != null) continue;
      try {
        try (InputStream input = context.getAssets().open("plugins/builtin/" + file); OutputStream output = new FileOutputStream(temporary)) {
          byte[] buffer = new byte[16384]; int count;
          while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        }
        installFile(temporary, pluginId, version, (id, phase, fraction) -> { });
      } finally { temporary.delete(); }
    }
  }
  private static String id(String value) throws IOException {
    if (!value.matches("[a-z][a-z0-9.-]{1,79}")) throw invalid("插件标识无效"); return value;
  }
  private static String safePath(String value) throws IOException {
    if (value.length() > 180 || !value.matches("[A-Za-z0-9_.\\-/]+") || value.startsWith("/")) throw invalid("插件文件路径无效");
    for (String part : value.split("/", -1)) if (part.isEmpty() || part.equals(".") || part.equals("..")) throw invalid("插件文件路径无效");
    return value;
  }
  private static void palette(JSONObject data) throws Exception {
    for (String role : Arrays.asList("background", "surface", "raised", "border", "text", "muted", "gold", "onGold"))
      if (!data.getString(role).matches("#[A-Fa-f0-9]{6}")) throw invalid("插件配色格式无效");
  }
  private static void stagePalettes(JSONObject data) throws Exception {
    String style = data.getString("style"), material = data.optString("material", "chrome");
    JSONObject palettes = data.getJSONObject("palettes"), materials = data.getJSONObject("materialPalettes");
    if (palettes.length() != 1 || !palettes.has(style) || materials.length() > 1 || (!"ripple".equals(style) && materials.length() != 0) || (materials.length() == 1 && !materials.has(material))) throw invalid("每个插件只支持一个歌词样式或材质");
    palette(palettes.getJSONObject(style));
    if (materials.has(material)) palette(materials.getJSONObject(material));
  }
  private static void validateDescriptor(JSONObject data, String kind, String pluginId, Set<String> files) throws Exception {
    if (!kind.equals(data.getString("kind")) || data.getInt("sdk") != SDK) throw invalid("插件入口与能力不一致");
    if (data.has("feature") && !pluginId.equals(data.getString("feature"))) throw invalid("插件功能与清单不一致");
    JSONObject runtime = data.optJSONObject("runtime");
    JSONObject nativeScene = data.optJSONObject("native");
    if (nativeScene != null) {
      String renderer = nativeScene.getString("renderer");
      if (nativeScene.getInt("api") != 1 || !Arrays.asList("canvas-scene-v1", "point-cloud-v1", "original-web-v1").contains(renderer) || !nativeScene.getString("mode").matches("[a-z0-9_-]{1,64}")) throw invalid("原生场景版本不兼容");
      if ("original-web-v1".equals(renderer) && (!pluginId.matches("visual\\.(folia|mineradio)\\.[a-z][a-z0-9-]+") || !files.contains(safePath(nativeScene.getString("entry"))))) throw invalid("原版渲染入口缺失");
      if ("point-cloud-v1".equals(renderer)) {
        for (String key : Arrays.asList("vertex", "fragment")) if (!files.contains(safePath(nativeScene.getString(key)))) throw invalid("场景着色器缺失");
        if (nativeScene.has("mesh") && !files.contains(safePath(nativeScene.getString("mesh")))) throw invalid("场景模型缺失");
      }
    }
    if (runtime != null && (runtime.getInt("api") != SDK || !"runtime.js".equals(runtime.getString("entry")) || !runtime.getString("token").matches("[a-f0-9]{64}") || !files.contains("runtime.js"))) throw invalid("插件界面入口不兼容");
    if (kind.equals("source")) {
      if (!"source.fusion".equals(pluginId) || !"source.js".equals(data.getString("entry")) || !files.contains("source.js")) throw invalid("音源入口无效");
    } else if (kind.equals("theme")) {
      JSONArray themes = data.getJSONArray("themes"); if (themes.length() < 1 || themes.length() > 128) throw invalid("主题数量无效");
      for (int i = 0; i < themes.length(); i++) {
        JSONObject theme = themes.getJSONObject(i), config = theme.getJSONObject("config"), colors = config.getJSONObject("themeColors"), extra = config.getJSONObject("extInfo");
        if (!theme.getString("id").matches("[A-Za-z0-9_-]{1,100}") || !(theme.get("name") instanceof String)) throw invalid("主题标识无效");
        for (String key : Arrays.asList("c-primary", "c-850", "c-450")) if (!(colors.get(key) instanceof String)) throw invalid("主题缺少必要颜色");
        for (Iterator<String> it = colors.keys(); it.hasNext();) if (!(colors.get(it.next()) instanceof String)) throw invalid("主题颜色格式无效");
        for (Iterator<String> it = extra.keys(); it.hasNext();) { Object value = extra.get(it.next()); if (value != JSONObject.NULL && !(value instanceof String)) throw invalid("主题属性格式无效"); }
      }
      JSONObject collection = data.optJSONObject("collection");
      if (collection != null) { palette(collection.getJSONObject("dark")); palette(collection.getJSONObject("light")); double radius = collection.getDouble("radius"); if (!Double.isFinite(radius) || radius < 0 || radius > 64) throw invalid("主题圆角无效"); }
    } else if (kind.equals("lyrics")) {
      if (data.has("capability")) {
        String capability = data.getString("capability");
        if (!Arrays.asList("ink-glow", "ink-gradient", "depth-alternate", "line-focus").contains(capability) || !("lyrics." + capability).equals(pluginId)) throw invalid("歌词功能不受支持");
      } else {
        String style = data.getString("style"), material = data.optString("material", "chrome");
        if (!("ripple".equals(style) ? "lyrics.ripple." + material : "lyrics." + style).equals(pluginId)) throw invalid("歌词样式与清单不一致");
        stagePalettes(data);
      }
    } else if (kind.equals("equalizer")) {
      JSONArray presets = data.optJSONArray("presets");
      if ((data.has("presets") && presets == null) || (presets == null && runtime == null)) throw invalid("音效功能入口无效");
      if (presets == null) presets = new JSONArray();
      if (presets.length() > 128) throw invalid("音效预设数量过多");
      for (int i = 0; i < presets.length(); i++) {
        JSONObject preset = presets.getJSONObject(i); if (preset.getString("name").length() > 80) throw invalid("音效预设名称过长");
        String[] gains = preset.getString("gains").split(",", -1); if (gains.length != 10) throw invalid("音效预设必须为十段");
        for (String gain : gains) { double value = Double.parseDouble(gain); if (!Double.isFinite(value) || value < -6 || value > 6) throw invalid("音效预设超出范围"); }
      }
    } else if (kind.equals("visual")) {
      if (pluginId.equals("visual.lyric-cleanup")) {
        JSONObject rules = data.getJSONObject("cleanup");
        for (String name : Arrays.asList("standard", "watermark", "aggressive")) {
          String pattern = rules.getString(name);
          if (pattern.length() > 1024) throw invalid("歌词净化规则过长");
          try { java.util.regex.Pattern.compile(pattern); } catch (java.util.regex.PatternSyntaxException failure) { throw invalid("歌词净化规则无效"); }
        }
      }
      if (data.has("engine")) stagePalettes(data);
      else {
        JSONArray palettes = data.optJSONArray("palettes");
        if (data.has("palettes") && (palettes == null || palettes.length() < 1 || palettes.length() > 16)) throw invalid("渐变方案无效");
        if (palettes != null) for (int i = 0; i < palettes.length(); i++) {
          JSONObject item = palettes.getJSONObject(i); JSONArray colors = item.getJSONArray("colors");
          if (!item.getString("id").matches("[a-z0-9-]{1,64}") || item.getString("name").length() > 80 || colors.length() < 2 || colors.length() > 8) throw invalid("渐变方案无效");
          for (int n = 0; n < colors.length(); n++) if (!colors.getString(n).matches("#[a-fA-F0-9]{6}")) throw invalid("渐变颜色无效");
        }
      }
      JSONObject shaders = data.optJSONObject("shaders");
      if (shaders != null) for (Iterator<String> it = shaders.keys(); it.hasNext();) { Object value = shaders.get(it.next()); if (!(value instanceof String) || ((String)value).isEmpty() || ((String)value).length() > 512000) throw invalid("视效着色器无效"); }
      JSONObject particle = data.optJSONObject("particle");
      if (particle != null) for (String name : Arrays.asList("flightMs", "handoffMs")) { double value = particle.getDouble(name); if (!Double.isFinite(value) || value < 1 || value > 10000) throw invalid("粒子时间参数无效"); }
      if (data.has("engine") && (!Arrays.asList("folia", "mineradio").contains(data.getString("engine")) || nativeScene == null && !files.contains("index.html"))) throw invalid("视效入口无效");
    }
  }
  private static byte[] decode(String value) { return Base64.decode(value, Base64.NO_WRAP); }
  private static byte[] read(InputStream input, long limit) throws IOException {
    ByteArrayOutputStream output = new ByteArrayOutputStream(); byte[] buffer = new byte[32768]; long count = 0;
    for (int n; (n = input.read(buffer)) != -1;) { count += n; if (count > limit) throw invalid("插件文件超过限制"); output.write(buffer, 0, n); }
    return output.toByteArray();
  }
  private static String hex(byte[] bytes) {
    StringBuilder out = new StringBuilder(); for (byte b : bytes) out.append(String.format(Locale.ROOT, "%02x", b & 255)); return out.toString();
  }
  private static String sha(File file) throws Exception {
    MessageDigest hash = MessageDigest.getInstance("SHA-256"); byte[] buffer = new byte[32768];
    try (InputStream in = new FileInputStream(file)) { for (int n; (n = in.read(buffer)) != -1;) hash.update(buffer, 0, n); }
    return hex(hash.digest());
  }
  private JSONObject verify(JSONObject envelope) throws Exception {
    if (BuildConfig.LX_PLUGIN_PUBLIC_KEY.isEmpty() || BuildConfig.LX_PLUGIN_WRAP_KEY.isEmpty()) throw invalid("Plugin trust configuration is not installed");
    byte[] payload = decode(envelope.getString("payload")); if (payload.length > MAX_JSON) throw invalid("插件清单过大");
    PublicKey key = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(decode(BuildConfig.LX_PLUGIN_PUBLIC_KEY)));
    Signature signature = Signature.getInstance("SHA256withRSA"); signature.initVerify(key); signature.update(payload);
    if (!signature.verify(decode(envelope.getString("signature")))) throw invalid("插件签名无效，未安装");
    return new JSONObject(new String(payload, StandardCharsets.UTF_8));
  }
  private static void write(AtomicFile file, byte[] bytes) throws IOException {
    FileOutputStream stream = file.startWrite();
    try { stream.write(bytes); file.finishWrite(stream); }
    catch (IOException error) { file.failWrite(stream); throw error; }
  }
  private static void removeTree(File file) throws IOException {
    // All callers pass children of our private store; never consume external paths here.
    if (!file.exists()) return;
    if (file.isDirectory()) { File[] children = file.listFiles(); if (children == null) throw invalid("无法读取插件目录"); for (File child : children) removeTree(child); }
    if (!file.delete()) throw invalid("无法清理插件文件");
  }
  private JSONObject signedCatalog(byte[] bytes) throws Exception {
    JSONObject value = verify(new JSONObject(new String(bytes, StandardCharsets.UTF_8)));
    if (value.getInt("sdk") != SDK || value.getLong("revision") < 1 || value.getJSONArray("plugins").length() > 4096) throw invalid("插件目录版本不兼容");
    return value;
  }
  private synchronized JSONObject catalog() throws Exception {
    if (cachedCatalog != null) return cachedCatalog;
    cachedCatalog = new JSONObject().put("sdk", SDK).put("revision", 0).put("plugins", new JSONArray());
    if (!BuildConfig.LX_PLUGIN_PUBLIC_KEY.isEmpty() && !BuildConfig.LX_PLUGIN_WRAP_KEY.isEmpty()) {
      try (InputStream in = context.getAssets().open("plugins/catalog-v1.json")) { cachedCatalog = signedCatalog(read(in, MAX_JSON)); } catch (IOException ignored) { /* Optional catalogue. */ }
    }
    try {
      JSONObject stored = signedCatalog(catalogFile.readFully());
      if (stored.getLong("revision") >= cachedCatalog.getLong("revision")) cachedCatalog = stored;
    } catch (Exception ignored) { /* A damaged or obsolete cache must not hide the bundled catalogue. */ }
    return cachedCatalog;
  }
  private synchronized JSONObject originalFontCatalog() throws Exception {
    if (originalFontCatalog == null) {
      try (InputStream input = context.getAssets().open("plugins/wordshub-fonts.json")) {
        originalFontCatalog = new JSONObject(new String(read(input, MAX_JSON), StandardCharsets.UTF_8));
      } catch (IOException | org.json.JSONException ignored) {
        originalFontCatalog = new JSONObject().put("fonts", new JSONObject());
      }
    }
    return originalFontCatalog;
  }
  private JSONObject originalFonts() throws Exception { return originalFontCatalog().getJSONObject("fonts"); }
  private static JSONObject wenkaiEntry() throws Exception {
    return new JSONObject().put("id", WENKAI_ID).put("kind", "font").put("sdk", SDK)
        .put("version", 1).put("minHost", 0).put("name", "霞鹜文楷屏幕版")
        .put("bytes", WENKAI_BYTES).put("directFont", true).put("localRecovery", true)
        .put("license", "SIL OFL 1.1").put("sourceUrl", WENKAI_SOURCE);
  }
  private JSONObject find(String pluginId) throws Exception {
    if (WENKAI_ID.equals(pluginId)) return wenkaiEntry();
    if (pluginId.startsWith("font.")) {
      JSONObject font = originalFonts().optJSONObject(pluginId);
      if (font != null) return font;
      throw invalid("此字体可在原仓库查看来源和授权");
    }
    JSONArray plugins = catalog().getJSONArray("plugins");
    for (int i = 0; i < plugins.length(); i++) {
      JSONObject plugin = plugins.getJSONObject(i);
      if (pluginId.equals(plugin.getString("id")) && !"font".equals(plugin.getString("kind"))) return plugin;
    }
    throw invalid(catalogConfigured() ? "当前目录没有此插件，请刷新目录或查看插件仓库" : "在线插件目录尚未配置，请查看插件仓库说明");
  }
  public String downloadTitle(String pluginId) throws Exception { return find(id(pluginId)).optString("name", pluginId); }
  private boolean catalogConfigured() {
    return !CATALOG.isEmpty() && !BuildConfig.LX_PLUGIN_PUBLIC_KEY.isEmpty() && !BuildConfig.LX_PLUGIN_WRAP_KEY.isEmpty();
  }
  private File revision(String pluginId, String revision) throws IOException {
    id(pluginId); if (!revision.matches("[0-9]+-[a-f0-9]{16}")) throw invalid("插件修订号无效");
    return new File(new File(root, pluginId), revision);
  }
  public synchronized File asset(String pluginId, String path) throws IOException {
    try {
      JSONObject entry = registry.optJSONObject(id(pluginId)); if (entry == null) return null;
      File directory = revision(pluginId, entry.getString("current"));
      File file = new File(directory, safePath(path));
      return file.isFile() && file.getCanonicalPath().startsWith(directory.getCanonicalPath() + File.separator) ? file : null;
    } catch (IOException error) { throw error; } catch (Exception ignored) { return null; }
  }
  public synchronized JSONObject descriptor(String pluginId) throws Exception {
    File file = asset(pluginId, "plugin.json"); if (file == null) return null;
    try (InputStream in = new FileInputStream(file)) { return new JSONObject(new String(read(in, MAX_JSON), StandardCharsets.UTF_8)); }
  }
  // 登记表在安装完成后整体替换；界面读取版本无需等待解包。
  public int installedVersion(String pluginId) {
    JSONObject entry = registry.optJSONObject(pluginId);
    return entry == null ? 0 : entry.optInt("version");
  }
  public synchronized String snapshot() {
    JSONObject value = new JSONObject(); JSONArray installed = new JSONArray();
    try {
      for (Iterator<String> it = registry.keys(); it.hasNext();) {
        String pluginId = it.next(); if (RETIRED.contains(pluginId)) continue;
        JSONObject entry = registry.getJSONObject(pluginId), descriptor = descriptor(pluginId);
        if (WENKAI_ID.equals(pluginId) && descriptor != null && asset(pluginId, descriptor.getString("file")) == null) continue;
        if (descriptor != null) installed.put(new JSONObject().put("id", pluginId).put("version", entry.getInt("version"))
          .put("kind", entry.getString("kind")).put("directory", asset(pluginId, "plugin.json").getParent())
          .put("rollback", entry.has("previous")).put("bundled", bundledIds.contains(pluginId)).put("descriptor", descriptor));
      }
      value.put("installed", installed).put("sdk", SDK).put("sequence", sequence).put("catalogConfigured", catalogConfigured());
      value.put("catalog", availablePlugins(installed));
    } catch (Exception ignored) { }
    return value.toString();
  }
  private JSONArray availablePlugins(JSONArray installed) throws Exception {
    JSONArray available = new JSONArray(), signed = catalog().getJSONArray("plugins");
    for (int i = 0; i < signed.length(); i++) {
      JSONObject plugin = signed.getJSONObject(i);
      if (!"font".equals(plugin.optString("kind"))) available.put(plugin);
    }
    JSONObject fonts = originalFonts();
    for (Iterator<String> it = fonts.keys(); it.hasNext();) available.put(fonts.getJSONObject(it.next()));
    boolean hasInstalledWenKai = false;
    // Preserve the ability to select fonts installed by older versions.
    for (int i = 0; i < installed.length(); i++) {
      JSONObject plugin = installed.getJSONObject(i);
      String pluginId = plugin.getString("id");
      if (!"font".equals(plugin.getString("kind")) || fonts.has(pluginId)) continue;
      JSONObject data = plugin.getJSONObject("descriptor");
      File file = asset(pluginId, data.getString("file"));
      if (file == null) continue;
      if (WENKAI_ID.equals(pluginId)) hasInstalledWenKai = true;
      available.put(new JSONObject().put("id", pluginId).put("kind", "font").put("sdk", SDK)
          .put("name", data.optString("name", pluginId)).put("version", plugin.getInt("version"))
          .put("bytes", file.length()).put("minHost", 0).put("localOnly", true)
          .put("preview", asset(pluginId, "0-preview.webp") != null)
          .put("license", data.optString("licenseLabel", "原库说明")).put("sourceUrl", data.optString("sourceUrl")));
    }
    if (!hasInstalledWenKai) available.put(wenkaiEntry());
    return available;
  }
  public synchronized String loadFont(String pluginId) throws Exception {
    JSONObject data = descriptor(pluginId);
    if (data == null || !"font".equals(data.optString("kind"))) throw invalid("字体插件尚未安装");
    File file = asset(pluginId, data.getString("file")); if (file == null) throw invalid("字体文件不可用，请重新安装");
    final boolean interfaceFont = "interface".equals(data.optString("scope"));
    if (file.getAbsolutePath().equals(interfaceFont ? interfaceFontPath : loadedFontPath)) return file.getAbsolutePath();
    final String previous = loadedFontFamily, family = data.getString("family");
    final Typeface typeface = Typeface.createFromFile(file);
    final Typeface bold = data.has("boldFile") ? Typeface.createFromFile(asset(pluginId, data.getString("boldFile"))) : Typeface.create(typeface, Typeface.BOLD);
    com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> {
      if (!interfaceFont && previous != null && !previous.equals(family)) for (int style = 0; style < 4; style++) ReactFontManager.getInstance().setTypeface(previous, style, Typeface.DEFAULT);
      ReactFontManager.getInstance().setTypeface(family, Typeface.NORMAL, typeface);
      ReactFontManager.getInstance().setTypeface(family, Typeface.BOLD, bold);
      ReactFontManager.getInstance().setTypeface(family, Typeface.ITALIC, Typeface.create(typeface, Typeface.ITALIC));
      ReactFontManager.getInstance().setTypeface(family, Typeface.BOLD_ITALIC, Typeface.create(bold, Typeface.BOLD_ITALIC));
    });
    if (interfaceFont) interfaceFontPath = file.getAbsolutePath();
    else { loadedFontFamily = family; loadedFontPath = file.getAbsolutePath(); }
    return file.getAbsolutePath();
  }
  public String fontPreview(String pluginId) throws Exception {
    if (!id(pluginId).startsWith("font.")) throw invalid("请选择字体");
    return preview(pluginId);
  }
  public String preview(String pluginId) throws Exception {
    Object lock = previewLocks.computeIfAbsent(id(pluginId), value -> new Object());
    synchronized (lock) { return loadPreview(pluginId); }
  }
  private String loadPreview(String pluginId) throws Exception {
    File installed = asset(pluginId, "0-preview.webp");
    if (installed != null && installed.isFile()) return installed.getAbsolutePath();
    JSONObject entry = find(id(pluginId));
    if (entry.optBoolean("directFont")) throw invalid("下载后可预览此字体");
    File cache = new File(context.getCacheDir(), "font-previews"); cache.mkdirs();
    File image = new File(cache, pluginId + "-" + entry.getInt("version") + ".webp");
    if (image.isFile()) return image.getAbsolutePath();
    JSONObject first = entry.getJSONArray("parts").getJSONObject(0); long bytes = first.getLong("bytes");
    if (bytes < 12 || bytes > 512 * 1024 || !entry.optBoolean("preview")) throw invalid("请刷新插件目录后预览");
    File piece = new File(cache, pluginId + ".lxpart");
    try {
      if (!piece.isFile() || piece.length() != bytes || !sha(piece).equals(first.getString("sha256"))) download(first.getString("url"), piece, bytes, first.getString("sha256"), pluginId, (id, phase, fraction) -> { });
      try (RandomAccessFile input = new RandomAccessFile(piece, "r")) {
        byte[] magic = new byte[8]; input.readFully(magic); if (!Arrays.equals(magic, MAGIC)) throw invalid("预览格式无效");
        int length = input.readInt(); if (length < 1 || length > 262144 || length > input.length() - 12) throw invalid("预览头无效");
        byte[] header = new byte[length]; input.readFully(header); JSONObject manifest = verify(new JSONObject(new String(header, StandardCharsets.UTF_8)));
        if (!pluginId.equals(manifest.getString("id")) || manifest.getInt("version") != entry.getInt("version") || manifest.getInt("sdk") != SDK || manifest.getInt("minHost") > BuildConfig.VERSION_CODE || !"lx-plugins-v1".equals(manifest.getString("keyId"))) throw invalid("预览与插件不一致");
        JSONObject file = manifest.getJSONArray("files").getJSONObject(0); int size = file.getInt("size"), raw = file.getInt("plainSize");
        if (!"0-preview.webp".equals(file.getString("path")) || file.getLong("offset") != 0 || size < 16 || size > input.length() - input.getFilePointer() || raw < 1 || raw > 1024 * 1024) throw invalid("预览内容无效");
        String prefix = "LXPACK1\n" + pluginId + "\n" + manifest.getInt("version");
        byte[] key = decrypt(decode(manifest.getString("wrappedKey")), decode(BuildConfig.LX_PLUGIN_WRAP_KEY), manifest.getString("wrapNonce"), prefix);
        byte[] encrypted = new byte[size]; input.readFully(encrypted); byte[] plain;
        try (GZIPInputStream gzip = new GZIPInputStream(new ByteArrayInputStream(decrypt(encrypted, key, file.getString("nonce"), prefix + "\n0-preview.webp")))) { plain = read(gzip, raw); }
        if (plain.length != raw || !hex(MessageDigest.getInstance("SHA-256").digest(plain)).equals(file.getString("sha256"))) throw invalid("预览校验失败");
        write(new AtomicFile(image), plain); return image.getAbsolutePath();
      }
    } finally { piece.delete(); }
  }
  public synchronized File runtimeFile(String pluginId) throws Exception {
    JSONObject data = descriptor(pluginId), active = registry.optJSONObject(id(pluginId));
    if (data == null || active == null) throw invalid("插件尚未安装");
    JSONObject runtime = data.optJSONObject("runtime");
    if (runtime == null || runtime.getInt("api") != SDK || !"runtime.js".equals(runtime.getString("entry"))) throw invalid("请更新此插件后再打开功能");
    File directory = revision(pluginId, active.getString("current")), code = asset(pluginId, "runtime.js"), descriptor = asset(pluginId, "plugin.json");
    if (code == null || descriptor == null || code.length() > 2 * 1024 * 1024) throw invalid("插件界面文件不可用，请重新下载");
    JSONObject manifest;
    try (InputStream in = new FileInputStream(new File(directory, "signed-manifest.json"))) { manifest = verify(new JSONObject(new String(read(in, 262144), StandardCharsets.UTF_8))); }
    if (!pluginId.equals(manifest.getString("id")) || manifest.getInt("version") != active.getInt("version")) throw invalid("插件修订信息无效");
    JSONArray files = manifest.getJSONArray("files"); int verified = 0;
    for (int i = 0; i < files.length(); i++) {
      JSONObject entry = files.getJSONObject(i); String name = entry.getString("path");
      if (!name.equals("runtime.js") && !name.equals("plugin.json")) continue;
      File file = new File(directory, name);
      if (file.length() != entry.getLong("plainSize") || !sha(file).equals(entry.getString("sha256"))) throw invalid("插件界面校验失败，请重新下载");
      verified++;
    }
    if (verified != 2) throw invalid("插件界面清单不完整");
    return code;
  }
  public synchronized void cleanupRetired() throws Exception {
    for (String pluginId : RETIRED) if (registry.has(pluginId)) remove(pluginId);
  }
  private void download(String url, File destination, long expected, String expectedHash, String pluginId, Progress progress) throws Exception {
    if (destination.isFile() && destination.length() == expected && sha(destination).equals(expectedHash)) return;
    String mirror = pluginId.startsWith("font.") ? null : PluginMirror.githubUrl(url);
    mirrors.download(pluginId, url, mirror, expected, source -> {
      progress.update(pluginId, "download", 0);
      downloadVerified(source, destination, expected, expectedHash, MessageDigest.getInstance("SHA-256"), pluginId, progress);
    });
  }
  private void downloadVerified(String url, File destination, long expected, String expectedHash, MessageDigest digest, String pluginId, Progress progress) throws IOException {
    File temporary = new File(destination.getPath() + ".part");
    HttpURLConnection connection = null;
    try {
      connection = PluginMirror.open(url, 15000, 20000, null);
      int status = connection.getResponseCode();
      if (status != 200) throw invalid("插件下载失败（" + status + "），可重试或导入本地插件");
      long count = 0, last = 0;
      try (InputStream input = connection.getInputStream(); FileOutputStream out = new FileOutputStream(temporary)) {
        byte[] buffer = new byte[32768];
        for (int n; (n = input.read(buffer)) != -1;) {
          count += n; if (count > expected || count > MAX_PACKAGE) throw invalid("下载内容超过插件清单大小");
          out.write(buffer, 0, n); digest.update(buffer, 0, n);
          long now = android.os.SystemClock.uptimeMillis(); if (now - last > 200) { progress.update(pluginId, "download", expected > 0 ? (double)count / expected : 0); last = now; }
        }
        out.getFD().sync();
      }
      if (count != expected || !hex(digest.digest()).equals(expectedHash)) throw invalid("插件下载校验失败，请重试");
      if (destination.exists() && !destination.delete()) throw invalid("无法更新下载文件");
      if (!temporary.renameTo(destination)) {
        try (InputStream source = new FileInputStream(temporary); FileOutputStream output = new FileOutputStream(destination)) {
          byte[] buffer = new byte[32768]; for (int n; (n = source.read(buffer)) != -1;) output.write(buffer, 0, n);
          output.getFD().sync();
        }
      }
    } finally { if (connection != null) connection.disconnect(); temporary.delete(); }
  }
  private byte[] fetchCatalogue(String url) throws Exception {
    HttpURLConnection connection = PluginMirror.open(url, 15000, 15000, null);
    try {
      if (connection.getResponseCode() != 200) throw invalid("暂时无法获取插件目录，已安装插件仍可离线使用");
      try (InputStream in = connection.getInputStream()) { return read(in, MAX_JSON); }
    } finally { connection.disconnect(); }
  }
  public String refresh() throws Exception {
    if (!catalogConfigured()) throw invalid("在线插件目录尚未配置，请查看插件仓库说明");
    byte[] bytes;
    JSONObject data;
    try { bytes = fetchCatalogue(CATALOG); data = signedCatalog(bytes); }
    catch (Exception unavailable) {
      String mirror = PluginMirror.githubUrl(CATALOG);
      if (mirror == null || Thread.currentThread().isInterrupted()) throw unavailable;
      bytes = fetchCatalogue(mirror); data = signedCatalog(bytes);
    }
    synchronized (this) {
      if (data.getLong("revision") >= catalog().getLong("revision")) { write(catalogFile, bytes); cachedCatalog = data; sequence++; }
    }
    return snapshot();
  }
  public String install(String pluginId, Progress progress) throws Exception {
    id(pluginId);
    java.util.concurrent.FutureTask<String> task = new java.util.concurrent.FutureTask<>(() -> installDownloaded(pluginId, progress));
    java.util.concurrent.FutureTask<String> current = installs.putIfAbsent(pluginId, task);
    if (current != null) {
      String result = awaitInstall(current);
      progress.update(pluginId, "ready", 1);
      return result;
    }
    try { task.run(); return awaitInstall(task); }
    finally { installs.remove(pluginId, task); }
  }
  private String awaitInstall(java.util.concurrent.FutureTask<String> task) throws Exception {
    try { return task.get(); }
    catch (java.util.concurrent.ExecutionException error) {
      Throwable cause = error.getCause();
      if (cause instanceof Exception) throw (Exception)cause;
      if (cause instanceof Error) throw (Error)cause;
      throw invalid("插件下载未完成，请重试");
    }
  }
  private String installDownloaded(String pluginId, Progress progress) throws Exception {
    if (WENKAI_ID.equals(pluginId)) return restoreWenKai(progress);
    id(pluginId); JSONObject entry = find(pluginId); long bytes = entry.getLong("bytes");
    if (entry.getInt("minHost") > BuildConfig.VERSION_CODE) throw invalid("请先更新播放器再安装此插件");
    if (entry.optBoolean("directFont") && pluginId.startsWith("font.ff.")) return installOriginalFont(entry, progress);
    if (bytes < 1 || bytes > MAX_PACKAGE + 262156) throw invalid("插件大小无效");
    File downloads = new File(context.getCacheDir(), "lx-plugin-downloads"); downloads.mkdirs();
    File target = new File(downloads, pluginId + "-" + entry.getInt("version") + ".lxpack");
    JSONArray parts = entry.optJSONArray("parts");
    if (parts == null) download(entry.getString("url"), target, bytes, entry.getString("sha256"), pluginId, progress);
    else {
      if (parts.length() < 1 || parts.length() > 64) throw invalid("插件分片清单无效");
      long count = 0;
      try (FileOutputStream out = new FileOutputStream(target)) {
        for (int i = 0; i < parts.length(); i++) {
          JSONObject part = parts.getJSONObject(i); long size = part.getLong("bytes");
          if (size < 1 || size > 8 * 1024 * 1024 || (count += size) > bytes) throw invalid("插件分片大小无效");
          File piece = new File(downloads, pluginId + "-" + entry.getInt("version") + "-" + i + ".lxpart");
          final long completed = count - size;
          download(part.getString("url"), piece, size, part.getString("sha256"), pluginId, (id, phase, fraction) -> progress.update(id, phase, (completed + size * fraction) / bytes));
          try (InputStream in = new FileInputStream(piece)) { byte[] buffer = new byte[32768]; for (int n; (n = in.read(buffer)) != -1;) out.write(buffer, 0, n); }
        }
        out.getFD().sync();
      }
      if (count != bytes || !sha(target).equals(entry.getString("sha256"))) throw invalid("完整插件校验失败");
    }
    String result = installFile(target, pluginId, entry.getInt("version"), progress);
    target.delete();
    if (parts != null) for (int i = 0; i < parts.length(); i++) new File(downloads, pluginId + "-" + entry.getInt("version") + "-" + i + ".lxpart").delete();
    return result;
  }
  private synchronized boolean hasUsableWenKai() throws Exception {
    JSONObject data = descriptor(WENKAI_ID);
    if (data == null || !"font".equals(data.optString("kind")) || data.optString("family").isEmpty()) return false;
    return usableFont(asset(WENKAI_ID, data.getString("file"))) &&
        (!data.has("boldFile") || usableFont(asset(WENKAI_ID, data.getString("boldFile"))));
  }
  private static boolean usableFont(File file) {
    if (file == null || !file.isFile()) return false;
    try {
      return Build.VERSION.SDK_INT >= 26
          ? new Typeface.Builder(file).build() != null : Typeface.createFromFile(file) != null;
    } catch (RuntimeException invalidFont) { return false; }
  }
  private static void verifyWenKai(File file) throws Exception {
    if (file.length() != WENKAI_BYTES || !WENKAI_SHA.equals(sha(file))) throw invalid("内置文楷校验失败");
  }
  private String restoreWenKai(Progress progress) throws Exception {
    if (hasUsableWenKai()) {
      progress.update(WENKAI_ID, "ready", 1);
      return snapshot();
    }
    File temporary = File.createTempFile("lx-wenkai-", ".font", context.getCacheDir());
    try {
      // This asset ships in the host APK. Remote and imported fonts keep their existing validators.
      try (InputStream input = context.getAssets().open("fonts/" + WENKAI_FILE);
           FileOutputStream output = new FileOutputStream(temporary)) {
        byte[] buffer = new byte[32768];
        int total = 0;
        for (int count; (count = input.read(buffer)) != -1;) {
          total += count;
          if (total > WENKAI_BYTES) throw invalid("内置文楷大小不符");
          output.write(buffer, 0, count);
        }
        output.getFD().sync();
      }
      verifyWenKai(temporary);
      if (!usableFont(temporary)) throw invalid("内置文楷无法加载");
      return activateWenKai(temporary, progress);
    } finally { temporary.delete(); }
  }
  private synchronized String activateWenKai(File source, Progress progress) throws Exception {
    // An import may have finished while the asset was validated.
    if (hasUsableWenKai()) {
      progress.update(WENKAI_ID, "ready", 1);
      return snapshot();
    }
    JSONObject previous = registry.optJSONObject(WENKAI_ID);
    int version = previous == null ? 1 : Math.max(1, previous.getInt("version"));
    String revision = version + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    File staging = new File(root, ".staging");
    removeTree(staging);
    if (!staging.mkdirs()) throw invalid("无法准备字体安装目录");
    try {
      if (!source.renameTo(new File(staging, WENKAI_FILE))) throw invalid("无法保存字体文件");
      JSONObject data = new JSONObject().put("sdk", SDK).put("kind", "font").put("file", WENKAI_FILE)
          .put("family", "LXGWWenKaiScreen").put("name", "霞鹜文楷屏幕版")
          .put("licenseLabel", "SIL OFL 1.1").put("sourceUrl", WENKAI_SOURCE);
      write(new AtomicFile(new File(staging, "plugin.json")), data.toString().getBytes(StandardCharsets.UTF_8));
      return activate(staging, WENKAI_ID, "font", version, previous, revision, progress);
    } finally { if (staging.exists()) removeTree(staging); }
  }
  private static MessageDigest fontDigest(long bytes) throws NoSuchAlgorithmException {
    MessageDigest digest = MessageDigest.getInstance("SHA-1");
    digest.update(("blob " + bytes + "\0").getBytes(StandardCharsets.US_ASCII));
    return digest;
  }
  private static String originalFontFile(JSONObject font) throws Exception {
    String path = font.getString("sourcePath").toLowerCase(Locale.ROOT);
    if (path.endsWith(".ttf")) return "font.ttf";
    if (path.endsWith(".otf")) return "font.otf";
    throw invalid("字体格式不受支持");
  }
  private String installOriginalFont(JSONObject entry, Progress progress) throws Exception {
    String pluginId = entry.getString("id"), path = entry.getString("sourcePath");
    String commit = originalFontCatalog().getString("commit"), blob = entry.getString("gitBlob");
    long bytes = entry.getLong("bytes");
    if (!path.startsWith("assets/font/") || !commit.matches("[a-f0-9]{40}") || !blob.matches("[a-f0-9]{40}")
        || bytes < 1 || bytes > 96L * 1024 * 1024) throw invalid("字体目录条目无效");
    Uri.Builder address = new Uri.Builder().scheme("https").authority("raw.githubusercontent.com")
        .appendPath("wordshub").appendPath("free-font").appendPath(commit);
    for (String part : path.split("/", -1)) {
      if (part.isEmpty() || part.equals(".") || part.equals("..")) throw invalid("字体来源路径无效");
      address.appendPath(part);
    }
    File temporary = File.createTempFile("lx-font-", ".download", context.getCacheDir());
    try {
      downloadVerified(address.build().toString(), temporary, bytes, blob, fontDigest(bytes), pluginId, progress);
      return activateOriginalFont(entry, temporary, progress);
    } finally { temporary.delete(); }
  }
  private synchronized String activateOriginalFont(JSONObject entry, File source, Progress progress) throws Exception {
    String pluginId = entry.getString("id"), file = originalFontFile(entry);
    int version = entry.getInt("version");
    JSONObject previous = registry.optJSONObject(pluginId);
    if (previous != null && previous.getInt("version") > version) throw invalid("不能安装旧版字体");
    File staging = new File(root, ".staging");
    removeTree(staging);
    if (!staging.mkdirs()) throw invalid("无法准备字体安装目录");
    try {
      File font = new File(staging, file);
      if (!source.renameTo(font)) throw invalid("无法保存字体文件");
      Typeface.createFromFile(font);
      JSONObject descriptor = new JSONObject().put("sdk", SDK).put("kind", "font").put("file", file)
          .put("family", "LXFF_" + pluginId.substring("font.ff.".length())).put("name", entry.getString("name"))
          .put("licenseLabel", entry.getString("license")).put("sourceUrl", entry.getString("sourceUrl"));
      write(new AtomicFile(new File(staging, "plugin.json")), descriptor.toString().getBytes(StandardCharsets.UTF_8));
      String revision = version + "-" + entry.getString("gitBlob").substring(0, 16);
      return activate(staging, pluginId, "font", version, previous, revision, progress);
    } finally { if (staging.exists()) removeTree(staging); }
  }
  private byte[] decrypt(byte[] bytes, byte[] key, String nonce, String aad) throws Exception {
    byte[] iv = decode(nonce); if (iv.length != 12 || key.length != 32) throw invalid("插件加密参数无效");
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
    cipher.updateAAD(aad.getBytes(StandardCharsets.UTF_8)); return cipher.doFinal(bytes);
  }
  synchronized String installFile(File source, String expectedId, int expectedVersion, Progress progress) throws Exception {
    File staging = new File(root, ".staging"); removeTree(staging); staging.mkdirs();
    try (RandomAccessFile input = new RandomAccessFile(source, "r")) {
      if (input.length() > MAX_PACKAGE + 262156 || input.length() < 12) throw invalid("插件文件大小无效");
      byte[] magic = new byte[8]; input.readFully(magic); if (!Arrays.equals(magic, MAGIC)) throw invalid("请选择 .lxpack 加密插件");
      int headerSize = input.readInt(); if (headerSize <= 0 || headerSize > 262144) throw invalid("插件头无效");
      byte[] header = new byte[headerSize]; input.readFully(header);
      JSONObject manifest = verify(new JSONObject(new String(header, StandardCharsets.UTF_8)));
      String pluginId = id(manifest.getString("id")), kind = manifest.getString("kind"); int version = manifest.getInt("version");
      if (RETIRED.contains(pluginId)) throw invalid("此插件已停用，请下载对应的独立功能");
      if (!Arrays.asList("font", "theme", "lyrics", "visual", "equalizer", "source").contains(kind) || version < 1) throw invalid("不支持的插件类型");
      if ((expectedId != null && !expectedId.equals(pluginId)) || (expectedVersion > 0 && expectedVersion != version)) throw invalid("插件与目录不一致");
      if (manifest.getInt("sdk") != SDK || manifest.getInt("minHost") > BuildConfig.VERSION_CODE || !"lx-plugins-v1".equals(manifest.getString("keyId"))) throw invalid("插件版本不兼容，请更新播放器");
      JSONObject previous = registry.optJSONObject(pluginId);
      if (previous != null && previous.getInt("version") > version) throw invalid("不能安装旧版插件，请使用回退功能");
      String prefix = "LXPACK1\n" + pluginId + "\n" + version;
      byte[] key = decrypt(decode(manifest.getString("wrappedKey")), decode(BuildConfig.LX_PLUGIN_WRAP_KEY), manifest.getString("wrapNonce"), prefix);
      long base = input.getFilePointer(), offset = 0, plainSize = 0;
      if (manifest.getLong("size") != input.length() - base || manifest.getLong("size") > MAX_PACKAGE) throw invalid("插件内容长度无效");
      JSONArray files = manifest.getJSONArray("files"); Set<String> seen = new HashSet<>();
      if (files.length() < 1 || files.length() > 512) throw invalid("插件文件数量无效");
      progress.update(pluginId, "verify", 0);
      for (int i = 0; i < files.length(); i++) {
        JSONObject entry = files.getJSONObject(i); String name = safePath(entry.getString("path"));
        long size = entry.getLong("size"), rawSize = entry.getLong("plainSize");
        long fileLimit = kind.equals("font") ? 96L * 1024 * 1024 : MAX_FILE;
        if (!seen.add(name) || entry.getLong("offset") != offset || size < 16 || size > fileLimit || rawSize < 0 || rawSize > fileLimit || (plainSize += rawSize) > MAX_PLAIN || offset + size > input.length() - base) throw invalid("插件文件边界无效");
        byte[] encrypted = new byte[(int)size]; input.readFully(encrypted); offset += size;
        byte[] compressed = decrypt(encrypted, key, entry.getString("nonce"), prefix + "\n" + name);
        File output = new File(staging, name); output.getParentFile().mkdirs();
        MessageDigest digest = MessageDigest.getInstance("SHA-256"); long count = 0;
        try (GZIPInputStream gzip = new GZIPInputStream(new ByteArrayInputStream(compressed)); FileOutputStream out = new FileOutputStream(output)) {
          byte[] buffer = new byte[32768]; for (int n; (n = gzip.read(buffer)) != -1;) { count += n; if (count > rawSize) throw invalid("插件解压长度无效"); out.write(buffer, 0, n); digest.update(buffer, 0, n); } out.getFD().sync();
        }
        if (count != rawSize || !hex(digest.digest()).equals(entry.getString("sha256"))) throw invalid("插件内容校验失败");
        progress.update(pluginId, "verify", (double)(i + 1) / files.length());
      }
      if (offset != manifest.getLong("size") || plainSize != manifest.getLong("plainSize") || !seen.contains("plugin.json")) throw invalid("插件内容不完整");
      JSONObject descriptor;
      try (InputStream in = new FileInputStream(new File(staging, "plugin.json"))) { descriptor = new JSONObject(new String(read(in, MAX_JSON), StandardCharsets.UTF_8)); }
      validateDescriptor(descriptor, kind, pluginId, seen);
      if (kind.equals("font")) {
        File font = new File(staging, safePath(descriptor.getString("file")));
        if (!seen.contains(descriptor.getString("file")) || !descriptor.getString("family").matches("[A-Za-z0-9_-]{1,100}")) throw invalid("字体入口无效");
        Typeface.createFromFile(font); // Fail before activation if the native font parser rejects it.
      }
      write(new AtomicFile(new File(staging, "signed-manifest.json")), header);
      String revision = version + "-" + hex(MessageDigest.getInstance("SHA-256").digest(header)).substring(0, 16);
      return activate(staging, pluginId, kind, version, previous, revision, progress);
    } finally { if (staging.exists()) removeTree(staging); }
  }
  private String activate(File staging, String pluginId, String kind, int version, JSONObject previous, String revision, Progress progress) throws Exception {
    File destination = revision(pluginId, revision); destination.getParentFile().mkdirs();
    if (destination.exists()) removeTree(staging);
    else if (!staging.renameTo(destination)) throw invalid("插件安装未完成，原版已保留");
    JSONObject next = new JSONObject(registry.toString()); JSONObject active = new JSONObject().put("current", revision).put("version", version).put("kind", kind);
    if (previous != null && !previous.getString("current").equals(revision)) active.put("previous", previous.getString("current")).put("previousVersion", previous.getInt("version"));
    else if (previous != null && previous.has("previous")) active.put("previous", previous.getString("previous")).put("previousVersion", previous.getInt("previousVersion"));
    next.put(pluginId, active); write(registryFile, next.toString().getBytes(StandardCharsets.UTF_8)); registry = next; sequence++;
    File[] revisions = destination.getParentFile().listFiles(); if (revisions != null) for (File old : revisions) if (!old.getName().equals(revision) && !old.getName().equals(active.optString("previous"))) try { removeTree(old); } catch (IOException ignored) { }
    progress.update(pluginId, "ready", 1); return snapshot();
  }
  public String importFile(String uri, Progress progress) throws Exception {
    File temporary = new File(context.getCacheDir(), "lx-plugin-import.lxpack");
    try {
      Uri source = Uri.parse(uri); if (!"content".equals(source.getScheme()) && !"file".equals(source.getScheme())) throw invalid("请选择本地插件文件");
      try (InputStream in = context.getContentResolver().openInputStream(source); FileOutputStream out = new FileOutputStream(temporary)) {
        if (in == null) throw invalid("无法读取插件文件"); long count = 0; byte[] buffer = new byte[32768];
        for (int n; (n = in.read(buffer)) != -1;) { count += n; if (count > MAX_PACKAGE + 262156) throw invalid("插件文件过大"); out.write(buffer, 0, n); }
      }
      return installFile(temporary, null, 0, progress);
    } finally { temporary.delete(); }
  }
  public synchronized String rollback(String pluginId) throws Exception {
    JSONObject old = registry.getJSONObject(id(pluginId)); if (!old.has("previous")) throw invalid("没有可回退的版本");
    File previous = revision(pluginId, old.getString("previous"));
    File signed = new File(previous, "signed-manifest.json");
    if (signed.isFile()) {
      JSONObject manifest;
      try (InputStream in = new FileInputStream(signed)) { manifest = verify(new JSONObject(new String(read(in, 262144), StandardCharsets.UTF_8))); }
      JSONArray files = manifest.getJSONArray("files");
      for (int i = 0; i < files.length(); i++) { JSONObject entry = files.getJSONObject(i); File file = new File(previous, safePath(entry.getString("path"))); if (file.length() != entry.getLong("plainSize") || !sha(file).equals(entry.getString("sha256"))) throw invalid("历史插件已损坏，请重新下载"); }
    } else {
      verifyOriginalFontRevision(pluginId, previous);
    }
    JSONObject next = new JSONObject(registry.toString()); next.put(pluginId, new JSONObject().put("current", old.getString("previous")).put("version", old.getInt("previousVersion"))
      .put("previous", old.getString("current")).put("previousVersion", old.getInt("version")).put("kind", old.getString("kind")));
    write(registryFile, next.toString().getBytes(StandardCharsets.UTF_8)); registry = next; sequence++; return snapshot();
  }
  private void verifyOriginalFontRevision(String pluginId, File previous) throws Exception {
    if (WENKAI_ID.equals(pluginId)) { verifyWenKai(new File(previous, WENKAI_FILE)); return; }
    JSONObject entry = originalFonts().optJSONObject(pluginId);
    if (entry == null) throw invalid("历史字体已不可用，请查看字体来源");
    String blob = entry.getString("gitBlob");
    long bytes = entry.getLong("bytes");
    File file = new File(previous, originalFontFile(entry));
    if (!previous.getName().equals(entry.getInt("version") + "-" + blob.substring(0, 16)) || file.length() != bytes) {
      throw invalid("历史字体已损坏，请重新下载");
    }
    MessageDigest digest = fontDigest(bytes);
    try (InputStream input = new FileInputStream(file)) {
      byte[] buffer = new byte[32768];
      for (int count; (count = input.read(buffer)) != -1;) digest.update(buffer, 0, count);
    }
    if (!hex(digest.digest()).equals(blob)) throw invalid("历史字体已损坏，请重新下载");
  }
  public synchronized String remove(String pluginId) throws Exception {
    if (bundledIds.contains(pluginId)) throw invalid("内置功能随播放器提供，可在对应设置中关闭");
    id(pluginId); JSONObject data = descriptor(pluginId); JSONObject next = new JSONObject(registry.toString()); next.remove(pluginId);
    write(registryFile, next.toString().getBytes(StandardCharsets.UTF_8)); registry = next; sequence++;
    if (data != null && "font".equals(data.optString("kind"))) {
      final String family = data.getString("family");
      com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> ReactFontManager.getInstance().setTypeface(family, Typeface.NORMAL, Typeface.DEFAULT));
      if (data.getString("family").equals(loadedFontFamily)) { loadedFontFamily = null; loadedFontPath = null; }
    }
    removeTree(new File(root, pluginId)); return snapshot();
  }
}
