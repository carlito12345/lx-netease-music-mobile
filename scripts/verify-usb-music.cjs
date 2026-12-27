const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
let volumes = [], fail = false, nativeFail = false, nativeCalls = 0, fallbackCalls = 0
const context = { exports: {}, require: name => {
  if (name === 'react-native') return { NativeModules: { USBModule: { getExternalStoragePaths: async () => {
    nativeCalls++; if (nativeFail) throw Error('Native volume service unavailable'); return volumes
  } } } }
  assert.equal(name, '@/utils/fs')
  return { externalStorageDirectoryPath: '/storage/emulated/0', getExternalStoragePaths: async removable => {
    fallbackCalls++; assert.equal(removable, true); if (fail) throw Error('Unavailable volume service'); return volumes
  } }
} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/plugins/usbMusic.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, context)
const roots = async (...args) => Array.from(await context.exports.findUsbMusicDirectories(...args))
async function main() {
  volumes = [null, 7, '/storage/emulated/0', '/storage/emulated/0/Music', '/storage/self/primary', '/mnt/media_rw/ABCD-1234/', '/storage/ABCD-1234/Music', '/storage/ABCD-1234']
  assert.deepEqual(await roots(), ['/storage/ABCD-1234'])
  assert.equal(nativeCalls, 1); assert.equal(fallbackCalls, 0)
  nativeFail = true
  assert.deepEqual(await roots(), ['/storage/ABCD-1234'])
  assert.equal(fallbackCalls, 1)
  fail = true
  assert.deepEqual(await roots([], '/storage/USB-TEST/'), ['/storage/USB-TEST'], 'Mount events must still work if volume enumeration fails')
  assert.deepEqual(await roots(['/mnt/usb/music']), ['/mnt/usb/music'])
  assert.deepEqual(await roots(['content://com.android.externalstorage.documents/tree/primary%3AMusic', 'content://com.android.externalstorage.documents/tree/ABCD-1234%3AMusic']), ['content://com.android.externalstorage.documents/tree/ABCD-1234%3AMusic'])
  assert.deepEqual(await roots([], '/storage/emulated/0'), [], 'Internal storage must never become an automatically added USB root')
  assert.deepEqual(await roots(), [])
  console.log('PASS actual USB discovery: removable volumes, canonical paths, parent deduplication, mount-event fallback, saved USB/SAF directories, no internal-storage import and empty-drive fallback')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
