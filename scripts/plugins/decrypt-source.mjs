#!/usr/bin/env node
// Public GPL corresponding-source recovery. This key is independent of app/plugin keys.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
const [metadataFile, outputFile = 'mineradio-source-1.tar.gz'] = process.argv.slice(2)
if (!metadataFile) throw new Error('Usage: node decrypt-source.mjs source-v1.json [output.tar.gz]')
const envelope = JSON.parse(fs.readFileSync(metadataFile, 'utf8')), payload = Buffer.from(envelope.payload, 'base64')
if (!crypto.verify('RSA-SHA256', payload, { key: Buffer.from(envelope.verificationKey, 'base64'), format: 'der', type: 'spki' }, Buffer.from(envelope.signature, 'base64'))) throw new Error('Source manifest signature is invalid')
const data = JSON.parse(payload), hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
if (data.format !== 'LXSOURCE1' || !['source.mineradio', 'source.native-scenes'].includes(data.id) || !Number.isSafeInteger(data.version) || data.version < 1 || data.parts.length > 128 || data.bytes > 256 * 1024 * 1024) throw new Error('Unsupported source package')
const prefix = `${data.id === 'source.mineradio' ? 'mineradio' : 'native-scenes'}-source-${data.version}.lxsource.`
const parts = []
for (const part of data.parts) {
  if (!part.filename.startsWith(prefix) || !/^\d{3}$/.test(part.filename.slice(prefix.length))) throw new Error('Unsafe part filename')
  const local = path.join(path.dirname(metadataFile), part.filename)
  let bytes
  if (fs.existsSync(local)) bytes = fs.readFileSync(local)
  else {
    if (new URL(part.url).protocol !== 'https:' || new URL(part.url).hostname !== 'gitee.com') throw new Error('Unexpected source host')
    const response = await fetch(part.url, { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw new Error(`Source download HTTP ${response.status}`)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  if (bytes.length !== part.bytes || hash(bytes) !== part.sha256) throw new Error('Source part checksum mismatch')
  parts.push(bytes)
}
const encrypted = Buffer.concat(parts), magic = Buffer.from('LXSOURCE1\n')
if (encrypted.length !== data.bytes || hash(encrypted) !== data.sha256 || !encrypted.subarray(0, magic.length).equals(magic)) throw new Error('Source package checksum mismatch')
const cipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(data.publicSourceKey, 'base64'), encrypted.subarray(magic.length, magic.length + 12))
cipher.setAAD(Buffer.from(`LXSOURCE1\n${data.id}\n${data.version}`)); cipher.setAuthTag(encrypted.subarray(-16))
const archive = Buffer.concat([cipher.update(encrypted.subarray(magic.length + 12, -16)), cipher.final()])
if (hash(archive) !== data.archiveSha256) throw new Error('Recovered source checksum mismatch')
fs.writeFileSync(outputFile, archive, { flag: 'wx' })
console.log(`Verified corresponding source saved to ${outputFile}; extract with tar -xzf after reviewing SOURCE-README.md.`)
