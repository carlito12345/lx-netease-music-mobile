const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { EventEmitter } = require('node:events')
const flush = () => new Promise(resolve => setImmediate(resolve))

async function fixture(disk = new Map()) {
  const files = new Map(), nativeEvents = new EventEmitter(), events = new EventEmitter(), stateEvents = new EventEmitter(), appState = new EventEmitter()
  const timers = new Map(), stats = { directories: 0, metadata: [], watchers: 0, listening: 0, saves: 0 }
  let now = 1000000, timerId = 0, blocker
  const settings = { setting: { 'localMusic.paths': '["/storage/USB"]', 'download.path': '' } }
  const downloads = { tasks: [] }
  const file = (path, modified = 1, size = 10) => ({ path, name: path.split('/').pop(), lastModified: modified, size, isDirectory: false, isFile: true, mimeType: 'audio/wav' })
  files.set('/music', [file('/music/local.wav')]); files.set('/storage/USB', [file('/storage/USB/A.wav')])
  const cache = new Map()
  const deps = {
    './localMusicEnrichment': { queueLocalMetadata() {} },
    '@/core/list': {}, '@/utils/tools': { toast() {} }, '@/utils': { formatPlayTime2: () => '3:00' },
    '@/store/setting/state': { default: settings, __esModule: true }, '@/store/download/state': { default: downloads, __esModule: true },
    '@/core/common': { updateSetting(value) { Object.assign(settings.setting, value); stateEvents.emit('configUpdated', Object.keys(value), value) } },
    '@/utils/localMediaMetadata': { withLocalMetadataWrite: (_, write) => write(), readMetadata: async path => { stats.metadata.push(path); return { name: path.split('/').pop(), singer: 'Artist', albumName: 'Album', bitrate: 320, interval: 180, ext: 'wav' } }, readPic: async () => 'file:///covers/cover.jpg' },
    '@/utils/fs': { readDir: async path => { stats.directories++; if (blocker) { const pending = blocker; blocker = undefined; await pending } if (!files.has(path)) throw Error('Missing'); return files.get(path) }, externalStorageDirectoryPath: '/storage/emulated/0', getExternalStoragePaths: async () => ['/storage/USB'] },
    'rn-fetch-blob': { fs: { dirs: { MusicDir: '/music' } } },
    'react-native': { NativeModules: { USBModule: { getExternalStoragePaths: async () => ['/storage/USB'], startListening: async () => { stats.listening++ }, watchMusicDirectories: async () => { stats.watchers++ } } },
      DeviceEventEmitter: { addListener: (name, fn) => { nativeEvents.on(name, fn); return { remove: () => nativeEvents.off(name, fn) } } },
      AppState: { addEventListener: (name, fn) => { appState.on(name, fn); return { remove: () => appState.off(name, fn) } } } },
    './storage': { getData: async key => disk.has(key) ? JSON.parse(disk.get(key)) : null, saveData: async (key, value) => { stats.saves++; disk.set(key, JSON.stringify(value)) } },
  }
  function load(name) {
    if (deps[name]) return deps[name]
    name = name === './usbMusic' ? '@/plugins/usbMusic' : name
    if (cache.has(name)) return cache.get(name)
    const path = { '@/core/localMusic': 'src/core/localMusic.ts', '@/plugins/usbMusic': 'src/plugins/usbMusic.ts', '@/plugins/localMusicLibrary': 'src/plugins/localMusicLibrary.ts' }[name]
    assert.ok(path, name)
    const context = { exports: {}, require: load, global: { app_event: events, state_event: stateEvents }, Date: { now: () => now },
      setTimeout: (fn, delay) => { const id = ++timerId; timers.set(id, { fn, at: now + delay }); return id }, clearTimeout: id => timers.delete(id), console: { info() {}, warn() {} } }
    cache.set(name, context.exports)
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, context)
    return context.exports
  }
  const core = load('@/core/localMusic'), library = load('@/plugins/localMusicLibrary')
  const advance = async ms => {
    now += ms
    for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.fn() }
    for (let i = 0; i < 30; i++) await flush()
  }
  const names = () => Array.from(core.localMusicCache.entries, entry => entry.musicInfo.meta.filePath).sort()
  return { library, core, stats, files, file, disk, names, settings, downloads, events, appState, nativeEvents, advance,
    block(value) { blocker = value } }
}

async function main() {
  const f = await fixture()
  await f.library.ensureLocalLibrary()
  assert.deepEqual(f.names(), ['/music/local.wav', '/storage/USB/A.wav'])
  const count = f.stats.directories, tags = f.stats.metadata.length
  let updates = 0; const off = f.library.subscribeLocalLibrary(() => { updates++ })
  for (let i = 0; i < 10; i++) await f.library.ensureLocalLibrary()
  off();assert.equal(f.stats.directories, count, 'Re-entering local/USB must not enumerate files')
  assert.equal(f.stats.metadata.length, tags);assert.equal(f.stats.listening, 1);assert.ok(updates)
  f.files.get('/storage/USB').push(f.file('/storage/USB/B.wav'))
  for (let i = 0; i < 6; i++) f.nativeEvents.emit('onLocalMusicFilesChanged', { path: '/storage/USB/B.wav' })
  await f.advance(750)
  assert.deepEqual(f.names(), ['/music/local.wav', '/storage/USB/A.wav', '/storage/USB/B.wav'])
  assert.deepEqual(f.stats.metadata.slice(tags), ['/storage/USB/B.wav'], 'Unchanged songs must reuse metadata and artwork')
  assert.equal(f.stats.directories, count + 1, 'One burst must update only the changed directory')
  f.files.set('/storage/USB', [f.file('/storage/USB/renamed.wav')])
  for (const path of ['/storage/USB/A.wav', '/storage/USB/B.wav', '/storage/USB/renamed.wav']) f.nativeEvents.emit('onLocalMusicFilesChanged', { path })
  await f.advance(750);assert.deepEqual(f.names(), ['/music/local.wav', '/storage/USB/renamed.wav'])
  console.log('PASS ten re-entries perform zero scans; changes while UI unsubscribed coalesce; add/delete/rename update only affected directory and metadata')
  const restored = await fixture(f.disk)
  restored.files.set('/storage/USB', [restored.file('/storage/USB/renamed.wav')])
  await restored.library.loadLocalLibrary();assert.deepEqual(restored.names(), f.names(), 'Persisted songs must display before verification')
  assert.equal(restored.stats.directories, 0);await restored.library.ensureLocalLibrary()
  assert.equal(restored.stats.metadata.length, 0, 'A process restart must reuse persisted unchanged metadata')
  const before = restored.stats.directories
  await restored.library.ensureLocalLibrary();assert.equal(restored.stats.directories, before)
  await restored.advance(15 * 60000);restored.appState.emit('change', 'active');await restored.advance(0)
  assert.equal(restored.stats.directories, before + 2, 'Low-frequency verification must cover missed events/providers')
  assert.equal(restored.stats.metadata.length, 0)
  console.log('PASS disk cache loads before IO; restart verifies once without rereading tags; provider fallback waits fifteen minutes')
  const queue = await fixture();let release;queue.block(new Promise(resolve => { release = resolve }))
  const first = queue.library.ensureLocalLibrary();await flush();const second = queue.library.ensureLocalLibrary()
  release();await Promise.all([first, second]);assert.equal(queue.stats.directories, 2, 'Rapid screen remounts must share the initial job')
  const item = queue.files.get('/storage/USB')[0];item.size = 20
  queue.nativeEvents.emit('onLocalMusicFilesChanged', { path: item.path });await queue.advance(750)
  assert.equal(queue.stats.metadata.filter(path => path === item.path).length, 2)
  queue.files.delete('/storage/USB');queue.nativeEvents.emit('onUSBUnmounted', { path: '/storage/USB' });await queue.advance(750)
  assert.deepEqual(queue.names(), ['/music/local.wav'])
  queue.files.set('/storage/USB', [queue.file('/storage/USB/Returned.wav')]);queue.nativeEvents.emit('onUSBMounted', { path: '/storage/USB' });await queue.advance(750)
  assert.deepEqual(queue.names(), ['/music/local.wav', '/storage/USB/Returned.wav'])
  queue.files.get('/music').push(queue.file('/music/in-progress.wav'))
  queue.downloads.tasks.push({ id: 'download', filePath: '/music/in-progress.wav', status: 'running', target: 'local' })
  queue.nativeEvents.emit('onLocalMusicFilesChanged', { path: '/music/in-progress.wav' });await queue.advance(750)
  assert.ok(!queue.names().includes('/music/in-progress.wav'))
  queue.downloads.tasks[0].status = 'completed';queue.events.emit('download_status_update', { id: 'download', status: 'completed' });await queue.advance(750)
  assert.ok(queue.names().includes('/music/in-progress.wav'))
  console.log('PASS shared initial scan, changed metadata, USB eject/remount and incomplete/completed downloads retain existing boundaries')
}
async function oldReentry() {
  const source = fs.readFileSync(process.env.LX_LOCAL_LIBRARY_BASE, 'utf8').replace(/\r\n/g, '\n')
  const start = source.indexOf('  const refreshUsb = useCallback(')
  const end = source.indexOf('\n\n  useEffect(', start)
  assert.ok(start >= 0 && end > start)
  let scans = 0
  const context = { exports: {}, useCallback: fn => fn, extraPaths: ['/storage/USB'], paths: ['/music', '/storage/USB'],
    usbRevision: { current: 0 }, setFindingUsb() {}, findUsbMusicDirectories: async () => ['/storage/USB'],
    updateSetting() {}, scan: async () => { scans++ }, addPath() {}, toast() {} }
  vm.runInNewContext(ts.transpileModule(source.slice(start, end) + '\nexports.refreshUsb = refreshUsb', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, context)
  await context.exports.refreshUsb();await context.exports.refreshUsb()
  assert.equal(scans, 0, 'Warm local/USB re-entry must not force a scan; old count=' + scans)
}
(process.env.LX_LOCAL_LIBRARY_BASE ? oldReentry() : main()).catch(error => { console.error(error); process.exitCode = 1 })
