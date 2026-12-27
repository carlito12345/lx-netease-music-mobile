const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const babel = require('@babel/core')
function load(file, imports = {}) {
  const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { filename: file, configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
  const scope = { exports: {}, require: name => imports[name] ?? require(name), global: { state_event: { on() {}, off() {} } } }
  vm.runInNewContext(code, scope)
  return scope.exports
}
const v = load('src/screens/PlayDetail/visualEffects.ts')
assert.equal(v.visualMode('unknown'), 'off')
assert.equal(v.visualColor('#aAbB09'), '#aabb09')
assert.equal(v.visualColor('red'), null)
assert.equal(v.visualNumber(NaN, 1, 0.25, 2.5), 1)
assert.equal(v.visualNumber(Infinity, 1, 0.25, 2.5), 1)
assert.equal(v.visualNumber(99, 1, 0.25, 2.5), 2.5)
assert.equal(v.visualFrame({ bins: [] }), null)
const input = { bins: Array(64).fill(0.5), waveform: Array.from({ length: 64 }, (_, i) => i % 2 ? -0.5 : 0.5) }
const frame = v.visualFrame(input)
assert.equal(frame.bins.length, 32)
assert.equal(frame.waveform.length, 64)
assert(frame.bins.every(value => value === 0.5))
assert.equal(frame.waveform[1], -0.5)
assert.equal(v.visualFrame({ bins: Array(64).fill(NaN) }).bins[0], 0)
assert.equal(v.visualFrame({ bins: Array(64).fill(9) }).bins[0], 1)
assert(v.visualFrame({ bins: input.bins }).waveform.every(value => value === 0), 'Missing waveform must stay empty, never invented')
assert.deepEqual(Array.from(v.visualColors('theme', '#123456', '#ffffff', '#000000')), ['#123456', '#123456'])
assert.deepEqual(Array.from(v.visualColors('custom', '#123456', 'bad', '#abcdef')), ['#123456', '#abcdef'])
function geometry(mode, before, after, blend) {
  const commands = []
  const record = (name, values) => {
    assert(values.every(Number.isFinite))
    commands.push([name, ...values])
  }
  v.drawVisualPath({
    moveTo: (...args) => record('move', args), lineTo: (...args) => record('line', args),
    addRRect: ({ rect, rx, ry }) => record('bar', [rect.x, rect.y, rect.width, rect.height, rx, ry]),
    addCircle: (...args) => record('dot', args),
  }, mode, before, after, blend, 320, 136, 1)
  return commands
}
const quiet = v.emptyVisualFrame()
assert.deepEqual(geometry('wave', frame, frame, 1).map(command => command[0]), ['move', ...Array(63).fill('line')])
assert.equal(geometry('spectrum', quiet, frame, 0.5).length, 32)
assert.equal(geometry('spectrum', quiet, frame, 0.5)[0][4], 30, 'Interpolate bar height before drawing')
const firstBar = geometry('spectrum', quiet, frame, 0.5)[0]
assert.equal(firstBar[5], firstBar[3] / 2, 'Round the cap to half the bar width')
assert.equal(firstBar[6], firstBar[5])
assert.equal(geometry('dots', frame, frame, 1).length, 128)
assert.equal(geometry('off', frame, frame, 1).length, 0)
assert.equal(geometry('dots', quiet, frame, 0).length, 0)

async function verifyCapture() {
  const listeners = new Map(), appListeners = new Set()
  let starts = 0, stops = 0, permission = true, requests = 0, resolvePermission, captureId, startArgs, synced
  let oemSource = 0, usb = null, updateSource
  const native = {
    start: async (...args) => { starts++; startArgs = args; captureId = args[1] },
    stop: () => { stops++ },
    syncUsbPosition: (...args) => { synced = args },
  }
  class Emitter {
    addListener(name, fn) {
      const group = listeners.get(name) ?? new Set(); group.add(fn); listeners.set(name, group)
      return { remove: () => group.delete(fn) }
    }
  }
  const app = { currentState: 'active', addEventListener: (_, fn) => { appListeners.add(fn); return { remove: () => appListeners.delete(fn) } } }
  const permissions = { check: async () => permission, request: () => { requests++; return new Promise(resolve => { resolvePermission = resolve }) }, RESULTS: { GRANTED: 'granted' } }
  const source = load('src/components/echo/useAudioSpectrum.ts', {
    react: {},
    'react-native': { NativeModules: { AudioSpectrum: native }, NativeEventEmitter: Emitter, AppState: app, PermissionsAndroid: permissions, Platform: { OS: 'android' } },
    '@/plugins/oneOsMedia': {
      getOneOsSpectrumSource: () => oemSource,
      getOneOsUsbSpectrumTrack: () => usb,
      subscribeOneOsMedia: handler => { updateSource = handler; return () => { updateSource = undefined } },
    },
    '@/utils/tools': { requestStoragePermission: async () => true },
  })
  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }
  let framesA = 0, framesB = 0, error
  const a = source.subscribeAudioSpectrum(() => { framesA++ }, () => {})
  const b = source.subscribeAudioSpectrum(() => { framesB++ }, () => {})
  await flush(); assert.equal(starts, 1)
  listeners.get('onSpectrum').forEach(fn => fn({ ...input, captureId }))
  assert.equal(framesA, 1); assert.equal(framesB, 1)
  a(); assert.equal(stops, 0, 'Closing a preview must not stop another subscriber')
  app.currentState = 'background'; appListeners.forEach(fn => fn('background')); assert.equal(stops, 1)
  app.currentState = 'active'; appListeners.forEach(fn => fn('active')); await flush(); assert.equal(starts, 2)
  b(); assert.equal(stops, 2); assert.equal(appListeners.size, 0)
  assert.equal(listeners.get('onSpectrum').size, 0)
  permission = false
  const denied = source.subscribeAudioSpectrum(() => {}, message => { error = message })
  await flush(); resolvePermission('denied'); await flush()
  assert(error.includes('权限')); assert.equal(starts, 2)
  app.currentState = 'background'; appListeners.forEach(fn => fn('background'))
  app.currentState = 'active'; appListeners.forEach(fn => fn('active')); await flush()
  assert.equal(requests, 1, 'Returning from a permission dialog must never open it again automatically')
  denied()
  source.retryAudioPermission()
  const canceled = source.subscribeAudioSpectrum(() => {}, () => {})
  await flush(); canceled(); resolvePermission('granted'); await flush()
  assert.equal(starts, 2, 'An unmounted consumer must not start capture after permission resolves')

  app.currentState = 'background'
  source.retryAudioPermission()
  const unauthorized = source.subscribeAudioSpectrum(() => {}, () => {}, true)
  await flush()
  assert.equal(requests, 2, 'The screensaver must never open a permission dialog')
  unauthorized()
  permission = true
  const foreground = source.subscribeAudioSpectrum(() => { framesA++ }, () => {})
  let screensaverFrames = 0
  const screensaver = source.subscribeAudioSpectrum(() => { screensaverFrames++ }, () => {}, true)
  await flush()
  assert.equal(starts, 3, 'A visible outside screensaver starts the shared capture')
  listeners.get('onSpectrum').forEach(fn => fn({ ...input, captureId }))
  assert.equal(screensaverFrames, 1)
  assert.equal(framesA, 1, 'Hidden player views do not receive screensaver frames')
  const stopsBeforeDismiss = stops
  screensaver()
  assert.equal(stops, stopsBeforeDismiss + 1, 'Dismissing the outside screensaver releases capture')
  app.currentState = 'active'; appListeners.forEach(fn => fn('active')); await flush()
  assert.equal(starts, 4, 'The player can resume capture on return')
  foreground()
  permission = false
  oemSource = 1
  usb = { path: '/storage/USB/song.mp3', position: 4000 }
  const usbSubscription = source.subscribeAudioSpectrum(() => {}, () => {})
  await flush()
  assert.equal(starts, 4, 'An OEM USB path must not silently bypass LX capture permission')
  permission = true
  source.retryAudioPermission(); await flush()
  assert.equal(starts, 5)
  assert.deepEqual(startArgs, [false, captureId, null, 0, false], 'Capture stays on the LX audio session; OEM USB files and microphone fallback are not opened')
  usb = { ...usb, position: 12000 }
  updateSource()
  assert.equal(synced, undefined, 'OEM seeks do not create a second file-analysis timeline')
  usb = { path: '/storage/USB/next.mp3', position: 0 }
  updateSource(); await flush()
  assert.equal(starts, 5, 'An OEM USB track change does not restart LX capture')
  const beforePause = stops
  oemSource = null
  updateSource()
  assert.equal(stops, beforePause + 1, 'An unavailable source releases capture')
  usbSubscription()
}
async function verifyMotion() {
  let change
  const motion = load('src/utils/motion.ts', {
    '@/store/setting/state': { setting: { 'player.appearance.performance': 'standard', 'player.appearance.motion': true } },
    'react-native': {
      AppState: { currentState: 'active', addEventListener() {} },
      AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: (_, fn) => { change = fn } },
    },
  })
  await Promise.resolve(); await Promise.resolve()
  assert.equal(motion.nativeSceneAnimations().push.content.alpha.duration, 180)
  assert.equal(motion.nativeSceneAnimations(true).push.content.translationY.from, 0)
  change(true)
  assert.equal(motion.nativeSceneAnimations().push.enabled, false)
  assert.equal(motion.nativeSceneAnimations().pop.content.alpha.duration, 0)
  change(false)
  assert.equal(motion.nativeSceneAnimations().pop.content.translationY.to, 12)
}
Promise.all([verifyCapture(), verifyMotion()]).then(() => console.log('PASS: real frames/geometry/palettes, capture lifecycle, background/permission recovery and native reduced-motion transitions')).catch(error => { console.error(error); process.exitCode = 1 })
