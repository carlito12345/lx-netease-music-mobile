const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript')
const root = path.resolve(__dirname, '../..')
function load(name, mocks = {}) {
  const file = path.join(root, name), module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert(name in mocks, 'Unexpected dependency: ' + name); return mocks[name] }, console, setTimeout, clearTimeout, Float64Array, Map, Set, Promise }, { filename: file })
  return module.exports
}
async function main() {
  const effectIds = load('src/plugins/features/ids.ts'), effects = load('src/screens/PlayDetail/immersiveEffects.ts')
  const previews = load('src/screens/PlayDetail/immersivePreviews.ts', {
    '@/plugins/features': { externalPlugin: effectIds.externalPlugin, pluginImage: (id, file) => ({ uri: id + '/' + file }) },
    './immersiveEffects': effects,
  }).EFFECT_PREVIEWS
  for (const key of ['native', '', 'mineradio', 'mineradio:unknown', 'folia:unknown', 'toJSON', Symbol.toStringTag]) assert.equal(previews[key], undefined, 'Builtin and unknown preview keys must not request an external mode')
  for (const [mode] of effects.FOLIA_MODES) assert.equal(previews['folia:' + mode].uri, 'visual.folia.' + mode + '/previews/folia-' + mode + '.jpg')
  assert.equal(previews['mineradio:vinyl'].uri, 'visual.mineradio.vinyl/previews/mineradio-vinyl.jpg')
  assert.equal(previews['mineradio:star_river'].uri, 'visual.mineradio.star-river/previews/mineradio-star_river.jpg')
  const eq = load('src/plugins/player/equalizerResponse.ts').equalizerResponse
  const peak = gain => [{ type: 'peak', frequency: 1000, gain, q: .8 }]
  const close = (actual, expected, tolerance = 1e-8) => assert(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`)
  for (const gain of [-12, -6, 0, 6, 12]) close(eq(peak(gain), [1000])[0], gain)
  for (const type of ['lowPass', 'highPass']) close(eq([{ type, frequency: 1000, gain: 0, q: Math.SQRT1_2 }], [1000])[0], -10 * Math.log10(2))
  close(eq([{ type: 'bandPass', frequency: 1000, gain: 0, q: .7 }], [1000])[0], 0)
  assert.deepEqual(Array.from(eq([], [20, 1000, 20000])), [0, 0, 0])
  assert.deepEqual(Array.from(eq([{ type: 'peak', frequency: 30000, gain: 6, q: 1 }], [1000])), [0])
  const grid = [100, 1000, 10000], bands = [...peak(6), { type: 'highShelf', frequency: 4500, gain: -3, q: 1 }]
  const combined = eq(bands, grid), first = eq(bands.slice(0, 1), grid), second = eq(bands.slice(1), grid)
  combined.forEach((value, index) => close(value, first[index] + second[index]))
  grid[1] = 2000
  const changed = eq(bands, grid)
  eq(bands, [91], 44100)
  const fresh = eq(bands, [...grid])
  changed.forEach((value, index) => close(value, fresh[index]))
  const fortyFour = eq(bands, grid, 44100)
  eq(bands, [99])
  fortyFour.forEach((value, index) => close(value, eq(bands, [...grid], 44100)[index]))
  const handlers = {}, fixture = { sdk: 1, catalog: [], installed: [{ id: 'font.test', kind: 'font', version: 1, directory: '/v1', descriptor: { sdk: 1, kind: 'font' } }] }
  let response = JSON.stringify(fixture)
  const native = { snapshot: response, install: async () => { handlers.lxPluginsChanged(response); return response } }
  const plugins = load('src/plugins/features/index.ts', {
    react: { useSyncExternalStore: (_, get) => get() },
    'react-native': { NativeModules: { LxPlugins: native }, NativeEventEmitter: class { addListener(name, fn) { handlers[name] = fn } } },
    './ids': load('src/plugins/features/ids.ts'),
  })
  let before = plugins.pluginSnapshot().installed, changes = 0
  plugins.subscribePlugins(() => { const next = plugins.pluginSnapshot().installed; if (before !== next) { changes++; before = next } })
  fixture.installed[0].directory = '/v2'; response = JSON.stringify(fixture)
  await plugins.installPlugin('font.test')
  assert.equal(changes, 1, 'Native event and promise must activate selectors once')
  assert.equal(plugins.pluginFile('font.test', 'font.ttf'), '/v2/font.ttf')
  assert.equal(plugins.pluginFile('font.test', '../escape'), undefined)
  handlers.lxPluginsChanged('{broken'); assert.equal(plugins.pluginSnapshot().installed, before)
  handlers.lxPluginsChanged(response); assert.equal(changes, 1, 'Invalid input must not poison the last valid snapshot')
  const active = new Set(), calls = [], settings = { 'player.equalizerMode': 'graphic', 'player.eqBalance': .2, 'player.eqReverb': .3, 'player.eqSpace': .4, 'player.eqSeparation': .5, 'player.bassDynamics': true }
  const controller = load('src/plugins/player/equalizer.ts', {
    'react-native': { NativeModules: { TrackPlayerModule: { setLxSpatial: async (...args) => { calls.push(['spatial', ...args]) }, setLxEqualizer: async (...args) => { calls.push(['eq', ...args]) } } } },
    '@/store/setting/state': { default: { setting: settings } },
    '@/plugins/features': { installedPlugin: id => active.has(id), subscribePlugins() {} },
  })
  for (const [id, enabled, gain, bass] of [['equalizer.spatial', true, 0, false], ['equalizer.gain', false, 4, false], ['equalizer.bass-dynamics', false, 0, true]]) {
    active.clear(); active.add(id); calls.length = 0
    assert(await controller.applyEqualizer(true, Array(10).fill(6), 4))
    const call = calls.find(item => item[0] === 'eq')
    assert.equal(call[1], enabled, id + ' operates independently')
    assert(Array.from(call[2]).every(value => value === 0), 'Absent EQ must not apply saved band gains')
    assert.equal(call[3], gain); assert.equal(call[5], bass)
  }
  active.clear(); settings['player.equalizerMode'] = 'parametric'; calls.length = 0
  await controller.applyEqualizer(true, [0, 1000, 6, 1], 0)
  assert.equal(calls.find(item => item[0] === 'eq')[2].length, 0, 'Removed parametric tool must not apply saved filters')
  console.log('PASS skeleton compute: EQ gain/cutoff/combined response, mutable grid and sample-rate invalidation; native duplicate snapshot identity, invalid input retention and path boundary')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
