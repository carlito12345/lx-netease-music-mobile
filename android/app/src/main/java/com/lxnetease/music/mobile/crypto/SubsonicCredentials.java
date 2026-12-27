package com.lxnetease.music.mobile.crypto;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class SubsonicCredentials {
  private static SharedPreferences storage(Context context, String provider) {
    return context.getSharedPreferences(provider + "-credentials", Context.MODE_PRIVATE);
  }

  private static SecretKey key(String provider, boolean create) throws Exception {
    if (Build.VERSION.SDK_INT < 23) throw new IllegalStateException("Android 6 or later is required");
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    String alias = "lx-" + provider + "-account";
    if (store.containsAlias(alias)) return (SecretKey) store.getKey(alias, null);
    if (!create) throw new IllegalStateException("Account key is unavailable");
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    generator.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
        .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return generator.generateKey();
  }

  static void write(Context context, String account) throws Exception {
    write(context, "subsonic", account);
  }

  static void write(Context context, String provider, String account) throws Exception {
    SharedPreferences.Editor edit = storage(context, provider).edit();
    if (account == null) {
      edit.clear();
    } else {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.ENCRYPT_MODE, key(provider, true));
      edit.putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP));
      edit.putString("account", Base64.encodeToString(cipher.doFinal(account.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP));
    }
    if (!edit.commit()) throw new IllegalStateException("Account storage is unavailable");
  }

  static String read(Context context) throws Exception {
    return read(context, "subsonic");
  }

  static String read(Context context, String provider) throws Exception {
    SharedPreferences prefs = storage(context, provider);
    String account = prefs.getString("account", null);
    if (account == null) return null;
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, key(provider, false), new GCMParameterSpec(128, Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP)));
    return new String(cipher.doFinal(Base64.decode(account, Base64.NO_WRAP)), StandardCharsets.UTF_8);
  }
}
