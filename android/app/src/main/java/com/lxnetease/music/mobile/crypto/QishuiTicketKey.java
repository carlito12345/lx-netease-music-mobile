package com.lxnetease.music.mobile.crypto;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import javax.security.auth.x500.X500Principal;

final class QishuiTicketKey {
  private static final String PREFIX = "lx-qishui-ticket-";
  private static final byte[] ECDSA_SHA256 = {0x06, 0x08, 0x2a, (byte) 0x86, 0x48, (byte) 0xce, 0x3d, 0x04, 0x03, 0x02};

  private static String alias(String id) {
    if (!id.matches("[a-f0-9]{32}")) throw new IllegalArgumentException("Invalid key ID");
    return PREFIX + id;
  }

  private static KeyStore keyStore() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    return store;
  }

  private static byte[] sign(PrivateKey key, byte[] data) throws Exception {
    if (key == null) throw new IllegalStateException("Ticket key unavailable");
    Signature signature = Signature.getInstance("SHA256withECDSA");
    signature.initSign(key);
    signature.update(data);
    return signature.sign();
  }

  static String create(String id) throws Exception {
    KeyPairGenerator generator = KeyPairGenerator.getInstance("EC", "AndroidKeyStore");
    generator.initialize(new KeyGenParameterSpec.Builder(alias(id), KeyProperties.PURPOSE_SIGN)
        .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
        .setDigests(KeyProperties.DIGEST_SHA256).build());
    KeyPair pair = generator.generateKeyPair();
    byte[] subject = new X500Principal("O=,OU=,CN=bd-ticket-guard").getEncoded();
    byte[] request = der(0x30, new byte[]{0x02, 0x01, 0x00}, subject, pair.getPublic().getEncoded(),
        new byte[]{(byte) 0xa0, 0x00});
    byte[] csr = der(0x30, request, der(0x30, ECDSA_SHA256), der(0x03, new byte[]{0}, sign(pair.getPrivate(), request)));
    String encoded = Base64.encodeToString(csr, Base64.NO_WRAP);
    StringBuilder pem = new StringBuilder("-----BEGIN CERTIFICATE REQUEST-----\n");
    for (int start = 0; start < encoded.length(); start += 64) {
      pem.append(encoded, start, Math.min(start + 64, encoded.length())).append('\n');
    }
    pem.append("-----END CERTIFICATE REQUEST-----\n");
    return Base64.encodeToString(pem.toString().getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
  }

  static String sign(String id, String content) throws Exception {
    PrivateKey key = (PrivateKey) keyStore().getKey(alias(id), null);
    return Base64.encodeToString(sign(key, content.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
  }

  static void remove(String id) throws Exception {
    keyStore().deleteEntry(alias(id));
  }

  private static byte[] der(int tag, byte[]... parts) {
    int size = 0;
    for (byte[] part : parts) size += part.length;
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    out.write(tag);
    if (size >= 256) {
      out.write(0x82);
      out.write(size >> 8);
    } else if (size >= 128) {
      out.write(0x81);
    }
    out.write(size);
    for (byte[] part : parts) out.write(part, 0, part.length);
    return out.toByteArray();
  }
}
