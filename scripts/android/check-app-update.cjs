const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const babel = require('@babel/core')
const root = path.resolve(__dirname, '../..')
const transform = file => babel.transformSync(fs.readFileSync(path.join(root, file), 'utf8'), {
  filename: file, configFile: false, babelrc: false,
  plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'],
}).code
const source = transform('src/core/version.ts')
const policy = transform('src/utils/update-policy.js')

function setup({ code = 72076, active = 'active', failure = false, cached = null } = {}) {
  let clock = new Date(2026, 11, 1, 12).getTime()
  const calls = { network: 0, dialogs: 0, downloads: 0, installs: 0 }, listeners = [], intervals = [], values = new Map()
  const state = { showModal: false, versionInfo: { version: '1.8.87', versionCode: 72075, status: 'idle', isLatest: false, isUnknown: false, newVersion: null } }
  const app = { currentState: active, addEventListener: (_, fn) => listeners.push(fn) }
  const config = { setting: { 'version.autoCheckUpdate': true, 'common.isAgreePact': true } }
  const next = { version: '1.8.87', versionCode: code, desc: '更新播放体验', file: '', sha256: 'a'.repeat(64), bytes: 100, url: '' }
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [clock])) } static now() { return clock } }
  const context = vm.createContext({ exports: {}, Date: Clock, setInterval: fn => intervals.push(fn) })
  vm.runInContext(policy, context)
  const rules = { ...context.exports }
  const actions = { setVersionInfo: value => Object.assign(state.versionInfo, value), setVisibleModal: value => { state.showModal = value }, setProgress() {} }
  const transport = {
    getDownloadedUpdate: async () => cached,
    getVersionInfo: async () => { calls.network++; if (failure) throw Error('offline'); return next },
    downloadNewVersion: async (_, onProgress, onVerify) => { calls.downloads++; onProgress(100, 100); onVerify() },
    cancelDownloadUpdate: async () => {},
    updateApp: async () => { calls.installs++ },
  }
  const modules = {
    'react-native': { AppState: app },
    '@/utils/version': transport, '@/utils/update-policy': rules,
    '@/store/version/action': actions, '@/store/version/state': state, '@/store/setting/state': config,
    '@/plugins/storage': { getData: async key => values.get(key), saveData: async (key, value) => values.set(key, JSON.parse(JSON.stringify(value))) },
    '@/navigation': { showVersionModal: () => { calls.dialogs++ } },
    'react-native-navigation': { Navigation: { dismissOverlay: async () => {} } }, '@/utils/tools': { toast() {} },
  }
  context.exports = {}
  context.require = name => { if (!(name in modules)) throw Error(name); return modules[name] }
  vm.runInContext(source, context)
  return { api: context.exports, rules, calls, state, next, config, values,
    advance: ms => { clock += ms }, fail: value => { failure = value },
    foreground: () => { app.currentState = 'active'; listeners.forEach(fn => fn('active')) },
    tick: () => intervals.forEach(fn => fn()),
  }
}
const settle = async () => { for (let n = 0; n < 20; n++) await new Promise(setImmediate) }

;(async () => {
  const t = setup(), p = t.rules
  const arm = p.releaseVariant(['arm64-v8a'], 29), compat = p.releaseVariant(['arm64-v8a'], 28)
  assert.equal(compat.manifest, 'android9')
  assert.equal(p.releaseVariant(['x86_64', 'arm64-v8a'], 30).manifest, 'x86_64')
  const data = { version: '1.8.87', versionCode: 72076, file: 'LX-Music-1.8.87-72076-arm64-v8a-r8-aes.apk', sha256: 'a'.repeat(64), bytes: 100 }
  assert.equal(p.releaseInfo(data, arm).url, p.RELEASE_BASE + '/72076/' + data.file)
  for (const invalid of [{ ...data, file: '../app.apk' }, { ...data, sha256: '' }, { ...data, versionCode: 72076.1 }, { ...data, bytes: 101 * 1024 * 1024 }]) assert.throws(() => p.releaseInfo(invalid, arm))
  assert.throws(() => p.releaseInfo(data, compat))
  assert.equal(p.newerRelease(72075, data), true)
  assert.equal(p.newerRelease(72076, data), false)
  t.api.startVersionChecks(); await settle()
  assert.equal(t.calls.network, 1); assert.equal(t.calls.dialogs, 1); assert.equal(t.calls.downloads, 0)
  t.api.hideModal('test'); t.foreground(); t.tick(); await settle()
  assert.equal(t.calls.network, 1); assert.equal(t.calls.dialogs, 1)
  t.advance(24 * 60 * 60 * 1000); t.tick(); await settle()
  assert.equal(t.calls.network, 2); assert.equal(t.calls.dialogs, 2)
  t.api.downloadUpdate(); await settle()
  assert.equal(t.calls.downloads, 1); assert.equal(t.calls.installs, 0); assert.equal(t.state.versionInfo.status, 'downloaded')
  await t.api.checkUpdate(true)
  assert.equal(t.state.versionInfo.status, 'downloaded')
  await t.api.installUpdate(); assert.equal(t.calls.installs, 1)

  const latest = setup({ code: 72075 })
  latest.api.startVersionChecks(); await settle()
  assert.equal(latest.calls.dialogs, 0); assert.equal(latest.state.versionInfo.isLatest, true)
  const offline = setup({ failure: true })
  offline.api.startVersionChecks(); await settle(); offline.foreground(); await settle()
  assert.equal(offline.calls.dialogs, 0); assert.equal(offline.calls.network, 1)
  offline.fail(false); offline.advance(16 * 60 * 1000); offline.foreground(); await settle()
  assert.equal(offline.calls.dialogs, 1)
  const background = setup({ active: 'background' })
  background.api.startVersionChecks(); await settle()
  assert.equal(background.calls.dialogs, 0)
  background.foreground(); await settle()
  assert.equal(background.calls.network, 1); assert.equal(background.calls.dialogs, 1)
  const disabled = setup(); disabled.config.setting['version.autoCheckUpdate'] = false
  disabled.api.startVersionChecks(); await settle()
  assert.equal(disabled.calls.network, 0)
  await disabled.api.checkUpdate()
  assert.equal(disabled.calls.network, 1)
  console.log('每日检查、构建号、升级提示、手动下载与安装、断网恢复和机型选择均通过。')
})().catch(error => { console.error(error); process.exitCode = 1 })
