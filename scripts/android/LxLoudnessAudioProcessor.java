package com.guichaguri.trackplayer.service;

import androidx.media3.common.C;
import androidx.media3.common.audio.BaseAudioProcessor;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Streaming RMS estimate, with a noise gate, slow gain changes and peak limiting.
 * This is not a full-track LUFS / ReplayGain measurement. No microphone is used.
 */
public final class LxLoudnessAudioProcessor extends BaseAudioProcessor {
    private static volatile boolean enabled;
  private static volatile boolean bypass;
    private double energy;
    private double gain = 1;
    public static void setEnabled(boolean value) { enabled = value; }
  static void setBypass(boolean value) { bypass = value; }
  public static boolean isEnabled() { return enabled && !bypass; }

    @Override protected AudioFormat onConfigure(AudioFormat format) {
        return enabled && format.encoding == C.ENCODING_PCM_16BIT ? format : AudioFormat.NOT_SET;
    }
    @Override protected void onFlush() { energy = 0; gain = 1; }
    @Override protected void onReset() { energy = 0; gain = 1; }

    @Override public void queueInput(ByteBuffer input) {
        int size = input.remaining();
        // Media3 polls with AudioProcessor.EMPTY_BUFFER while draining. Its
        // shared empty buffer can also be our output; ByteBuffer.put(self)
        // throws even when both buffers have zero bytes remaining.
        if (size == 0) return;
        ByteBuffer output = replaceOutputBuffer(size).order(ByteOrder.LITTLE_ENDIAN);
    if (!isEnabled() || size < 2) { output.put(input); output.flip(); return; }
        input.order(ByteOrder.LITTLE_ENDIAN);
        int start = input.position(), count = size / 2;
        double sum = 0, peak = 0;
        for (int i = 0; i < count; i++) {
            double value = input.getShort(start + i * 2) / 32768.0;
            sum += value * value; peak = Math.max(peak, Math.abs(value));
        }
        int channels = Math.max(1, inputAudioFormat.channelCount);
        double seconds = count / (double) channels / Math.max(1, inputAudioFormat.sampleRate);
        double blend = 1 - Math.exp(-seconds / 0.6);
        energy += (sum / count - energy) * blend;
        // Target about -18 dBFS RMS. Quiet passages below -60 dBFS don't raise gain.
        double target = energy < 0.000001 ? Math.min(gain, 1) : Math.max(0.25, Math.min(2, 0.126 / Math.sqrt(energy)));
        double next = gain + (target - gain) * (1 - Math.exp(-seconds / (target < gain ? 0.25 : 3)));
        double ceiling = peak > 0 ? 0.98 / peak : 2;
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
