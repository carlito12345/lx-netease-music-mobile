const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { EventEmitter } = require('node:events')
const ts = require('typescript')

async function main() {
  const events = new EventEmitter(), calls = [], errors = [], nativeEvents = new Map()
  let source = null, sourceChanged, prompts = 0, checks = 0, stops = 0
  const settings = { 'player.oemMicSpectrum': false }
  const native = { start: async (...args) => { calls.push(args) }, stop() { stops++ } }
  const dependencies = {
    react: {},
    'react-native': {
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      Platform: { OS: 'android' }, NativeModules: { AudioSpectrum: native },
      NativeEventEmitter: class { addListener(name, listener) { nativeEvents.set(name, listener); return { remove: () => nativeEvents.delete(name) } } },
      PermissionsAndroid: { check: async () => { checks++; return true }, request: async () => { prompts++; return 'granted' }, RESULTS: { GRANTED: 'granted' } },
    },
    '@/plugins/oneOsMedia': {
      getOneOsSpectrumSource: () => source,
      subscribeOneOsMedia: listener => { sourceChanged = listener; return () => { sourceChanged = undefined } },
    },
    '@/store/setting/state': { setting: settings },
  }
  const context = { exports: {}, global: { state_event: events }, require(name) { assert.ok(name in dependencies, name); return dependencies[name] } }
  const file = process.argv[2] || 'src/components/echo/useAudioSpectrum.ts'
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, context)
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
  const stop = context.exports.subscribeAudioSpectrum(() => {}, error => { errors.push(error) })
  await flush()
  assert.equal(calls.length, 0, 'Factory radio without USB PCM or explicit microphone must not request the global effect')
  assert.equal(checks, 0, 'A system-managed spectrum must not request recording permission')
  source = 0; sourceChanged(); await flush()
  assert.equal(calls.length, 1)
  assert.deepEqual(Array.from(calls[0]).filter((_, i) => i !== 1), [false, null, 0, false])
  assert.equal(checks, 1)
  source = null; sourceChanged(); await flush()
  assert.ok(stops > 0, 'Switching to OEM playback must detach own capture')
  events.emit('playStateChanged'); await flush()
  assert.equal(calls.length, 1, 'Factory updates cannot start global, USB or microphone capture')
  assert.equal(checks, 1)
  assert.equal(prompts, 0)
  stop()
  assert.equal(nativeEvents.size, 0)
  assert.equal(sourceChanged, undefined)
  assert.equal(events.listenerCount('playStateChanged'), 0)
  console.log('PASS actual spectrum routing: own LX session only, factory capture detached, no factory permission request, listener cleanup')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
