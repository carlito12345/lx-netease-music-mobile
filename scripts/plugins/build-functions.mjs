import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readKeys, verified, signed, unpack, writePackage } from './lxpack.mjs'

const [resources, privateRoot, previousRoot, outputRoot, secretFile, hostRoot] = process.argv.slice(2)
if (!hostRoot) throw new Error('Usage: build-functions.mjs RESOURCE_SOURCE PRIVATE_UI PREVIOUS_PACKS ENCRYPTED_OUTPUT PRIVATE_KEYS HOST_SOURCE')
const require = createRequire(import.meta.url), { bundleRuntime } = require('./bundle-runtime.cjs'), ts = require('typescript'), vm = require('node:vm')
const keys = readKeys(secretFile), previous = verified(JSON.parse(fs.readFileSync(path.join(previousRoot, 'catalog-v1.json'))), keys.publicKey)
const existing = fs.existsSync(path.join(outputRoot, 'catalog-v1.json')) ? verified(JSON.parse(fs.readFileSync(path.join(outputRoot, 'catalog-v1.json'))), keys.publicKey) : undefined
fs.mkdirSync(outputRoot, { recursive: true })
const retired = ['lyrics.stages', 'visual.player', 'visual.atmosphere', 'visual.mineradio', 'visual.folia', 'equalizer.studio', 'theme.classic']
const plugins = [], receipt = [], oldData = new Map()
const read = file => fs.readFileSync(path.join(resources, file))
const hostSDK = new Set([...fs.readFileSync(path.join(hostRoot, 'src/plugins/features/sdk.ts'), 'utf8').matchAll(/case '([^']+)':/g)].map(match => match[1]))
function old(id) {
  if (!oldData.has(id)) { const item = previous.plugins.find(item => item.id === id); assert(item, id); oldData.set(id, unpack(fs.readFileSync(path.join(previousRoot, item.filename)), keys)) }
  return oldData.get(id)
}
function data(file) {
  const result = { exports: {} }, code = ts.transpileModule(read(file).toString(), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  vm.runInNewContext(code, { module: result, exports: result.exports, Math, Map, Set, Float32Array, Uint8Array }, { filename: file, timeout: 1500 }); return result.exports
}
function reuse(item) {
  for (const filename of [item.filename, ...item.parts.map(part => part.filename)]) fs.copyFileSync(path.join(previousRoot, filename), path.join(outputRoot, filename))
  plugins.push(item)
}
function sameContents(files, previous) {
  return previous.size === Object.keys(files).length && Object.entries(files).every(([name, bytes]) => previous.get(name)?.equals(Buffer.from(bytes)))
}
function add(id, kind, name, descriptor, files = {}, runtime) {
  assert(!retired.includes(id) && !plugins.some(item => item.id === id), id)
  const prior = existing?.plugins.find(item => item.id === id)
  let version = prior?.version ?? 1
  const details = { sdk: 1, kind, name, feature: id, ...descriptor }
  let compiled
  if (runtime) {
    compiled = bundleRuntime({ privateRoot, id, version, ...runtime })
    for (const capability of compiled.external) assert(hostSDK.has(capability), id + ' needs host SDK binding ' + capability)
    details.runtime = { api: 1, entry: 'runtime.js', token: compiled.token }; files = { ...files, 'runtime.js': compiled.code }
  }
  if (prior) {
    const contents = { ...files, 'plugin.json': Buffer.from(JSON.stringify(details)) }
    if (sameContents(contents, unpack(fs.readFileSync(path.join(outputRoot, prior.filename)), keys).files)) {
      plugins.push(prior); receipt.push({ id, version, modules: compiled?.modules ?? [], bytes: prior.bytes, reused: true }); return
    }
    version++
    if (runtime) {
      compiled = bundleRuntime({ privateRoot, id, version, ...runtime })
      details.runtime = { api: 1, entry: 'runtime.js', token: compiled.token }; files['runtime.js'] = compiled.code
    }
  }
  const entry = writePackage(outputRoot, { id, kind, name, version, descriptor: details, files }, keys), bytes = fs.readFileSync(path.join(outputRoot, entry.filename)), parts = []
  for (let offset = 0; offset < bytes.length; offset += 4 * 1024 * 1024) {
    const piece = bytes.subarray(offset, offset + 4 * 1024 * 1024), filename = `${entry.filename}.${String(parts.length + 1).padStart(3, '0')}`
    fs.writeFileSync(path.join(outputRoot, filename), piece); parts.push({ filename, url: `https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/${filename}`, bytes: piece.length, sha256: crypto.createHash('sha256').update(piece).digest('hex') })
  }
  plugins.push({ ...entry, parts }); receipt.push({ id, version, modules: compiled?.modules ?? [], bytes: bytes.length }); console.log(id, bytes.length, 'encrypted bytes')
}
// These were already one font/theme per package. Keep their published immutable ciphertext.
for (const item of previous.plugins) if (item.kind === 'font' || item.kind === 'theme' && item.id !== 'theme.classic') reuse(item)
const collections = JSON.parse(read('src/theme/collections.json')), themes = data('src/theme/themes/themes.ts').default
const collectionIds = new Set(collections.flatMap(item => [item.id + '_dark', item.id + '_light']))
const imageAliases = { 'china_ink.jpg': 'china_ink.webp', 'jqbg.jpg': 'jqbg.webp', 'landingMoon.png': 'landingMoon2.webp', 'myzcbg.jpg': 'myzcbg.webp', 'xnkl.png': 'xnkl.webp' }
const oldImages = old('theme.classic').files
for (const theme of themes.filter(item => !collectionIds.has(item.id) && !['black', 'green'].includes(item.id))) {
  const files = {}, assets = {}, text = JSON.stringify(theme)
  for (const [filename, bytes] of oldImages) if (filename !== 'plugin.json' && (text.includes(filename) || Object.entries(imageAliases).some(([alias, file]) => file === filename && text.includes(alias)))) { files[filename] = bytes; assets[filename] = filename }
  add('theme.color.' + theme.id.toLowerCase().replace(/[^a-z0-9.-]/g, '-'), 'theme', theme.name, { themes: [theme], assets }, files)
}
const lyricData = JSON.parse(old('lyrics.stages').files.get('plugin.json')), atmosphere = JSON.parse(old('visual.atmosphere').files.get('plugin.json'))
const styles = data('src/screens/PlayDetail/lyricStyles.ts'), visual = data('src/screens/PlayDetail/visualEffects.ts'), modes = data('src/screens/PlayDetail/immersiveEffects.ts')
const lyricFiles = ['ImmersiveLyricStage', 'StageLyrics', 'LyricAtmosphere', 'RippleAtmosphere', 'RhythmAtmosphere'].map(name => 'src/screens/PlayDetail/' + name + '.tsx')
function stage(id, name, style, material = 'chrome', external) {
  const bindings = { style, material, available: true, ...(!external ? { selectedEffect: 'native', savedEffect: null, effect: null } : { selectedEffect: 'mineradio:' + external }) }
  const specialize = { '*': { bindings, strings: { '__LX_FEATURE_ID__': id } } }
  const descriptor = { style, material, palettes: { [style]: lyricData.palettes[style] }, materialPalettes: style === 'ripple' ? { [material]: lyricData.materialPalettes[material] } : {} }
  if (style === 'ripple') descriptor.shaders = { ripple: atmosphere.shaders.ripple }
  if (style === 'rhythm') descriptor.shaders = { rhythm: atmosphere.shaders.rhythm }
  return { descriptor, runtime: { files: lyricFiles, exports: { ImmersiveLyricStage: { file: lyricFiles[0] }, LyricAtmosphere: { file: lyricFiles[2] } }, specialize } }
}
for (const style of styles.LYRIC_STYLES) {
  const materials = style.id === 'ripple' ? styles.RIPPLE_MATERIALS : [{ id: 'chrome', name: '' }]
  for (const material of materials) {
    const id = style.id === 'ripple' ? 'lyrics.ripple.' + material.id : 'lyrics.' + style.id
    const entry = stage(id, style.name, style.id, material.id)
    add(id, 'lyrics', style.id === 'ripple' ? '涟漪 · ' + material.name : style.name + '歌词', entry.descriptor, style.id === 'pet' ? { 'lyric-puppy.webp': old('lyrics.stages').files.get('lyric-puppy.webp') } : {}, entry.runtime)
  }
}
for (const [id, name] of [['ink-glow', '歌词自发光'], ['ink-gradient', '歌词渐变高亮'], ['depth-alternate', '歌词 3D 交替'], ['line-focus', '歌词行聚焦']]) add('lyrics.' + id, 'lyrics', name, { capability: id })
for (const mode of ['aurora', 'metal']) add('background.' + mode, 'visual', mode === 'aurora' ? '极光动态背景' : '金属动态背景', { shaders: { [mode]: atmosphere.shaders[mode] } })
const sourceFile = name => 'src/screens/PlayDetail/' + name + '.tsx'
for (const mode of visual.VISUAL_MODES.filter(item => item.id !== 'off')) {
  const id = 'visual.' + mode.id
  const files = mode.id === 'particle-lyrics' ? ['ParticleLyricStage', 'LyricParticleBurst'].map(sourceFile) : [sourceFile(mode.id === 'cover-ring' ? 'CoverRing' : 'PlayerVisualEffects')]
  const name = mode.id === 'particle-lyrics' ? 'ParticleLyricStage' : mode.id === 'cover-ring' ? 'CoverRing' : 'PlayerVisualEffects'
  add(id, 'visual', mode.name, { mode: mode.id, ...(mode.id === 'particle-lyrics' ? { particle: { flightMs: 1250, handoffMs: 180 } } : {}) }, {}, { files, exports: { [name]: { file: files[0] } }, specialize: { '*': { bindings: { mode: mode.id } } } })
}
const wall = 'src/screens/Home/Auralis/CircularRecommendationWall.tsx'
add('visual.recommendation-wall', 'visual', '3D 推荐封面墙', {}, {}, { files: [wall], exports: { CircularRecommendationWall: { file: wall } } })
const engineFiles = old('visual.mineradio').files
for (const [mode, name] of modes.MINERADIO_MODES) {
  const id = 'visual.mineradio.' + mode.replace(/_/g, '-'), entry = stage(id, name, 'flow', 'chrome', mode), files = {}
  for (const [filename, bytes] of engineFiles) if (filename !== 'plugin.json' && (!filename.startsWith('previews/') || filename === `previews/mineradio-${mode}.jpg`)) files[filename] = bytes
  add(id, 'visual', 'Mineradio · ' + name, { ...entry.descriptor, engine: 'mineradio', mode, entry: 'index.html' }, files, entry.runtime)
}
const eq = name => 'src/screens/Home/Auralis/' + name + '.tsx', eqData = JSON.parse(old('equalizer.studio').files.get('plugin.json'))
for (const [id, title, name, exported, extra] of [
  ['graphic', '十段图示均衡器', 'EqualizerSheet', 'default', []], ['parametric', '参数均衡器', 'ParametricEqualizer', 'default', [eq('EqualizerCurve')]],
  ['diagnostics', '音频诊断', 'AudioDiagnostics', 'default', []], ['presets', '自定义 EQ 预设库', 'EqualizerPresetLibrary', 'default', []],
  ['spatial', '空间音效', 'AudioDiagnostics', 'ToneControls', []], ['gain', '播放增益', 'AudioDiagnostics', 'PlaybackGain', []], ['bass-dynamics', '低频动态', 'AudioDiagnostics', 'BassDynamicsSwitch', []],
]) add('equalizer.' + id, 'equalizer', title, id === 'graphic' ? { presets: eqData.presets } : {}, {}, { files: [eq(name), ...extra], exports: { [exported === 'default' ? name : exported]: { file: eq(name), export: exported } } })
assert(plugins.length <= 256 && new Set(plugins.map(item => item.id)).size === plugins.length)
const unchanged = existing?.granularity === 'one-function' && JSON.stringify(existing.plugins) === JSON.stringify(plugins) && existing.retired?.length === retired.length && retired.every(id => existing.retired.includes(id))
const catalog = unchanged ? JSON.parse(fs.readFileSync(path.join(outputRoot, 'catalog-v1.json'))) : signed({ sdk: 1, revision: Math.max(previous.revision, existing?.revision ?? 0) + 1, granularity: 'one-function', retired, plugins }, keys)
fs.writeFileSync(path.join(outputRoot, 'catalog-v1.json'), JSON.stringify(catalog)); fs.copyFileSync(path.join(previousRoot, 'public-key.json'), path.join(outputRoot, 'public-key.json'))
for (const directory of ['licenses', 'source']) if (fs.existsSync(path.join(previousRoot, directory))) fs.cpSync(path.join(previousRoot, directory), path.join(outputRoot, directory), { recursive: true })
fs.writeFileSync(path.join(outputRoot, 'function-build.json'), JSON.stringify({ packages: plugins.length, functions: receipt }, null, 2))
fs.writeFileSync(path.join(hostRoot, 'android/app/src/main/assets/plugins/catalog-v1.json'), JSON.stringify(catalog))
console.log('Built', plugins.length, 'independent function packages; old category bundles retired; nothing published')
