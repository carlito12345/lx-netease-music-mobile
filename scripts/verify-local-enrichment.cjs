const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const { EventEmitter } = require('node:events')
const flush = () => new Promise(resolve => setImmediate(resolve))
const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ'
const lyric = '[00:00.00]QA fixture\n[00:01.00]Metadata check'

function fixture() {
  const files = new Map(), disk = new Map(), events = new EventEmitter(), timers = new Map()
  const player = { playMusicInfo: { musicInfo: null }, musicInfo: { id: null } }
  const stats = { coverLookup: 0, lyricLookup: 0, coverWrites: 0, lyricWrites: 0, updates: [] }
  let now = 100000, id = 0, online = true, badImage = false, rejectCover = false, lookupBlock
  const file = path => { const value = files.get(path); assert.ok(value, path); return value }
  const utilityNative = {
    readPic: async path => file(path).cover || '', readLyric: async path => file(path).lyric || '',
    writePic: async path => { if (rejectCover) throw Error('Unsupported cover'); const value = file(path); value.cover = 'file:///embedded.png'; value.size++;value.lastModified++;stats.coverWrites++ },
    writeLyric: async (path, text) => { const value = file(path);value.lyric = text;value.size++;value.lastModified++;stats.lyricWrites++ },
  }
  const filesystem = {
    privateStorageDirectoryPath: '/private', temporaryDirectoryPath: '/cache',
    stat: async path => ({ ...file(path) }), readFile: async path => file(path).data,
    moveFile: async (a, b) => { files.set(b, file(a));files.delete(a) }, unlink: async path => { files.delete(path) },
    downloadFile: (_, path) => ({ promise: Promise.resolve().then(() => { files.set(path, { size: 40, lastModified: now, data: badImage ? 'PGh0bWw+' : image });return { statusCode: 200 } }) }),
  }
  const native = { AppState: { addEventListener() {} }, NativeModules: { TrackPlayerModule: { isLxNetworkConnected: async () => online } } }
  const deps = {
    '@/store/player/state': { __esModule: true, default: player }, 'react-native': native,
    '@/utils/fs': filesystem, 'react-native-local-media-metadata': utilityNative,
    './storage': { getData: async key => disk.get(key) ?? null, saveData: async (key, value) => { disk.set(key, value) } },
    '@/core/music/local': { getPicUrl: async () => { stats.coverLookup++;if(lookupBlock)await lookupBlock;return 'https://qa.invalid/cover.png' },
      getLyricInfo: async () => { stats.lyricLookup++;return { lyric: 'display text', rawlrcInfo: { lyric } } } },
  }
  const cache = new Map()
  function load(name) {
    if (deps[name]) return deps[name]
    if (cache.has(name)) return cache.get(name)
    const filename = { '@/utils/localMediaMetadata': 'src/utils/localMediaMetadata.ts', plugin: 'src/plugins/localMusicEnrichment.ts' }[name]
    assert.ok(filename, name)
    const context = { exports: {}, require: load, Buffer, global: { state_event: events }, Date: { now: () => now }, console: { info() {}, warn() {} },
      setTimeout: (fn, delay) => { const key = ++id;timers.set(key, { fn, at: now + delay });return key }, clearTimeout: key => timers.delete(key) }
    cache.set(name, context.exports)
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, context)
    return context.exports
  }
  const helpers = load('@/utils/localMediaMetadata'), plugin = load('plugin')
  assert.equal(helpers.localMetadataPathKey('file:///sdcard/Music/a%20b.mp3'), '/storage/emulated/0/Music/a b.mp3')
  assert.equal(helpers.localMetadataPathKey('/mnt/media_rw/USB/A.mp3'), '/storage/USB/A.mp3')
  const entry = path => ({ modifiedAt: file(path).lastModified, size: file(path).size, bitrate: 320, musicInfo: { id: path, source: 'local', name: 'Test track', singer: 'Test artist', interval: '3:00', meta: { filePath: path, ext: 'mp3', albumName: 'Test album', picUrl: file(path).cover || '' } } })
  const queue = paths => plugin.queueLocalMetadata(paths.map(entry), path => { stats.updates.push(path) })
  const advance = async ms => { now += ms;for(const [key, timer] of timers)if(timer.at<=now){timers.delete(key);timer.fn()}for(let i=0;i<50;i++)await flush() }
  return { files, stats, player, events, helpers, queue, advance,
    add(path, cover = '', text = '') { files.set(path, { size: 100, lastModified: 1, cover, lyric: text, audio: 'UNCHANGED AUDIO' }) },
    network(value) { online=value }, badCover(value) { badImage=value }, unsupportedCover(value) { rejectCover=value }, block(value) { lookupBlock=value } }
}

async function main() {
  let embedded = 'file:///existing.jpg', searches = [], playbackWaited = false
  const matching = {
    '@/utils/data': {}, './utils': { getOtherSource: async (info, refresh, exact) => { searches.push({ info, exact });return [{ id: 'matched', source: 'wy', meta: {} }] } },
    '@/utils/music': { getLocalFilePath: async () => '/music/file.mp3' },
    '@/utils/localMediaMetadata': { readPic: async () => embedded, waitForLocalMetadataWrite: async path => { assert.equal(path, '/music/file.mp3');playbackWaited=true } },
    '@/utils/fs': {}, './localLyricFile': {}, './lrclib': {}, './localLyricOptions': {}, '@/core/qishui': {}, '@/utils/musicSdk/kg/lyric': {},
    './online': { getPicUrl: async options => { assert.equal(options.allowToggleSource, false);return 'https://qa.invalid/matched.jpg' } },
  }
  const matchContext = { exports: {}, require: name => { assert.ok(name in matching, name);return matching[name] } }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/core/music/local.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, matchContext)
  const track = { id: 'file', source: 'local', name: 'Title', singer: 'Artist', interval: '3:00', meta: { albumName: '', filePath: '/music/file.mp3', picUrl: '' } }
  assert.equal(await matchContext.exports.getPicUrl({ musicInfo: track, isRefresh: false }), embedded);assert.equal(searches.length, 0)
  embedded='';assert.equal(await matchContext.exports.getPicUrl({ musicInfo: track, isRefresh: false }), '')
  assert.equal(searches.length, 0, 'Normal local playback must not wait for an online cover search')
  assert.equal(await matchContext.exports.getPicUrl({ musicInfo: track, isRefresh: false, skipFilePic: true }), 'https://qa.invalid/matched.jpg')
  assert.equal(searches[0].exact, true)
  await matchContext.exports.getPicUrl({ musicInfo: { ...track, name: 'Artist - Title', singer: '' }, isRefresh: false, skipFilePic: true })
  assert.equal(searches[1].info.name, 'Title');assert.equal(searches[1].info.singer, 'Artist')
  assert.equal(await matchContext.exports.getMusicUrl({ musicInfo: track }), '/music/file.mp3');assert.ok(playbackWaited)
  console.log('PASS manual editor and automatic cover lookup share exact song matching; embedded art wins; filename artist/title fallback and playback write coordination retained')
  const f = fixture();f.add('/music/A.mp3');f.queue(['/music/A.mp3']);await f.advance(500)
  assert.equal(f.stats.coverWrites, 1);assert.equal(f.stats.lyricWrites, 1)
  assert.equal(f.files.get('/music/A.mp3').lyric, lyric, 'Embed original lyrics, not transformed display text')
  assert.equal(f.files.get('/music/A.mp3').audio, 'UNCHANGED AUDIO')
  assert.equal([...f.files.keys()].filter(path => path.startsWith('/cache/')).length, 0)
  f.queue(['/music/A.mp3']);await f.advance(500)
  assert.equal(f.stats.coverLookup, 1);assert.equal(f.stats.lyricLookup, 1)
  f.add('/music/Existing.mp3', 'file:///original.png', 'User original lyrics');f.queue(['/music/Existing.mp3']);await f.advance(500)
  assert.equal(f.stats.coverWrites, 1);assert.equal(f.stats.lyricWrites, 1)
  assert.equal(f.files.get('/music/Existing.mp3').lyric, 'User original lyrics')
  console.log('PASS missing cover/lyrics use existing native writers; original text/audio retained; temporary images cleaned; self-update causes no repeated lookup/write')
  const playing = fixture();playing.add('/music/Playing.mp3');playing.player.musicInfo.id='file:///music/Playing.mp3'
  playing.queue(['/music/Playing.mp3']);await playing.advance(500);assert.equal(playing.stats.coverLookup, 0)
  playing.player.musicInfo.id=null;playing.events.emit('playerMusicInfoChanged');await playing.advance(500)
  assert.equal(playing.stats.coverWrites, 1);assert.equal(playing.stats.lyricWrites, 1)
  const manual = fixture();manual.add('/music/Manual.mp3');let release
  const locked = manual.helpers.withLocalMetadataWrite('/music/Manual.mp3', async () => { await new Promise(resolve => { release=resolve });manual.files.get('/music/Manual.mp3').lastModified++;manual.files.get('/music/Manual.mp3').lyric='Manual wins' })
  await flush();let waited=false;const waiting=manual.helpers.waitForLocalMetadataWrite('/music/Manual.mp3').then(()=>{waited=true})
  manual.queue(['/music/Manual.mp3']);await manual.advance(500);assert.equal(manual.stats.lyricWrites, 0);assert.equal(waited, false)
  release();await locked;await waiting;await manual.advance(0)
  assert.equal(manual.files.get('/music/Manual.mp3').lyric, 'Manual wins');assert.equal(manual.stats.coverWrites, 0)
  console.log('PASS loaded music defers until track changes; manual edit shares the lock; playback can wait for an active write; stale network result cannot overwrite manual changes')
  const invalid=fixture();invalid.add('/music/Invalid.mp3');invalid.badCover(true);invalid.queue(['/music/Invalid.mp3']);await invalid.advance(500)
  assert.equal(invalid.stats.coverWrites, 0);assert.equal(invalid.stats.lyricWrites, 1)
  const partial=fixture();partial.add('/music/Partial.mp3');partial.unsupportedCover(true);partial.queue(['/music/Partial.mp3']);await partial.advance(500)
  assert.equal(partial.stats.lyricWrites, 1);assert.equal(partial.stats.coverWrites, 0)
  partial.queue(['/music/Partial.mp3']);await partial.advance(500);assert.equal(partial.stats.coverLookup, 1)
  const offline=fixture();offline.add('/music/Offline.mp3');offline.network(false);offline.queue(['/music/Offline.mp3']);await offline.advance(500)
  assert.equal(offline.stats.coverLookup, 0);offline.network(true);await offline.advance(60000);await offline.advance(0)
  assert.equal(offline.stats.coverWrites, 1)
  const removed=fixture();removed.add('/music/Gone.mp3');let resolve;removed.block(new Promise(r=>{resolve=r}));removed.queue(['/music/Gone.mp3']);await removed.advance(500)
  removed.queue([]);resolve();await removed.advance(0);assert.equal(removed.stats.coverWrites, 0);assert.equal(removed.stats.lyricWrites, 0)
  console.log('PASS invalid/unsupported cover does not prevent lyric write; failures back off; offline resumes; removed files reject late matches')
}
main().catch(error=>{console.error(error);process.exitCode=1})
