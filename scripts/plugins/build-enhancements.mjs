import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { readKeys, verified, signed, writePackage, unpack } from './lxpack.mjs'
const { bundleRuntime } = createRequire(import.meta.url)('./bundle-runtime.cjs')
const [source, previous, secrets, output, fontInput] = process.argv.slice(2)
if (!output) throw new Error('Usage: build-enhancements.mjs SOURCE EXISTING_PACKS PRIVATE_KEYS OUTPUT')
const keys = readKeys(secrets), old = verified(JSON.parse(fs.readFileSync(path.join(previous, 'catalog-v1.json'))), keys.publicKey)
fs.mkdirSync(output, { recursive: true })
const current = fs.existsSync(path.join(output, 'catalog-v1.json')) ? verified(JSON.parse(fs.readFileSync(path.join(output, 'catalog-v1.json'))), keys.publicKey) : null
const effectsOnly = process.argv.includes('--effects-only')
if (effectsOnly && !current) throw new Error('Existing catalog is required for an effects-only update')
const plugins = old.plugins.filter(item => item.kind !== 'font' && !['background.fluid', 'visual.lyric-highlight', 'visual.lyric-kinetic', 'visual.lyric-prism'].includes(item.id))
for (const entry of plugins) {
  for (const file of [entry.filename, ...entry.parts.map(part => part.filename)]) fs.copyFileSync(path.join(previous, file), path.join(output, file))
}
for (const entry of old.plugins.filter(item => item.kind === 'font')) if (!fs.existsSync(path.join(output, entry.filename))) fs.copyFileSync(path.join(previous, entry.filename), path.join(output, entry.filename))
const add = (id, name, descriptor, files, runtime, kind = 'visual') => {
  const prior = current?.plugins.find(item => item.id === id) ?? old.plugins.find(item => item.id === id)
  let version = prior?.version ?? 1, compiled = runtime && bundleRuntime({ privateRoot: source, id, version, ...runtime })
  const describe = () => ({ sdk: 1, kind, ...descriptor, ...(compiled ? { runtime: { api: 1, entry: 'runtime.js', token: compiled.token } } : {}) })
  if (compiled) files['runtime.js'] = compiled.code
  if (prior) {
    const contents = { ...files, 'plugin.json': Buffer.from(JSON.stringify(describe())) }, restored = unpack(fs.readFileSync(path.join(output, prior.filename)), keys, 72065)
    if (restored.files.size === Object.keys(contents).length && Object.entries(contents).every(([file, bytes]) => restored.files.get(file)?.equals(bytes))) { plugins.push(prior); console.log('Reused '+id); return }
    version++
    if (runtime) { compiled = bundleRuntime({ privateRoot: source, id, version, ...runtime }); files['runtime.js'] = compiled.code }
  }
  const entry = writePackage(output, { id, kind, name, version, minHost: 72065, descriptor: describe(), files }, keys)
  const bytes = fs.readFileSync(path.join(output, entry.filename)), parts = []
  let offset = 0
  if (kind === 'font') {
    const base = 12 + bytes.readUInt32BE(8), manifest = verified(JSON.parse(bytes.subarray(12, base)), keys.publicKey)
    if (manifest.files[0].path !== '0-preview.webp') throw new Error('Font preview must be the first encrypted resource')
    offset = base + manifest.files[0].size
    parts.push(bytes.subarray(0, offset))
  }
  while (offset < bytes.length) { parts.push(bytes.subarray(offset, Math.min(bytes.length, offset + 8 * 1024 * 1024))); offset += 8 * 1024 * 1024 }
  const records = parts.map((part, index) => {
    const filename = entry.filename + '.' + String(index + 1).padStart(3, '0'); fs.writeFileSync(path.join(output, filename), part)
    return { filename, bytes: part.length, sha256: createHash('sha256').update(part).digest('hex'), url: `https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/${filename}` }
  })
  plugins.push({ ...entry, ...(kind === 'font' ? { preview: true, license: descriptor.licenseLabel ?? 'OFL-1.1', ...(descriptor.sourceUrl ? { sourceUrl: descriptor.sourceUrl, requiresAuthorization: !!descriptor.requiresAuthorization, category: descriptor.category, sourcePath: descriptor.sourcePath } : {}) } : {}), parts: records })
  const restored = unpack(bytes, keys, 72065)
  if (restored.manifest.id !== id || restored.manifest.minHost !== 72065) throw new Error('Unexpected package result')
  console.log('Encrypted '+id+' · '+bytes.length+' bytes')
}
add('background.fluid', '封面流光背景', { shaders: { fluid: fs.readFileSync(path.join(source, 'plugins/fluid.glsl'), 'utf8') } }, {}, null)
add('visual.lyric-prism', '多彩渐变歌词', { capability: 'lyric-prism', palettes: JSON.parse(fs.readFileSync(path.join(source, 'plugins/prism-palettes.json'))) }, {}, null)
for (const kinetic of [false, true]) {
  const id = kinetic ? 'visual.lyric-kinetic' : 'visual.lyric-highlight'
  add(id, kinetic ? '韵律弹性歌词' : '逐字流光高亮', { capability: kinetic ? 'lyric-kinetic' : 'lyric-highlight' }, {}, {
    files: ['plugins/LyricWordEffect.tsx', 'plugins/wordTiming.ts'], exports: { LyricWordEffect: { file: 'plugins/LyricWordEffect.tsx' } }, specialize: { '*': { bindings: { kinetic } } },
  })
}
if (!fontInput) throw new Error('Licensed font inputs are required')
if (effectsOnly) plugins.push(...current.plugins.filter(item => item.kind === 'font'))
else for (const font of JSON.parse(fs.readFileSync(path.join(fontInput, 'fonts.json')))) {
  const files = {}
  const walk = folder => { for (const name of fs.readdirSync(folder)) { const file = path.join(folder, name); if (fs.statSync(file).isDirectory()) walk(file); else if (path.relative(font.directory, file) !== 'plugin.json') files[path.relative(font.directory, file).replaceAll(path.sep, '/')] = fs.readFileSync(file) } }
  walk(font.directory); add(font.id, font.name, font.descriptor, files, null, 'font')
}
// 按压缩后大小分仓，保留一款字体一个加密包。
let shard = 1, shardBytes = 0
for (const font of plugins.filter(item => item.id.startsWith('font.ff.'))) {
  if (shardBytes && shardBytes + font.bytes > 300 * 1024 * 1024) { shard++; shardBytes = 0 }
  shardBytes += font.bytes
  for (const part of font.parts) part.url = `https://gitee.com/carlito12345/lx-music-fonts-${String(shard).padStart(2, '0')}/raw/master/packs/${part.filename}`
}
const directoryFile = path.join(fontInput, 'free-fonts.json')
const directory = fs.existsSync(directoryFile) ? JSON.parse(fs.readFileSync(directoryFile)) : null
const envelope = current && JSON.stringify(current.plugins) === JSON.stringify(plugins)
  ? JSON.parse(fs.readFileSync(path.join(output, 'catalog-v1.json')))
  : signed({ ...old, revision: Math.max(old.revision, current?.revision ?? 0) + 1, ...(directory ? { fontDirectory: { source: directory.source, commit: directory.commit, families: directory.directoryEntries, files: directory.files.length } } : {}), plugins }, keys)
fs.writeFileSync(path.join(output, 'catalog-v1.json'), JSON.stringify(envelope))
fs.writeFileSync(path.join(source, 'android/app/src/main/assets/plugins/catalog-v1.json'), JSON.stringify(envelope))
fs.copyFileSync(path.join(previous, 'public-key.json'), path.join(output, 'public-key.json'))
for (const folder of ['source', 'licenses']) if (fs.existsSync(path.join(previous, folder))) fs.cpSync(path.join(previous, folder), path.join(output, folder), { recursive: true })
console.log('Prepared '+plugins.length+' independent encrypted packages; publication pending')
