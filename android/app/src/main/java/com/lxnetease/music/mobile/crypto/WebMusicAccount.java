package com.lxnetease.music.mobile.crypto;

import android.webkit.CookieManager;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.WritableMap;
import java.io.ByteArrayOutputStream;
import java.net.URL;
import java.nio.ByteBuffer;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** First-party web account transport. Public protocol metadata never receives account headers. */
final class WebMusicAccount {
  static final String HASH_SOURCE = "https://raw.githubusercontent.com/rukamori/ArchiveTune/main/spotifycore/src/moe/rukamori/archivetune/spotify/SpotifyHashProvider.kt";
  static final String TOKEN_CONFIG = "https://gist.githubusercontent.com/sonic-liberation/22ed9c6ba463899e933427f7de1f0eef/raw/nuances.json";

  static String[] origins(String provider) {
    if ("youtube".equals(provider)) return new String[]{"https://accounts.google.com", "https://www.google.com",
        "https://youtube.com", "https://m.youtube.com", "https://www.youtube.com", "https://music.youtube.com"};
    if ("spotify".equals(provider)) return new String[]{"https://accounts.spotify.com", "https://open.spotify.com"};
    throw new IllegalArgumentException("Unsupported web account");
  }

  static String cookies(String provider, boolean clear) {
    CookieManager manager = CookieManager.getInstance();
    Map<String, String> values = new LinkedHashMap<>();
    for (String origin : origins(provider)) {
      String raw = manager.getCookie(origin);
      if (raw == null) continue;
      for (String item : raw.split(";")) {
        int equals = item.indexOf('=');
        if (equals < 1) continue;
        String key = item.substring(0, equals).trim(), value = item.substring(equals + 1).trim();
        if (!key.matches("[A-Za-z0-9_-]{1,128}") || value.isEmpty()) continue;
        values.put(key, value);
        if (clear) {
          String suffix = "; Path=/; Max-Age=0; Secure";
          manager.setCookie(origin, key + "=" + suffix);
          String domain = origin.endsWith(".google.com") ? "google.com" : "youtube".equals(provider) ? "youtube.com" : "spotify.com";
          manager.setCookie(origin, key + "=" + suffix + "; Domain=." + domain);
        }
      }
    }
    manager.flush();
    StringBuilder result = new StringBuilder();
    for (Map.Entry<String, String> entry : values.entrySet()) {
      if (result.length() > 0) result.append("; ");
      result.append(entry.getKey()).append('=').append(entry.getValue());
    }
    if (result.length() > 32768) throw new IllegalArgumentException("Web session is too large");
    return clear ? "" : result.toString();
  }

  static boolean publicMetadata(String address) {
    return TOKEN_CONFIG.equals(address) || HASH_SOURCE.equals(address);
  }

  static void validate(String address, String body, Map<String, Object> headers) throws Exception {
    URL url = new URL(address);
    String host = url.getHost(), path = url.getPath();
    boolean metadata = publicMetadata(address);
    boolean youtube = "music.youtube.com".equals(host) && (body == null && "/".equals(path)
        || body != null && ("/youtubei/v1/browse".equals(path) || "/youtubei/v1/account/account_menu".equals(path)));
    boolean spotify = "open.spotify.com".equals(host) && body == null
        && ("/api/token".equals(path) || "/api/server-time".equals(path));
    boolean graph = "api-partner.spotify.com".equals(host) && body != null && "/pathfinder/v2/query".equals(path);
    boolean profile = "api.spotify.com".equals(host) && body == null && "/v1/me".equals(path);
    if (!"https".equals(url.getProtocol()) || url.getPort() != -1 || url.getUserInfo() != null || url.getRef() != null
        || !(metadata || youtube || spotify || graph || profile) || address.length() > 4096
        || metadata && body != null || body != null && body.length() > 1024 * 1024) {
      throw new IllegalArgumentException("Unexpected music account endpoint");
    }
    for (Map.Entry<String, Object> entry : headers.entrySet()) {
      String key = entry.getKey().toLowerCase(Locale.US);
      if (!(entry.getValue() instanceof String)) throw new IllegalArgumentException("Invalid account header");
      String value = (String) entry.getValue();
      if (value.length() > 32768 || value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0 || value.indexOf('\0') >= 0
          || !(key.matches("accept|accept-language|content-type|user-agent|origin|x-origin|referer|cookie|authorization|app-platform|x-goog-authuser|x-goog-visitor-id|x-goog-pageid|x-youtube-client-name|x-youtube-client-version|x-youtube-bootstrap-logged-in"))
          || metadata && !(key.equals("accept") || key.equals("user-agent"))
          || key.equals("cookie") && !(youtube || spotify)
          || key.equals("authorization") && !(youtube || graph || profile)) {
        throw new IllegalArgumentException("Unexpected music account header");
      }
    }
  }

  static WritableMap request(String address, String body, ReadableMap headers) throws Exception {
    validate(address, body, headers.toHashMap());
    return QishuiHttp.fetch(new URL(address), body, headers,
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
  }

  static String totp(String secret, double seconds) throws Exception {
    if (secret == null || !secret.matches("[A-Za-z2-7]{16,256}={0,6}") || !Double.isFinite(seconds) || seconds < 0 || seconds > 1e12) {
      throw new IllegalArgumentException("Invalid web token configuration");
    }
    ByteArrayOutputStream decoded = new ByteArrayOutputStream();
    int bits = 0, buffer = 0;
    for (char c : secret.toUpperCase(Locale.US).replace("=", "").toCharArray()) {
      buffer = (buffer << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c); bits += 5;
      if (bits >= 8) { bits -= 8; decoded.write((buffer >> bits) & 255); }
    }
    Mac mac = Mac.getInstance("HmacSHA1");
    mac.init(new SecretKeySpec(decoded.toByteArray(), "HmacSHA1"));
    byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong((long) Math.floor(seconds / 30)).array());
    int offset = hash[hash.length - 1] & 15;
    int value = ByteBuffer.wrap(hash, offset, 4).getInt() & 0x7fffffff;
    return String.format(Locale.US, "%06d", value % 1000000);
  }
}
