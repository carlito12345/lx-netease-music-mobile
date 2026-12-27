const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

async function main() {
  let queue = [], index = null, playing = false, pendingRemoval
  const observations = []
  const playerState = { playMusicInfo: { musicInfo: null } }
  const globals = { lx: { playerTrackId: undefined } }
  const noop = async () => {}
  let api
  const commitRemoval = () => {
    if (!pendingRemoval) return
    const current = queue[index]
    queue = queue.filter((_, i) => !pendingRemoval.includes(i))
    index = queue.indexOf(current)
    pendingRemoval = undefined
  }
  const native = {
    add: async tracks => { queue.push(...tracks) },
    skip: async value => { index = value },
    pause: async () => { playing = false },
    play: async () => {
      playing = true
      observations.push({ stage: 'play', id: globals.lx.playerTrackId, expected: queue[index].id })
    },
    getQueue: async () => [...queue],
    getCurrentTrack: async () => index,
    getTrack: async value => { commitRemoval(); return queue[value] },
    getState: async () => playing ? 3 : 2,
    getDuration: async () => 180,
    seekTo: noop,
    updateNowPlayingMetadata: noop,
    updateNowPlayingTitles: noop,
    remove: async indices => {
      const current = queue[index]
      pendingRemoval = indices
      // Separate index and track requests can straddle native queue cleanup.
      observations.push({ stage: 'cleanup', id: (await api.getCurrentTrack())?.id, expected: current.id })
      commitRemoval()
    },
  }
  const modules = {
    '@/core/youtubeAudio': { getYouTubeAudioHeaders: () => undefined },
    'react-native-track-player': { __esModule: true, default: native, State: { Playing: 3 } },
    'react-native': { NativeModules: { TrackPlayerModule: {
      hasLxClusterLyrics: async () => false,
      getLxCurrentTrack: async () => { commitRemoval(); return queue[index] },
    } } },
    '@/utils/nativeModules/musicWidget': { updateWidget: noop },
    'react-native-background-timer': { __esModule: true, default: { setTimeout: () => 1, clearTimeout() {} } },
    '@/config': { defaultUrl: 'asset:///silence.wav' },
    '@/store/setting/state': { __esModule: true, default: { setting: { 'player.isShowNotificationImage': false } } },
    '@/store/player/state': { __esModule: true, default: playerState },
    '@/core/player/checkpoint': { wantsPlayback: () => true },
  }
  const output = ts.transpileModule(fs.readFileSync(process.argv[2] || 'src/plugins/player/playList.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const exports = {}
  vm.runInNewContext(output, { exports, require(name) { assert(name in modules, name); return modules[name] },
    console: { log() {}, warn() {} }, global: globals })
  api = exports
  const track = name => ({ id: '/storage/USB/' + name + '.wav', name, singer: '', source: 'local', meta: {} })
  const restored = track('restored')
  playerState.playMusicInfo.musicInfo = restored
  await api.initTrackInfo(restored, { id: restored.id, name: restored.name })
  globals.lx.playerTrackId = queue[0].id
  for (const name of ['A', 'B']) {
    const music = track(name)
    playerState.playMusicInfo.musicInfo = music
    api.playMusic(music, music.id, 0)
    for (let i = 0; i < 40 && observations.length < (name === 'A' ? 2 : 4); i++) await new Promise(resolve => setImmediate(resolve))
  }
  assert.equal(observations.length, 4)
  for (const entry of observations) assert.equal(entry.id, entry.expected, entry.stage + ' must identify the native active file')
  assert.equal(await api.getCurrentTrackId(), queue[index].id)
  queue = []; index = null
  assert.equal(await api.getCurrentTrack(), undefined, 'No active native track must not return a cached JS item')
  console.log('PASS actual player queue: restored placeholder, first local play and later switches identify the native active file before playback and during asynchronous cleanup')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
