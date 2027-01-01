// 复用 LXPACK1 的 AES-256-GCM；上游渲染文件随各个样式独立打包。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { readKeys, verified, signed, unpack, writePackage } from './lxpack.mjs'

const [previous, source, secret, output, onlyEngine] = process.argv.slice(2)
if (onlyEngine && !['folia', 'mineradio'].includes(onlyEngine)) throw new Error('Unknown renderer engine')
const keys = readKeys(secret)
const envelope = JSON.parse(fs.readFileSync(path.join(previous, 'catalog-v1.json')))
const catalog = verified(envelope, keys.publicKey)
const changed = []
fs.mkdirSync(output, { recursive: true })
function collect(directory, prefix = '') {
  const files = {}
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name, absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) Object.assign(files, collect(absolute, relative + '/'))
    else if (!relative.endsWith('.map')) files[relative] = fs.readFileSync(absolute)
  }
  return files
}
const renderers = Object.fromEntries(['folia', 'mineradio'].map(engine => [engine, collect(path.join(source, 'android/app/src/main/assets/immersive/effects', engine))]))
const plugins = catalog.plugins.map(prior => {
  const match = /^visual\.(folia|mineradio)\.(.+)$/.exec(prior.id)
  if (!match || onlyEngine && match[1] !== onlyEngine) return prior
  const engine = match[1], bytes = fs.readFileSync(path.join(previous, prior.filename))
  const old = unpack(bytes, keys, 72072), descriptor = JSON.parse(old.files.get('plugin.json'))
  const mode = descriptor.mode ?? match[2].replaceAll('-', '_')
  delete descriptor.runtime
  descriptor.native = { api: 1, renderer: 'original-web-v1', engine, mode, entry: 'index.html' }
  const files = { ...renderers[engine] }
  if (files['hud-lyrics-v1.json']) {
    const capability = JSON.parse(files['hud-lyrics-v1.json'])
    if (capability.version === 1 && capability.engine === engine && capability.modes.includes(mode)) {
      descriptor.native.hudLyricsVersion = 1
    }
  }
  if (old.files.has('0-preview.webp')) files['0-preview.webp'] = old.files.get('0-preview.webp')
  const version = prior.version + 1
  const item = writePackage(output, { id: prior.id, name: prior.name, kind: 'visual', version, minHost: 72072, descriptor, files }, keys)
  const packed = fs.readFileSync(path.join(output, item.filename)), length = packed.readUInt32BE(8)
  const manifest = verified(JSON.parse(packed.subarray(12, 12 + length)), keys.publicKey)
  const parts = []; let offset = 0
  while (offset < packed.length) {
    const end = offset === 0 && manifest.files[0].path === '0-preview.webp' ? 12 + length + manifest.files[0].size : Math.min(packed.length, offset + 2 * 1024 * 1024)
    const part = packed.subarray(offset, end), filename = item.filename + '.' + String(parts.length + 1).padStart(3, '0')
    if (offset === 0 && manifest.files[0].path === '0-preview.webp' && part.length > 512 * 1024) throw new Error('Preview part exceeds the supported size')
    fs.writeFileSync(path.join(output, filename), part)
    parts.push({ filename, url: 'https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/' + filename, bytes: part.length, sha256: crypto.createHash('sha256').update(part).digest('hex') })
    offset = end
  }
  const recovered = unpack(packed, keys, 72072)
  for (const [name, original] of Object.entries(renderers[engine])) if (!recovered.files.get(name)?.equals(original)) throw new Error('Original renderer was not preserved: ' + name)
  changed.push({ id: item.id, version, renderer: descriptor.native.renderer, files: manifest.files.length, bytes: item.bytes })
  return { ...prior, ...item, url: undefined, parts }
})
const next = signed({ ...catalog, revision: catalog.revision + 1, plugins }, keys)
fs.writeFileSync(path.join(output, 'catalog-v1.json'), JSON.stringify(next))
const assets = path.join(source, 'android/app/src/main/assets/plugins')
fs.writeFileSync(path.join(assets, 'catalog-v1.json'), JSON.stringify(next))
fs.writeFileSync(path.join(output, 'original-scenes.json'), JSON.stringify({ plugins: plugins.length, scenes: changed }, null, 2))
console.log('已生成 ' + changed.length + ' 款原版渲染插件，解包内容与输入文件一致。')
