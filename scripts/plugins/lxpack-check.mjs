import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createKeys, pack, unpack, signed, verified, safePath, MAGIC } from './lxpack.mjs'

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'lxpack-check-'))
try {
  const keys = createKeys(temporary)
  const data = { id: 'font.fixture', kind: 'font', version: 2, name: '核验字体', files: { 'assets/fixture.bin': Buffer.from('歌词 👨‍👩‍👧‍👦\0\n'.repeat(5000)) }, descriptor: { family: 'Fixture', file: 'assets/fixture.bin' } }
  const bytes = pack(data, keys), restored = unpack(bytes, keys)
  assert.deepEqual(restored.files.get('assets/fixture.bin'), data.files['assets/fixture.bin'])
  assert(!bytes.includes(data.files['assets/fixture.bin'].subarray(0, 100)))
  for (const location of [MAGIC.length + 9, bytes.length - 1, Math.floor(bytes.length * .7)]) {
    const tampered = Buffer.from(bytes); tampered[location] ^= 1
    assert.throws(() => unpack(tampered, keys))
  }
  assert.throws(() => unpack(bytes, keys, 72061))
  assert.throws(() => unpack(bytes.subarray(0, bytes.length - 1), keys))
  assert.throws(() => unpack(Buffer.concat([bytes, Buffer.from('extra')]), keys))
  const other = createKeys(path.join(temporary, 'other'))
  assert.throws(() => unpack(bytes, other))
  for (const value of ['../out', '/absolute', 'a/../b', 'a//b', 'a\\b', 'a/./b', '']) assert.throws(() => safePath(value))
  assert.deepEqual(verified(signed({ sdk: 1, plugins: [] }, keys), keys.publicKey), { sdk: 1, plugins: [] })
  const second = pack(data, keys); assert(!bytes.equals(second)); assert.deepEqual(unpack(second, keys).manifest.files.map(e => e.sha256), restored.manifest.files.map(e => e.sha256))
  console.log('PASS: encrypted round-trip, randomized ciphertext, signature/tag tamper, wrong key, host compatibility, truncation, extra payload, traversal and signed catalogue')
} finally { fs.rmSync(temporary, { recursive: true, force: true }) }
