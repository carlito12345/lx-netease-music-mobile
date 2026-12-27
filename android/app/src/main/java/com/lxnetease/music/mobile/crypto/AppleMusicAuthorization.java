package com.lxnetease.music.mobile.crypto;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;

import java.lang.reflect.Method;

final class AppleMusicAuthorization extends BaseActivityEventListener {
  private static final String FACTORY = "com.apple.android.sdk.authentication.AuthenticationFactory";
  private static final int REQUEST = 7935;
  private Promise pending;

  AppleMusicAuthorization(ReactApplicationContext context) {
    context.addActivityEventListener(this);
  }

  static boolean available() {
    try {
      Class.forName(FACTORY, false, AppleMusicAuthorization.class.getClassLoader());
      return true;
    } catch (ClassNotFoundException | LinkageError error) {
      return false;
    }
  }

  private static Method factory() throws ReflectiveOperationException {
    return Class.forName(FACTORY).getMethod("createAuthenticationManager", Context.class);
  }

  void start(Activity activity, String developerToken, Promise promise) {
    activity.runOnUiThread(() -> {
      if (pending != null) {
        promise.reject("APPLE_MUSIC_AUTH", "Apple Music 授权正在进行");
        return;
      }
      try {
        Method create = factory();
        Object manager = create.invoke(null, activity);
        Method createIntent = create.getReturnType().getMethod("createIntentBuilder", String.class);
        Object builder = createIntent.invoke(manager, developerToken);
        Intent intent = (Intent) createIntent.getReturnType().getMethod("build").invoke(builder);
        pending = promise;
        activity.startActivityForResult(intent, REQUEST);
      } catch (Exception | LinkageError error) {
        pending = null;
        promise.reject("APPLE_MUSIC_AUTH", "无法打开 Apple Music 授权，请检查官方应用和 SDK");
      }
    });
  }

  @Override
  public void onActivityResult(Activity activity, int request, int result, Intent data) {
    if (request != REQUEST || pending == null) return;
    Promise promise = pending;
    pending = null;
    if (data == null) {
      promise.reject("APPLE_MUSIC_AUTH", "已取消 Apple Music 授权");
      return;
    }
    try {
      Method create = factory();
      Object manager = create.invoke(null, activity);
      Method handle = create.getReturnType().getMethod("handleTokenResult", Intent.class);
      Object tokenResult = handle.invoke(manager, data);
      String token = (String) handle.getReturnType().getMethod("getMusicUserToken").invoke(tokenResult);
      if (token == null || token.trim().isEmpty()) {
        promise.reject("APPLE_MUSIC_AUTH", "Apple Music 未提供用户令牌，请检查授权和订阅");
      } else {
        promise.resolve(token);
      }
    } catch (Exception | LinkageError error) {
      promise.reject("APPLE_MUSIC_AUTH", "无法读取 Apple Music 授权结果");
    }
  }
}
