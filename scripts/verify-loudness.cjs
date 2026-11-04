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
