const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const ts = require('typescript')
const root = path.resolve(__dirname, '../..')
const transform = file => ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
  fileName: file,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText
const source = transform('src/core/version.ts')
const policy = transform('src/utils/update-policy.js')
const publicConfig = { exports: {} }
vm.runInNewContext(transform('src/config/publicServices.js'), publicConfig)

function setup({ code = 72076, active = 'active', failure = false, cached = null, enabled = true } = {}) {
  let clock = new Date(2026, 11, 1, 12).getTime()
  const calls = { network: 0, dialogs: 0, downloads: 0, installs: 0, cacheReads: 0, cancels: 0 }
  const openedUrls = []
  const listeners = [], intervals = [], values = new Map()
  const state = { showModal: false, versionInfo: { version: '1.8.87', versionCode: 72075, status: 'idle', isLatest: false, isUnknown: false, newVersion: null } }
  const app = { currentState: active, addEventListener: (_, fn) => listeners.push(fn) }
  const config = { setting: { 'version.autoCheckUpdate': true, 'common.isAgreePact': true } }
  const next = { version: '1.8.87', versionCode: code, desc: '更新播放体验', file: '', sha256: 'a'.repeat(64), bytes: 100, url: '' }
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [clock])) } static now() { return clock } }
  const services = enabled
    ? { ...publicConfig.exports, RELEASE_BASE: 'https://updates.example.invalid', RELEASE_UPDATES_ENABLED: true }
    : publicConfig.exports
  const policyModule = { exports: {}, Date: Clock, require: () => services }
  vm.runInNewContext(policy, policyModule)
  const rules = { ...policyModule.exports }
  const actions = { setVersionInfo: value => Object.assign(state.versionInfo, value), setVisibleModal: value => { state.showModal = value }, setProgress() {} }
  const transport = {
    getDownloadedUpdate: async () => { calls.cacheReads++; return cached },
    getVersionInfo: async () => { calls.network++; if (failure) throw Error('offline'); return next },
    downloadNewVersion: async (_, onProgress, onVerify) => { calls.downloads++; onProgress(100, 100); onVerify() },
    cancelDownloadUpdate: async () => { calls.cancels++ },
    updateApp: async () => { calls.installs++ },
  }
  const modules = {
    'react-native': { AppState: app, Linking: { async openURL(url) { openedUrls.push(url) } } },
    '@/config/publicServices': services,
    '@/utils/version': transport, '@/utils/update-policy': rules,
    '@/store/version/action': actions, '@/store/version/state': state, '@/store/setting/state': config,
    '@/plugins/storage': { getData: async key => values.get(key), saveData: async (key, value) => values.set(key, JSON.parse(JSON.stringify(value))) },
    '@/navigation': { showVersionModal: () => { calls.dialogs++ } },
    'react-native-navigation': { Navigation: { dismissOverlay: async () => {} } },
    '@/utils/tools': { toast() {} },
  }
  const updateModule = { exports: {}, Date: Clock, setInterval: fn => intervals.push(fn),
    require: name => { if (!(name in modules)) throw Error(name); return modules[name] } }
  vm.runInNewContext(source, updateModule)
  return { api: updateModule.exports, rules, calls, state, next, config, values, openedUrls,
    advance: ms => { clock += ms }, fail: value => { failure = value },
    foreground: () => { app.currentState = 'active'; listeners.forEach(fn => fn('active')) },
    tick: () => intervals.forEach(fn => fn()),
  }
}
const settle = async () => { for (let n = 0; n < 20; n++) await new Promise(setImmediate) }

function findButton(node) {
  if (node?.type === 'Button') return node
  const children = node?.props?.children
  if (!children) return undefined
  return [children].flat().map(findButton).find(Boolean)
}

function tapVersionPage(api) {
  const makeElement = (type, props) => ({ type, props })
  const modules = {
    react: { memo: component => component },
    'react/jsx-runtime': { jsx: makeElement, jsxs: makeElement },
    'react-native': { View: 'View' },
    '../components/Section': 'Section',
    '../components/Button': 'Button',
    '@/components/common/Text': 'Text',
    '@/store/version/hook': { useVersionInfo: () => ({ version: '1.8.87', versionCode: 72081 }) },
    '@/core/version': api,
  }
  const context = { exports: {}, require: name => { if (!(name in modules)) throw Error(name); return modules[name] } }
  vm.runInNewContext(transform('src/screens/Home/Views/Setting/settings/Version.tsx'), context)
  const button = findButton(context.exports.default())
  assert.ok(button)
  assert.equal(button.props.children, '打开 GitHub Releases')
  button.props.onPress()
}

function tapAboutLinks() {
  const makeElement = (type, props) => ({ type, props })
  const opened = []
  let acknowledgement
  const modules = {
    react: { memo: component => component },
    'react/jsx-runtime': { jsx: makeElement, jsxs: makeElement },
    'react-native': { View: 'View', TouchableOpacity: 'Link' },
    '../components/Section': 'Section',
    '@/components/common/Text': 'Text',
    '@/config/publicServices': publicConfig.exports,
    '@/store/version/hook': { useVersionInfo: () => ({ version: '1.8.87', versionCode: 72084 }) },
    '@/store/theme/hook': { useTheme: () => ({ 'c-primary': '#fff', 'c-primary-font': '#fff' }) },
    '@/utils/tools': { createStyle: styles => styles, openUrl: async url => { opened.push(url) } },
    '@/lang': { useI18n: () => () => '关于应用' },
    '@/theme/design': { DESIGN: {} },
  }
  const context = { exports: {}, require: name => { if (!(name in modules)) throw Error(name); return modules[name] } }
  vm.runInNewContext(transform('src/screens/Home/Views/Setting/settings/About.tsx'), context)

  function visit(node) {
    if (!node?.props) return
    if (node.props.accessibilityRole === 'link') node.props.onPress()
    if (node.props.children === '感谢 Gitee 协作开发者 @🥀⃟自渡ꦻ。') acknowledgement = node.props
    for (const child of [node.props.children].flat()) visit(child)
  }
  visit(context.exports.default())
  assert.ok(acknowledgement)
  assert.equal(acknowledgement.style.includeFontPadding, true)
  assert.equal(acknowledgement.style.lineHeight, undefined)
  assert.equal(acknowledgement.numberOfLines, undefined)
  assert.deepEqual(opened, [
    'https://github.com/carlito12345/lx-netease-music-mobile/releases',
    'https://gitee.com/carlito12345/lx-music-downloads',
    'https://github.com/carlito12345/lx-netease-music-mobile',
    'https://github.com/carlito12345/lx-netease-music-mobile/blob/main/NOTICE',
    'https://github.com/carlito12345/lx-netease-music-mobile/tree/main/plugins',
    'https://gitee.com/carlito12345/lx-music-plugins',
    'https://github.com/wordshub/free-font',
    'https://github.com/carlito12345/lx-netease-music-mobile/issues',
    'https://github.com/carlito12345/lx-netease-music-mobile/blob/main/SUPPORT.md',
  ])
}

function checkAboutViewport() {
  const makeElement = (type, props) => ({ type, props })
  const playerClearanceContext = {}
  let clearance = 0
  const modules = {
    react: {
      forwardRef: render => props => render(props, null),
      useContext: context => { assert.equal(context, playerClearanceContext); return clearance },
      useImperativeHandle: () => {},
      useMemo: render => render(),
      useState: value => [value, () => {}],
    },
    'react/jsx-runtime': { jsx: makeElement, jsxs: makeElement },
    'react-native': { ScrollView: 'ScrollView' },
    '@/theme/auralis': { AURALIS: { gutter: 22.5 }, PlayerClearance: playerClearanceContext },
    './components/Section': { SettingSectionTitles: { Provider: 'SectionTitles' } },
  }
  for (const name of ['Basic', 'Player', 'LyricDesktop', 'Search', 'List', 'Sync', 'Download', 'Backup', 'Other', 'Version', 'About']) {
    modules[`./settings/${name}`] = name
  }
  const context = {
    exports: {},
    global: { lx: { settingActiveId: 'about' } },
    require: name => { if (!(name in modules)) throw Error(name); return modules[name] },
  }
  vm.runInNewContext(transform('src/screens/Home/Views/Setting/Main.tsx'), context)
  for (const layout of [{ auralis: true, clearance: 136 }, { auralis: false, clearance: 172 }, { auralis: true, clearance: 16 }]) {
    clearance = layout.clearance
    const viewport = context.exports.AdvancedSettingsPage({ auralis: layout.auralis })
    assert.equal(viewport.type, 'ScrollView')
    assert.equal(viewport.props.style.marginBottom, clearance)
    assert.equal(viewport.props.contentContainerStyle?.paddingBottom, undefined)
    const settings = viewport.props.children.type(viewport.props.children.props)
    assert.equal((layout.auralis ? settings.props.children : settings).type, 'About')
  }
}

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

  assert.equal(publicConfig.exports.RELEASE_UPDATES_ENABLED, false)
  const publicEdition = setup({ enabled: false })
  publicEdition.state.versionInfo.newVersion = publicEdition.next
  publicEdition.api.startVersionChecks()
  publicEdition.foreground()
  publicEdition.tick()
  publicEdition.api.showModal()
  await publicEdition.api.checkUpdate()
  publicEdition.api.downloadUpdate()
  await publicEdition.api.cancelUpdate()
  await publicEdition.api.installUpdate()
  await settle()
  assert.deepEqual(publicEdition.calls, { network: 0, dialogs: 0, downloads: 0, installs: 0, cacheReads: 0, cancels: 0 })
  assert.deepEqual(publicEdition.openedUrls, [])
  tapVersionPage(publicEdition.api)
  assert.deepEqual(publicEdition.openedUrls, ['https://github.com/carlito12345/lx-netease-music-mobile/releases'])
  tapAboutLinks()
  checkAboutViewport()
  console.log('GitHub Releases 跳转、关于页链接、自动更新策略和旧版机型选择检查通过。')
})().catch(error => { console.error(error); process.exitCode = 1 })
