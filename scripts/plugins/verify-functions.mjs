import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readKeys, verified, unpack } from './lxpack.mjs'

const [root, secretFile, previousRoot, changedId] = process.argv.slice(2), keys = readKeys(secretFile)
const catalog = verified(JSON.parse(fs.readFileSync(path.join(root, 'catalog-v1.json'))), keys.publicKey)
assert.equal(catalog.granularity, 'one-function')
assert(catalog.plugins.length > 20 && catalog.plugins.length <= 4096)
const build = JSON.parse(fs.readFileSync(path.join(root, 'function-build.json')))
const modules = id => build.functions.find(item => item.id === id).modules
const file = name => '@/screens/PlayDetail/' + name
assert.deepEqual(modules('visual.cover-ring'), [file('CoverRing')])
assert.deepEqual(modules('visual.particle-lyrics'), [file('ParticleLyricStage'), file('LyricParticleBurst')])
assert.deepEqual(modules('visual.recommendation-wall'), ['@/screens/Home/Auralis/CircularRecommendationWall'])
assert(!modules('lyrics.flow').some(name => /RippleAtmosphere|RhythmAtmosphere/.test(name)))
assert(!modules('lyrics.rhythm').some(name => /RippleAtmosphere/.test(name)))
assert(!modules('lyrics.ripple.chrome').some(name => /RhythmAtmosphere/.test(name)))
for (const item of catalog.plugins) {
  assert(!catalog.retired.includes(item.id) && !item.id.includes('folia'))
  const bytes = fs.readFileSync(path.join(root, item.filename))
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256)
  const { manifest, files } = unpack(bytes, keys), descriptor = JSON.parse(files.get('plugin.json'))
  assert.equal(manifest.id, item.id)
  if (descriptor.feature) assert.equal(descriptor.feature, item.id)
  if (files.has('runtime.js')) assert(!files.get('runtime.js').includes(Buffer.from('__stackDetails')))
  if (item.id !== 'lyrics.pet') assert(!files.has('lyric-puppy.webp'))
  if (item.id === 'equalizer.spatial') assert(!files.get('runtime.js').includes(Buffer.from('getAudioMeter')))
  if (item.id === 'equalizer.gain') assert(!files.get('runtime.js').includes(Buffer.from('立体声宽度')))
  if (item.id.startsWith('theme.color.')) assert.equal(descriptor.themes.length, 1)
  if (item.id.startsWith('visual.mineradio.')) for (const name of files.keys()) if (name.startsWith('previews/')) assert.equal(name, `previews/mineradio-${descriptor.mode}.jpg`)
}
if (previousRoot) {
  const before = verified(JSON.parse(fs.readFileSync(path.join(previousRoot, 'catalog-v1.json'))), keys.publicKey)
  const ids = new Set([...before.plugins, ...catalog.plugins].map(item => item.id))
  const changed = [...ids].filter(id => JSON.stringify(before.plugins.find(item => item.id === id)) !== JSON.stringify(catalog.plugins.find(item => item.id === id)))
  assert.deepEqual(changed, changedId ? [changedId] : [], 'Only the selected function may change')
  if (changedId) assert.equal(catalog.plugins.find(item => item.id === changedId).version, (before.plugins.find(item => item.id === changedId)?.version ?? 0) + 1)
  else assert(fs.readFileSync(path.join(root, 'catalog-v1.json')).equals(fs.readFileSync(path.join(previousRoot, 'catalog-v1.json'))), 'Unchanged catalogue stays byte-identical')
  console.log('PASS independent updates:', changedId ?? 'all package versions and ciphertext unchanged')
}
console.log('PASS', catalog.plugins.length, 'signed independent packages; visual/EQ/lyric module separation, selected resources, immutable font/theme reuse and no retired category bundles')
