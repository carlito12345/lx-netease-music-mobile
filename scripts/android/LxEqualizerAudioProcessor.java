package com.guichaguri.trackplayer.service;

import androidx.media3.common.C;
import androidx.media3.common.audio.BaseAudioProcessor;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicInteger;

/** LX's graphic and parametric equalizers use the W3C Audio EQ Cookbook. */
public final class LxEqualizerAudioProcessor extends BaseAudioProcessor {
    private static final double[] FREQUENCIES = {31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
    private static final int BAND_SIZE = 4;
    private static final int PEAK = 0, LOW_SHELF = 1, HIGH_SHELF = 2, HIGH_PASS = 3, LOW_PASS = 4, BAND_PASS = 5;
    private static final double PEAK_CEILING = Short.MAX_VALUE * Math.pow(10, -0.5 / 20);
    private static final AtomicInteger trackRevision = new AtomicInteger();
    private static final Configuration FLAT = new Configuration(false, new double[0], 0, false, false, 0, 0, 0, 0);
    private enum Audition { OFF, RAW, MATCH_EFFECT, MATCH_RAW }
    private static volatile Configuration configuration = FLAT;
    private static volatile Audition audition = Audition.OFF;
    private static volatile boolean measuring;
    private static volatile Meter meter;
    private Configuration applied;
    private FilterBank current;
    private FilterBank next;
    private int fadeFrame;
    private int fadeFrames;
    private double[] fadeCurve = new double[0];
    private int measuredTrack = -1;
    private double playbackGain = 1;
    private double peakGain = 1;
    private double[] wetSamples = new double[0];
    private double[] peakLimits = new double[0];
    private double[] dryFrame = new double[0];
    private double[] wetFrame = new double[0];
    private double[] nextFrame = new double[0];
    private long meterSamples, protectedFrames;
    private double inputPower, outputPower, inputPeak, outputPeak;
    private long matchSamples;
    private double matchInputPower, matchOutputPower, matchOffsetDb, auditionGain = 1;
    private boolean matchReady;
    private Configuration matchConfiguration;
    private double minimumPeakGain = 1;

    public static final class Meter {
        public final double[] readings;
        final long time = System.nanoTime();

        Meter(double... readings) { this.readings = readings; }
    }

    private static final class Configuration {
        final boolean enabled;
        final double[] bands;
        final double extraDb;
        final double extraGain;
        final boolean protectPeaks;
        final boolean bassDynamics;
        final double separation, space, balance, reverb;

        Configuration(boolean enabled, double[] bands, double extraDb, boolean protectPeaks, boolean bassDynamics,
                      double separation, double space, double balance, double reverb) {
            this.enabled = enabled;
            this.bands = bands;
            this.extraDb = extraDb;
            this.extraGain = Math.pow(10, extraDb / 20);
            this.protectPeaks = protectPeaks;
            this.bassDynamics = bassDynamics;
            this.separation = separation;
            this.space = space;
            this.balance = balance;
            this.reverb = reverb;
        }
    }

    static boolean isEnabled() {
        Configuration desired = configuration;
        return desired.enabled || desired.extraDb != 0 || desired.protectPeaks || desired.bassDynamics || desired.balance != 0;
    }
    static void startTrack() { trackRevision.incrementAndGet(); meter = null; }
    public static void setBypass(boolean value, boolean matchLevel) {
        audition = matchLevel ? (value ? Audition.MATCH_RAW : Audition.MATCH_EFFECT)
                : (value ? Audition.RAW : Audition.OFF);
    }
    public static Meter readMeter(boolean enabled) {
        measuring = enabled;
        Meter sample = meter;
        return enabled && sample != null && System.nanoTime() - sample.time < 1_500_000_000L ? sample : null;
    }

    static void configure(boolean enabled, double[] controls, double extraDb, boolean protectPeaks, boolean bassDynamics) {
        configure(enabled, controls, extraDb, protectPeaks, bassDynamics, 0, 0);
    }

    static synchronized void configure(boolean enabled, double[] controls, double extraDb, boolean protectPeaks,
                          boolean bassDynamics, double separation, double space) {
        double[] bands = controls.length == FREQUENCIES.length ? graphicBands(controls) : parametricBands(controls);
        double extra = Double.isFinite(extraDb) ? Math.max(-12, Math.min(6, extraDb)) : 0;
        separation = unit(separation);
        space = unit(space);
        if (configuration.enabled != enabled || configuration.extraDb != extra ||
                configuration.protectPeaks != protectPeaks || configuration.bassDynamics != bassDynamics ||
                configuration.separation != separation || configuration.space != space ||
                !Arrays.equals(configuration.bands, bands)) {
            configuration = new Configuration(enabled, bands, extra, protectPeaks, bassDynamics, separation, space, configuration.balance, configuration.reverb);
        }
    }

    public static synchronized void configureSpatial(double balance, double reverb) {
        balance = Double.isFinite(balance) ? Math.max(-1, Math.min(1, balance)) : 0;
        reverb = unit(reverb);
        Configuration old = configuration;
        if (old.balance != balance || old.reverb != reverb) {
            configuration = new Configuration(old.enabled, old.bands, old.extraDb, old.protectPeaks,
                    old.bassDynamics, old.separation, old.space, balance, reverb);
        }
    }

    private static double unit(double value) {
        return Double.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    }

    private static double[] graphicBands(double[] gains) {
        double[] bands = new double[gains.length * BAND_SIZE];
        for (int i = 0; i < gains.length; i++) {
            int offset = i * BAND_SIZE;
            bands[offset] = PEAK;
            bands[offset + 1] = FREQUENCIES[i];
            bands[offset + 2] = Double.isFinite(gains[i]) ? Math.max(-6, Math.min(6, gains[i])) : 0;
            bands[offset + 3] = 1.4;
        }
        return bands;
    }

    // Each parametric band carries a type, frequency in Hz, gain in dB, and Q.
    private static double[] parametricBands(double[] bands) {
        if (bands.length % BAND_SIZE != 0 || bands.length > FREQUENCIES.length * BAND_SIZE) {
            throw new IllegalArgumentException("Invalid parametric EQ band count");
        }
        for (int i = 0; i < bands.length; i += BAND_SIZE) {
            double type = bands[i], frequency = bands[i + 1], gain = bands[i + 2], q = bands[i + 3];
            if (type != (int) type || type < PEAK || type > BAND_PASS ||
                    !(frequency >= 20 && frequency <= 20000) || !(gain >= -15 && gain <= 15) ||
                    !(q >= 0.1 && q <= 10)) {
                throw new IllegalArgumentException("Invalid parametric EQ band");
            }
        }
        return bands.clone();
    }

    @Override protected AudioFormat onConfigure(AudioFormat format) {
        return format.encoding == C.ENCODING_PCM_16BIT ? format : AudioFormat.NOT_SET;
    }

    @Override protected void onFlush() {
        applied = null;
        current = null;
        next = null;
        fadeFrame = fadeFrames = 0;
        playbackGain = isDry(audition) ? 1 : configuration.extraGain;
        peakGain = 1;
        auditionGain = 1;
        resetMatch();
        resetMeter();
    }

    @Override protected void onReset() {
        onFlush();
        measuredTrack = -1;
    }

    @Override public void queueInput(ByteBuffer input) {
        int size = input.remaining();
        if (size == 0) return;
        ByteBuffer output = replaceOutputBuffer(size).order(ByteOrder.LITTLE_ENDIAN);
        int channels = inputAudioFormat.channelCount;
        int sampleRate = inputAudioFormat.sampleRate;
        int track = trackRevision.get();
        if (measuredTrack != track) {
            measuredTrack = track;
            peakGain = 1;
            if (current != null && current.dynamics != null) current.dynamics.reset();
            if (current != null && current.reverb != null) current.reverb.reset();
            if (next != null && next.dynamics != null) next.dynamics.reset();
            if (next != null && next.reverb != null) next.reverb.reset();
            resetMatch();
            resetMeter();
        }
        Audition mode = audition;
        Configuration effects = configuration;
        if (matchConfiguration != effects) {
            matchConfiguration = effects;
            resetMatch();
        }
        Configuration desired = isDry(mode) ? FLAT : effects;
        boolean stableEffect = applied == effects && desired == effects && fadeFrames == 0;
        if (fadeFrames == 0 && applied != desired) {
            FilterBank target = FilterBank.create(desired, sampleRate, channels);
            if (applied == null) {
                current = target;
            } else if (current != null || target != null) {
                next = target;
                fadeFrame = 0;
                fadeFrames = Math.max(1, (int) Math.round(sampleRate * 0.035));
                if (fadeCurve.length != fadeFrames) {
                    fadeCurve = new double[fadeFrames];
                    for (int f = 0; f < fadeFrames; f++) fadeCurve[f] = (1 - Math.cos(Math.PI * (f + 1.0) / fadeFrames)) * 0.5;
                }
            }
            applied = desired;
        }

        input.order(ByteOrder.LITTLE_ENDIAN);
        ByteBuffer dry = measuring ? input.duplicate().order(ByteOrder.LITTLE_ENDIAN) : null;
        if (current != null || fadeFrames != 0) {
            int blockFrames = Math.max(1, sampleRate / 125);
            if (wetSamples.length < blockFrames * channels) wetSamples = new double[blockFrames * channels];
            if (peakLimits.length < blockFrames) peakLimits = new double[blockFrames];
            if (dryFrame.length != channels) {
                dryFrame = new double[channels];
                wetFrame = new double[channels];
                nextFrame = new double[channels];
            }
            double attack = 1 - Math.exp(-1.0 / (sampleRate * 0.0007));
            double release = 1 - Math.exp(-1.0 / (sampleRate * 0.009));
            double gainSmoothing = 1 - Math.exp(-1.0 / (sampleRate * 0.012));
            int frameBytes = channels * 2;
            while ((current != null || fadeFrames != 0) && input.remaining() >= frameBytes) {
                int frames = Math.min(blockFrames, input.remaining() / frameBytes);
                if (fadeFrames != 0) frames = Math.min(frames, fadeFrames - fadeFrame);
                processBlock(input, output, channels, frames, attack, release, gainSmoothing, dry != null);
                if (fadeFrames != 0 && (fadeFrame += frames) == fadeFrames) {
                    current = next;
                    next = null;
                    fadeFrames = 0;
                    if (current == null) {
                        playbackGain = 1;
                        peakGain = 1;
                    }
                }
            }
        }
        output.put(input);
        output.flip();
        if (dry != null || auditionGain != 1) {
            meterAndAudition(dry, output, channels, sampleRate, mode, stableEffect);
        } else if (meterSamples != 0 || matchSamples != 0 || matchReady) {
            resetMeter();
            resetMatch();
        }
    }

    private static boolean isDry(Audition mode) {
        return mode == Audition.RAW || mode == Audition.MATCH_RAW;
    }

    private void resetMatch() {
        matchSamples = 0;
        matchInputPower = matchOutputPower = matchOffsetDb = 0;
        matchReady = false;
    }

    private void resetMeter() {
        meterSamples = protectedFrames = 0;
        inputPower = outputPower = inputPeak = outputPeak = 0;
        minimumPeakGain = 1;
    }

    private void meterAndAudition(ByteBuffer dry, ByteBuffer wet, int channels, int sampleRate,
                                  Audition mode, boolean stableEffect) {
        boolean readMeter = dry != null;
        boolean learn = readMeter && stableEffect;
        double trimDb = matchReady ? (mode == Audition.MATCH_EFFECT ? Math.min(0, -matchOffsetDb)
                : mode == Audition.MATCH_RAW ? Math.min(0, matchOffsetDb) : 0) : 0;
        double target = Math.pow(10, trimDb / 20);
        double smoothing = smoothing(sampleRate, 0.025);
        int frameBytes = channels * 2;
        for (int frame = wet.position(); frame + frameBytes <= wet.limit(); frame += frameBytes) {
            auditionGain += (target - auditionGain) * smoothing;
            if (Math.abs(auditionGain - target) < 0.00001) auditionGain = target;
            for (int index = frame; index < frame + frameBytes; index += 2) {
                double original = wet.getShort(index);
                double played = Math.round(original * auditionGain);
                if (auditionGain != 1) wet.putShort(index, (short) played);
                if (readMeter) {
                    double input = dry.getShort();
                    inputPower += input * input;
                    outputPower += played * played;
                    inputPeak = Math.max(inputPeak, Math.abs(input));
                    outputPeak = Math.max(outputPeak, Math.abs(played));
                    meterSamples++;
                    if (learn) {
                        matchInputPower += input * input;
                        matchOutputPower += original * original;
                        matchSamples++;
                    }
                }
            }
        }
        if (matchSamples >= (long) sampleRate * channels / 3) {
            // Ignore near-silence. Learn from EQ output before applying the audition trim.
            double quietPower = 32.768 * 32.768 * matchSamples;
            if (matchInputPower > quietPower && matchOutputPower > quietPower) {
                double offset = Math.max(-12, Math.min(12, 10 * Math.log10(matchOutputPower / matchInputPower)));
                matchOffsetDb = matchReady ? matchOffsetDb + (offset - matchOffsetDb) * 0.3 : offset;
                matchReady = true;
            }
            matchSamples = 0;
            matchInputPower = matchOutputPower = 0;
        }
        if (meterSamples < (long) sampleRate * channels / 3) return;
        meter = new Meter(db(Math.sqrt(inputPower / meterSamples)), db(Math.sqrt(outputPower / meterSamples)),
                db(inputPeak), db(outputPeak), 20 * Math.log10(playbackGain),
                100.0 * protectedFrames * channels / meterSamples, sampleRate, channels,
                -20 * Math.log10(Math.max(minimumPeakGain, 0.000001)), trimDb, matchReady ? 1 : 0);
        resetMeter();
    }

    private static double db(double amplitude) {
        return 20 * Math.log10(Math.max(1, amplitude) / 32768.0);
    }

    private static double smoothing(int sampleRate, double seconds) {
        return 1 - Math.exp(-1.0 / (sampleRate * seconds));
    }

    private void processBlock(ByteBuffer input, ByteBuffer output, int channels, int frames,
                              double attack, double release, double gainSmoothing, boolean collectMeter) {
        boolean fromDry = current == null;
        boolean toDry = fadeFrames != 0 && next == null;
        FilterBank wet = fromDry ? next : current;
        boolean blendFilters = fadeFrames != 0 && !fromDry && !toDry;
        double baseCeiling = wet.needsPeakReserve || (blendFilters && next.needsPeakReserve)
                ? PEAK_CEILING : Short.MAX_VALUE;
        for (int frame = 0, index = 0; frame < frames; frame++) {
            double fade = fadeFrames == 0 ? 1 : fadeCurve[fadeFrame + frame];
            double peak = 0;
            playbackGain += (applied.extraGain - playbackGain) * gainSmoothing;
            double frameGain = toDry ? 1 + (playbackGain - 1) * (1 - fade) : playbackGain;
            double ceiling = toDry ? baseCeiling + (Short.MAX_VALUE - baseCeiling) * fade : baseCeiling;
            for (int channel = 0; channel < channels; channel++) dryFrame[channel] = input.getShort();
            wet.processFrame(dryFrame, wetFrame, ceiling / frameGain);
            if (blendFilters) next.processFrame(dryFrame, nextFrame, ceiling / frameGain);
            for (int channel = 0; channel < channels; channel++) {
                double dry = dryFrame[channel];
                double sample = wetFrame[channel];
                if (blendFilters) sample += (nextFrame[channel] - sample) * fade;
                if (fromDry) sample = dry + (sample - dry) * fade;
                if (toDry) sample += (dry - sample) * fade;
                sample *= frameGain;
                wetSamples[index++] = sample;
                peak = Math.max(peak, Math.abs(sample));
            }
            peakLimits[frame] = peak > ceiling ? ceiling / peak : 1;
        }

        // Limit the filtered signal together across channels to preserve its balance.
        double upcomingGain = 1;
        for (int frame = frames - 1; frame >= 0; frame--) {
            upcomingGain = Math.min(peakLimits[frame], upcomingGain + (1 - upcomingGain) * attack);
            peakLimits[frame] = upcomingGain;
        }
        for (int frame = 0, index = 0; frame < frames; frame++) {
            peakGain = Math.min(peakLimits[frame], peakGain + (1 - peakGain) * release);
            if (collectMeter) {
                if (peakGain < 0.99) protectedFrames++;
                minimumPeakGain = Math.min(minimumPeakGain, peakGain);
            }
            for (int channel = 0; channel < channels; channel++, index++) {
                output.putShort((short) Math.round(wetSamples[index] * peakGain));
            }
        }
    }

    private static final class FilterBank {
        final Biquad[] bands;
        final BassDynamics dynamics;
        final boolean needsPeakReserve;
        final Biquad spaceHighPass;
        final double space, balance;
        final RoomReverb reverb;

        static FilterBank create(Configuration config, int sampleRate, int channels) {
            double[] bands = config.enabled ? config.bands : FLAT.bands;
            // These filters define the sound of the zero position in both editors.
            double[] baseline = config.enabled ? new double[] {
                    PEAK, 63, 0.65, 1.05,
                    PEAK, 135, -0.65, 1.15,
                    PEAK, 245, -2.1 - 2.0 * config.separation, 0.85,
                    PEAK, 500, -0.55 - 0.4 * config.separation, 0.95,
                    PEAK, 1700, 0.55 + 0.75 * config.separation, 0.85,
                    PEAK, 4050, -1.25, 0.85,
                    PEAK, 7100, -0.8, 1.1,
                    HIGH_SHELF, 10500, 0.7 + 0.35 * config.separation, 1,
            } : FLAT.bands;
            Biquad[] filters = new Biquad[(baseline.length + bands.length) / BAND_SIZE];
            int count = append(filters, 0, baseline, sampleRate, channels);
            count = append(filters, count, bands, sampleRate, channels);
            double stereoBalance = channels == 2 ? config.balance : 0;
            if (count == 0 && config.extraDb == 0 && !config.protectPeaks && !config.bassDynamics && stereoBalance == 0) return null;
            return new FilterBank(Arrays.copyOf(filters, count),
                    config.bassDynamics ? new BassDynamics(sampleRate, channels) : null,
                    count != 0 || config.extraDb != 0 || config.protectPeaks,
                    config.enabled && channels == 2 && config.space > 0
                        ? new Biquad(HIGH_PASS, 240, 0, 0.707, sampleRate, 1) : null,
                    0.32 * config.space, stereoBalance,
                    config.enabled && config.reverb > 0 && channels <= 2
                        ? new RoomReverb(sampleRate, channels, config.reverb) : null);
        }

        private static int append(Biquad[] filters, int count, double[] bands, int sampleRate, int channels) {
            for (int i = 0; i < bands.length; i += BAND_SIZE) {
                int type = (int) bands[i];
                double frequency = bands[i + 1], gain = bands[i + 2], q = bands[i + 3];
                if (frequency < sampleRate * 0.5 && (type > HIGH_SHELF || gain != 0)) {
                    filters[count++] = new Biquad(type, frequency, gain, q, sampleRate, channels);
                }
            }
            return count;
        }

        FilterBank(Biquad[] bands, BassDynamics dynamics, boolean needsPeakReserve, Biquad spaceHighPass, double space, double balance, RoomReverb reverb) {
            this.bands = bands;
            this.dynamics = dynamics;
            this.needsPeakReserve = needsPeakReserve;
            this.spaceHighPass = spaceHighPass;
            this.space = space;
            this.balance = balance;
            this.reverb = reverb;
        }

        void processFrame(double[] input, double[] output, double ceiling) {
            for (int channel = 0; channel < input.length; channel++) {
                double value = input[channel];
                for (Biquad band : bands) value = band.process(value, channel);
                output[channel] = value;
            }
            if (dynamics != null) dynamics.mix(output, ceiling);
            if (spaceHighPass != null) {
                double side = spaceHighPass.process((output[0] - output[1]) * 0.5, 0) * space;
                double sign = Math.copySign(1, side);
                double headroom = Math.min(ceiling - sign * output[0], ceiling + sign * output[1]);
                side = sign * Math.min(Math.abs(side), Math.max(0, headroom));
                output[0] += side;
                output[1] -= side;
            }
            if (reverb != null) reverb.mix(output);
            if (balance != 0 && output.length == 2) {
                output[0] *= 1 - Math.max(0, balance);
                output[1] *= 1 + Math.min(0, balance);
            }
        }
    }

    /** Two damped feedback delays: a bounded short room, not a second gain engine. */
    private static final class RoomReverb {
        final double[][][] lines;
        final double[][] tone;
        final int[] position = new int[2];
        final double wet;

        RoomReverb(int sampleRate, int channels, double amount) {
            lines = new double[channels][2][];
            tone = new double[channels][2];
            wet = 0.18 * amount;
            for (int c = 0; c < channels; c++) {
                lines[c][0] = new double[Math.max(1, (int)Math.round(sampleRate * 0.023))];
                lines[c][1] = new double[Math.max(1, (int)Math.round(sampleRate * 0.037))];
            }
        }
        void reset() {
            Arrays.fill(position, 0);
            for (int c = 0; c < lines.length; c++) {
                Arrays.fill(tone[c], 0);
                for (double[] line : lines[c]) Arrays.fill(line, 0);
            }
        }
        void mix(double[] frame) {
            for (int c = 0; c < frame.length; c++) {
                double dry = frame[c], reflection = 0;
                for (int i = 0; i < 2; i++) {
                    double delayed = lines[c][i][position[i]];
                    tone[c][i] += 0.35 * (delayed - tone[c][i]);
                    lines[c][i][position[i]] = dry + tone[c][i] * 0.42;
                    reflection += delayed;
                }
                frame[c] = dry + reflection * wet * 0.5;
            }
            for (int i = 0; i < 2; i++) position[i] = (position[i] + 1) % lines[0][i].length;
        }
    }

    private static final class BassDynamics {
        private final Biquad band;
        private final double[] bass;
        private final double fastSmoothing, slowSmoothing, shapeSmoothing;
        private double fast, slow, shape;

        BassDynamics(int sampleRate, int channels) {
            band = new Biquad(BAND_PASS, 73, 0, 1.22, sampleRate, channels);
            bass = new double[channels];
            fastSmoothing = smoothing(sampleRate, 0.008);
            slowSmoothing = smoothing(sampleRate, 0.058);
            shapeSmoothing = smoothing(sampleRate, 0.009);
        }

        void reset() {
            fast = slow = shape = 0;
            Arrays.fill(band.z1, 0);
            Arrays.fill(band.z2, 0);
        }

        void mix(double[] samples, double ceiling) {
            double level = 0;
            for (int channel = 0; channel < samples.length; channel++) {
                bass[channel] = band.process(samples[channel], channel);
                level = Math.max(level, Math.abs(bass[channel]));
            }
            // Link channel envelopes. The fast rise follows the hit and the slower fall follows its body.
            fast += (level - fast) * fastSmoothing;
            slow += (level - slow) * slowSmoothing;
            double difference = (fast - slow) / (Math.max(fast, slow) + 128);
            double attack = 0.32 * Math.min(1, Math.max(0, difference - 0.07) * 1.7);
            double sustain = 0.39 * Math.min(1, Math.max(0, -difference - 0.07) * 2.8);
            double gate = Math.min(1, Math.max(0, fast - 40) / 450);
            shape += ((attack + sustain) * gate - shape) * shapeSmoothing;
            // Reduce only the added bass when a channel runs out of headroom.
            double mix = shape;
            for (int channel = 0; channel < samples.length; channel++) {
                double value = bass[channel];
                if (value != 0) {
                    double headroom = ceiling - Math.copySign(1, value) * samples[channel];
                    mix = Math.min(mix, Math.max(0, headroom) / Math.abs(value));
                }
            }
            for (int channel = 0; channel < samples.length; channel++) samples[channel] += bass[channel] * mix;
        }
    }

    private static final class Biquad {
        final double b0, b1, b2, a1, a2;
        final double[] z1, z2;

        Biquad(int type, double frequency, double gain, double q, int sampleRate, int channels) {
            double angle = 2 * Math.PI * frequency / sampleRate;
            double amplitude = Math.pow(10, gain / 40);
            double cosine = Math.cos(angle), sine = Math.sin(angle);
            double alpha = sine / (2 * q);
            double numerator0, numerator1, numerator2, denominator0, denominator1, denominator2;
            if (type == LOW_SHELF || type == HIGH_SHELF) {
                double sum = amplitude + 1, difference = amplitude - 1;
                // Fixed shelf slope S=1 keeps the transition monotonic.
                double transition = sine * Math.sqrt(2 * amplitude);
                if (type == LOW_SHELF) {
                    numerator0 = amplitude * (sum - difference * cosine + transition);
                    numerator1 = 2 * amplitude * (difference - sum * cosine);
                    numerator2 = amplitude * (sum - difference * cosine - transition);
                    denominator0 = sum + difference * cosine + transition;
                    denominator1 = -2 * (difference + sum * cosine);
                    denominator2 = sum + difference * cosine - transition;
                } else {
                    numerator0 = amplitude * (sum + difference * cosine + transition);
                    numerator1 = -2 * amplitude * (difference + sum * cosine);
                    numerator2 = amplitude * (sum + difference * cosine - transition);
                    denominator0 = sum - difference * cosine + transition;
                    denominator1 = 2 * (difference - sum * cosine);
                    denominator2 = sum - difference * cosine - transition;
                }
            } else if (type == PEAK) {
                numerator0 = 1 + alpha * amplitude;
                numerator1 = denominator1 = -2 * cosine;
                numerator2 = 1 - alpha * amplitude;
                denominator0 = 1 + alpha / amplitude;
                denominator2 = 1 - alpha / amplitude;
            } else {
                denominator0 = 1 + alpha;
                denominator1 = -2 * cosine;
                denominator2 = 1 - alpha;
                if (type == BAND_PASS) {
                    numerator0 = alpha;
                    numerator1 = 0;
                    numerator2 = -alpha;
                } else if (type == HIGH_PASS) {
                    numerator0 = numerator2 = (1 + cosine) / 2;
                    numerator1 = -(1 + cosine);
                } else {
                    numerator0 = numerator2 = (1 - cosine) / 2;
                    numerator1 = 1 - cosine;
                }
            }
            b0 = numerator0 / denominator0;
            b1 = numerator1 / denominator0;
            b2 = numerator2 / denominator0;
            a1 = denominator1 / denominator0;
            a2 = denominator2 / denominator0;
            z1 = new double[channels];
            z2 = new double[channels];
        }

        double process(double value, int channel) {
            double output = b0 * value + z1[channel];
            z1[channel] = b1 * value - a1 * output + z2[channel];
            z2[channel] = b2 * value - a2 * output;
            return output;
        }
    }
}
