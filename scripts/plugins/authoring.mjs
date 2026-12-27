import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { readKeys, pack, unpack } from './lxpack.mjs'

const [command, input, secretFile, output] = process.argv.slice(2)
if (!output || !['seal', 'open'].includes(command)) throw new Error('Usage: authoring.mjs seal|open PRIVATE_INPUT PRIVATE_KEYS OUTPUT')
const keys = readKeys(secretFile)
if (command === 'seal') {
  const groups = JSON.parse(fs.readFileSync(path.join(input, 'runtime-groups.json')))
  const files = { 'runtime-groups.json': Buffer.from(JSON.stringify(groups, null, 2)) }
  for (const name of Object.values(groups).flat()) {
    assert(/^src\/[A-Za-z0-9_\-/]+\.tsx$/.test(name) && !name.split('/').includes('..'))
    files[name] = fs.readFileSync(path.join(input, name))
  }
  const version = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url))).versionCode
  const bytes = pack({ id: 'authoring.ui-source', kind: 'visual', name: 'Private plugin authoring source', version,
    descriptor: { sdk: 1, kind: 'visual', role: 'authoring' }, files }, keys)
  unpack(bytes, keys)
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, bytes)
  console.log('Sealed fifteen source modules; no publisher keys in archive')
} else {
  assert(!fs.existsSync(output) || !fs.readdirSync(output).length, 'Use an empty private output directory')
  const { manifest, files } = unpack(fs.readFileSync(input), keys)
  assert.equal(manifest.id, 'authoring.ui-source')
  for (const [name, data] of files) {
    if (name === 'plugin.json') continue
    assert(name === 'runtime-groups.json' || /^src\/[A-Za-z0-9_\-/]+\.tsx$/.test(name))
    const target = path.join(output, name)
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data)
  }
  console.log('Restored private authoring inputs; keep this directory outside public repositories and host source')
}
