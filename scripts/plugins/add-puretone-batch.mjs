import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { readKeys, verified, signed, writePackage } from './lxpack.mjs'

const [catalogFile, output, secretFile] = process.argv.slice(2)
if (!secretFile) throw new Error('Usage: add-puretone-batch.mjs CATALOG OUTPUT PRIVATE_KEYS')
const root = new URL('../../', import.meta.url), keys = readKeys(secretFile)
const before = verified(JSON.parse(fs.readFileSync(catalogFile)), keys.publicKey)
const definitions = JSON.parse(fs.readFileSync(new URL('plugins/puretone-batch.json', root)))
const license = fs.readFileSync(new URL('docs/licenses/puretone-plugin-MIT.txt', root))
fs.mkdirSync(output, { recursive: true })
const currentFile = path.join(output, 'catalog-v1.json')
const current = fs.existsSync(currentFile) ? verified(JSON.parse(fs.readFileSync(currentFile)), keys.publicKey) : before
const entries = definitions.map(item => {
  const prior = current.plugins.find(row => row.id === item.id)
  const entry = writePackage(output, { id: item.id, name: item.name, kind: 'visual', version: (prior?.version ?? 0) + 1, minHost: 72079,
    descriptor: { sdk: 1, kind: 'visual', name: item.name, feature: item.id, ...item.descriptor, sourceUrl: 'https://github.com/xhd2005/melune-plugins', license: 'LICENSE.txt' },
    files: { 'LICENSE.txt': license } }, keys)
  const bytes = fs.readFileSync(path.join(output, entry.filename)), filename = entry.filename + '.000'
  fs.writeFileSync(path.join(output, filename), bytes)
  return { ...entry, parts: [{ filename, url: 'https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/' + filename, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }] }
})
const ids = new Set(entries.map(item => item.id)), plugins = [...before.plugins.filter(item => !ids.has(item.id)), ...entries]
fs.writeFileSync(currentFile, JSON.stringify(signed({ ...before, revision: Math.max(before.revision, current.revision) + 1, plugins }, keys)))
console.log(JSON.stringify({ encrypted: true, packages: entries.map(item => ({ id: item.id, bytes: item.bytes, minHost: item.minHost })), total: plugins.length }))
