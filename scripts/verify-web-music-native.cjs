const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { execFileSync: run } = require('node:child_process')
const root = path.resolve(__dirname, '..'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-web-account-native-'))
const stubs = {
  'com/facebook/react/bridge/ReadableMap.java': 'package com.facebook.react.bridge; import java.util.HashMap; public interface ReadableMap { HashMap<String,Object> toHashMap(); }',
  'com/facebook/react/bridge/ReadableMapKeySetIterator.java': 'package com.facebook.react.bridge; public interface ReadableMapKeySetIterator {}',
  'com/facebook/react/bridge/WritableMap.java': 'package com.facebook.react.bridge; public interface WritableMap {}',
  'com/lxnetease/music/mobile/crypto/QishuiHttp.java': 'package com.lxnetease.music.mobile.crypto; import java.net.URL; import com.facebook.react.bridge.*; class QishuiHttp { static WritableMap fetch(URL u,String b,ReadableMap h,String a){throw new AssertionError("No network in this check");} }',
}
for (const [name, text] of Object.entries(stubs)) { const file = path.join(work, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text) }
const android = path.join(process.env.ANDROID_SDK_ROOT || '/opt/android-sdk', 'platforms/android-35/android.jar')
const output = path.join(work, 'classes'); fs.mkdirSync(output)
run('javac', ['-cp', android, '-d', output, ...Object.keys(stubs).map(name => path.join(work, name)),
  path.join(root, 'android/app/src/main/java/com/lxnetease/music/mobile/crypto/WebMusicAccount.java'),
  path.join(root, 'scripts/android/checks/WebAccountCheck.java')], { stdio: 'inherit' })
run('java', ['-cp', output + path.delimiter + android, 'com.lxnetease.music.mobile.crypto.WebAccountCheck'], { stdio: 'inherit' })
