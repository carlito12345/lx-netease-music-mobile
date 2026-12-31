package com.lxnetease.music.mobile.spectrum;

import android.Manifest;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.Visualizer;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;

import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

/**
 * AudioSpectrumModule - 实时音频频谱采集 (移植自 Mineradio AudioCapture)
 * Visualizer 系统音频 FFT → 64 bins 归一化频谱 → 事件推送
 * 算法: FFT_SIZE=1024, OUTPUT_BINS=64, 平滑 0.3, 增益 1.8
 */
public class AudioSpectrumModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
  public interface NativeSink { void frame(float[] bins, boolean silent, float kick, float[] waveform); }
  private static final java.util.Set<NativeSink> nativeSinks = new java.util.concurrent.CopyOnWriteArraySet<>();
  public static void addNativeSink(NativeSink sink) { nativeSinks.add(sink); }
  public static void removeNativeSink(NativeSink sink) { nativeSinks.remove(sink); }

  public interface PlayerBandSink { void frame(float[] bins); }
  private static final java.util.Set<PlayerBandSink> playerBandSinks = new java.util.concurrent.CopyOnWriteArraySet<>();
  public static void addPlayerBandSink(PlayerBandSink sink) { playerBandSinks.add(sink); }
  public static void removePlayerBandSink(PlayerBandSink sink) { playerBandSinks.remove(sink); }

  public static final String NAME = "AudioSpectrum";
  public static final String EVENT_SPECTRUM = "onSpectrum";

  private static final int FFT_SIZE = 1024;
  private static final int OUTPUT_BINS = 64;
  private static final float ANALYSER_SMOOTHING = 0.3f;
  private static final float BIN_GAIN = 1.8f;
  private static final float NOISE_FLOOR_LEARN_RATE = 0.002f;
  private static final float NOISE_SUBTRACTION_MARGIN = 1.5f;

  private final ReactApplicationContext reactContext;
  private Visualizer visualizer;
  private int visualizerSession = -1;
  private boolean captureRunning;
  private boolean closed;
  private final Runnable releaseIdleVisualizer = this::releaseVisualizer;
  private float[] smoothedBins;
  private float[] noiseFloor;
  private final Handler mainHandler = new Handler(Looper.getMainLooper());
  private double captureId;
  private float[] waveform = new float[OUTPUT_BINS];
  private long lastFrameAt = 0;
  private int emittedFrames = 0;
  private volatile Handler usbHandler;
  private HandlerThread usbThread;
  private UsbCapture usbCapture;
  private volatile long lastMixSignal;
  private volatile long lastUsbSignal;
  private boolean microphoneAllowed;
  private boolean microphoneSignal;
  private boolean microphoneForeground;
  private MicCapture microphone;
  private boolean usbSignal;
  private String usbError;

  public AudioSpectrumModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
    reactContext.addLifecycleEventListener(this);
  }

  @Override
  public String getName() {
    return NAME;
  }

  @ReactMethod
  public void start(boolean outputMix, double captureId, String path, double position, boolean useMicrophone, Promise promise) {
    mainHandler.post(() -> startCapture(outputMix, captureId, path, position, useMicrophone, promise));
  }

  private void startCapture(boolean outputMix, double captureId, String path, double position,
                            boolean useMicrophone, Promise promise) {
    if (closed) {
      promise.reject("CAPTURE_CLOSED", "Spectrum capture is closed");
      return;
    }
    releaseCapture();
    // Keep the bridge signature, but never allocate an OEM effect, USB decoder or microphone.
    if (outputMix || path != null || useMicrophone) {
      releaseVisualizer();
      promise.reject("FACTORY_SPECTRUM_RESERVED", "原车音频由原车多媒体处理");
      return;
    }
    boolean hasPermission = ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO)
        == PackageManager.PERMISSION_GRANTED;
    if (!hasPermission && path == null) {
      promise.reject("NO_PERMISSION", "RECORD_AUDIO permission not granted");
      return;
    }
    this.captureId = captureId;
    waveform = new float[OUTPUT_BINS];
    smoothedBins = null;
    noiseFloor = null;
    lastFrameAt = 0;
    emittedFrames = 0;
    usbSignal = false;
    usbError = null;
    lastMixSignal = SystemClock.elapsedRealtime();
    lastUsbSignal = lastMixSignal;
    if (path != null) startUsb(path, (long) position);
    if (!hasPermission) {
      promise.resolve(true);
      return;
    }
    microphoneAllowed = outputMix && useMicrophone && microphoneForeground;
    if (microphoneAllowed) mainHandler.postDelayed(checkMicrophone, 2100);
    Visualizer retired = null;
    try {
      int[] range = Visualizer.getCaptureSizeRange();
      int captureSize = Math.min(range[1], FFT_SIZE);
      captureSize = Math.max(captureSize, range[0]);
      int session = AudioSession.current();
      if (session <= 0) throw new IllegalStateException("Player audio session is not ready");
      if (visualizer == null || visualizerSession != session) {
        Visualizer next = new Visualizer(session);
        retired = visualizer;
        visualizer = next;
        visualizerSession = session;
        requireSuccess(next.setEnabled(false));
        requireSuccess(next.setCaptureSize(captureSize));
      }
      requireSuccess(visualizer.setDataCaptureListener(new Visualizer.OnDataCaptureListener() {
        @Override
        public void onWaveFormDataCapture(Visualizer visualizer, byte[] waveform, int samplingRate) {
          if (!captureRunning || visualizer != AudioSpectrumModule.this.visualizer || waveform.length == 0) return;
          float[] samples = new float[OUTPUT_BINS];
          for (int i = 0; i < OUTPUT_BINS; i++) {
            int start = i * waveform.length / OUTPUT_BINS;
            int end = Math.max(start + 1, (i + 1) * waveform.length / OUTPUT_BINS);
            float sum = 0;
            for (int j = start; j < end; j++) sum += ((waveform[j] & 0xff) - 128) / 128f;
            samples[i] = sum / (end - start);
          }
          AudioSpectrumModule.this.waveform = samples;
        }

        @Override
        public void onFftDataCapture(Visualizer visualizer, byte[] fft, int samplingRate) {
          if (!captureRunning || visualizer != AudioSpectrumModule.this.visualizer) return;
          if (hasSignal(fft, microphoneAllowed ? 3 : 1)) {
            lastMixSignal = SystemClock.elapsedRealtime();
            stopMicrophone();
            setUsbError(null);
            usbSignal = false;
          } else if (usbSignal || usbError != null || microphoneSignal) return;
          boolean playerCapture = visualizerSession > 0 && visualizerSession == AudioSession.current();
          processVisualizerFft(fft, samplingRate, playerCapture);
        }
      }, Math.min(Visualizer.getMaxCaptureRate(), 20000), true, true));
      requireSuccess(visualizer.setEnabled(true));
      captureRunning = true;
      mainHandler.removeCallbacks(releaseIdleVisualizer);
      destroyVisualizer(retired);
      android.util.Log.d("AudioSpectrum", "Visualizer started, session=" + session + ", captureSize=" + captureSize);
      promise.resolve(true);
    } catch (Exception e) {
      releaseVisualizer();
      destroyVisualizer(retired);
      android.util.Log.w("AudioSpectrum", "Visualizer start failed", e);
      if (path == null && !microphoneAllowed) promise.reject("START_FAILED", e);
      else {
        lastMixSignal = 0;
        promise.resolve(true);
      }
    }
  }

  private final Runnable checkMicrophone = new Runnable() {
    @Override public void run() {
      if (!microphoneAllowed) return;
      long now = SystemClock.elapsedRealtime();
      if (microphone == null && now - Math.max(lastMixSignal, lastUsbSignal) >= 2000) {
        microphone = new MicCapture();
        microphone.thread.start();
      }
      mainHandler.postDelayed(this, 500);
    }
  };

  private void stopMicrophone() {
    MicCapture current = microphone;
    microphone = null;
    microphoneSignal = false;
    if (current != null) current.stop();
  }

  private final class MicCapture implements Runnable {
    static final int RATE = 24000;
    final Thread thread = new Thread(this, "LxMicrophoneSpectrum");
    private volatile boolean stopped;
    private AudioRecord recorder;

    synchronized void stop() {
      stopped = true;
      if (recorder != null) {
        try { recorder.stop(); } catch (RuntimeException ignored) { }
      }
    }

    @Override public void run() {
      AudioRecord record = null;
      try {
        int size = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (size <= 0) throw new IllegalStateException("Unsupported microphone format");
        record = new AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT, Math.max(size, FFT_SIZE * 4));
        synchronized (this) {
          if (stopped) return;
          recorder = record;
          record.startRecording();
          if (record.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING)
            throw new IllegalStateException("Microphone unavailable");
        }
        short[] pcm = new short[FFT_SIZE];
        float[] samples = new float[FFT_SIZE];
        while (!stopped) {
          int count = record.read(pcm, 0, pcm.length, AudioRecord.READ_BLOCKING);
          if (count < 0) throw new IllegalStateException("Microphone read " + count);
          if (count != pcm.length || stopped) continue;
          double power = 0;
          for (int i = 0; i < count; i++) {
            samples[i] = pcm[i] / 32768f;
            power += samples[i] * samples[i];
          }
          boolean quiet = power / count <= 0.000004;
          byte[] fft = quiet ? new byte[FFT_SIZE] : UsbTrackSpectrum.fft(samples);
          float[] wave = new float[OUTPUT_BINS];
          if (!quiet) for (int i = 0; i < OUTPUT_BINS; i++) wave[i] = samples[i * FFT_SIZE / OUTPUT_BINS];
          mainHandler.post(() -> {
            if (microphone != this || stopped) return;
            microphoneSignal = true;
            usbSignal = false;
            setUsbError(null);
            waveform = wave;
            processVisualizerFft(fft, RATE * 1000, false);
          });
          // Every other window is enough for the existing 20 Hz consumers.
          record.read(pcm, 0, pcm.length, AudioRecord.READ_BLOCKING);
        }
      } catch (RuntimeException error) {
        mainHandler.post(() -> {
          if (microphone != this || stopped) return;
          microphoneAllowed = false;
          stopMicrophone();
          setUsbError("microphone");
        });
      } finally {
        synchronized (this) {
          recorder = null;
          if (record != null) record.release();
        }
      }
    }
  }

  private static boolean hasSignal(byte[] fft, int threshold) {
    for (int i = 2; i < fft.length; i++) if (Math.abs((int) fft[i]) >= threshold) return true;
    return false;
  }

  @ReactMethod
  public void syncUsbPosition(double id, double position) {
    mainHandler.post(() -> {
      Handler worker = usbHandler;
      UsbCapture capture = usbCapture;
      if (worker != null && id == captureId) worker.post(() -> capture.update((long) position));
    });
  }

  private void startUsb(String path, long position) {
    HandlerThread thread = new HandlerThread("LxUsbSpectrum");
    thread.start();
    Handler worker = new Handler(thread.getLooper());
    usbThread = thread;
    usbHandler = worker;
    usbCapture = new UsbCapture(worker, path, position);
    worker.post(usbCapture);
  }

  private final class UsbCapture implements Runnable {
    private final Handler worker;
    private final String path;
    private UsbTrackSpectrum decoder;
    private long position;
    private long updatedAt;

    UsbCapture(Handler worker, String path, long position) {
      this.worker = worker;
      this.path = path;
      update(position);
    }

    void update(long position) {
      updatedAt = SystemClock.elapsedRealtime();
      this.position = position;
    }

    @Override public void run() {
      if (worker != usbHandler) return;
      long now = SystemClock.elapsedRealtime();
      if (now - lastMixSignal < 1400 || now - updatedAt > 3500) {
        closeDecoder();
        worker.postDelayed(this, 200);
        return;
      }
      long delay = 90;
      try {
        if (decoder == null) decoder = new UsbTrackSpectrum(reactContext, path);
        float[] pcm = decoder.read(position + now - updatedAt);
        if (pcm != null) {
          int rate = decoder.sampleRate;
          byte[] fft = UsbTrackSpectrum.fft(pcm);
          mainHandler.post(() -> {
            if (usbHandler != worker || SystemClock.elapsedRealtime() - lastMixSignal < 1400) return;
            if (microphoneAllowed && !hasSignal(fft, 1)) {
              usbSignal = false;
              return;
            }
            lastUsbSignal = SystemClock.elapsedRealtime();
            stopMicrophone();
            if (!usbSignal) android.util.Log.d("AudioSpectrum", "Using synchronized USB PCM spectrum");
            setUsbError(null);
            usbSignal = true;
            for (int i = 0; i < OUTPUT_BINS; i++) waveform[i] = pcm[i * pcm.length / OUTPUT_BINS];
            processVisualizerFft(fft, rate * 1000, false);
          });
        }
      } catch (Exception error) {
        android.util.Log.w("AudioSpectrum", "USB spectrum unavailable: " + error.getClass().getSimpleName());
        String reason = error instanceof SecurityException ? "storage" : "decoder";
        mainHandler.post(() -> {
          if (usbHandler == worker && !microphoneSignal && SystemClock.elapsedRealtime() - lastMixSignal >= 1400) setUsbError(reason);
        });
        closeDecoder();
        delay = 5000;
      }
      worker.postDelayed(this, delay);
    }

    void closeDecoder() {
      if (decoder == null) return;
      try { decoder.close(); } catch (RuntimeException ignored) { }
      decoder = null;
    }
  }

  private void setUsbError(String error) {
    if (java.util.Objects.equals(usbError, error)) return;
    usbError = error;
    WritableMap event = Arguments.createMap();
    event.putDouble("captureId", captureId);
    event.putString("reason", error);
    sendEvent("onSpectrumStatus", event);
  }

  private static void requireSuccess(int result) {
    if (result != Visualizer.SUCCESS) throw new IllegalStateException("Visualizer result: " + result);
  }

  @ReactMethod
  public void stop() {
    mainHandler.post(this::releaseCapture);
  }

  private void releaseCapture() {
    disableMicrophone();
    Handler previous = usbHandler;
    usbHandler = null;
    if (previous != null) {
      HandlerThread thread = usbThread;
      UsbCapture capture = usbCapture;
      usbThread = null;
      usbCapture = null;
      previous.removeCallbacksAndMessages(null);
      previous.post(() -> { capture.closeDecoder(); thread.quitSafely(); });
    }
    captureRunning = false;
    deactivateVisualizer(visualizer);
    mainHandler.removeCallbacks(releaseIdleVisualizer);
    // Adjacent scene subscriptions reuse their disabled effect instead of churning JNI handles.
    mainHandler.postDelayed(releaseIdleVisualizer, 750);
  }

  private void disableMicrophone() {
    microphoneAllowed = false;
    mainHandler.removeCallbacks(checkMicrophone);
    stopMicrophone();
  }

  @Override public void onHostResume() { microphoneForeground = true; }
  @Override public void onHostPause() { microphoneForeground = false; disableMicrophone(); }
  @Override public void onHostDestroy() { microphoneForeground = false; stop(); }

  private void releaseVisualizer() {
    mainHandler.removeCallbacks(releaseIdleVisualizer);
    Visualizer previous = visualizer;
    visualizer = null;
    visualizerSession = -1;
    captureRunning = false;
    destroyVisualizer(previous);
  }

  private void deactivateVisualizer(Visualizer previous) {
    if (previous == null) return;
    try {
      previous.setEnabled(false);
    } catch (RuntimeException ignored) {
      // The audio server may already have discarded the effect.
    }
    try {
      previous.setDataCaptureListener(null, 0, false, false);
    } catch (RuntimeException ignored) {
      // A disabled effect must not retain capture callbacks during a handover.
    }
  }

  private void destroyVisualizer(Visualizer previous) {
    if (previous == null) return;
    deactivateVisualizer(previous);
    try {
      previous.release();
    } catch (RuntimeException ignored) {
      // The Java reference is already cleared.
    }
    android.util.Log.d("AudioSpectrum", "Visualizer stopped");
  }

  /** Visualizer FFT 字节 → 64 bins 归一化频谱 (移植 Mineradio AudioCapture) */
  private void processVisualizerFft(byte[] data, int samplingRate, boolean playerCapture) {
    if (SystemClock.elapsedRealtime() - lastFrameAt < 45) return;
    lastFrameAt = SystemClock.elapsedRealtime();
    int numBins = data.length / 2;
    if (numBins <= 0) return;

    float sampleRateHz = samplingRate / 1000f;
    float binHz = sampleRateHz / data.length;

    // 幅度计算
    float[] mag = new float[numBins];
    float rawMax = 0f;
    float rawMin = 999f;
    boolean allZero = true;
    for (int i = 1; i < numBins; i++) {
      float re = data[2 * i];
      float im = data[2 * i + 1];
      float m = (float) Math.sqrt(re * re + im * im);
      mag[i] = m;
      if (m > 0) allZero = false;
      if (m > rawMax) rawMax = m;
      if (m < rawMin) rawMin = m;
    }

    // MIUI 兼容: 全零数据静音
    if (allZero) {
      sendFrame(new float[OUTPUT_BINS], true, 0, playerCapture);
      return;
    }

    // 归一化 + dB 压缩 + 降噪
    if (noiseFloor == null) noiseFloor = new float[OUTPUT_BINS];
    if (smoothedBins == null) smoothedBins = new float[OUTPUT_BINS];
    float[] bins = new float[OUTPUT_BINS];

    float range = Math.max(rawMax - rawMin, 1f);
    for (int i = 0; i < OUTPUT_BINS; i++) {
      int first = Math.max(1, i * numBins / OUTPUT_BINS);
      int end = Math.min(numBins, Math.max(first + 1, (i + 1) * numBins / OUTPUT_BINS));
      float bandPeak = 0;
      for (int bin = first; bin < end; bin++) bandPeak = Math.max(bandPeak, mag[bin]);
      float v = bandPeak / range;
      // 噪声地板学习
      noiseFloor[i] = noiseFloor[i] * (1 - NOISE_FLOOR_LEARN_RATE) + v * NOISE_FLOOR_LEARN_RATE;
      float denoised = Math.max(v - noiseFloor[i] * NOISE_SUBTRACTION_MARGIN, 0f);
      // dB 压缩 + 增益 + 平滑
      float db = (float) (Math.log10(Math.max(denoised, 1e-4f)) + 4f) / 4f; // 0-1 近似
      float target = Math.min(Math.max(db * BIN_GAIN, 0f), 1f);
      smoothedBins[i] = smoothedBins[i] * (1 - ANALYSER_SMOOTHING) + target * ANALYSER_SMOOTHING;
      bins[i] = smoothedBins[i];
    }

    float kick = Math.min(1f, 0.86f * bandRms(mag, binHz, 52, 165) + 0.42f * bandRms(mag, binHz, 38, 74));
    sendFrame(bins, false, kick, playerCapture);
  }

  private static float bandRms(float[] magnitudes, float binHz, int lowHz, int highHz) {
    if (binHz <= 0) return 0;
    int first = Math.max(1, (int) Math.ceil(lowHz / binHz));
    int last = Math.min(magnitudes.length - 1, Math.max(first, (int) Math.floor(highHz / binHz)));
    float power = 0;
    for (int i = first; i <= last; i++) power += magnitudes[i] * magnitudes[i];
    return Math.min(1f, (float) Math.sqrt(power / Math.max(1, last - first + 1)) / 128f);
  }

  private void sendFrame(float[] bins, boolean silent, float kick, boolean playerCapture) {
    // The passive sink shares the player Visualizer's main-thread lifetime.
    if (playerCapture && Looper.myLooper() == mainHandler.getLooper()) {
      for (PlayerBandSink sink : playerBandSinks) sink.frame(bins);
    }
    for (NativeSink sink : nativeSinks) sink.frame(bins, silent, kick, waveform);
    WritableArray arr = Arguments.createArray();
    for (int i = 0; i < OUTPUT_BINS; i++) {
      arr.pushDouble(bins[i]);
    }
    WritableMap params = Arguments.createMap();
    params.putDouble("captureId", captureId);
    params.putArray("bins", arr);
    WritableArray samples = Arguments.createArray();
    float peak = 0;
    for (float sample : waveform) { samples.pushDouble(sample); peak = Math.max(peak, Math.abs(sample)); }
    params.putArray("waveform", samples);
    params.putBoolean("silent", silent);
    params.putDouble("kick", kick);
    if (microphoneSignal) params.putString("input", "microphone");
    else if (usbSignal) params.putString("input", "usb");
    if (++emittedFrames == 1 || emittedFrames % 100 == 0)
      android.util.Log.d("AudioSpectrum", "Captured frames=" + emittedFrames + ", waveformPeak=" + peak + ", kick=" + kick + ", silent=" + silent);
    sendEvent(EVENT_SPECTRUM, params);
  }

  @ReactMethod public void addListener(String eventName) { /* NativeEventEmitter contract. */ }
  @ReactMethod public void removeListeners(double count) { /* JS owns subscriptions. */ }

  private void sendEvent(String eventName, WritableMap params) {
    reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
        .emit(eventName, params);
  }

  @Override
  public void invalidate() {
    reactContext.removeLifecycleEventListener(this);
    mainHandler.post(() -> { closed = true; releaseCapture(); releaseVisualizer(); });
    super.invalidate();
  }
}
