package com.lxnetease.music.mobile;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.lxnetease.music.mobile.miniplayer.MiniPlayerService;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

public final class VinActivationModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
    private static final String ALIAS = "lx-vin-activation-v1";
    private static final String API = BuildConfig.LX_ACTIVATION_URL;
    private static final boolean REQUIRED = BuildConfig.LX_REQUIRE_ACTIVATION;
    private static final long TRIAL_MS = 72 * 60 * 60 * 1000L;
    private static final byte[] REQUEST = utf8("LX-ACTIVATION-1\n");
    private static final byte[] LICENSE = utf8("LX-LICENSE-1\n");
    private static final SecureRandom RANDOM = new SecureRandom();
    private final ReactApplicationContext context;
    private final SharedPreferences settings;
    private final long localTrialDeadline;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable expiry = this::checkExpiry;
    private static final AtomicLong DEADLINE = new AtomicLong();

    public VinActivationModule(ReactApplicationContext context) {
        super(context);
        this.context = context;
        settings = context.getSharedPreferences("lx_vin_activation", Context.MODE_PRIVATE);
        localTrialDeadline = REQUIRED ? restoreLocalTrial() : 0;
        if (localTrialActive() && localTrialDeadline > DEADLINE.get()) setDeadline(localTrialDeadline);
        if (REQUIRED) context.addLifecycleEventListener(this);
    }

    @Override public String getName() { return "VinActivation"; }
    @Override public Map<String, Object> getConstants() {
        Map<String, Object> constants = new HashMap<>();
        constants.put("enabled", REQUIRED);
        constants.put("playlistShareUrl", API.isEmpty() ? "" : API + "/playlist-share");
        return constants;
    }

    @ReactMethod public void addListener(String event) {}
    @ReactMethod public void removeListeners(int count) {}
    @ReactMethod public void isAllowed(Promise promise) {
        promise.resolve(hasActiveLease());
    }

    public static boolean hasActiveLease() {
        return !REQUIRED || SystemClock.elapsedRealtime() < DEADLINE.get();
    }

    private long restoreLocalTrial() {
        if (settings.getBoolean("bound", false) && !settings.contains("local_trial_wall_end")) return 0;
        long wallNow = System.currentTimeMillis();
        long elapsedNow = SystemClock.elapsedRealtime();
        int boot = Settings.Global.getInt(context.getContentResolver(), "boot_count", -1);
        long wallEnd = settings.getLong("local_trial_wall_end", wallNow + TRIAL_MS);
        long end = boot >= 0 && settings.getInt("local_trial_boot", -1) == boot
            ? settings.getLong("local_trial_elapsed_end", 0)
            : elapsedNow + Math.max(0, Math.min(TRIAL_MS, wallEnd - wallNow));
        if (end <= elapsedNow) {
            end = 0;
            wallEnd = 0;
        }
        return settings.edit().putLong("local_trial_wall_end", wallEnd)
            .putLong("local_trial_elapsed_end", end).putInt("local_trial_boot", boot).commit() ? end : 0;
    }

    private boolean localTrialActive() {
        return SystemClock.elapsedRealtime() < localTrialDeadline;
    }

    private WritableMap localTrial() {
        WritableMap result = state("trial");
        result.putDouble("trialEnds", (System.currentTimeMillis() + localTrialDeadline - SystemClock.elapsedRealtime()) / 1000.0);
        return result;
    }

    @ReactMethod public void request(String operation, Promise promise) {
        if (!REQUIRED || !(operation.equals("bind") || operation.equals("status") || operation.equals("checkout"))) {
            promise.resolve(state("unavailable"));
            return;
        }
        worker.execute(() -> {
            try {
                WritableMap result;
                if (operation.equals("bind")) {
                    if (localTrialActive()) {
                        promise.resolve(localTrial());
                        return;
                    }
                    String vin = VehicleVin.read(context);
                    result = vin == null ? state("vin_unavailable") : activate("bind_after_trial", vin);
                } else {
                    result = activate(operation, null);
                }
                promise.resolve(localTrialActive() && !"paid".equals(result.getString("state")) ? localTrial() : result);
            } catch (Exception ignored) {
                if (localTrialActive()) promise.resolve(localTrial());
                else if (operation.equals("status") && !settings.getBoolean("bound", false)) promise.resolve(state("unbound"));
                else promise.resolve(state("network_error"));
            }
        });
    }

    private WritableMap activate(String operation, String vin) throws Exception {
        KeyStore.PrivateKeyEntry device = deviceKey();
        byte[] publicKey = device.getCertificate().getPublicKey().getEncoded();
        byte[] aad = concat(REQUEST, publicKey);
        byte[] aesKey = random(32);
        byte[] iv = random(12);
        String nonce = hex(random(16));
        long serverTime = exchange("/v1/time", null).getLong("now");
        byte[] plaintext = utf8(new JSONObject().put("op", operation).put("vin", vin)
            .put("nonce", nonce).put("issuedAt", serverTime).toString());

        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(aesKey, "AES"), new GCMParameterSpec(128, iv));
        aes.updateAAD(aad);
        byte[] ciphertext = aes.doFinal(plaintext);
        Cipher rsa = Cipher.getInstance("RSA/ECB/OAEPPadding");
        rsa.init(Cipher.ENCRYPT_MODE, publicRsa(BuildConfig.LX_ACTIVATION_WRAP_KEY),
            new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT));
        byte[] wrapped = rsa.doFinal(aesKey);
        Signature proof = Signature.getInstance("SHA256withECDSA");
        proof.initSign(device.getPrivateKey());
        proof.update(concat(aad, wrapped, iv, ciphertext));
        JSONObject request = new JSONObject().put("device", encode(publicKey)).put("key", encode(wrapped))
            .put("iv", encode(iv)).put("body", encode(ciphertext)).put("signature", encode(proof.sign()));
        long sentAt = SystemClock.elapsedRealtime();
        JSONObject envelope = exchange("/v1/device", request);

        byte[] payload = decode(envelope.getString("payload"));
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initVerify(publicRsa(BuildConfig.LX_ACTIVATION_SIGN_KEY));
        signature.update(concat(LICENSE, payload));
        if (!signature.verify(decode(envelope.getString("signature")))) throw new IOException("Invalid lease signature");
        JSONObject reply = new JSONObject(new String(payload, StandardCharsets.UTF_8));
        String fingerprint = hex(MessageDigest.getInstance("SHA-256").digest(publicKey));
        if (!nonce.equals(reply.getString("nonce")) || !fingerprint.equals(reply.getString("device"))) {
            throw new IOException("Lease does not match the current request");
        }
        String status = reply.getString("state");
        WritableMap result = state(status);
        if (status.equals("trial") || status.equals("paid") || status.equals("expired")) {
            settings.edit().putBoolean("bound", true).apply();
            long remaining = reply.getLong("leaseUntil") - reply.getLong("now");
            long newDeadline = status.equals("expired") ? 0 : sentAt + Math.max(0, Math.min(3600, remaining)) * 1000;
            setDeadline(Math.max(localTrialActive() ? localTrialDeadline : 0, newDeadline));
            result.putString("vinLastFour", reply.getString("vinLastFour"));
            result.putDouble("trialEnds", reply.getLong("trialEnds"));
            result.putInt("priceFen", reply.getInt("priceFen"));
            result.putBoolean("shopAvailable", reply.getBoolean("shopAvailable"));
            String checkoutUrl = reply.optString("checkoutUrl");
            if (checkoutUrl.startsWith(API + "/shop#") && checkoutUrl.substring((API + "/shop#").length())
                    .matches("[-_A-Za-z0-9]{43}")) result.putString("checkoutUrl", checkoutUrl);
        } else {
            setDeadline(localTrialActive() ? localTrialDeadline : 0);
        }
        return result;
    }

    private void setDeadline(long next) {
        boolean wasGranted = DEADLINE.getAndSet(next) > 0;
        main.post(() -> {
            main.removeCallbacks(expiry);
            if (DEADLINE.get() > 0) checkExpiry();
            else if (wasGranted) signalExpired();
        });
    }

    private void checkExpiry() {
        long currentDeadline = DEADLINE.get();
        if (currentDeadline == 0) return;
        long delay = currentDeadline - SystemClock.elapsedRealtime();
        main.removeCallbacks(expiry);
        if (delay > 0) main.postDelayed(expiry, delay);
        else if (DEADLINE.compareAndSet(currentDeadline, 0)) {
            if (currentDeadline == localTrialDeadline) {
                settings.edit().putLong("local_trial_wall_end", 0).putLong("local_trial_elapsed_end", 0).apply();
            }
            signalExpired();
        }
    }

    private void signalExpired() {
        if (hasActiveLease()) return;
        context.stopService(new Intent(context, MiniPlayerService.class));
        context.stopService(new Intent(context, ImmersiveLyricsService.class));
        if (context.hasActiveReactInstance()) {
            context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("lxVinLeaseExpired", null);
        }
    }

    @Override public void onHostResume() { checkExpiry(); }
    @Override public void onHostPause() {}
    @Override public void onHostDestroy() {}

    @Override public void invalidate() {
        context.removeLifecycleEventListener(this);
        worker.shutdownNow();
        main.removeCallbacks(expiry);
        super.invalidate();
    }

    private static KeyStore.PrivateKeyEntry deviceKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (!store.containsAlias(ALIAS)) {
            KeyPairGenerator generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            generator.initialize(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256).build());
            generator.generateKeyPair();
        }
        return (KeyStore.PrivateKeyEntry) store.getEntry(ALIAS, null);
    }

    private static JSONObject exchange(String path, JSONObject data) throws Exception {
        HttpsURLConnection conn = (HttpsURLConnection) new URL(API + path).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        conn.setRequestProperty("Accept", "application/json");
        try {
            if (data != null) {
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                byte[] body = utf8(data.toString());
                conn.setFixedLengthStreamingMode(body.length);
                try (java.io.OutputStream output = conn.getOutputStream()) { output.write(body); }
            }
            if (conn.getResponseCode() != 200) throw new IOException("Activation request failed");
            try (InputStream input = conn.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[2048];
                for (int read; (read = input.read(buffer)) >= 0;) {
                    if (bytes.size() + read > 16384) throw new IOException("Activation response too large");
                    bytes.write(buffer, 0, read);
                }
                return new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            conn.disconnect();
        }
    }

    private static WritableMap state(String value) {
        WritableMap map = Arguments.createMap();
        map.putString("state", value);
        return map;
    }

    private static byte[] random(int length) {
        byte[] data = new byte[length];
        RANDOM.nextBytes(data);
        return data;
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        for (byte[] part : parts) bytes.write(part, 0, part.length);
        return bytes.toByteArray();
    }

    private static String hex(byte[] data) {
        StringBuilder text = new StringBuilder(data.length * 2);
        for (byte value : data) {
            text.append(Character.forDigit((value & 0xff) >>> 4, 16));
            text.append(Character.forDigit(value & 15, 16));
        }
        return text.toString();
    }

    private static byte[] utf8(String value) { return value.getBytes(StandardCharsets.UTF_8); }
    private static String encode(byte[] value) { return Base64.encodeToString(value, Base64.NO_WRAP); }
    private static byte[] decode(String value) { return Base64.decode(value, Base64.DEFAULT); }
    private static PublicKey publicRsa(String value) throws Exception {
        return KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(decode(value)));
    }
}
