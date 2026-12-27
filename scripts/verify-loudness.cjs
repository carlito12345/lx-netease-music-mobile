// Exercise the shipping PCM processor without an Android device. The two tiny
// stubs only provide Media3's buffer ownership and audio-format contract.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-loudness-'))
const files = {
  'androidx/media3/common/C.java': 'package androidx.media3.common; public final class C { public static final int ENCODING_PCM_16BIT = 2; }',
  'androidx/media3/common/audio/BaseAudioProcessor.java': `package androidx.media3.common.audio;
import java.nio.*;
public abstract class BaseAudioProcessor {
  public static class AudioFormat {
    public static final AudioFormat NOT_SET = new AudioFormat(-1,-1,-1);
    public final int sampleRate, channelCount, encoding;
    public AudioFormat(int rate,int channels,int format) { sampleRate=rate;channelCount=channels;encoding=format; }
  }
  public static final ByteBuffer EMPTY_BUFFER=ByteBuffer.allocateDirect(0);
  protected AudioFormat inputAudioFormat; private ByteBuffer buffer=EMPTY_BUFFER,output=EMPTY_BUFFER;
  protected abstract AudioFormat onConfigure(AudioFormat f);
  public AudioFormat configure(AudioFormat f) { inputAudioFormat=f; return onConfigure(f); }
  protected ByteBuffer replaceOutputBuffer(int size) {
    if(buffer.capacity()<size) buffer=ByteBuffer.allocateDirect(size); else buffer.clear();
    return output=buffer;
  }
  public ByteBuffer getOutput() { return output; }
  protected void onFlush() {} protected void onReset() {}
  public void flush() { onFlush(); }
  public abstract void queueInput(ByteBuffer input);
}`,
  'com/guichaguri/trackplayer/service/LxLoudnessAudioProcessor.java': fs.readFileSync(path.join(__dirname, 'android/LxLoudnessAudioProcessor.java'), 'utf8'),
  'com/guichaguri/trackplayer/service/LxEqualizerAudioProcessor.java': fs.readFileSync(path.join(__dirname, 'android/LxEqualizerAudioProcessor.java'), 'utf8'),
  'com/guichaguri/trackplayer/service/BassDynamicsTest.java': `package com.guichaguri.trackplayer.service;
import java.nio.*;
import androidx.media3.common.audio.BaseAudioProcessor.AudioFormat;
public class BassDynamicsTest {
  static final int RATE = 48000;
  static void check(boolean value, String message) {
    if (!value) throw new AssertionError(message);
  }
  static LxEqualizerAudioProcessor processor(boolean dynamics, double gain) {
    LxEqualizerAudioProcessor.setBypass(false, false);
    LxEqualizerAudioProcessor.configure(false, new double[0], gain, false, dynamics);
    LxEqualizerAudioProcessor p = new LxEqualizerAudioProcessor();
    p.configure(new AudioFormat(RATE, 2, 2));
    p.flush();
    return p;
  }
  static LxEqualizerAudioProcessor toneProcessor(double separation, double space, double[] bands) {
    LxEqualizerAudioProcessor p = processor(false, 0);
    LxEqualizerAudioProcessor.configure(true, bands, 0, false, false, separation, space);
    p.flush();
    return p;
  }
  static short[] tone(double hz, double amplitude, boolean decay) {
    short[] signal = new short[RATE];
    for (int i = 0; i < signal.length; i++) {
      double time = i / (double) RATE;
      double envelope = decay ? Math.exp(-time / 0.095) : 1;
      signal[i] = (short) Math.round(amplitude * envelope * Math.sin(2 * Math.PI * hz * time));
    }
    return signal;
  }
  static short[] render(LxEqualizerAudioProcessor p, short[] input) {
    short[] output = new short[input.length];
    for (int start = 0; start < input.length; start += 479) {
      int end = Math.min(input.length, start + 479);
      ByteBuffer data = ByteBuffer.allocate((end - start) * 4).order(ByteOrder.LITTLE_ENDIAN);
      for (int i = start; i < end; i++) data.putShort(input[i]).putShort((short) -input[i]);
      data.flip();
      p.queueInput(data);
      ByteBuffer block = p.getOutput().order(ByteOrder.LITTLE_ENDIAN);
      check(block.remaining() == (end - start) * 4, "PCM frame count");
      for (int i = start; i < end; i++) {
        output[i] = block.getShort();
        check(Math.abs(output[i] + block.getShort()) <= 1, "linked stereo");
      }
    }
    return output;
  }
  static double delta(short[] dry, short[] wet, int fromMs, int toMs) {
    double dryPower = 0, wetPower = 0;
    for (int i = fromMs * RATE / 1000; i < toMs * RATE / 1000; i++) {
      dryPower += (double) dry[i] * dry[i];
      wetPower += (double) wet[i] * wet[i];
    }
    return 10 * Math.log10(wetPower / dryPower);
  }
  public static void main(String[] args) {
    short[] kick = tone(78, 18000, true);
    check(java.util.Arrays.equals(kick, render(processor(false, 0), kick)), "default bypass");
    LxEqualizerAudioProcessor bass = processor(true, 0);
    short[] shaped = render(bass, kick);
    double attack = delta(kick, shaped, 8, 38), tail = delta(kick, shaped, 145, 235);
    check(attack > 0.8, "kick onset delta " + attack);
    check(tail > 0.8, "kick tail delta " + tail);
    double kickRmsDelta = delta(kick, shaped, 0, 300);
    short[] steady = tone(78, 9000, false);
    double steadyDelta = delta(steady, render(processor(true, 0), steady), 450, 950);
    check(Math.abs(steadyDelta) < 0.25, "steady bass delta " + steadyDelta);
    short[] treble = tone(3000, 10000, true);
    check(Math.abs(delta(treble, render(processor(true, 0), treble), 0, 300)) < 0.15,
        "treble should stay close to dry");
    short[] box = tone(245, 6000, false);
    double base = delta(box, render(toneProcessor(0, 0, new double[0]), box), 500, 950);
    double separated = delta(box, render(toneProcessor(1, 0, new double[0]), box), 500, 950);
    check(base < -1.8 && separated < base - 1.7, "clear baseline and separation");
    short[] edge = tone(4050, 6000, false);
    check(delta(edge, render(toneProcessor(0, 0, new double[0]), edge), 500, 950) < -0.9,
        "softened upper mids");
    short[] air = tone(13000, 6000, false);
    check(delta(air, render(toneProcessor(0, 0, new double[0]), air), 500, 950) > 0,
        "preserve upper treble");
    short[] side = tone(1250, 6000, false);
    short[] centeredBass = tone(63, 6000, false);
    check(delta(render(toneProcessor(0, 0, new double[0]), side),
        render(toneProcessor(0, 1, new double[0]), side), 500, 950) > 1.9, "stereo width");
    check(Math.abs(delta(render(toneProcessor(0, 0, new double[0]), centeredBass),
        render(toneProcessor(0, 1, new double[0]), centeredBass), 500, 950)) < 0.25, "bass width remains stable");
    double layered = delta(box, render(toneProcessor(0, 0, new double[]{0, 245, 2, 1}), box), 500, 950);
    check(Math.abs(layered - base - 2) < 0.12, "parametric gain is relative to baseline");
    short[] fullScale = tone(78, 32767, false);
    LxEqualizerAudioProcessor.readMeter(true);
    short[] loud = render(processor(true, 0), fullScale);
    check(loud.length == fullScale.length, "no length change");
    check(LxEqualizerAudioProcessor.readMeter(true).readings[8] < 0.01, "bass alone must not trigger the limiter");
    LxEqualizerAudioProcessor boosted = processor(true, 6);
    short[] reference = tone(1000, 6000, false);
    LxEqualizerAudioProcessor.setBypass(false, true);
    render(boosted, reference);
    render(boosted, reference);
    double[] meter = LxEqualizerAudioProcessor.readMeter(true).readings;
    check(meter[10] == 1 && meter[9] < -5.9 && Math.abs(meter[1] - meter[0]) < 0.25,
        "positive level match " + java.util.Arrays.toString(meter));
    LxEqualizerAudioProcessor.setBypass(true, true);
    short[] original = render(boosted, reference);
    check(Math.abs(delta(reference, original, 150, 900)) < 0.01, "louder effect is trimmed, dry stays dry");
    LxEqualizerAudioProcessor quieter = processor(false, -6);
    LxEqualizerAudioProcessor.setBypass(false, true);
    render(quieter, reference);
    LxEqualizerAudioProcessor.setBypass(true, true);
    short[] trimmed = render(quieter, reference);
    check(Math.abs(delta(reference, trimmed, 300, 900) + 6) < 0.25, "louder dry side is trimmed");
    LxEqualizerAudioProcessor.setBypass(false, false);
    short[] after = render(quieter, reference);
    check(Math.abs(delta(reference, after, 300, 900) + 6) < 0.25, "leaving comparison restores effect");
    System.out.printf("PASS: kick attack %.2f dB, tail %.2f dB, kick RMS %.2f dB, steady bass %.2f dB, clean peaks, both audition directions%n",
        attack, tail, kickRmsDelta, steadyDelta);
  }
}`,
  'LoudnessTest.java': `import java.nio.*;
import com.guichaguri.trackplayer.service.LxLoudnessAudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor.AudioFormat;
public class LoudnessTest {
  static void check(boolean value,String message) { if(!value) throw new AssertionError(message); }
  static LxLoudnessAudioProcessor player(int channels) {
    LxLoudnessAudioProcessor p=new LxLoudnessAudioProcessor(); p.configure(new AudioFormat(48000,channels,2)); p.flush(); return p;
  }
  static ByteBuffer samples(int amplitude,int frames,int channels) {
    ByteBuffer b=ByteBuffer.allocate(frames*channels*2).order(ByteOrder.LITTLE_ENDIAN);
    for(int i=0;i<frames*channels;i++) b.putShort((short)((i%2==0?1:-1)*amplitude)); return (ByteBuffer)b.flip();
  }
  public static void main(String[] args) {
    LxLoudnessAudioProcessor.setEnabled(false);
    LxLoudnessAudioProcessor off=player(2);
    ByteBuffer original=samples(24567,480,2), copy=original.duplicate();
    off.queueInput(original); check(!original.hasRemaining(),"input must be consumed");
    check(copy.equals(off.getOutput()),"disabled processing must be bit-identical");
    LxLoudnessAudioProcessor.setEnabled(true);
    LxLoudnessAudioProcessor drain=player(1);
    drain.queueInput(androidx.media3.common.audio.BaseAudioProcessor.EMPTY_BUFFER);
    check(!drain.getOutput().hasRemaining(),"initial empty drain must be a no-op");
    drain.queueInput(samples(1000,48,1)); ByteBuffer pending=drain.getOutput();
    drain.queueInput(androidx.media3.common.audio.BaseAudioProcessor.EMPTY_BUFFER);
    check(pending.remaining()==96,"empty drain must preserve pending output");
    LxLoudnessAudioProcessor silence=player(2);
    for(int i=0;i<500;i++) { silence.queueInput(samples(0,480,2)); ByteBuffer out=silence.getOutput(); while(out.hasRemaining()) check(out.getShort()==0,"silence must stay silent"); }
    LxLoudnessAudioProcessor quiet=player(2), loud=player(2);
    int quietEnd=0,loudEnd=0;
    for(int i=0;i<1200;i++) {
      quiet.queueInput(samples(1000,480,2)); ByteBuffer q=quiet.getOutput(); check(q.remaining()==1920,"duration and channel count must be preserved");
      quietEnd=q.getShort(); check(Math.abs(quietEnd+q.getShort())<=1,"stereo gain must stay linked");
      loud.queueInput(samples(24000,480,2)); loudEnd=loud.getOutput().getShort();
    }
    check(quietEnd>1500 && quietEnd<=2000,"quiet input should rise smoothly within +6 dB");
    check(loudEnd<12000 && loudEnd>=6000,"loud input should attenuate within -12 dB");
    quiet.queueInput(samples(32767,480,2)); ByteBuffer peak=quiet.getOutput();
    while(peak.hasRemaining()) check(Math.abs((int)peak.getShort())<=32113,"peak limiter must preserve headroom without wrapping");
    check(player(1).configure(new AudioFormat(48000,1,4))==AudioFormat.NOT_SET,"unsupported PCM must be bypassed");
    System.out.println("PASS: bypass, silence gate, stereo linkage, quiet/loud normalization, peak headroom, unsupported-format bypass");
  }
}`,
}
for (const [name, value] of Object.entries(files)) {
  const filename = path.join(root, name)
  fs.mkdirSync(path.dirname(filename), { recursive: true })
  fs.writeFileSync(filename, value)
}
execFileSync('javac', ['-d', root, ...Object.keys(files).map(name => path.join(root, name))], { stdio: 'inherit' })
execFileSync('java', ['-cp', root, 'LoudnessTest'], { stdio: 'inherit' })
execFileSync('java', ['-cp', root, 'com.guichaguri.trackplayer.service.BassDynamicsTest'], { stdio: 'inherit' })
