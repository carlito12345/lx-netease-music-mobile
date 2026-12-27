package com.lxnetease.music.mobile.spectrum;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.SystemClock;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Reads a short PCM window from the current USB track without creating an audio output. */
final class UsbTrackSpectrum implements AutoCloseable {
  static final int SIZE = 1024;
  private static final long SEEK_GAP_US = 250_000;
  private final MediaExtractor extractor = new MediaExtractor();
  private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
  private MediaCodec decoder;
  private int channels;
  private boolean floatPcm;
  int sampleRate;
  private boolean inputEnded;
  private long decodedThroughUs = -1;

  UsbTrackSpectrum(Context context, String path) throws IOException {
    try {
      Uri uri = Uri.parse(path);
      if ("content".equals(uri.getScheme())) {
        extractor.setDataSource(context, uri, null);
      } else {
        if ("file".equals(uri.getScheme())) path = uri.getPath();
        if (path == null || !path.startsWith("/")) throw new IOException("Invalid USB audio path");
        File file = new File(path);
        if (!file.canRead() && path.startsWith("/mnt/media_rw/")) {
          file = new File("/storage/" + path.substring("/mnt/media_rw/".length()));
        }
        String canonical = file.getCanonicalPath();
        if (!canonical.startsWith("/storage/") && !canonical.startsWith("/mnt/media_rw/")
            && !canonical.startsWith("/mnt/usb/")) throw new SecurityException("USB path outside external storage");
        if (!file.isFile() || !file.canRead()) throw new SecurityException("USB audio file unavailable");
        extractor.setDataSource(file.getAbsolutePath());
      }
      for (int i = 0; i < extractor.getTrackCount(); i++) {
        MediaFormat format = extractor.getTrackFormat(i);
        String mime = format.getString(MediaFormat.KEY_MIME);
        if (mime == null || !mime.startsWith("audio/")) continue;
        sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
        channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
        extractor.selectTrack(i);
        decoder = MediaCodec.createDecoderByType(mime);
        decoder.configure(format, null, null, 0);
        decoder.start();
        return;
      }
      throw new IOException("No audio track");
    } catch (IOException | RuntimeException failure) {
      close();
      throw failure;
    }
  }

  float[] read(long positionMs) {
    long positionUs = positionMs * 1000;
    if (decodedThroughUs < 0 || positionUs < decodedThroughUs - 65_000 || positionUs > decodedThroughUs + SEEK_GAP_US) {
      // MP3 frames can use the bit reservoir from preceding packets.
      extractor.seekTo(Math.max(0, positionUs - 300_000), MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
      if (decodedThroughUs >= 0) decoder.flush();
      decodedThroughUs = -1;
      inputEnded = false;
    }
    float[] samples = new float[SIZE];
    int copied = 0;
    long deadline = SystemClock.elapsedRealtime() + 240;
    while (copied < samples.length && SystemClock.elapsedRealtime() < deadline) {
      feedDecoder();
      int index = decoder.dequeueOutputBuffer(info, 3000);
      if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        MediaFormat output = decoder.getOutputFormat();
        sampleRate = output.getInteger(MediaFormat.KEY_SAMPLE_RATE);
        channels = output.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
        floatPcm = output.containsKey(MediaFormat.KEY_PCM_ENCODING)
            && output.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT;
        continue;
      }
      if (index < 0) continue;
      try {
        ByteBuffer pcm = decoder.getOutputBuffer(index);
        if (pcm != null && info.size > 0 && sampleRate > 0 && channels > 0) {
          int frameBytes = channels * (floatPcm ? 4 : 2);
          int available = info.size / frameBytes;
          decodedThroughUs = info.presentationTimeUs + available * 1_000_000L / sampleRate;
          long offset = copied == 0 ? Math.max(0, positionUs - info.presentationTimeUs) * sampleRate / 1_000_000L : 0;
          if (offset < available) {
            pcm.order(ByteOrder.LITTLE_ENDIAN).position(info.offset + (int) offset * frameBytes);
            for (int i = (int) offset; i < available && copied < samples.length; i++) {
              float sum = 0;
              for (int c = 0; c < channels; c++) sum += floatPcm ? pcm.getFloat() : pcm.getShort() / 32768f;
              samples[copied++] = sum / channels;
            }
          }
        }
      } finally {
        decoder.releaseOutputBuffer(index, false);
      }
      if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
    }
    return copied >= SIZE / 2 ? samples : null;
  }

  private void feedDecoder() {
    if (inputEnded) return;
    int index = decoder.dequeueInputBuffer(0);
    if (index < 0) return;
    ByteBuffer data = decoder.getInputBuffer(index);
    if (data == null) throw new IllegalStateException("USB decoder input unavailable");
    int count = extractor.readSampleData(data, 0);
    inputEnded = count < 0;
    decoder.queueInputBuffer(index, 0, Math.max(0, count), inputEnded ? 0 : extractor.getSampleTime(),
        inputEnded ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
    if (!inputEnded) extractor.advance();
  }

  static byte[] fft(float[] samples) {
    float[] real = new float[SIZE];
    float[] imaginary = new float[SIZE];
    float peak = 0;
    for (float sample : samples) peak = Math.max(peak, Math.abs(sample));
    byte[] fft = new byte[SIZE];
    if (peak < 0.001f) return fft;
    for (int i = 0; i < SIZE; i++) {
      int index = Integer.reverse(i) >>> (32 - Integer.numberOfTrailingZeros(SIZE));
      real[index] = samples[i] * (0.5f - 0.5f * (float) Math.cos(2 * Math.PI * i / SIZE));
    }
    for (int length = 2; length <= SIZE; length *= 2) {
      int half = length / 2;
      for (int i = 0; i < half; i++) {
        double angle = -2 * Math.PI * i / length;
        float cosine = (float) Math.cos(angle);
        float sine = (float) Math.sin(angle);
        for (int a = i; a < SIZE; a += length) {
          int b = a + half;
          float re = cosine * real[b] - sine * imaginary[b];
          float im = sine * real[b] + cosine * imaginary[b];
          real[b] = real[a] - re;
          imaginary[b] = imaginary[a] - im;
          real[a] += re;
          imaginary[a] += im;
        }
      }
    }
    for (int i = 1; i < SIZE / 2; i++) {
      fft[2 * i] = (byte) Math.max(-127, Math.min(127, Math.round(real[i])));
      fft[2 * i + 1] = (byte) Math.max(-127, Math.min(127, Math.round(imaginary[i])));
    }
    return fft;
  }

  @Override public void close() {
    try {
      if (decoder != null) decoder.release();
    } finally {
      extractor.release();
    }
  }
}
