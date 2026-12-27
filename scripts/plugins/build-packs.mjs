#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readKeys, writePackage, signed, verified } from './lxpack.mjs'

const [inputRoot, outputRoot, secretFile, hostRoot = inputRoot, revisionText = '1'] = process.argv.slice(2)
const revision = Number(revisionText)
if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Plugin revision must be a positive integer')
if (!inputRoot || !outputRoot || !secretFile) throw new Error('Usage: build-packs.mjs PRIVATE_INPUT_SOURCE ENCRYPTED_OUTPUT PRIVATE_KEYS HOST_SOURCE')
const keys = readKeys(secretFile), require = createRequire(path.join(inputRoot, 'package.json')), ts = require('typescript')
const existingCatalog = path.join(outputRoot, 'catalog-v1.json')
const catalogRevision = fs.existsSync(existingCatalog) ? Math.max(72062, verified(JSON.parse(fs.readFileSync(existingCatalog)), keys.publicKey).revision + 1) : 72062
const read = file => fs.readFileSync(path.join(inputRoot, file))
function dataModule(file) {
  const compiled = ts.transpileModule(read(file).toString(), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const module = { exports: {} }; vm.runInNewContext(compiled, { exports: module.exports, module, Math, Map, Set, Uint8Array, Float32Array }, { filename: file, timeout: 1000 })
  return module.exports
}
function tree(directory) {
  const files = {}; const walk = (relative = '') => {
    for (const name of fs.readdirSync(path.join(inputRoot, directory, relative))) {
      const entry = path.posix.join(relative, name), full = path.join(inputRoot, directory, entry), stat = fs.lstatSync(full)
      if (stat.isSymbolicLink()) throw new Error('Symlinks are not plugin input')
      if (stat.isDirectory()) walk(entry); else if (stat.isFile()) files[entry] = fs.readFileSync(full)
    }
  }; walk(); return files
}
function template(file, constant) {
  const source = read(file).toString(), match = new RegExp('(?:export )?const ' + constant + ' = `([\\s\\S]*?)`').exec(source)
  if (!match || match[1].includes('${')) throw new Error('Expected a literal shader: ' + constant)
  return match[1]
}
const plugins = []
function add(id, kind, name, descriptor, files = {}) {
  const entry = writePackage(outputRoot, { id, kind, name, version: revision, files, descriptor: { sdk: 1, kind, ...descriptor } }, keys)
  // Small encrypted parts avoid Git LFS and allow bounded, verified retry on a weak connection.
  const bytes = fs.readFileSync(path.join(outputRoot, entry.filename)), parts = []
  for (let i = 0; i < bytes.length; i += 4 * 1024 * 1024) {
    const piece = bytes.subarray(i, Math.min(bytes.length, i + 4 * 1024 * 1024)), name = `${entry.filename}.${String(parts.length + 1).padStart(3, '0')}`
    fs.writeFileSync(path.join(outputRoot, name), piece)
    parts.push({ filename: name, url: `https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/${name}`, bytes: piece.length, sha256: crypto.createHash('sha256').update(piece).digest('hex') })
  }
  plugins.push({ ...entry, parts }); console.log(`${id}: ${entry.bytes} encrypted bytes, ${parts.length} parts`)
}
for (const [id, family, filename, name] of [
  ['wenkai', 'LXGWWenKaiScreen', 'LXGWWenKaiScreen.ttf', '霞鹜文楷屏幕版'],
  ['serif', 'NotoSerifCJKsc-Regular', 'NotoSerifCJKsc-Regular.otf', 'Noto 宋体'],
  ['mashan', 'MaShanZheng-Regular', 'MaShanZheng-Regular.ttf', '马善政毛笔楷书'],
  ['longcang', 'LongCang-Regular', 'LongCang-Regular.ttf', '龙藏手书'],
]) add(`font.${id}`, 'font', name, { family, file: filename, license: 'LICENSE.txt' }, { [filename]: read('android/app/src/main/assets/fonts/' + filename), 'LICENSE.txt': read('android/app/src/main/assets/fonts/OFL-' + family + '.txt') })
const collections = JSON.parse(read('src/theme/collections.json')), themes = dataModule('src/theme/themes/themes.ts').default
for (const collection of collections) {
  if (collection.id === 'auralis') continue
  const files = {}, assets = {}
  for (const [material, filename] of [['metal', 'metal-disc.webp'], ['ceramic', 'ceramic-plinth.webp']]) if (collection.material === material) { files[filename] = read('src/resources/themes/' + filename); assets[filename] = filename }
  add(`theme.${collection.id}`, 'theme', collection.name, { collection, themes: themes.filter(theme => theme.id === collection.id + '_dark' || theme.id === collection.id + '_light'), assets }, files)
}
const collectionIds = new Set(collections.flatMap(item => [item.id + '_dark', item.id + '_light']))
add('theme.classic', 'theme', '经典主题合集', { themes: themes.filter(theme => !collectionIds.has(theme.id) && !['black', 'green'].includes(theme.id)), assets: Object.fromEntries(Object.keys(tree('src/theme/themes/images')).map(name => [name, name])) }, tree('src/theme/themes/images'))
const styles = dataModule('src/screens/PlayDetail/lyricStyles.ts')
// Palette constants are extracted as JSON from the private source snapshot.
const styleSource = read('src/screens/PlayDetail/lyricStyles.ts').toString()
const evaluate = (name, next) => {
  const start = styleSource.indexOf('const ' + name + ':'), end = styleSource.indexOf(next, start)
  if (start < 0 || end < 0) throw new Error('Lyric palette input changed')
  const raw = styleSource.slice(start, end).replace(/^const [^=]+=/, 'module.exports =')
  const module = { exports: {} }; vm.runInNewContext(raw, { module }, { timeout: 1000 }); return module.exports
}
add('lyrics.stages', 'lyrics', '沉浸歌词样式', { styles: styles.LYRIC_STYLES, materials: styles.RIPPLE_MATERIALS,
  palettes: evaluate('own', 'const materialPalettes'), materialPalettes: evaluate('materialPalettes', 'export function lyricPalette') },
  { 'lyric-puppy.webp': read('src/resources/themes/lyric-puppy.webp') })
const fragment = template('src/screens/PlayDetail/auralisBackgroundShaders.ts', 'fragment')
for (const shader of [fragment, template('src/screens/PlayDetail/RippleAtmosphere.tsx', 'RIPPLE_WATER_SHADER'), template('src/screens/PlayDetail/RhythmAtmosphere.tsx', 'shader')]) {
  assert.match(shader, /uniform vec3 uResolution;/, 'Shader input must match native glUniform3f')
}
const timing = /mod\(uTime,([\d.]+)\)\*([\d.]+)/.exec(fragment)
assert(timing, 'Background shader needs a bounded clock')
for (const frequency of [1, .7, .65]) assert(Math.abs(Math.sin(Number(timing[1]) * Number(timing[2]) * frequency)) < .0001, 'Background clock wrap must be continuous')
add('visual.atmosphere', 'visual', '动态背景与音律', { shaders: { aurora: '#define METAL 0.0\n' + fragment, metal: '#define METAL 1.0\n' + fragment,
  ripple: template('src/screens/PlayDetail/RippleAtmosphere.tsx', 'RIPPLE_WATER_SHADER'), rhythm: template('src/screens/PlayDetail/RhythmAtmosphere.tsx', 'shader') } })
const visuals = dataModule('src/screens/PlayDetail/visualEffects.ts')
add('visual.player', 'visual', '播放器视效', { modes: visuals.VISUAL_MODES, palettes: visuals.VISUAL_PALETTES, particle: { flightMs: 1250, handoffMs: 180, maxParticles: 1800 }, capabilities: ['spectrum', 'wave', 'dots', 'aero-shards', 'particle-lyrics', 'cover-ring', 'blinds'] })
for (const engine of ['mineradio']) {
  const data = dataModule('src/screens/PlayDetail/immersiveEffects.ts'), modes = data[engine === 'folia' ? 'FOLIA_MODES' : 'MINERADIO_MODES']
  const files = tree('android/app/src/main/assets/immersive/effects/' + engine)
  for (const filename of fs.readdirSync(path.join(inputRoot, 'src/resources/immersive-previews'))) if (filename.startsWith(engine + '-')) files['previews/' + filename] = read('src/resources/immersive-previews/' + filename)
  add('visual.' + engine, 'visual', engine === 'folia' ? 'Folia 沉浸视效' : 'Mineradio 沉浸视效', { engine, modes, entry: 'index.html' }, files)
}
const eq = /const presets = (\[[\s\S]*?\n\])/.exec(read('src/screens/Home/Auralis/EqualizerSheet.tsx').toString())
const presets = vm.runInNewContext(eq[1], { flatEqualizer: '0,0,0,0,0,0,0,0,0,0' }, { timeout: 1000 })
add('equalizer.studio', 'equalizer', '音效工作台', { presets, capabilities: ['graphic10', 'parametric10', 'bass', 'balance', 'reverb', 'saved-presets'] })
const catalogue = signed({ sdk: 1, revision: catalogRevision, plugins }, keys)
fs.writeFileSync(path.join(outputRoot, 'catalog-v1.json'), JSON.stringify(catalogue))
fs.writeFileSync(path.join(outputRoot, 'public-key.json'), JSON.stringify({ keyId: keys.keyId, algorithm: 'RSA-SHA256', publicKey: keys.publicKey }))
fs.mkdirSync(path.join(hostRoot, 'android/app/src/main/assets/plugins'), { recursive: true })
fs.writeFileSync(path.join(hostRoot, 'android/app/src/main/assets/plugins/catalog-v1.json'), JSON.stringify(catalogue))
console.log(`Verified ${plugins.length} plugin packages; catalogue signed; no private keys in output.`)
