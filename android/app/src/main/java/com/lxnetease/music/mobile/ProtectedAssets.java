package com.lxnetease.music.mobile;

import android.content.Context;
import android.util.AtomicFile;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import java.util.zip.GZIPInputStream;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

public final class ProtectedAssets {
    private static final String BUNDLE = "index.android.bundle";
    private static final String MAGIC = "LXASSET2";
    private static final int TAG_BYTES = 16;
    private static final int MAX_ASSET_BYTES = 32 * 1024 * 1024;
    private static final int MAX_CIPHERTEXT_BYTES = MAX_ASSET_BYTES + 64 * 1024 + TAG_BYTES;

    private ProtectedAssets() { }

    static boolean enabled() {
        return !BuildConfig.LX_ASSET_KEY.isEmpty();
    }

    static InputStream openEffect(Context context, String name) throws IOException {
        if (enabled() && (name.endsWith(".html") || name.endsWith(".js")
                || name.endsWith(".mjs") || name.endsWith(".css"))) {
            return new ByteArrayInputStream(decrypt(context, name));
        }
        return context.getAssets().open(name);
    }

    public static String readScript(Context context, String name) throws IOException {
        try (InputStream input = openEffect(context, name);
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            for (int count; (count = input.read(buffer)) != -1;) bytes.write(buffer, 0, count);
            return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    static synchronized String bundleFile(Context context) {
        File directory = new File(context.getCodeCacheDir(), "lx-protected-assets");
        AtomicFile bundle = new AtomicFile(new File(directory, BUNDLE));
        byte[] plaintext = null;
        try {
            plaintext = decrypt(context, BUNDLE);
            FileOutputStream output = bundle.startWrite();
            try {
                output.write(plaintext);
                bundle.finishWrite(output);
            } catch (IOException | RuntimeException error) {
                bundle.failWrite(output);
                throw error;
            }
            Log.i("ProtectedAssets", "Authenticated preview bundle loaded");
            return bundle.getBaseFile().getAbsolutePath();
        } catch (IOException error) {
            throw new IllegalStateException("Unable to load the protected LX Music bundle", error);
        } finally {
            if (plaintext != null) Arrays.fill(plaintext, (byte) 0);
        }
    }

    private static byte[] decrypt(Context context, String name) throws IOException {
        try (DataInputStream input = new DataInputStream(context.getAssets().open(name + ".lxenc"))) {
            byte[] header = new byte[MAGIC.length()];
            byte[] nonce = new byte[12];
            input.readFully(header);
            if (!MAGIC.equals(new String(header, StandardCharsets.US_ASCII))) {
                throw new IOException("Invalid protected asset header");
            }
            input.readFully(nonce);
            byte[] ciphertext = readLimited(input, MAX_CIPHERTEXT_BYTES);
            if (ciphertext.length < TAG_BYTES) throw new IOException("Truncated protected asset");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            SecretKeySpec key = new SecretKeySpec(Base64.decode(BuildConfig.LX_ASSET_KEY, Base64.NO_WRAP), "AES");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, nonce));
            cipher.updateAAD((MAGIC + "\n" + name).getBytes(StandardCharsets.UTF_8));
            byte[] compressed = cipher.doFinal(ciphertext);
            try (InputStream inflated = new GZIPInputStream(new ByteArrayInputStream(compressed))) {
                return readLimited(inflated, MAX_ASSET_BYTES);
            } finally {
                Arrays.fill(compressed, (byte) 0);
            }
        } catch (GeneralSecurityException error) {
            throw new IOException("Protected asset authentication failed", error);
        }
    }

    private static byte[] readLimited(InputStream input, int maxBytes) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        for (int count; (count = input.read(buffer)) != -1;) {
            if (count > maxBytes - bytes.size()) throw new IOException("Protected asset exceeds size limit");
            bytes.write(buffer, 0, count);
        }
        return bytes.toByteArray();
    }
}
