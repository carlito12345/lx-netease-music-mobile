package com.lxnetease.music.mobile.protection;

import android.app.Activity;
import android.app.AppComponentFactory;
import android.app.Application;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ContentProvider;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import dalvik.system.InMemoryDexClassLoader;
import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.GZIPInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Android creates the original Application and all components through the authenticated loader. */
public final class BootstrapFactory extends AppComponentFactory {
    private static final String ASSET = "assets/lx-protected/payload.bin";
    private static final byte[] MAGIC = "LXDEX001".getBytes(StandardCharsets.US_ASCII);
    private AppComponentFactory components;

    @Override
    public ClassLoader instantiateClassLoader(ClassLoader parent, ApplicationInfo info) {
        try {
            ByteBuffer[] dex = authenticate(info.sourceDir);
            StringBuilder nativePath = new StringBuilder(info.nativeLibraryDir == null ? "" : info.nativeLibraryDir);
            for (String abi : Build.SUPPORTED_ABIS) {
                if (nativePath.length() > 0) nativePath.append(File.pathSeparator);
                nativePath.append(info.sourceDir).append("!/lib/").append(abi);
            }
            ClassLoader loader = new InMemoryDexClassLoader(dex, nativePath.toString(), parent);
            components = (AppComponentFactory) loader.loadClass("androidx.core.app.CoreComponentFactory")
                .getDeclaredConstructor().newInstance();
            Log.i("LX-Protected", "Authenticated business DEX loaded: " + dex.length);
            return loader;
        } catch (IOException | GeneralSecurityException | ReflectiveOperationException error) {
            throw new IllegalStateException("LX protected payload authentication or loading failed", error);
        }
    }

    private static ByteBuffer[] authenticate(String apk) throws IOException, GeneralSecurityException {
        byte[] compressed;
        byte[] key = Base64.decode(PayloadConfig.KEY, Base64.NO_WRAP);
        try (ZipFile zip = new ZipFile(apk)) {
            ZipEntry entry = zip.getEntry(ASSET);
            if (entry == null || entry.getSize() != PayloadConfig.CIPHER_BYTES + 20L) {
                throw new IOException("Missing or invalid protected payload");
            }
            try (DataInputStream input = new DataInputStream(zip.getInputStream(entry))) {
                byte[] header = new byte[8];
                byte[] nonce = new byte[12];
                byte[] ciphertext = new byte[PayloadConfig.CIPHER_BYTES];
                input.readFully(header);
                input.readFully(nonce);
                input.readFully(ciphertext);
                if (!Arrays.equals(header, MAGIC) || input.read() != -1) throw new IOException("Invalid payload header");
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
                cipher.updateAAD(PayloadConfig.AAD.getBytes(StandardCharsets.UTF_8));
                compressed = cipher.doFinal(ciphertext);
            }
        } finally {
            Arrays.fill(key, (byte) 0);
        }
        byte[] plain = new byte[PayloadConfig.PLAIN_BYTES];
        try {
            try (DataInputStream input = new DataInputStream(new GZIPInputStream(new ByteArrayInputStream(compressed)))) {
                input.readFully(plain);
                if (input.read() != -1) throw new IOException("Invalid decompressed payload length");
            }
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(plain);
            if (!MessageDigest.isEqual(digest, Base64.decode(PayloadConfig.DIGEST, Base64.NO_WRAP))) {
                throw new IOException("Protected payload digest mismatch");
            }
            ByteBuffer packed = ByteBuffer.wrap(plain);
            List<ByteBuffer> buffers = new ArrayList<>();
            while (packed.remaining() >= Integer.BYTES) {
                int size = packed.getInt();
                if (size < 112 || size > packed.remaining()) throw new IOException("Invalid DEX size");
                ByteBuffer dex = ByteBuffer.allocateDirect(size);
                dex.put(plain, packed.position(), size);
                dex.position(0);
                packed.position(packed.position() + size);
                buffers.add(dex);
            }
            if (packed.hasRemaining() || buffers.isEmpty()) throw new IOException("Invalid DEX inventory");
            return buffers.toArray(new ByteBuffer[0]);
        } finally {
            Arrays.fill(compressed, (byte) 0);
            Arrays.fill(plain, (byte) 0);
        }
    }

    @Override public Application instantiateApplication(ClassLoader cl, String name)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        return components.instantiateApplication(cl, name);
    }

    @Override public Activity instantiateActivity(ClassLoader cl, String name, Intent intent)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        return components.instantiateActivity(cl, name, intent);
    }

    @Override public Service instantiateService(ClassLoader cl, String name, Intent intent)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        return components.instantiateService(cl, name, intent);
    }

    @Override public BroadcastReceiver instantiateReceiver(ClassLoader cl, String name, Intent intent)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        return components.instantiateReceiver(cl, name, intent);
    }

    @Override public ContentProvider instantiateProvider(ClassLoader cl, String name)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        return components.instantiateProvider(cl, name);
    }
}
