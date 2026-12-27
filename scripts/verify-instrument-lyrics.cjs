const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

const source = ts.transpileModule(fs.readFileSync('src/core/init/player/lyric.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

const calls = { instrument: [], session: [] }
const playerState = { musicInfo: { id: 'first', name: 'Song', singer: 'Artist', album: 'Album' } }
const setting = { 'player.isShowBluetoothLyric': true }
let acceptsInstrumentLyric = true
let onLyric
const modules = {
  '@/core/lyric': {
    init() {}, setPlaybackRate() {}, toggleTranslation() {}, toggleRoma() {},
  },
  '@/core/desktopLyric': {
    onDesktopLyricPositionChange() {}, onDesktopLyricLockChange() {}, showRemoteLyric: async () => {},
    onLyricLinePlay(callback) { onLyric = callback },
  },
  '@/store/player/state': { default: playerState },
  '@/store/setting/state': { default: { setting } },
  '@/core/player/playInfo': { setLastLyric() {} },
  '@/plugins/player/utils': { updateNowPlayingTitles(...args) { calls.session.push(args) } },
  '@/plugins/player/playList': {
    state: { isPlaying: true, prevDuration: 180 },
    async publishInstrumentLyric(...args) {
      calls.instrument.push(args)
      return acceptsInstrumentLyric
    },
  },
  '@/plugins/features': { installedPlugin() {}, subscribePlugins() {} },
}
const exportsUnderTest = {}
vm.runInNewContext(source, {
  exports: exportsUnderTest,
  require: key => modules[key],
  global: { app_event: { on() {} }, state_event: { on() {} } },
})

async function run() {
  await exportsUnderTest.default(setting)
  onLyric({ text: '第一句' })
  await new Promise(setImmediate)
  assert.deepEqual(calls.instrument, [['first', '第一句']])
  assert.deepEqual(calls.session, [])

  acceptsInstrumentLyric = false
  onLyric({ text: '第二句' })
  await new Promise(setImmediate)
  assert.deepEqual(calls.session, [[180000, '第二句', 'Song - Artist', 'Album']])

  onLyric({ text: '上一首的歌词' })
  playerState.musicInfo.id = 'next'
  await new Promise(setImmediate)
  assert.equal(calls.session.length, 1)
  console.log('PASS OEM lyric routing, legacy Bluetooth fallback, and stale lyric guard')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
