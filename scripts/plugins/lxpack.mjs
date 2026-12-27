#!/usr/bin/env node
// SDK 1 publisher. Run only in private local build storage; public output is ciphertext.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

export const MAGIC = Buffer.from('LXPACK1\n')
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const b64 = bytes => bytes.toString('base64')
const fail = message => { throw new Error(message) }
export function safePath(value) {
  if (typeof value !== 'string' || value.length > 180 || !/^[A-Za-z0-9_.\-/]+$/.test(value) || value.startsWith('/') || value.split('/').some(p => !p || p === '.' || p === '..')) fail('Unsafe package path')
  return value
}
function encrypt(data, key, aad) {
  const nonce = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(aad))
  return { nonce: b64(nonce), bytes: Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]) }
}
function decrypt(bytes, key, nonce, aad) {
  const cipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64'))
  cipher.setAAD(Buffer.from(aad)); cipher.setAuthTag(bytes.subarray(-16))
  return Buffer.concat([cipher.update(bytes.subarray(0, -16)), cipher.final()])
}
export function createKeys(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const secret = path.join(directory, 'publisher.json')
  if (fs.existsSync(secret)) return readKeys(secret)
  const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } })
  const keys = { keyId: 'lx-plugins-v1', wrapKey: b64(crypto.randomBytes(32)), publicKey: b64(pair.publicKey), privateKey: pair.privateKey }
  fs.writeFileSync(secret, JSON.stringify(keys), { flag: 'wx', mode: 0o600 })
  return keys
}
export function readKeys(file) {
  const keys = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(Buffer.from(keys.wrapKey, 'base64').length, 32)
  assert.equal(keys.keyId, 'lx-plugins-v1')
  return keys
}
export function signed(value, keys) {
  const payload = Buffer.from(JSON.stringify(value))
  return { payload: b64(payload), signature: b64(crypto.sign('RSA-SHA256', payload, keys.privateKey)) }
}
export function verified(envelope, publicKey) {
  const payload = Buffer.from(envelope.payload, 'base64')
  if (!crypto.verify('RSA-SHA256', payload, { key: Buffer.from(publicKey, 'base64'), type: 'spki', format: 'der' }, Buffer.from(envelope.signature, 'base64'))) fail('Invalid signature')
  return JSON.parse(payload)
}
export function pack({ id, kind, version = 1, minHost = 72062, name, files, descriptor }, keys) {
  assert.match(id, /^[a-z][a-z0-9.-]{1,79}$/)
  assert(['font', 'theme', 'lyrics', 'visual', 'equalizer', 'source'].includes(kind))
  assert(Number.isSafeInteger(version) && version > 0)
  const prefix = `LXPACK1\n${id}\n${version}`, key = crypto.randomBytes(32)
  const wrapped = encrypt(key, Buffer.from(keys.wrapKey, 'base64'), prefix)
  const entries = { ...files, 'plugin.json': Buffer.from(JSON.stringify(descriptor)) }
  let offset = 0, plainSize = 0
  const payloads = [], manifestFiles = []
  for (const [entry, data] of Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))) {
    safePath(entry); const bytes = Buffer.from(data)
    assert(bytes.length <= (kind === 'font' ? 96 : 64) * 1024 * 1024)
    const encrypted = encrypt(zlib.gzipSync(bytes, { level: 9 }), key, `${prefix}\n${entry}`)
    manifestFiles.push({ path: entry, offset, size: encrypted.bytes.length, plainSize: bytes.length, sha256: hash(bytes), nonce: encrypted.nonce })
    payloads.push(encrypted.bytes); offset += encrypted.bytes.length; plainSize += bytes.length
  }
  assert(manifestFiles.length <= 512 && plainSize <= 160 * 1024 * 1024 && offset <= 128 * 1024 * 1024)
  const manifest = { sdk: 1, minHost, id, kind, version, name, keyId: keys.keyId,
    wrapNonce: wrapped.nonce, wrappedKey: b64(wrapped.bytes), size: offset, plainSize, files: manifestFiles }
  const header = Buffer.from(JSON.stringify(signed(manifest, keys)))
  assert(header.length <= 256 * 1024)
  const length = Buffer.alloc(4); length.writeUInt32BE(header.length)
  return Buffer.concat([MAGIC, length, header, ...payloads])
}
export function unpack(bytes, keys, host = 72062) {
  assert(bytes.subarray(0, MAGIC.length).equals(MAGIC), 'Invalid magic')
  const length = bytes.readUInt32BE(MAGIC.length); assert(length > 0 && length <= 256 * 1024)
  const base = MAGIC.length + 4 + length
  const manifest = verified(JSON.parse(bytes.subarray(MAGIC.length + 4, base)), keys.publicKey)
  assert.equal(manifest.sdk, 1); assert(manifest.minHost <= host && manifest.size === bytes.length - base)
  assert.match(manifest.id, /^[a-z][a-z0-9.-]{1,79}$/); assert.equal(manifest.keyId, keys.keyId)
  const prefix = `LXPACK1\n${manifest.id}\n${manifest.version}`
  const key = decrypt(Buffer.from(manifest.wrappedKey, 'base64'), Buffer.from(keys.wrapKey, 'base64'), manifest.wrapNonce, prefix)
  const files = new Map(); let offset = 0, total = 0
  assert(manifest.files.length > 0 && manifest.files.length <= 512)
  for (const entry of manifest.files) {
    safePath(entry.path); assert(!files.has(entry.path)); assert.equal(entry.offset, offset)
    const fileLimit = (manifest.kind === 'font' ? 96 : 64) * 1024 * 1024
    assert(entry.size >= 16 && entry.size <= fileLimit && entry.plainSize >= 0 && entry.plainSize <= fileLimit)
    const plain = zlib.gunzipSync(decrypt(bytes.subarray(base + offset, base + offset + entry.size), key, entry.nonce, `${prefix}\n${entry.path}`), { maxOutputLength: Math.max(1, entry.plainSize) })
    assert.equal(plain.length, entry.plainSize); assert.equal(hash(plain), entry.sha256)
    files.set(entry.path, plain); offset += entry.size; total += entry.plainSize
  }
  assert.equal(offset, manifest.size); assert.equal(total, manifest.plainSize); assert(total <= 160 * 1024 * 1024)
  assert(files.has('plugin.json'))
  return { manifest, files }
}
export function writePackage(directory, options, keys) {
  fs.mkdirSync(directory, { recursive: true })
  const bytes = pack(options, keys), filename = `${options.id}-${options.version ?? 1}.lxpack`
  unpack(bytes, keys, options.minHost ?? 72062)
  fs.writeFileSync(path.join(directory, filename), bytes)
  return { id: options.id, kind: options.kind, name: options.name, version: options.version ?? 1,
    sdk: 1, minHost: options.minHost ?? 72062, filename, bytes: bytes.length, sha256: hash(bytes) }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [command, directory] = process.argv.slice(2)
  if (command !== 'keygen' || !directory) fail('Usage: node scripts/plugins/lxpack.mjs keygen /private/key/directory')
  createKeys(directory); console.log('Plugin signing and encryption keys are ready (values withheld).')
}
