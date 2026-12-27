const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { EventEmitter } = require('node:events')
const ts = require('typescript')

const flush = () => new Promise(resolve => setImmediate(resolve))
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const track = id => ({ id, source: 'tx', name: id, singer: 'artist', meta: {} })

async function fixture() {
  const events = new EventEmitter()
  let now = 0, nextTimer = 0, intent = false
  const timers = new Map()
  const schedule = (fn, delay) => { const id = ++nextTimer; timers.set(id, { fn, due: now + delay }); return id }
  const clear = id => timers.delete(id)
  const player = { isPlay: false, playMusicInfo: { musicInfo: track('online-a'), listId: 'test' }, musicInfo: {}, progress: { nowPlayTime: 0 } }
  const current = { connected: true, source: 1, playing: true, controlsAvailable: true, id: 'usb-1', title: 'USB' }
  const output = { links: [], played: [], owners: [], status: [], pauses: 0, selected: [], controls: [] }
  const faults = { metadata: false, snapshot: null, control: null, focusEcho: false }
  const bridge = {
    available: true, setListening() {},
    snapshot: async () => faults.metadata ? new Promise(() => {}) : faults.snapshot ? faults.snapshot.promise : { ...current },
    playbackState: async () => ({ connected: current.connected, source: current.source, playing: current.playing, controlsAvailable: true }),
    modeSources: async () => [1, 2],
    selectSource: async source => { output.selected.push(source); current.source = source },
    control: async (source, command) => {
      output.controls.push(command)
      if (faults.control) return faults.control.promise
      current.playing = command === 'PLAY' ? true : command === 'PAUSE' ? false : current.playing
    },
  }
  const settings = { 'player.togglePlayMethod': 'list', 'player.autoSource': false }
  const checkpoint = { wantsPlayback: () => intent, setPlaybackIntent: value => { intent = value }, savePlaybackCheckpoint() {} }
  const tp = { pause: async () => {
    output.pauses++; player.isPlay = false
    if (faults.focusEcho) schedule(() => events.emit('RemoteDuck', { paused: true, ducking: false }), 1)
  }, getState: async () => player.isPlay ? 3 : 2,
    getCurrentTrack: async () => null, getPosition: async () => 0,
    addEventListener: (event, listener) => { events.on(event, listener) } }
  const sourceRoot = process.env.LX_COORDINATION_BASE || '.'
  const native = { OneOsMediaBridge: bridge, TrackPlayerModule: { setLxFactoryMediaActive(value) {
    output.owners.push(value)
  } } }
  const deps = {
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' }, NativeModules: native,
      DeviceEventEmitter: { addListener: (event, listener) => { events.on(event, listener); return { remove: () => events.off(event, listener) } } } },
    react: { useState: () => [true, () => {}], useSyncExternalStore: (_, read) => read(), useEffect: effect => { effect() } },
    'react-native-background-timer': { setTimeout: schedule, clearTimeout: clear },
    'react-native-track-player': { __esModule: true, default: tp, State: { Playing: 3 }, Event: new Proxy({}, { get: (_, key) => ({ RemotePause: 'remote-pause' }[key] || String(key)) }) },
    '@/store/player/state': { __esModule: true, default: player },
    '@/store/setting/state': { __esModule: true, default: { setting: settings } },
    '@/core/player/checkpoint': checkpoint,
    '@/plugins/storage': { getData: async () => null, saveData: async () => {} },
    '@/utils/tools': { toast: value => output.status.push(value), checkNotificationPermission: async () => {}, checkIgnoringBatteryOptimization: async () => {},
      debounceBackgroundTimer: (fn, delay) => (...args) => schedule(() => fn(...args), delay) },
    '@/plugins/player': { initial: async () => {}, isInitialized: () => true, isEmpty: () => true, setPause: tp.pause, getPosition: tp.getPosition,
      setResource: (music, url) => { output.played.push(music.id); player.isPlay = true }, setPlay: async () => { player.isPlay = true } },
    '@/plugins/player/playList': { isTempTrack: () => false, getCurrentTrackId: () => null, getCurrentTrack: async () => undefined },
    '@/plugins/player/utils': { isTempId: () => false, isEmpty: () => true },
    '@/core/player/playStatus': { setStatusText: value => output.status.push(value) },
    '@/core/player/offlineAudio': { isDeviceTrack: () => false, isNetworkConnected: async () => true,
      findOfflineAudio: async () => null, isShortStream: () => false, rememberStream() {} },
    '@/core/music': { getMusicUrl: async ({ musicInfo }) => { output.links.push(musicInfo.id); return 'https://test.invalid/' + musicInfo.id },
      getPicPath: async () => '', getLyricInfo: async () => ({ lyric: '', rawlrcInfo: { lyric: '' } }) },
    '@/core/music/localLyricOptions': { getLocalLyricOptions: async () => ({ offset: 0 }), applyLocalLyricOffset: value => value },
    '@/core/player/playInfo': { setMusicInfo: value => Object.assign(player.musicInfo, value) },
    '@/utils/music': { isRetiredMusicFreeTrack: () => false },
    '@/utils/nativeModules/musicWidget': { onWidgetPlayPause() {}, onWidgetPrev() {}, onWidgetNext() {} },
  }
  const cache = new Map()
  const files = { '@/plugins/oneOsMedia': 'src/plugins/oneOsMedia.ts', '@/core/player/player': 'src/core/player/player.ts',
    '@/plugins/player/service': 'src/plugins/player/service.ts' }
  const load = name => {
    if (deps[name]) return deps[name]
    if (cache.has(name)) return cache.get(name)
    if (!files[name]) return new Proxy({}, { get: (_, key) => key === '__esModule' ? false : () => { throw new Error('Unexpected dependency: ' + name + '.' + String(key)) } })
    const exports = {}; cache.set(name, exports)
    const filename = path.join(sourceRoot, files[name])
    const context = { exports, require: dependency => load(dependency === './storage' ? '@/plugins/storage' : dependency === './utils' && name.includes('/service') ? '@/plugins/player/utils'
      : dependency === './playList' && name.includes('/service') ? '@/plugins/player/playList' : dependency === './checkpoint' ? '@/core/player/checkpoint'
        : dependency === './offlineAudio' ? '@/core/player/offlineAudio' : dependency),
      global: { state_event: events, lx: { gettingUrlId: '', isPlayedStop: false, playerStatus: {} }, app_event: new Proxy({}, { get: () => () => {} }),
        i18n: { t: value => value } }, console: { log() {}, warn() {} }, setTimeout: schedule, clearTimeout: clear }
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText, context, { filename })
    return exports
  }
  const oneos = load('@/plugins/oneOsMedia')
  const core = load('@/core/player/player')
  load('@/plugins/player/service').default()
  oneos.useOneOsConnection(true, true)
  await flush()
  async function advance(ms) {
    const end = now + ms
    for (let guard = 0; guard < 2000; guard++) {
      const next = [...timers].sort((a, b) => a[1].due - b[1].due)[0]
      if (!next || next[1].due > end) { now = end; await flush(); return }
      now = next[1].due; timers.delete(next[0]); next[1].fn(); await flush()
    }
    throw new Error('Timer loop')
  }
  return { core, oneos, current, faults, output, player, checkpoint, advance, events }
}

async function main() {
  const factory = await fixture()
  assert.equal(factory.oneos.isFactoryMediaActive(), true)
  assert.equal(factory.oneos.getOneOsSpectrumSource(), null)
  await factory.advance(6000)
  assert.deepEqual(factory.output.controls, [], 'Observation must never send playback commands')
  assert.deepEqual(factory.output.selected, [], 'Observation must not switch source')
  assert.equal(factory.output.pauses, 0, 'Observation must not pause LX')
  for (const command of ['PAUSE', 'PLAY', 'NEXT', 'PREVIOUS']) {
    await factory.oneos.controlOneOs(command); await flush()
  }
  assert.deepEqual(factory.output.controls, ['PAUSE', 'PLAY', 'NEXT', 'PREVIOUS'])
  assert.equal(factory.current.source, 1)
  let legacyRan = false
  await assert.rejects(factory.oneos.runOneOs(async () => { legacyRan = true }))
  await assert.rejects(factory.oneos.selectOneOs(2, async () => { legacyRan = true }))
  assert.equal(legacyRan, false)
  assert.deepEqual(factory.output.selected, [])
  console.log('PASS actual observer is passive; only four explicit transport commands reach the OEM')

  const pending = await fixture(); pending.faults.control = deferred()
  const control = pending.oneos.controlOneOs('PAUSE'); await flush()
  assert.equal(pending.oneos.useOneOsMedia().busy, true)
  await assert.rejects(pending.oneos.controlOneOs('NEXT'))
  pending.faults.metadata = true
  await pending.core.handlePlay(); await flush(); await pending.advance(500)
  assert.deepEqual(pending.output.links, ['online-a'], 'Blocked OEM control/metadata must not hold LX URL resolution')
  assert.deepEqual(pending.output.played, ['online-a'])
  assert.deepEqual(pending.output.controls, ['PAUSE'], 'LX start must not send an automatic OEM pause')
  assert.equal(pending.current.playing, true, 'Only the actual OEM response may change its playback state')
  assert.equal(pending.oneos.isFactoryMediaActive(), false)
  assert.equal(pending.oneos.getOneOsSpectrumSource(), 0)
  pending.faults.control.resolve(); await control
  assert.equal(pending.oneos.useOneOsMedia().busy, false)
  const ownPauses = pending.output.pauses
  pending.faults.metadata = false; pending.current.source = 2
  pending.oneos.refreshOneOs(); await flush()
  assert.equal(pending.oneos.isFactoryMediaActive(), false, 'A snapshot cannot seize LX playback or its session')
  assert.equal(pending.output.pauses, ownPauses)
  console.log('PASS OEM failures cannot block LX starts or automatically seize playback')

  const pausedOwner = await fixture()
  pausedOwner.player.isPlay = true
  pausedOwner.checkpoint.setPlaybackIntent(true)
  pausedOwner.events.emit('lx-media-owner', { owned: true, revision: 1 })
  await pausedOwner.core.pause()
  pausedOwner.events.emit('playStateChanged')
  await pausedOwner.advance(6000)
  assert.equal(pausedOwner.oneos.isFactoryMediaActive(), false,
    'Paused LX must retain its transport target despite a still-playing factory snapshot')
  assert.deepEqual(pausedOwner.output.controls, [], 'Pause must never start or stop the factory player')
  pausedOwner.current.lxOwnsTransport = false
  pausedOwner.current.lxOwnerRevision = 0
  pausedOwner.oneos.refreshOneOs(); await flush()
  assert.equal(pausedOwner.oneos.isFactoryMediaActive(), false, 'A late poll must not overwrite a newer native owner')
  pausedOwner.events.emit('lx-media-owner', { owned: false, revision: 2 })
  await flush()
  assert.equal(pausedOwner.oneos.isFactoryMediaActive(), true, 'An actual ownership handoff must expose the factory session')
  pausedOwner.events.emit('lx-media-owner', { owned: true, revision: 1 })
  assert.equal(pausedOwner.oneos.isFactoryMediaActive(), true, 'A stale native ownership event cannot reclaim the session')
  console.log('PASS paused LX transport reservation, passive factory state, stale native event/poll rejection and explicit handoff')

  pending.faults.focusEcho = true
  pending.events.emit('RemoteDuck', { paused: true, ducking: false })
  await flush(); await pending.advance(50)
  assert.equal(pending.output.pauses, ownPauses + 1, 'Real native focus loss must pause LX without a feedback loop')
  assert.equal(pending.checkpoint.wantsPlayback(), false)
  pending.oneos.refreshOneOs(); await flush()
  assert.equal(pending.oneos.isFactoryMediaActive(), true)
  assert.equal(pending.oneos.getOneOsSpectrumSource(), null)
  pending.current.connected = false
  pending.oneos.refreshOneOs(); await flush()
  assert.equal(pending.oneos.isFactoryMediaActive(), false)
  await assert.rejects(pending.oneos.controlOneOs('PLAY'))
  console.log('PASS native focus loss and disconnected OEM controls preserve their boundaries')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
