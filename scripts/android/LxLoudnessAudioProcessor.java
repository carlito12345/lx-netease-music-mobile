package com.guichaguri.trackplayer.service;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.media3.common.C;
import androidx.media3.common.audio.BaseAudioProcessor;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

/** Streaming RMS estimate, with a noise gate, slow gain changes and peak limiting.
 * This is not a full-track LUFS / ReplayGain measurement. No microphone is used.
 */
public final class LxLoudnessAudioProcessor extends BaseAudioProcessor {
    private static final int MAX_TRACKS = 256;
    private static final double NOISE_FLOOR = 0.000001;
    private static final Map<String, Double> estimates = new LinkedHashMap<>(32, 0.75f, true);
    private static final ExecutorService storage = Executors.newSingleThreadExecutor();
    private static volatile boolean enabled;
    private static volatile boolean bypass;
    private static volatile SharedPreferences preferences;
    private static volatile Track track = new Track("", "");
    private static volatile Controls controls = new Controls(6, Collections.emptyMap());
    private Track playing;
    private double energy;
    private double gain = 1;
    private double heardSeconds;
    private double nextSave = 8;

    private static final class Track {
        final String key;
        final String source;

        Track(String key, String source) {
            this.key = key;
            this.source = source;
        }
    }

    private static final class Controls {
        final double maximum;
        final Map<String, Double> offsets;

        Controls(double maxBoost, Map<String, Double> offsets) {
            maximum = Math.pow(10, maxBoost / 20);
            this.offsets = Collections.unmodifiableMap(new HashMap<>(offsets));
        }
    }

    public static void setEnabled(boolean value) { enabled = value; }
    static void setBypass(boolean value) { bypass = value; }
    public static boolean isEnabled() { return enabled && !bypass; }
    public static void setControls(double maxBoost, Map<String, Double> offsets) {
        double bound = Double.isFinite(maxBoost) ? Math.max(0, Math.min(9, maxBoost)) : 6;
        controls = new Controls(bound, offsets);
    }

    static synchronized void prepareStorage(Context context) {
        if (!enabled || preferences != null) return;
        SharedPreferences store = context.getApplicationContext().getSharedPreferences("lx-track-loudness", Context.MODE_PRIVATE);
        preferences = store;
        storage.execute(() -> {
            Map<String, ?> saved = store.getAll();
            synchronized (estimates) {
                for (Map.Entry<String, ?> entry : saved.entrySet()) {
                    if (estimates.size() >= MAX_TRACKS) break;
                    Object value = entry.getValue();
                    if (!estimates.containsKey(entry.getKey()) && value instanceof Float && (Float) value >= NOISE_FLOOR && (Float) value <= 1f) {
                        estimates.put(entry.getKey(), ((Float) value).doubleValue());
                    }
                }
            }
        });
    }

    static void startTrack(String id, String source) {
        track = new Track(enabled ? cacheKey(id, source) : "", source == null ? "" : source);
    }

    private static String cacheKey(String id, String source) {
        if (id == null || id.isEmpty()) return "";
        try {
            byte[] key = MessageDigest.getInstance("SHA-256").digest(((source == null ? "" : source) + "\0" + id).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(key.length * 2);
            for (byte b : key) {
                hex.append(Character.forDigit((b & 0xff) >>> 4, 16));
                hex.append(Character.forDigit(b & 15, 16));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException unavailable) {
            return "";
        }
    }

    private void adopt(Track next) {
        playing = next;
        synchronized (estimates) {
            Double saved = estimates.get(next.key);
            energy = saved == null ? 0 : saved;
        }
        Controls settings = controls;
        gain = energy >= NOISE_FLOOR ? targetGain(settings) : 1;
        heardSeconds = 0;
        nextSave = 8;
    }

    private void remember() {
        String key = playing.key;
        if (key.isEmpty() || energy < NOISE_FLOOR) return;
        String oldest = null;
        synchronized (estimates) {
            estimates.put(key, energy);
            if (estimates.size() > MAX_TRACKS) {
                oldest = estimates.keySet().iterator().next();
                estimates.remove(oldest);
            }
        }
        SharedPreferences store = preferences;
        if (store != null) {
            String evicted = oldest;
            float level = (float) energy;
            storage.execute(() -> {
                SharedPreferences.Editor edit = store.edit().putFloat(key, level);
                if (evicted != null) edit.remove(evicted);
                edit.apply();
            });
        }
    }

    private double targetGain(Controls settings) {
        Double stored = settings.offsets.get(playing.source);
        double offset = stored != null && Double.isFinite(stored) ? Math.max(-12, Math.min(12, stored)) : 0;
        return Math.max(0.0625, Math.min(settings.maximum, 0.126 / Math.sqrt(energy) * Math.pow(10, offset / 20)));
    }

    @Override protected AudioFormat onConfigure(AudioFormat format) {
        return enabled && format.encoding == C.ENCODING_PCM_16BIT ? format : AudioFormat.NOT_SET;
    }
    @Override protected void onFlush() {
        if (playing != track) adopt(track);
    }
    @Override protected void onReset() { playing = null; energy = 0; gain = 1; }

    @Override public void queueInput(ByteBuffer input) {
        int size = input.remaining();
        // Media3 polls with AudioProcessor.EMPTY_BUFFER while draining. Its
        // shared empty buffer can also be our output; ByteBuffer.put(self)
        // throws even when both buffers have zero bytes remaining.
        if (size == 0) return;
        ByteBuffer output = replaceOutputBuffer(size).order(ByteOrder.LITTLE_ENDIAN);
        if (!isEnabled() || size < 2) { output.put(input); output.flip(); return; }
        Track nextTrack = track;
        if (playing != nextTrack) adopt(nextTrack);
        Controls settings = controls;
        input.order(ByteOrder.LITTLE_ENDIAN);
        int start = input.position(), count = size / 2;
        double sum = 0, peak = 0;
        for (int i = 0; i < count; i++) {
            double value = input.getShort(start + i * 2) / 32768.0;
            sum += value * value;
            peak = Math.max(peak, Math.abs(value));
        }
        int channels = Math.max(1, inputAudioFormat.channelCount);
        double seconds = count / (double) channels / Math.max(1, inputAudioFormat.sampleRate);
        double blockEnergy = sum / count;
        // Estimate the level only while there is signal. A silent intro cannot request extra boost.
        if (blockEnergy >= NOISE_FLOOR) {
            double blend = 1 - Math.exp(-seconds / 12);
            energy = energy >= NOISE_FLOOR ? energy + (blockEnergy - energy) * blend : blockEnergy;
            heardSeconds += seconds;
            if (heardSeconds >= nextSave) {
                remember();
                nextSave += 30;
            }
        }
        double target = energy < NOISE_FLOOR ? Math.min(gain, 1) : targetGain(settings);
        double next = gain + (target - gain) * (1 - Math.exp(-seconds / (target < gain ? 0.25 : 3)));
        double ceiling = peak > 0 ? Math.min(settings.maximum, 0.98 / peak) : settings.maximum;
        double first = Math.min(gain, ceiling);
        next = Math.min(next, ceiling);
        int frames = Math.max(1, count / channels);
        for (int i = 0; i < count; i++) {
            double ramp = first + (next - first) * Math.min(1, (i / channels + 1.0) / frames);
            int value = (int) Math.round(input.getShort() * ramp);
            output.putShort((short) Math.max(-32768, Math.min(32767, value)));
        }
        if (input.hasRemaining()) output.put(input.get());
        gain = next;
        output.flip();
    }
}
