const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const collections = require('../src/theme/collections.json')
const generated = fs.readFileSync(path.join(root, 'src/theme/themes/themes.ts'), 'utf8').replace('export default', 'module.exports =').replace(/ as const\s*$/, '')
const sandbox = { module: { exports: null } }
vm.runInNewContext(generated, sandbox)
const themes = sandbox.module.exports
const luminance = hex => {
  const channels = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
assert.equal(new Set(themes.map(t => t.id)).size, themes.length, 'Theme IDs must remain unique')
for (const item of collections) for (const mode of ['light', 'dark']) {
  const c = item[mode]
  const theme = themes.find(t => t.id === `${item.id}_${mode}`)
  assert.ok(theme, `${item.name} ${mode}: missing native theme`)
  assert.equal(theme.isDark, mode === 'dark')
  assert.equal(theme.config.extInfo['c-content-background'], c.background)
  assert.equal(theme.config.extInfo['c-main-background'], c.surface)
  assert.equal(theme.config.themeColors['c-850'], c.text)
  assert.equal(theme.config.themeColors['c-450'], c.muted)
  for (const bg of [c.background, c.surface, c.raised]) {
    for (const fg of [c.text, c.muted, c.gold]) assert.ok(contrast(fg, bg) >= 4.5, `${item.name} ${mode}: ${fg}/${bg} contrast ${contrast(fg, bg).toFixed(2)}`)
  }
  assert.ok(contrast(c.onGold, c.gold) >= 4.5, `${item.name}: primary control contrast`)
  for (const locale of ['zh-cn', 'zh-tw', 'en-us']) {
    const strings = require(`../src/lang/${locale}.json`)
    assert.ok(strings[`theme_${item.id}_${mode}`])
  }
}
console.log(`PASS: ${collections.length} global themes, ${collections.length * 2} light/dark variants, native color parity, localization and text contrast`)

// Execute the real appearance action with its dependencies stubbed: selecting a
// theme must preserve audio state and the independent immersive-player settings.
const babel = require('@babel/core')
const source = fs.readFileSync(path.join(root, 'src/theme/appearance.ts'), 'utf8')
const compiled = babel.transformSync(source, { filename: 'appearance.ts', configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
let settings, selected
const ctx = { exports: {}, require: id => {
  if (id === 'react-native') return { Appearance: { getColorScheme: () => 'dark' } }
  if (id === '@/core/theme') return { setTheme: id => { selected = id } }
  if (id === '@/core/common') return { updateSetting: value => { settings = value } }
  throw new Error('Unexpected dependency: ' + id)
} }
vm.runInNewContext(compiled, ctx)
for (const item of collections) for (const appearance of ['light', 'dark', 'system']) {
  ctx.exports.applyCollection(item, appearance)
  assert.equal(selected, `${item.id}_${appearance === 'light' ? 'light' : 'dark'}`)
  assert.equal(settings['theme.lightId'], `${item.id}_light`)
  assert.equal(settings['theme.darkId'], `${item.id}_dark`)
  assert.equal(settings['common.isAutoTheme'], appearance === 'system')
  assert.deepEqual(Object.keys(settings).sort(), ['common.isAutoTheme', 'theme.darkId', 'theme.lightId'])
}
console.log('PASS: applying any theme/appearance leaves immersive mode, player layout and playback settings untouched')

// Exercise the final runtime mapper, after all legacy dark-theme overrides.
const mapperCode = babel.transformSync(fs.readFileSync(path.join(root, 'src/theme/themes/index.ts'), 'utf8'), { filename: 'index.ts', configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
const mapper = { exports: {}, require: id => {
  if (id.startsWith('@babel/runtime/')) return require(id)
  if (id === '@/theme/themes/coreThemes') return themes.filter(item => ['auralis_dark', 'auralis_light', 'black', 'green'].includes(item.id))
  if (id === '../pluginThemes') return { collectionFor: id => collections.find(item => id === item.id + '_dark' || id === item.id + '_light'), installedThemes: () => themes.filter(item => !['auralis_dark', 'auralis_light', 'black', 'green'].includes(item.id)) }
  if (id === '@/plugins/features') return { pluginImage: (id, file) => ({ uri: '/installed/' + id + '/' + file }) }
  if (id.endsWith('.png') || id.endsWith('.jpg')) return 0
  if (id === '@/utils/fs') return { privateStorageDirectoryPath: '/qa' }
  if (id === '@/utils') return { isUrl: () => false }
  return {}
} }
vm.runInNewContext(mapperCode, mapper)
for (const collection of collections) for (const mode of ['light', 'dark']) {
  const palette = collection[mode]
  const active = mapper.exports.buildActiveThemeColors(structuredClone(themes.find(t => t.id === `${collection.id}_${mode}`)))
  for (const [role, expected] of Object.entries({
    'c-font': palette.text, 'c-font-label': palette.muted, 'c-main-background': palette.surface,
    'c-content-background': palette.background, 'c-border-background': palette.border,
    'c-primary-input-background': palette.surface, 'c-primary-font-active': palette.gold,
    'c-button-background': palette.raised, 'c-button-font': palette.text,
    'c-button-background-selected': palette.gold, 'c-button-font-selected': palette.onGold,
  })) assert.equal(active[role], expected, `${collection.id}/${mode}: legacy runtime role ${role}`)
}
console.log(`PASS: runtime legacy text, surfaces, inputs, buttons and selected states match all ${collections.length * 2} palettes`)
