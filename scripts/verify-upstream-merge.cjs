const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function loadLocalMusic(overrides = {}) {
  const dependencies = {
    '@/core/list': {},
    '@/core/common': {},
    '@/store/setting/state': { setting: {} },
    '@/utils/tools': {},
    '@/utils': { formatPlayTime2: seconds => String(seconds) },
    '@/utils/fs': { readDir: async () => [] },
    '@/utils/localMediaMetadata': { readMetadata: async () => null, readPic: async () => '' },
    ...overrides,
  }
  const exports = {}
  const source = fs.readFileSync(path.join(__dirname, '../src/core/localMusic.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
  vm.runInNewContext(outputText, { exports, require: name => {
    assert.ok(name in dependencies, `Unexpected dependency ${name}`)
    return dependencies[name]
  } })
  return exports
}

test('upstream scan APIs coexist with the fork playlist scanner', () => {
  const api = loadLocalMusic()
  for (const name of ['startScan', 'getFolderPath', 'setFolderPath', 'getListId', 'getScanResult', 'scanLocalMusic', 'getLocalMusicScanKey']) {
    assert.equal(typeof api[name], 'function', name)
  }
})

test('scan deduplicates overlapping directories, excludes incomplete downloads, and tolerates broken tags', async () => {
  const visited = []
  const file = (name, parent = '/music') => ({ name, path: `${parent}/${name}`, isFile: true, lastModified: 1 })
  const directories = {
    '/music': [{ name: 'sub', path: '/music/sub', isDirectory: true }, file('ready.flac'), file('incomplete.mp3'), file('notes.txt')],
    '/music/sub': [file('broken.mp3', '/music/sub')],
  }
  const api = loadLocalMusic({
    '@/utils/fs': { readDir: async dir => { visited.push(dir); return directories[dir] } },
    '@/utils/localMediaMetadata': {
      readMetadata: async file => { if (file.includes('broken')) throw Error('Bad tag'); return { name: 'Ready', bitrate: 900, interval: 120, ext: 'flac' } },
      readPic: async () => { throw Error('No embedded cover') },
    },
  })
  const { entries, errors } = await api.scanLocalMusic(['/music/', '/music/sub', '/music'], new Set(['/music/incomplete.mp3']))
  assert.equal(entries.length, 2)
  assert.equal(new Set(visited).size, visited.length)
  assert.equal(errors.length, 0)
  const broken = entries.find(entry => entry.musicInfo.name === 'broken')
  assert.equal(broken.musicInfo.source, 'local')
  assert.equal(broken.musicInfo.meta.filePath, '/music/sub/broken.mp3')
  assert.equal(broken.bitrate, 0)
  assert.equal(broken.musicInfo.meta.picUrl, '')
})

test('scan cancellation stops I/O and inaccessible directories are reported', async () => {
  let reads = 0
  const api = loadLocalMusic({ '@/utils/fs': { readDir: async () => { reads++; throw Error('Denied') } } })
  const cancelled = await api.scanLocalMusic(['/private'], new Set(), () => true)
  assert.equal(reads, 0)
  assert.equal(cancelled.entries.length, 0)
  const denied = await api.scanLocalMusic(['/private'], new Set())
  assert.equal(denied.errors[0], '/private')
})

test('local library invalidates on completed local downloads, not remote progress', () => {
  const { getLocalMusicScanKey: key } = loadLocalMusic()
  const local = { filePath: '/music/a.mp3', status: 'downloading' }
  const remote = { filePath: '/remote/b.mp3', target: 'webdav', status: 'downloading' }
  const before = key(['/music'], [local, remote])
  assert.equal(before, key(['/music'], [{ ...local, progress: 50 }, { ...remote, status: 'completed' }]))
  assert.notEqual(before, key(['/music'], [{ ...local, status: 'completed' }, remote]))
})

test('folder configuration recovers from invalid JSON and preserves content URIs', () => {
  const { parseLocalPaths, normalizeLocalPath } = loadLocalMusic()
  assert.equal(parseLocalPaths('{broken').length, 0)
  assert.equal(parseLocalPaths('null').length, 0)
  const paths = parseLocalPaths('["/music/", "/music", 3, "", "content://provider/tree/a/"]')
  assert.equal(paths.length, 2)
  assert.equal(paths[0], '/music')
  assert.equal(paths[1], 'content://provider/tree/a/')
  assert.equal(normalizeLocalPath('/'), '/')
})
