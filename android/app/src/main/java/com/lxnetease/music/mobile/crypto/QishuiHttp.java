package com.lxnetease.music.mobile.crypto;

import android.net.Uri;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.WritableMap;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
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

  static WritableMap finishKuwoLogin(String code) throws Exception {
    if (!code.matches("[A-Za-z0-9_-]{1,256}")) throw new IllegalArgumentException("Unexpected Kuwo authorization code");
    // The official site redirects this step to HTTP. Call the same endpoint over TLS directly.
    URL url = new URL("https://i.kuwo.cn/US_NEW/kuwo/login_by_weixin_web?callbackUrl="
        + Uri.encode("https://www.kuwo.cn/callback") + "&code=" + Uri.encode(code));
    WritableMap headers = Arguments.createMap();
    headers.putString("Referer", "https://www.kuwo.cn/");
    String userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
    WritableMap response = fetch(url, null, headers, userAgent);
    WritableMap cookies = Arguments.createMap();
    cookies.merge(response.getMap("cookies"));
    String location = response.getString("location");
    if (location != null && !cookies.hasKey("userid")) {
      URL callback = new URL(location);
      if (!"https".equals(callback.getProtocol()) || !"www.kuwo.cn".equals(callback.getHost())
          || !"/callback".equals(callback.getPath()) || callback.getPort() != -1 || callback.getUserInfo() != null) {
        throw new IllegalArgumentException("Unexpected Kuwo authorization callback");
      }
      cookies.merge(fetch(callback, null, headers, userAgent).getMap("cookies"));
    }
    WritableMap result = Arguments.createMap();
    result.putMap("cookies", cookies);
    return result;
  }

  static WritableMap fetch(URL url, String body, ReadableMap headers, String userAgent) throws Exception {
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
      boolean kuwoExchange = "i.kuwo.cn".equals(url.getHost()) && "/US_NEW/kuwo/login_by_weixin_web".equals(url.getPath());
      boolean kuwoCallback = "www.kuwo.cn".equals(url.getHost()) && "/callback".equals(url.getPath());
      if (kuwoExchange || kuwoCallback) {
        WritableMap cookies = Arguments.createMap();
        for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
          if (!"Set-Cookie".equalsIgnoreCase(header.getKey())) continue;
          for (String value : header.getValue()) {
            String pair = value.split(";", 2)[0];
            int equals = pair.indexOf('=');
            if (equals < 1) continue;
            String name = pair.substring(0, equals).trim();
            if ("userid".equals(name) || "sid".equals(name) || "websid".equals(name)) {
              cookies.putString(name, pair.substring(equals + 1).trim());
            }
          }
        }
        result.putMap("cookies", cookies);
        if (kuwoExchange) result.putString("location", connection.getHeaderField("Location"));
      }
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
