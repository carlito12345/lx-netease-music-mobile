// Run inside the existing NAS Android build container: no new dependencies.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync: run } = require('node:child_process')
const source = path.resolve(__dirname, '..')
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-auralis-native-'))
const stub = path.join(work, 'androidx/media3/common')
fs.mkdirSync(path.join(stub, 'audio'), { recursive: true })
fs.writeFileSync(path.join(stub, 'C.java'), 'package androidx.media3.common; public class C { public static final int ENCODING_PCM_16BIT=2; }')
fs.writeFileSync(path.join(stub, 'audio/BaseAudioProcessor.java'), [
  'package androidx.media3.common.audio;',
  'import java.nio.ByteBuffer;',
  'public abstract class BaseAudioProcessor {',
  'public static class AudioFormat { public final int sampleRate,channelCount,encoding; public static final AudioFormat NOT_SET=new AudioFormat(-1,-1,-1); public AudioFormat(int r,int c,int f){sampleRate=r;channelCount=c;encoding=f;} }',
  'protected AudioFormat inputAudioFormat=AudioFormat.NOT_SET;',
  'private ByteBuffer output=ByteBuffer.allocate(0);',
  'public void configure(AudioFormat f){inputAudioFormat=f;onConfigure(f);}',
  'public void flush(){onFlush();}',
  'public ByteBuffer getOutput(){return output;}',
  'protected ByteBuffer replaceOutputBuffer(int n){output=ByteBuffer.allocate(n);return output;}',
  'protected AudioFormat onConfigure(AudioFormat f){return f;}',
  'protected void onFlush(){} protected void onReset(){}',
  'public abstract void queueInput(ByteBuffer input);',
  '}',
].join('\n'))
const sdk = process.env.ANDROID_SDK_ROOT || process.env.ANDROID_HOME || '/opt/android-sdk'
const android = path.join(sdk, 'platforms/android-35/android.jar')
const eqOnly = process.argv.includes('--eq-switch')
const files = [
  path.join(stub, 'C.java'), path.join(stub, 'audio/BaseAudioProcessor.java'),
  'scripts/android/LxEqualizerAudioProcessor.java',
  ...(eqOnly ? ['scripts/android/checks/NativeEqSwitchCheck.java'] : [
  'android/app/src/main/java/com/lxnetease/music/mobile/ComfortDisplay.java',
  'android/app/src/main/java/com/lxnetease/music/mobile/glshader/CoverPalette.java',
  'scripts/android/checks/NativeAudioPortCheck.java',
  'scripts/android/checks/DisplayScaleCheck.java',
  'scripts/android/checks/PaletteCheck.java',]),
].map(name => path.isAbsolute(name) ? name : path.join(source, name))
const output = path.join(work, 'classes')
fs.mkdirSync(output)
run('javac', ['-cp', android, '-d', output, ...files], { stdio: 'inherit' })
for (const name of eqOnly ? ['com.guichaguri.trackplayer.service.NativeEqSwitchCheck'] : ['com.guichaguri.trackplayer.service.NativeAudioPortCheck', 'com.lxnetease.music.mobile.DisplayScaleCheck', 'PaletteCheck']) {
  run('java', ['-cp', output + path.delimiter + android, name], { stdio: 'inherit' })
}
