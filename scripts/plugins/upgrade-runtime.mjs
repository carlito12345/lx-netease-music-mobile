import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { readKeys, verified, signed, unpack, writePackage } from './lxpack.mjs'

const [privateRoot, outputRoot, secretFile, hostRoot, requestedRevision] = process.argv.slice(2)
if (!hostRoot) throw new Error('Usage: upgrade-runtime.mjs PRIVATE_UI_SOURCE EXISTING_ENCRYPTED_OUTPUT PRIVATE_KEYS HOST_SOURCE [NEW_REVISION]')
if (requestedRevision && (!Number.isSafeInteger(Number(requestedRevision)) || Number(requestedRevision) < 1)) throw new Error('Revision must be a positive integer')
const require = createRequire(import.meta.url), { bundleRuntime } = require('./bundle-runtime.cjs')
const keys = readKeys(secretFile)
const catalog = verified(JSON.parse(fs.readFileSync(path.join(outputRoot, 'catalog-v1.json'))), keys.publicKey)
const groups = JSON.parse(fs.readFileSync(path.join(privateRoot, 'runtime-groups.json')))
const sdk = fs.readFileSync(path.join(hostRoot, 'src/plugins/features/sdk.ts'), 'utf8')
const bindings = new Set([...sdk.matchAll(/case '([^']+)':/g)].map(match => match[1]))
const receipt = []
for (const [id, files] of Object.entries(groups)) {
  const index = catalog.plugins.findIndex(plugin => plugin.id === id)
  assert(index >= 0, 'Missing existing resource pack: ' + id)
  const previous = catalog.plugins[index]
  const { manifest, files: contents } = unpack(fs.readFileSync(path.join(outputRoot, previous.filename)), keys)
  const descriptor = JSON.parse(contents.get('plugin.json'))
  // Idempotent staging never changes the bytes of an already published revision.
  if (descriptor.runtime && (!requestedRevision || Number(requestedRevision) === previous.version)) {
    const current = bundleRuntime({ privateRoot, id, version: previous.version, files,
      exports: Object.fromEntries(files.map(file => [path.basename(file, '.tsx'), { file }])) })
    assert.equal(descriptor.runtime.token, current.token, 'Runtime changed; publish a new revision explicitly')
    continue
  }
  const version = requestedRevision ? Number(requestedRevision) : previous.version + 1
  assert(version > previous.version, 'Published revision cannot be overwritten')
  const entries = Object.fromEntries(files.map(file => [path.basename(file, '.tsx'), { file }]))
  const runtime = bundleRuntime({ privateRoot, id, version, files, exports: entries })
  for (const name of runtime.external) assert(bindings.has(name), 'Missing host SDK capability: ' + name)
  contents.delete('plugin.json')
  contents.set('runtime.js', runtime.code)
  descriptor.runtime = { api: 1, entry: 'runtime.js', token: runtime.token }
  const entry = writePackage(outputRoot, { id, kind: manifest.kind, name: previous.name, version, descriptor,
    files: Object.fromEntries(contents) }, keys)
  const bytes = fs.readFileSync(path.join(outputRoot, entry.filename)), parts = []
  for (let offset = 0; offset < bytes.length; offset += 4 * 1024 * 1024) {
    const piece = bytes.subarray(offset, offset + 4 * 1024 * 1024)
    const filename = `${entry.filename}.${String(parts.length + 1).padStart(3, '0')}`
    fs.writeFileSync(path.join(outputRoot, filename), piece)
    parts.push({ filename, url: `https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/${filename}`,
      bytes: piece.length, sha256: crypto.createHash('sha256').update(piece).digest('hex') })
  }
  catalog.plugins[index] = { ...entry, parts }
  receipt.push({ id, version, bytes: entry.bytes, modules: runtime.modules.length, capabilities: runtime.external })
}
if (receipt.length) catalog.revision++
const envelope = receipt.length ? JSON.stringify(signed(catalog, keys)) : fs.readFileSync(path.join(outputRoot, 'catalog-v1.json'), 'utf8')
fs.writeFileSync(path.join(outputRoot, 'catalog-v1.json'), envelope)
fs.writeFileSync(path.join(hostRoot, 'android/app/src/main/assets/plugins/catalog-v1.json'), envelope)
console.log(JSON.stringify({ plugins: catalog.plugins.length, runtime: receipt, untouchedPacks: catalog.plugins.length - receipt.length }, null, 2))
