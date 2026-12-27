const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { EventEmitter } = require('node:events')
const ts = require('typescript')

async function main() {
  const events = new EventEmitter()
  const timers = new Set()
  const timeouts = new Set()
  const frames = []
  const setting = { 'ambientLight.gradientEnabled': true, 'ambientLight.rhythm': true }
  const player = { isPlay: false }
  let source = 1
  let factory = true
  let sourceChanged
  let appChanged
  let now = 0
  let releases = 0
  let output = 'running'
  let blockFrame = false
  let finishOldFrame
  let audioError
  let captures = 0
  const app = { currentState: 'active', addEventListener: (_, listener) => { appChanged = listener } }
  const schedule = callback => { timers.add(callback); return callback }
  const hardware = {
    connect: async () => ({ colorControl: true, dynamic: true }),
    frame: (rgb, preferFactory) => {
      frames.push({ rgb, preferFactory })
      if (blockFrame) { blockFrame = false; return new Promise(resolve => { finishOldFrame = resolve }) }
      return Promise.resolve(output)
    },
    command: () => new Promise(() => {}),
    release: () => { releases++ },
  }
  const dependencies = {
    'react-native': { AppState: app, NativeModules: { AmbientLightControl: hardware } },
    'react-native-background-timer': {
      setInterval: schedule, clearInterval: id => timers.delete(id),
      setTimeout: (callback, delay) => { const id = { callback, due: now + delay }; timeouts.add(id); return id },
      clearTimeout: id => timeouts.delete(id),
    },
    '@/components/echo/useAudioSpectrum': {
      subscribeAudioSpectrum: (_, onError) => { audioError = onError; captures++; return () => { captures-- } },
    },
    '@/screens/Home/Auralis/ambientPalette': {
      ambientColors: { ex: ['#112233', '#445566'] }, getAmbientStops: () => setting['ambientLight.preset'] ? [1, 0] : [0, 1],
      ambientCustomKey: () => 'custom', ambientFrame: () => 0,
    },
    '@/store/player/state': player,
    '@/store/setting/state': { setting },
    './oneOsMedia': {
      getOneOsSpectrumSource: () => source, isFactoryMediaActive: () => factory,
      subscribeOneOsMedia: listener => { sourceChanged = listener },
    },
  }
  const context = {
    exports: {}, require: name => { assert.ok(name in dependencies, name); return dependencies[name] },
    global: { state_event: events }, performance: { now: () => now },
    setInterval: schedule, clearInterval: id => timers.delete(id),
  }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/plugins/ambientLight.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, context)
  const flush = () => new Promise(resolve => setImmediate(resolve))
  const tick = async (duration = 340) => {
    now += duration
    for (const id of [...timeouts]) {
      if (id.due <= now && timeouts.delete(id)) id.callback()
    }
    await flush()
    ;[...timers].forEach(callback => callback())
    await flush()
  }
  const state = () => context.exports.getAmbientGradient()
  context.exports.initAmbientLight()
  await flush()
  assert.equal(state().status, 'factory')
  assert.equal(frames.length, 0, 'Factory audio must never trigger LX RGB output')
  assert.equal(captures, 0, 'Factory audio must never request LX spectrum capture')
  app.currentState = 'background'; appChanged('background'); await tick()
  assert.equal(timers.size, 0)
  assert.equal(frames.length, 0)
  factory = false; source = null; sourceChanged(); await tick()
  assert.equal(state().status, 'idle')
  assert.equal(frames.length, 0, 'Idle LX must not change factory lighting')
  app.currentState = 'active'; appChanged('active')
  source = 0; player.isPlay = true; sourceChanged(); await flush(); await tick()
  assert.equal(state().status, 'running')
  assert.equal(frames.at(-1).preferFactory, false)
  assert.equal(captures, 1)
  app.currentState = 'background'; appChanged('background'); await tick()
  assert.equal(state().status, 'running')
  assert.equal(captures, 1, 'Own playback must retain background capture')
  factory = true; source = 1; player.isPlay = false; sourceChanged(); await tick()
  const yieldedFrames = frames.length
  assert.equal(state().status, 'factory')
  assert.equal(captures, 0)
  assert.equal(timers.size, 0)
  await tick(10000)
  assert.equal(frames.length, yieldedFrames)
  assert.ok(releases > 0)
  app.currentState = 'active'; appChanged('active')
  factory = false; source = 0; player.isPlay = true; sourceChanged(); await tick()
  console.log('PASS factory and idle produce no RGB/capture; own foreground/background rhythm and release retained')

  blockFrame = true
  await tick()
  const beforeChange = frames.length
  setting['ambientLight.preset'] = 1
  events.emit('configUpdated', ['ambientLight.preset'])
  assert.equal(state().status, 'connecting', 'Changing a scene must invalidate the previous success state')
  await flush()
  assert.ok(frames.length > beforeChange, 'An old pending frame must not lock a new scene')
  assert.equal(state().status, 'running')
  finishOldFrame(false)
  await flush()
  assert.equal(state().status, 'running', 'Late failure from the previous scene must be ignored')

  blockFrame = true
  await tick()
  const finishTimedOutFrame = finishOldFrame
  await tick(6001)
  assert.equal(state().status, 'error', 'An unresponsive native bridge must leave running status')
  const waitingForRetry = frames.length
  sourceChanged()
  await flush()
  assert.equal(state().status, 'error', 'Periodic OneOS updates must preserve the retry/error state')
  assert.equal(frames.length, waitingForRetry, 'Periodic OneOS updates must not bypass the retry backoff')
  await tick(2001)
  assert.equal(state().status, 'running', 'A timed out frame must automatically reconnect and resume')
  finishTimedOutFrame(false)
  await flush()
  assert.equal(state().status, 'running', 'A late timed-out frame must not stop the recovered scene')

  output = false
  await tick()
  assert.equal(state().status, 'error', 'Rejected RGB output must report an error')
  sourceChanged()
  await flush()
  assert.equal(state().status, 'error', 'RGB retry backoff must survive source-status polling')
  output = 'running'
  await tick(2001)
  assert.equal(state().status, 'running', 'Readback failure must be retryable without changing the palette')

  let commandError
  void context.exports.ambientControl.command(1, 0x112233).catch(error => { commandError = error })
  await tick(6001)
  assert.match(commandError.message, /超时/, 'Static controls must have the same deadline as gradient output')
  console.log('PASS scene cancellation, stale success/failure suppression, frame deadline, automatic recovery, RGB retry and static-command deadline')

  output = 'released'
  await tick()
  assert.equal(state().status, 'error')
  const yielded = frames.length
  sourceChanged()
  await tick(10000)
  assert.equal(frames.length, yielded, 'Automatic recovery must not override an external OEM lighting choice')
  output = 'running'
  setting['ambientLight.preset'] = 0
  events.emit('configUpdated', ['ambientLight.preset'])
  await flush()
  assert.equal(state().status, 'running', 'An explicit new LX scene must be able to resume output')
  console.log('PASS OEM effect changes retain ownership until an explicit new LX scene')

  output = false
  await tick()
  setting['ambientLight.gradientEnabled'] = false
  events.emit('configUpdated', ['ambientLight.gradientEnabled'])
  assert.equal(state().status, 'idle')
  assert.equal(timers.size, 0)
  const stopped = frames.length
  await tick(10000)
  assert.equal(frames.length, stopped, 'Disabling gradients must cancel scheduled recovery')
  assert.equal(timeouts.size, 0)
  assert.equal(captures, 0)
  console.log('PASS disable cancels gradient timers and pending recovery')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
