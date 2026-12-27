const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const babel = require('@babel/core')
const root = path.join(__dirname, '..')
function load(name, dependencies) {
  const { code } = babel.transformFileSync(path.join(root, 'src/screens/PlayDetail', name + '.ts'), { configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] })
  const context = { exports: {}, require: id => dependencies[id] ?? (id.startsWith('@/') || id.startsWith('./') || id.startsWith('react-native') || id.startsWith('@shopify/') ? {} : require(id)) }
  vm.runInNewContext(code, context)
  return context.exports
}
const colors = load('visualEffects', {})
const { LYRIC_FONTS, lyricContrast, lyricInkColors, lyricFocusPose } = load('lyricAppearance', { './visualEffects': colors })
// Catch unreadable gradients on light themes, including the middle of the blend.
for (const palette of [{ background: '#111315', text: '#f6f4ee', gold: '#edc875' }, { background: '#fff6f9', text: '#28171f', gold: '#9b3159' }]) {
  for (const preset of ['theme', 'aurora', 'sunset', 'ice']) for (const enabled of [false, true]) {
    const pair = lyricInkColors(palette, preset, enabled)
    const { lyricMix } = load('lyricAppearance', { './visualEffects': colors })
    for (let i = 0; i <= 20; i++) assert.ok(lyricContrast(lyricMix(pair[0], pair[1], i / 20), palette.background) >= 4.49, `${preset} must stay readable`)
    if (!enabled) assert.equal(pair[0], pair[1])
  }
}
assert.equal(lyricFocusPose(0, true, true, true, 1.13).scale, 1.13)
assert.equal(lyricFocusPose(0, true, true, false, 1.13).scale, 1.13, 'Reduced motion keeps static emphasis')
assert.equal(lyricFocusPose(1, true, true, false, 1.13).angle, 0)
assert.ok(lyricFocusPose(-1, true, true, true, 1.13).angle > 0)
assert.ok(lyricFocusPose(1, true, true, true, 1.13).angle < 0)
assert.equal(lyricFocusPose(1, false, false, true, 1.13).scale, 1)
assert.equal(lyricFocusPose(99, true, true, true, 1.13).angle, -24)
assert.equal(lyricFocusPose(0, true, true, true, 1.06).scale, 1.06)
const records = JSON.parse(fs.readFileSync(path.join(root, 'docs/lyric-font-sources-72061.json')))
// Reproduce a delayed follow callback after FlatList has committed empty/new data.
// The native boundary throws for an empty list; it must never be invoked here.
const { followLyricIndex } = load('lyricScroll', {})
const oldLines = [{ time: 0 }, { time: 3000 }], newLines = [{ time: 9000 }], calls = []
const list = { props: { data: oldLines }, scrollToIndex(options) {
  assert.ok(list.props.data.length > 0, 'Native FlatList rejects empty data')
  assert.ok(options.index >= 0 && options.index < list.props.data.length)
  calls.push(options)
} }
assert.equal(followLyricIndex(list, oldLines, 1, .32, false), true)
assert.equal(calls[0].index, 1)
const delayedOldFollow = () => followLyricIndex(list, oldLines, 1, .32, true)
list.props.data = []
assert.doesNotThrow(delayedOldFollow)
assert.equal(delayedOldFollow(), false)
list.props.data = newLines
assert.equal(delayedOldFollow(), false, 'Old track callbacks cannot scroll a replacement lyric set')
assert.equal(followLyricIndex(null, oldLines, 1, .32, false), false)
for (const index of [-1, 1, NaN, Infinity]) assert.equal(followLyricIndex(list, newLines, index, .32, false), false)
assert.equal(calls.length, 1)
assert.equal(followLyricIndex(list, newLines, 0, .32, false), true)
newLines.length = 0
assert.equal(followLyricIndex(list, newLines, 0, .32, false), false, 'An in-place clear is also safe')
console.log('PASS queued lyric follow ignores empty, replaced and unmounted lists; valid follow remains functional')
assert.equal(LYRIC_FONTS.length, 4)
// Match Skia 1.12's hasProperty + asNumber/asArray native boundary. In particular,
// an explicit undefined maxLines/shadows throws even though TS accepts it.
const paint = { setShader() {} }
const native = {
  Color: () => [1, 1, 1, 1], Paint: () => paint, Shader: { MakeLinearGradient: () => ({}) },
  ParagraphBuilder: { Make(style) {
    assert.equal(typeof style.maxLines, 'number');assert.ok(Number.isFinite(style.maxLines))
    const builder = { pushStyle(text) {
      assert.ok(Array.isArray(text.shadows));assert.ok(Number.isFinite(text.fontSize));return builder
    }, addText() { return builder }, build() { return { layout(width) { assert.ok(width > 0) } } } }
    return builder
  } },
}
const { lyricParagraph } = load('lyricParticleField', { '@shopify/react-native-skia': { Skia: native, TextAlign: { Left: 0, Center: 1 }, TileMode: { Clamp: 0 } } })
for (const highlighted of [false, true]) for (const glow of [false, true]) {
  lyricParagraph('让音乐陪你出发', 360, 24, highlighted, '#ffffff', { maxLines: 0, glow })
  lyricParagraph('听见你', 200, 24, highlighted, '#ffffff', { colors: ['#aaffff', '#aaaaff'], glow })
}
for (const font of LYRIC_FONTS) {
  const asset = fs.readFileSync(path.join(root, 'android/app/src/main/assets/fonts', font.file))
  const record = records.find(r => r.family === font.family || font.id === 'wenkai' && r.family === 'LXGW WenKai Screen')
  assert.equal(require('node:crypto').createHash('sha256').update(asset).digest('hex'), record.sha256, 'Bundled font must match pinned upstream bytes')
  assert.match(fs.readFileSync(path.join(root, 'android/app/src/main/assets/fonts', 'OFL-' + font.family + '.txt'), 'utf8'), /SIL OPEN FONT LICENSE Version 1.1/)
}
console.log('PASS lyric gradient contrast, reduced-motion/static focus, bounded 3D poses and four pinned OFL fonts')
