import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { readKeys, verified, signed, writePackage, unpack } from './lxpack.mjs'

const [catalogFile, output, secretFile, collectionFile] = process.argv.slice(2)
if (!secretFile) throw new Error('Usage: add-liquid-glass.mjs CATALOG OUTPUT PRIVATE_KEYS')
const root = new URL('../../', import.meta.url), require = createRequire(import.meta.url), ts = require('typescript')
const collection = JSON.parse(fs.readFileSync(collectionFile ?? new URL('src/theme/liquidGlass.json', root)))
const source = ts.transpileModule(fs.readFileSync(new URL('src/theme/themes/coreThemes.ts', root), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const module = { exports: {} }; vm.runInNewContext(source, { module, exports: module.exports })
const themes = module.exports.default.map(base => {
  const palette = collection[base.isDark ? 'dark' : 'light'], theme = structuredClone(base)
  theme.id = collection.id + (base.isDark ? '_dark' : '_light'); theme.name = collection.name + (base.isDark ? ' · 深色' : ' · 浅色')
  const colors = theme.config.themeColors
  for (const key of Object.keys(colors)) {
    const role = key.includes('font-on-primary') ? 'onGold' : key.includes('font') ? key.includes('primary') ? 'gold' : /label|disabled/.test(key) ? 'muted' : 'text'
      : key.includes('border') ? 'border' : key.includes('content-background') ? 'background' : key.includes('background') ? key.includes('primary') ? 'raised' : 'surface' : key.includes('primary') ? 'gold' : null
    if (!role) continue
    const hex = palette[role], alpha = /rgba\([^)]*,\s*([\d.]+)\)$/.exec(colors[key])?.[1]
    colors[key] = alpha == null ? hex : `rgba(${[1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16)).join(',')},${alpha})`
  }
  return theme
})
const keys = readKeys(secretFile), original = verified(JSON.parse(fs.readFileSync(catalogFile)), keys.publicKey)
fs.mkdirSync(output, { recursive: true })
const currentFile = path.join(output, 'catalog-v1.json')
const current = fs.existsSync(currentFile) ? verified(JSON.parse(fs.readFileSync(currentFile)), keys.publicKey) : original
const descriptor = { sdk: 1, kind: 'theme', name: collection.name, collection, themes, assets: {} }
const prior = current.plugins.find(item => item.id === 'theme.liquid')
let entry = prior, changed = !prior
if (prior) {
  const filename = path.join(output, prior.filename)
  changed = !fs.existsSync(filename) || !unpack(fs.readFileSync(filename), keys, 72076).files.get('plugin.json').equals(Buffer.from(JSON.stringify(descriptor)))
}
if (changed) {
  entry = writePackage(output, { id: 'theme.liquid', kind: 'theme', name: collection.name, minHost: 72076, version: (prior?.version ?? 0) + 1, descriptor, files: {} }, keys)
  const bytes = fs.readFileSync(path.join(output, entry.filename)), filename = entry.filename + '.000'
  fs.writeFileSync(path.join(output, filename), bytes)
  entry.parts = [{ filename, url: 'https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/' + filename, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }]
}
const plugins = [...original.plugins.filter(item => item.id !== entry.id), entry]
const revision = Math.max(original.revision, current.revision) + (changed || !original.plugins.some(item => item.id === entry.id) && !current.plugins.some(item => item.id === entry.id) ? 1 : 0)
fs.writeFileSync(currentFile, JSON.stringify(signed({ ...original, revision, plugins }, keys)))
console.log(JSON.stringify({ id: entry.id, version: entry.version, plugins: plugins.length, revision, encrypted: true, minHost: entry.minHost }))
