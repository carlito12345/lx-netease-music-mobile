const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file) {
  const module = { exports: {} }
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  vm.runInNewContext(js, { module, exports: module.exports, require: () => ({ useSettingValue: () => undefined }) }, { filename: file })
  return module.exports
}
const { appearancePolicy, backgroundScrim } = load('src/screens/PlayDetail/playbackAppearance.ts')
const saved = [true, true, true, true, 30]
const low = appearancePolicy('low-memory', ...saved)
assert.equal(low.motion, false); assert.equal(low.blur, false); assert.equal(low.spring, false); assert.equal(low.coverAnimation, false)
assert.equal(low.width, 384); assert.equal(low.windowSize, 3)
const normal = appearancePolicy('standard', ...saved)
assert.equal(normal.motion, true); assert.equal(normal.blur, true); assert.equal(normal.width, 720)
const custom = appearancePolicy('custom', false, true, false, false, 20)
assert.equal(custom.motion, false); assert.equal(custom.blur, true); assert.equal(custom.fps, 20)
const { readEqualizerPresets: read, saveEqualizerPreset: save } = load('src/screens/Home/Auralis/equalizerPresets.ts')
const preset = { name: '  车内人声  ', gains: '-1,0,1,2,3,2,1,0,-1,-2', gainDb: -2 }
let raw = save('[]', preset)
assert.equal(read(raw)[0].name, '车内人声')
raw = save(raw, { ...preset, gainDb: -3 })
assert.equal(read(raw).length, 1); assert.equal(read(raw)[0].gainDb, -3)
assert.equal(read('{malformed').length, 0)
for (const broken of [{ ...preset, gains: 'NaN,0,0,0,0,0,0,0,0,0' }, { ...preset, gains: '99,0,0,0,0,0,0,0,0,0' }, { ...preset, name: '\n' }, { ...preset, gainDb: Infinity }]) assert.equal(read(JSON.stringify([broken])).length, 0)
const full = Array.from({ length: 20 }, (_, i) => ({ ...preset, name: `预设 ${i}` }))
assert.throws(() => save(JSON.stringify(full), { ...preset, name: '新预设' }))
assert.equal(read(save(JSON.stringify(full), { ...preset, name: '预设 1' })).length, 20)
console.log('PASS runtime performance overrides preserve preferences; named EQ validation, overwrite, capacity and restart serialization')
const shaders = load('src/screens/PlayDetail/auralisBackgroundShaders.ts').AURALIS_BACKGROUNDS
for (const shader of Object.values(shaders)) {
  const timing = /mod\(uTime,([\d.]+)\)\*([\d.]+)/.exec(shader)
  assert.ok(timing, 'Shader has a bounded time input')
  const cycle = Number(timing[1]) * Number(timing[2])
  for (const frequency of [1, 0.7, 0.65]) assert.ok(Math.abs(Math.sin(cycle * frequency)) < 0.0001, 'Shader loop is continuous')
}
function luminance(rgb) { return rgb.reduce((sum, v, i) => sum + (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0) }
function rgb(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) }
for (const palette of [
  { background: '#202335', text: '#f0f2fa', muted: '#bdc6db' },
  { background: '#54427f', text: '#fff8ff', muted: '#ddd1f0' },
  { background: '#eceff3', text: '#16181d', muted: '#565761' },
]) {
  const alpha = backgroundScrim(palette)
  for (const cover of [0, 0.5, 1]) {
    const bg = luminance(rgb(palette.background).map(v => v * alpha + cover * (1 - alpha)))
    for (const field of ['text', 'muted']) {
      const fg = luminance(rgb(palette[field]))
      assert.ok((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5, 'Artwork preserves body contrast')
    }
  }
}
console.log('PASS seamless shader time wrap and artwork contrast across dark, purple and light themes')
const { homeColumns } = load('src/screens/Home/Auralis/homeColumns.ts')
assert.equal(homeColumns(320, 1), 1); assert.equal(homeColumns(500, 1), 2); assert.equal(homeColumns(720, 1), 3)
assert.equal(homeColumns(600, 1.5), 2); assert.equal(homeColumns(720, 2.5), 1); assert.equal(homeColumns(0, NaN), 1)
console.log('PASS home columns adapt to measured space and large system fonts')
