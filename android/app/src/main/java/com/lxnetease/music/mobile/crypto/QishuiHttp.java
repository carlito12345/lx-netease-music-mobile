package com.lxnetease.music.mobile.crypto;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.WritableMap;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

final class QishuiHttp {
  static WritableMap request(String address, String body, ReadableMap headers) throws Exception {
    URL url = new URL(address);
    String host = url.getHost();
    ReadableMapKeySetIterator keys = headers.keySetIterator();
    boolean mediaMetadata = "vod-luna.douyin.com".equals(host) && body == null && !keys.hasNextKey();
    boolean publicCatalog = "api.qishui.com".equals(host) && body == null && !keys.hasNextKey()
        && ("/luna/search/track".equals(url.getPath()) || "/luna/search/playlist".equals(url.getPath())
            || "/luna/playlist/detail".equals(url.getPath()) || "/luna/h5/track_v2".equals(url.getPath()));
    boolean publicDiscovery = "beta-luna.douyin.com".equals(host) && body != null
        && headers.toHashMap().size() == 1 && "application/json".equals(headers.getString("Content-Type"))
        && "/luna/discover/mix".equals(url.getPath());
    if (!"https".equals(url.getProtocol()) || url.getPort() != -1 || url.getUserInfo() != null
        || !("open.douyin.com".equals(host) || "open.qishui.com".equals(host)
            || "open-client.douyin.com".equals(host) || mediaMetadata || publicCatalog || publicDiscovery)) {
      throw new IllegalArgumentException("Unexpected Qishui endpoint");
    }
    return fetch(url, body, headers, "LunaOpenSDK/1.0.10");
  }

  static WritableMap requestQQMusic(String address, String body, String cookie) throws Exception {
    URL url = new URL(address);
    String path = url.getPath();
    boolean accountList = "c.y.qq.com".equals(url.getHost()) && body == null
        && ("/rsc/fcgi-bin/fcg_user_created_diss".equals(path) || "/fav/fcgi-bin/fcg_get_profile_order_asset.fcg".equals(path));
    boolean playlist = "u.y.qq.com".equals(url.getHost()) && body != null && "/cgi-bin/musicu.fcg".equals(path);
    if (!"https".equals(url.getProtocol()) || url.getPort() != -1 || url.getUserInfo() != null || !(accountList || playlist)) {
      throw new IllegalArgumentException("Unexpected QQ Music endpoint");
    }
    WritableMap headers = Arguments.createMap();
    headers.putString("Cookie", cookie);
    headers.putString("Referer", "https://y.qq.com/");
    headers.putString("Origin", "https://y.qq.com");
    if (body != null) headers.putString("Content-Type", "application/json; charset=UTF-8");
    return fetch(url, body, headers, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36");
  }

  private static WritableMap fetch(URL url, String body, ReadableMap headers, String userAgent) throws Exception {
    ReadableMapKeySetIterator keys = headers.keySetIterator();
    HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
    try {
      connection.setInstanceFollowRedirects(false);
      connection.setUseCaches(false);
      connection.setConnectTimeout(12000);
      connection.setReadTimeout(20000);
      connection.setRequestProperty("User-Agent", userAgent);
      while (keys.hasNextKey()) {
        String key = keys.nextKey();
        connection.setRequestProperty(key, headers.getString(key));
      }
      if (body != null) {
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        try (OutputStream output = connection.getOutputStream()) {
          output.write(body.getBytes(StandardCharsets.UTF_8));
        }
      }
      int status = connection.getResponseCode();
      WritableMap result = Arguments.createMap();
      result.putInt("status", status);
      result.putString("guard", connection.getHeaderField("bd-ticket-guard-server-data"));
      if (status >= 200 && status < 300) {
        try (InputStream input = connection.getInputStream()) {
          ByteArrayOutputStream output = new ByteArrayOutputStream();
          byte[] buffer = new byte[8192];
          int size;
          while ((size = input.read(buffer)) != -1) {
            if (output.size() + size > 4 * 1024 * 1024) throw new IllegalStateException("Qishui response too large");
            output.write(buffer, 0, size);
          }
          result.putString("body", new String(output.toByteArray(), StandardCharsets.UTF_8));
        }
      }
      return result;
    } finally {
      connection.disconnect();
    }
  }
}
