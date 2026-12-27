const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), crypto = require('node:crypto')
const babel = require('@babel/core'), assert = require('node:assert/strict')
const timer = { setTimeout, clearTimeout }
function load(file, mocks = {}) {
  const source = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    filename: file, configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'],
  }).code
  const module = { exports: {} }
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, { setTimeout, clearTimeout, Promise, Date, URL, console, global: { state_event: { on() {} } } })(name => {
    if (name in mocks) return mocks[name]
    if (name.startsWith('@babel/runtime/')) return require(name)
    if (name === 'react-native-background-timer') return { __esModule: true, default: timer }
    return {}
  }, module, module.exports)
  return module.exports
}
async function main() {
  const { wordSpans } = load('plugins/wordTiming.ts')
  const words = wordSpans('[00:02.00]<0,600>你好<600,900>世界', '你好世界', 2100, 2000, 4000)
  assert.equal(JSON.stringify(words), JSON.stringify([{ from: 0, to: 2, start: 2000, end: 2600 }, { from: 2, to: 4, start: 2600, end: 3500 }]))
  const repeated = wordSpans('[00:02]<0,800>你好\n[01:02]<0,800>你好', '你好', 62500, 62000, 64000)
  assert.equal(repeated[0].start, 62000)
  const plain = wordSpans('', '没有逐字时间', 2300, 2000, 5000)
  assert.equal(plain.length, 1); assert.equal(plain[0].end, 5000)
  const calls = []
  const account = load('src/core/music/accountPlayback.ts', {
    '@/core/qqMusicAccount': { getQQMusicAccountStream: async (_, quality) => { calls.push(quality); return quality === '320k' ? 'https://audio.example/song.mp3' : null } },
    '@/core/kugouAccount': { getKugouAccountStream: async () => null },
  })
  assert.equal(await account.resolveAccountPlayback({ source: 'tx' }, 'hires', true), 'https://audio.example/song.mp3')
  assert.equal(calls.join(','), 'flac,320k')
  calls.length = 0; await account.resolveAccountPlayback({ source: 'tx' }, 'hires', false); assert.equal(calls.join(','), 'hires')
  let hits = 0
  const music = { source: 'wy', name: '同一首歌', singer: '同一个歌手', meta: { songId: 1 } }
  const lyrics = load('src/core/music/multiPlatformLyric.ts', {
    '@/utils/musicSdk': { __esModule: true, default: { wy: { getLyric: () => ({ promise: Promise.resolve({ lyric: '[00:01]第一句' }) }) },
      tx: { getLyric: () => { hits++; return { promise: Promise.resolve({ lyric: '[00:01]第一句', lxlyric: '[00:01]<0,500>第一句', tlyric: '[00:01]First line' }) } } } } },
    '@/utils': { toOldMusicInfo: value => value }, './utils': { getOtherSource: async () => [{ ...music, source: 'tx' }] }, './lrclib': { matchLrcLib: async () => null },
  })
  const best = await lyrics.bestPlatformLyric(music, false)
  assert.equal(best.provider, 'tx'); assert.equal(hits, 1)
  await lyrics.bestPlatformLyric(music, false, best); assert.equal(hits, 1)
  let qrCalls = 0, revision = 0, status = 1, responseCode = 200
  const bodian = load('src/core/bodianAccount.ts', {
    'react-native': { NativeModules: { CryptoModule: { requestBodian: async url => {
      qrCalls++; return { status: 200, body: JSON.stringify({ code: responseCode, data: url.includes('qrCodeStatus') ? { status } : { qrCode: 'offline-check' } }) }
    } } } },
    'react-native-quick-md5': { stringMd5: text => crypto.createHash('md5').update(text).digest('hex') },
    '@/plugins/storage': { getData: async () => 'a'.repeat(32), saveData: async () => {} }, '@/utils/common': { formatPlayTime: String },
    './platformAccounts': { field: value => value == null ? '' : String(value), platformAccountRevision: () => revision, PlatformAuthError: Error, readPlatformAccount: async () => ({ id: '1', token: 'owned-test', device: 'a'.repeat(32) }) },
  })
  const qr = await bodian.startBodianLogin(); assert(qr.url.includes('pageName=login_pc'))
  assert.equal((await bodian.pollBodianLogin(qr.ticket)).status, 'waiting')
  revision++; const before = qrCalls
  assert.equal((await bodian.pollBodianLogin(qr.ticket)).status, 'expired'); assert.equal(qrCalls, before)
  responseCode = 20018; await assert.rejects(bodian.getBodianStream({ meta: { platformTrack: { id: '1' } } }), error => error instanceof bodian.BodianAudioUnavailable)
  const rawStops = ['#398FFE', '#7F50F3', '#E6529F', '#F66941']
  const ink = load('src/screens/PlayDetail/lyricAppearance.ts', {
    '@/plugins/features': { pluginData: () => ({ palettes: [{ id: 'prism-pop', colors: rawStops }] }) },
  })
  const stops = ink.lyricGradientStops({ background: '#f5f6f8', text: '#171e29', gold: '#896016' }, 'prism-pop', true)
  assert.equal(stops.length, 4); assert(stops.every(color => ink.lyricContrast(color, '#f5f6f8') >= 4.5))
  assert.equal(ink.lyricSegmentStops(stops, undefined, [stops[0], stops[3]]), stops)
  const endpoints = [stops[0], stops[3]], middle = ink.lyricMix(...endpoints, .5)
  const left = ink.lyricSegmentStops(stops, [endpoints[0], middle], endpoints), right = ink.lyricSegmentStops(stops, [middle, endpoints[1]], endpoints)
  assert.equal(left.at(-1), right[0])
  const text = { render: props => props }, input = { render: props => props }
  const ui = load('src/theme/interfaceFont.ts', {
    react: { useSyncExternalStore: (_, get) => get() },
    'react-native': { Text: text, TextInput: input, AppState: { addEventListener() {} } },
    '@/store/setting/state': { __esModule: true, default: { setting: { 'ui.font': 'source-han' } } },
    '@/plugins/features': { installedPlugin: () => ({ directory: '/owned/font', descriptor: { family: 'LXSourceHanSansCN' } }), loadPluginFont: async () => {}, subscribePlugins() {} },
  })
  ui.startInterfaceFont(); await Promise.resolve(); await Promise.resolve()
  assert.equal(text.render({ style: { fontSize: 17 } }).style[0].fontFamily, 'LXSourceHanSansCN')
  assert.equal(text.render({ style: { fontFamily: 'MaterialIcons' } }).style[1].fontFamily, 'MaterialIcons')
  console.log('PASS: repeated-line word timing, plain lyric timing, permitted quality fallback, multi-provider word lyric selection, cancelled Bodian QR session')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
