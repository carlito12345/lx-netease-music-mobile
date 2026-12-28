package com.lxnetease.music.mobile.crypto;

import android.app.Activity;
import android.media.MediaDrm;
import android.util.Base64;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.lxnetease.music.mobile.BuildConfig;

import java.security.Key;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.security.spec.KeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class CryptoModule extends ReactContextBaseJavaModule {
  private final ReactApplicationContext reactContext;
  private final AppleMusicAuthorization appleMusicAuthorization;
  private final ExecutorService qishuiNetwork = Executors.newFixedThreadPool(2);
  private final ExecutorService youtubeNetwork = new java.util.concurrent.ThreadPoolExecutor(0, 2, 30,
      java.util.concurrent.TimeUnit.SECONDS, new java.util.concurrent.SynchronousQueue<>());

  CryptoModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    appleMusicAuthorization = new AppleMusicAuthorization(reactContext);
  }

  @Override
  public String getName() {
    return "CryptoModule";
  }

  @ReactMethod
  public void webMusicCookies(String provider, boolean clear, Promise promise) {
    reactContext.runOnUiQueueThread(() -> {
      try {
        if (clear && "youtube".equals(provider)) YouTubeAudio.clearCache();
        promise.resolve(WebMusicAccount.cookies(provider, clear));
      }
      catch (Exception error) { promise.reject("WEB_ACCOUNT_COOKIES", "无法读取网页登录状态，请重试"); }
    });
  }

  @ReactMethod
  public void resolveYouTubeAudio(String videoId, String cookie, boolean refresh, Promise promise) {
    try {
      youtubeNetwork.execute(() -> {
        try {
          YouTubeAudio.Result audio = YouTubeAudio.resolve(videoId, cookie, refresh);
          WritableMap result = Arguments.createMap();
          result.putString("url", audio.url); result.putString("userAgent", YouTubeAudio.USER_AGENT);
          result.putDouble("duration", audio.duration); result.putDouble("expiresAt", audio.expiresAt);
          promise.resolve(result);
        } catch (Exception error) {
          promise.reject("YOUTUBE_AUDIO_UNAVAILABLE", "YouTube 原音频暂不可用（" + error.getClass().getSimpleName() + "）");
        }
      });
    } catch (java.util.concurrent.RejectedExecutionException busy) {
      promise.reject("YOUTUBE_AUDIO_BUSY", "YouTube 音频请求较多，请稍后重试");
    }
  }

  @ReactMethod
  public void searchYouTubeMusic(String query, String cookie, Promise promise) {
    try {
      youtubeNetwork.execute(() -> {
        try {
          com.facebook.react.bridge.WritableArray result = Arguments.createArray();
          for (YouTubeAudio.Song song : YouTubeAudio.search(query, cookie)) {
            WritableMap row = Arguments.createMap();
            row.putString("id", song.id); row.putString("name", song.name); row.putString("singer", song.singer);
            row.putDouble("duration", song.duration); result.pushMap(row);
          }
          promise.resolve(result);
        } catch (Exception error) {
          promise.reject("YOUTUBE_MUSIC_SEARCH", "备用音乐曲库暂不可用（" + error.getClass().getSimpleName() + "）");
        }
      });
    } catch (java.util.concurrent.RejectedExecutionException busy) {
      promise.reject("YOUTUBE_AUDIO_BUSY", "音乐请求较多，请稍后重试");
    }
  }

  @ReactMethod
  public void checkWebViewMediaCompatibility(Promise promise) {
    try {
      // An unsupported scheme can return false normally. A throwing platform probe can abort older WebView hosts.
      MediaDrm.isCryptoSchemeSupported(UUID.fromString("edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"));
    } catch (RuntimeException error) {
      android.util.Log.w("LXWebView", "System media capability query failed: " + error.getClass().getSimpleName());
      promise.resolve(false);
      return;
    }
    promise.resolve(true);
  }

  @ReactMethod
  public void webMusicUserAgent(Promise promise) {
    reactContext.runOnUiQueueThread(() -> {
      try {
        String agent = android.webkit.WebSettings.getDefaultUserAgent(reactContext)
            .replace("; wv", "").replace("Version/4.0 ", "");
        promise.resolve(agent);
      } catch (Exception error) { promise.reject("WEB_ACCOUNT_BROWSER", "系统 WebView 不可用，请更新后重试"); }
    });
  }

  @ReactMethod
  public void requestWebMusicAccount(String address, String body, ReadableMap headers, Promise promise) {
    qishuiNetwork.execute(() -> {
      try { promise.resolve(WebMusicAccount.request(address, body, headers)); }
      catch (Exception error) { promise.reject("WEB_ACCOUNT_HTTP", "平台连接未完成，请检查网络后重试"); }
    });
  }

  @ReactMethod
  public void webMusicTotp(String secret, double seconds, Promise promise) {
    try { promise.resolve(WebMusicAccount.totp(secret, seconds)); }
    catch (Exception error) { promise.reject("WEB_ACCOUNT_TOKEN", "平台网页验证配置无效，请稍后重试"); }
  }

  @ReactMethod
  public void getYouTubeLoginClient(Promise promise) {
    if (BuildConfig.LX_YOUTUBE_CLIENT_ID.isEmpty() || BuildConfig.LX_YOUTUBE_CLIENT_SECRET.isEmpty()) {
      promise.resolve(null);
      return;
    }
    WritableMap client = Arguments.createMap();
    client.putString("id", BuildConfig.LX_YOUTUBE_CLIENT_ID);
    client.putString("secret", BuildConfig.LX_YOUTUBE_CLIENT_SECRET);
    promise.resolve(client);
  }

  @ReactMethod
  public void hasAppleMusicSdk(Promise promise) {
    promise.resolve(AppleMusicAuthorization.available());
  }

  @ReactMethod
  public void finishKuwoLogin(String code, Promise promise) {
    qishuiNetwork.execute(() -> {
      try {
        promise.resolve(QishuiHttp.finishKuwoLogin(code));
      } catch (Exception error) {
        promise.reject("KUWO_AUTH", "酷我授权交换失败，请重新扫码");
      }
    });
  }

  @ReactMethod
  public void authorizeAppleMusic(String developerToken, Promise promise) {
    Activity activity = getCurrentActivity();
    if (activity == null || !AppleMusicAuthorization.available()) {
      promise.reject("APPLE_MUSIC_AUTH", "当前安装包没有可用的 Apple Music 原生授权");
      return;
    }
    appleMusicAuthorization.start(activity, developerToken, promise);
  }

  @ReactMethod
  public void readSubsonicAccount(Promise promise) {
    try {
      promise.resolve(SubsonicCredentials.read(reactContext));
    } catch (Exception error) {
      promise.reject("SUBSONIC_ACCOUNT", "无法读取 NAS 账号，请重新连接");
    }
  }

  @ReactMethod
  public void saveSubsonicAccount(String account, Promise promise) {
    try {
      SubsonicCredentials.write(reactContext, account);
      promise.resolve(null);
    } catch (Exception error) {
      promise.reject("SUBSONIC_ACCOUNT", "无法安全保存 NAS 账号");
    }
  }

  @ReactMethod
  public void requestQishui(String url, String body, ReadableMap headers, Promise promise) {
    qishuiNetwork.execute(() -> {
      try {
        promise.resolve(QishuiHttp.request(url, body, headers));
      } catch (Exception error) {
        promise.reject("QISHUI_NETWORK", "汽水音乐请求失败");
      }
    });
  }

  @Override
  public void invalidate() {
    reactContext.removeActivityEventListener(appleMusicAuthorization);
    qishuiNetwork.shutdownNow();
    youtubeNetwork.shutdownNow();
    super.invalidate();
  }

  @ReactMethod
  public void createQishuiTicket(Promise promise) {
    String id = UUID.randomUUID().toString().replace("-", "");
    try {
      long device = 1000000000000000000L + ((new SecureRandom().nextLong() & Long.MAX_VALUE) % 8000000000000000000L);
      WritableMap result = Arguments.createMap();
      result.putString("key", id);
      result.putString("device", Long.toString(device));
      result.putString("csr", QishuiTicketKey.create(id));
      promise.resolve(result);
    } catch (Exception error) {
      try { QishuiTicketKey.remove(id); } catch (Exception ignored) {}
      promise.reject("QISHUI_KEY", "无法生成汽水音乐设备凭证");
    }
  }

  @ReactMethod
  public void signQishuiTicket(String id, String content, Promise promise) {
    try {
      promise.resolve(QishuiTicketKey.sign(id, content));
    } catch (Exception error) {
      promise.reject("QISHUI_KEY", "汽水音乐设备凭证不可用，请重新扫码");
    }
  }

  @ReactMethod
  public void removeQishuiTicket(String id, Promise promise) {
    try {
      QishuiTicketKey.remove(id);
      promise.resolve(null);
    } catch (Exception error) {
      promise.reject("QISHUI_KEY", "无法清理汽水音乐设备凭证");
    }
  }

  @ReactMethod
  public void readQishuiAccount(Promise promise) {
    try {
      promise.resolve(SubsonicCredentials.read(reactContext, "qishui"));
    } catch (Exception error) {
      promise.reject("QISHUI_ACCOUNT", "无法读取汽水音乐账号，请重新扫码");
    }
  }

  @ReactMethod
  public void saveQishuiAccount(String account, Promise promise) {
    try {
      SubsonicCredentials.write(reactContext, "qishui", account);
      promise.resolve(null);
    } catch (Exception error) {
      promise.reject("QISHUI_ACCOUNT", "无法安全保存汽水音乐账号");
    }
  }

  @ReactMethod
  public void readQQMusicAccount(Promise promise) {
    try {
      promise.resolve(SubsonicCredentials.read(reactContext, "qqmusic"));
    } catch (Exception error) {
      promise.reject("QQ_MUSIC_ACCOUNT", "无法读取 QQ 音乐账号，请重新扫码");
    }
  }

  @ReactMethod
  public void saveQQMusicAccount(String cookie, Promise promise) {
    try {
      SubsonicCredentials.write(reactContext, "qqmusic", cookie);
      promise.resolve(null);
    } catch (Exception error) {
      promise.reject("QQ_MUSIC_ACCOUNT", "无法安全保存 QQ 音乐账号");
    }
  }

  @ReactMethod
  public void requestQQMusic(String address, String body, String cookie, Promise promise) {
    qishuiNetwork.execute(() -> {
      try {
        promise.resolve(QishuiHttp.requestQQMusic(address, body, cookie));
      } catch (Exception error) {
        promise.reject("QQ_MUSIC_HTTP", "无法连接 QQ 音乐");
      }
    });
  }

  private static String musicAccountKey(String provider) {
    switch (provider) {
      case "kg": case "kw": case "youtube": case "spotify": case "apple": case "bodian":
        return "music-" + provider;
      default:
        throw new IllegalArgumentException("Unknown music provider");
    }
  }

  @ReactMethod
  public void readMusicAccount(String provider, Promise promise) {
    try {
      promise.resolve(SubsonicCredentials.read(reactContext, musicAccountKey(provider)));
    } catch (Exception error) {
      promise.reject("MUSIC_ACCOUNT", "无法读取账号凭证，请重新授权");
    }
  }

  @ReactMethod
  public void requestBodian(String address, String method, String body, ReadableMap headers, Promise promise) {
    qishuiNetwork.execute(() -> {
      try {
        java.util.Map<String, String> values = new java.util.HashMap<>();
        com.facebook.react.bridge.ReadableMapKeySetIterator names = headers.keySetIterator();
        while (names.hasNextKey()) { String name = names.nextKey(); values.put(name, headers.getString(name)); }
        BodianTransport.Response response = BodianTransport.request(address, method, body, values);
        WritableMap result = Arguments.createMap(); result.putInt("status", response.status); result.putString("body", response.body); promise.resolve(result);
      } catch (Exception error) { promise.reject("BODIAN_HTTP", "暂时无法连接波点音乐，请检查网络后重试"); }
    });
  }

  @ReactMethod
  public void saveMusicAccount(String provider, String account, Promise promise) {
    try {
      if (account != null && account.length() > 65536) throw new IllegalArgumentException("Account is too large");
      SubsonicCredentials.write(reactContext, musicAccountKey(provider), account);
      promise.resolve(null);
    } catch (Exception error) {
      promise.reject("MUSIC_ACCOUNT", "无法安全保存账号凭证");
    }
  }

  @ReactMethod
  public void generateRsaKey(Promise promise) {
    KeyPair kp = RSA.getKeyPair();
    String publicKeyBytesBase64 = new String(Base64.encode(kp.getPublic().getEncoded(), Base64.DEFAULT));

    KeyFactory keyFac;
    try {
      keyFac = KeyFactory.getInstance("RSA");
    } catch (NoSuchAlgorithmException e) {
      promise.reject("-1", e.toString());
      return;
    }
    KeySpec keySpec = new PKCS8EncodedKeySpec(kp.getPrivate().getEncoded());
    Key key;
    try {
      key = keyFac.generatePrivate(keySpec);
    } catch (InvalidKeySpecException e) {
      promise.reject("-1", e.toString());
      return;
    }
    String privateKeyBytesBase64 = new String(Base64.encode(key.getEncoded(), Base64.DEFAULT));
    WritableMap params = Arguments.createMap();
    params.putString("publicKey", publicKeyBytesBase64);
    params.putString("privateKey", privateKeyBytesBase64);
    promise.resolve(params);
  }

  @ReactMethod
  public void rsaEncrypt(String text, String key, String padding, Promise promise) {
    promise.resolve(RSA.encryptRSAToString(text, key, padding));
    //    TaskRunner taskRunner = new TaskRunner();
    //    try {
    //      taskRunner.executeAsync(new GzipModule.UnGzip(source, target, force), (String errMessage) -> {
    //        if ("".equals(errMessage)) {
    //          promise.resolve(null);
    //        } else promise.reject("-2", errMessage);
    //      });
    //    } catch (RuntimeException err) {
    //      promise.reject("-2", err.getMessage());
    //    }
  }

  @ReactMethod
  public void rsaDecrypt(String text, String key, String padding, Promise promise) {
    promise.resolve(RSA.decryptRSAToString(text, key, padding));
    //    TaskRunner taskRunner = new TaskRunner();
    //    try {
    //      taskRunner.executeAsync(new GzipModule.UnGzip(source, target, force), (String errMessage) -> {
    //        if ("".equals(errMessage)) {
    //          promise.resolve(null);
    //        } else promise.reject("-2", errMessage);
    //      });
    //    } catch (RuntimeException err) {
    //      promise.reject("-2", err.getMessage());
    //    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public String rsaEncryptSync(String text, String key, String padding) {
    return RSA.encryptRSAToString(text, key, padding);
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public String rsaDecryptSync(String text, String key, String padding) {
    return RSA.decryptRSAToString(text, key, padding);
  }

  @ReactMethod
  public void aesEncrypt(String text, String key, String iv, String mode, Promise promise) {
    promise.resolve(AES.encrypt(text, key, iv, mode));
    //    TaskRunner taskRunner = new TaskRunner();
    //    try {
    //      taskRunner.executeAsync(new GzipModule.UnGzip(source, target, force), (String errMessage) -> {
    //        if ("".equals(errMessage)) {
    //          promise.resolve(null);
    //        } else promise.reject("-2", errMessage);
    //      });
    //    } catch (RuntimeException err) {
    //      promise.reject("-2", err.getMessage());
    //    }
  }

  @ReactMethod
  public void aesDecrypt(String text, String key, String iv, String mode, Promise promise) {
    promise.resolve(AES.decrypt(text, key, iv, mode));
    //    TaskRunner taskRunner = new TaskRunner();
    //    try {
    //      taskRunner.executeAsync(new GzipModule.UnGzip(source, target, force), (String errMessage) -> {
    //        if ("".equals(errMessage)) {
    //          promise.resolve(null);
    //        } else promise.reject("-2", errMessage);
    //      });
    //    } catch (RuntimeException err) {
    //      promise.reject("-2", err.getMessage());
    //    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public String aesEncryptSync(String text, String key, String iv, String mode) {
    return AES.encrypt(text, key, iv, mode);
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public String aesDecryptSync(String text, String key, String iv, String mode) {
    return AES.decrypt(text, key, iv, mode);
  }

  @ReactMethod
  public void sha1(String input, Promise promise) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-1");
      byte[] messageDigest = md.digest(input.getBytes("UTF-8"));

      StringBuilder hexString = new StringBuilder();
      for (byte b : messageDigest) {
        String hex = Integer.toHexString(0xFF & b);
        if (hex.length() == 1) {
          hexString.append('0');
        }
        hexString.append(hex);
      }

      promise.resolve(hexString.toString());
    } catch (Exception e) {
      promise.reject("SHA1_ERROR", "哈希计算失败", e);
    }
  }

}

