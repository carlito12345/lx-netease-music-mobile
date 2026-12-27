const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

function load(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
  const exports = {}
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  vm.runInNewContext(outputText, { exports, require(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`)
    return dependencies[name]
  } }, { timeout: 2000 })
  return exports
}

async function main() {
  const defaults = load('src/config/defaultSetting.ts').default
  const migrate = load('src/config/migrateSetting.ts', {
    '@/utils': { compareVer: (a, b) => String(a).localeCompare(b, undefined, { numeric: true }) },
  }).default
  assert.equal(defaults.version, '2.1')
  assert.equal(defaults['player.isEnableAudioOffload'], false)
  const stored = { version: '2.0', 'player.isEnableAudioOffload': true, 'player.volume': 0.7 }
  assert.equal(migrate(stored)['player.isEnableAudioOffload'], false)
  assert.equal(stored['player.isEnableAudioOffload'], true)
  assert.equal(migrate({ version: '2.1', 'player.isEnableAudioOffload': true })['player.isEnableAudioOffload'], true)
  const writes = []
  const settings = load('src/config/setting.ts', {
    '@/config/constant': { storageDataPrefix: { setting: 'setting' }, storageDataPrefixOld: { setting: 'legacy' } },
    '@/config/defaultSetting': { default: defaults },
    '@/plugins/storage': { getData: async key => key === 'setting' ? stored : null, saveData: async (...args) => writes.push(args), removeData: async () => {} },
    './migrateSetting': { default: migrate },
    '@/store/setting/state': { default: { setting: defaults } },
    './migrate': { migrateMetaData: async () => {}, migrateListData: async () => {} },
    '@/utils/tools': { exitApp() { throw Error('Unexpected exit') }, tipDialog: async () => {} },
  })
  const initialized = (await settings.initSetting()).setting
  assert.equal(initialized.version, '2.1')
  assert.equal(initialized['player.isEnableAudioOffload'], false)
  assert.equal(initialized['player.volume'], 0.7)
  assert.equal(writes.length, 1)
  console.log('PASS upstream offload default and one-time migration through the actual normal startup path; later user choice and other settings preserved')

  const requests = []
  let missing = false
  const sdk = load('src/utils/musicSdk/kg/songList.js', {
    '../../request': { httpFetch: (url, options) => {
      const query = new URL(url)
      requests.push({ query, options })
      return { promise: Promise.resolve({ body: missing ? {} : { data: { info: [Number(query.searchParams.get('page'))] } } }) }
    } },
    '../../index': { decodeName: value => value, dateFormat: String, formatPlayCount: String },
    './vendors/infSign.min': { default() {} },
    './util': { signatureParams: () => 'test-signature' },
    './quality_detail': { filterData: value => value },
  }).default
  assert.equal(Array.from(await sdk.createGetListDetail2Task('collection', 650)).join(','), '1,2,3')
  assert.equal(requests.length, 3)
  assert.ok(requests.every(({ query }) => query.pathname === '/v2/get_other_list_file' && query.searchParams.get('pagesize') === '300'))
  requests.length = 0
  assert.equal((await sdk.createGetListDetail2Task('empty', 0)).length, 0)
  assert.equal((await sdk.createGetListDetail2Task('negative', -1)).length, 0)
  assert.equal(requests.length, 0)
  await sdk.createGetListDetail2Task('small', 150)
  assert.equal(requests[0].query.searchParams.get('pagesize'), '150')
  requests.length = 0
  missing = true
  await assert.rejects(sdk.getSongListDetailByGlobalSpecialId('missing', 1), /failed/)
  assert.equal(requests.length, 2)
  console.log('PASS upstream Kugou collection endpoint, stable pagination beyond 600 songs, empty lists and bounded retries')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
