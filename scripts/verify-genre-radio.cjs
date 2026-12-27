const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict')
const babel = require('@babel/core')
function load(file, mocks) {
  const source = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    filename: file, configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'],
  }).code
  const module = { exports: {} }
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, { Promise, Date, console })(name => {
    if (name in mocks) return mocks[name]
    if (name.startsWith('@babel/runtime/')) return require(name)
    return {}
  }, module, module.exports)
  return module.exports
}
async function main() {
  let empty = false, shuffled = 0
  const calls = [], old = id => ({ source: 'kg', songmid: id, name: '歌曲' + id })
  const providers = Object.fromEntries(['kw', 'kg', 'tx', 'wy', 'mg', 'git'].map(id => ['./' + id, { __esModule: true, default: { musicSearch: { search: async (query, page, limit) => {
    calls.push({ id, query, page, limit })
    if (id === 'wy') throw new Error('provider unavailable')
    if (id === 'tx') return new Promise(() => {})
    return { list: id === 'kg' && !empty ? (page === 1 ? [old('1'), old('1'), old('2'), old('blocked')] : [old('2'), old('3')]) : [], allPage: empty ? 0 : id === 'kg' ? 2 : 0 }
  } } } }]))
  const sdk = load('src/utils/musicSdk/index.js', {
    ...providers, '@/core/music/sourceAvailability': { isMusicSourceEnabled: id => id !== 'kw' },
    'react-native-background-timer': { __esModule: true, default: { setTimeout: fn => setTimeout(fn, 10), clearTimeout } },
  })
  const { createGenreFeed } = load('src/core/player/genreRadio.ts', {
    '@/utils/musicSdk': sdk,
    '@/utils': { toNewMusicInfo: value => ({ ...value, id: value.source + '_' + value.songmid, meta: { songId: value.songmid } }) },
    '@/utils/common': { arrShuffle: values => { shuffled++; return values.reverse() } },
  })
  let tracks = [{ id: 'previous' }], writes = 0
  const listState = { tempListMeta: { id: 'previous-queue' } }, playerState = { playInfo: { playerListId: 'temp' } }
  const radio = load('src/core/player/qishuiRadio.ts', {
    '@/config/constant': { LIST_IDS: { TEMP: 'temp' } }, '@/core/dislikeList': { hasDislike: track => track.id === 'kg_blocked' },
    '@/store/list/state': { __esModule: true, default: listState }, '@/store/player/state': { __esModule: true, default: playerState },
    '@/utils/listManage': { getListMusicSync: () => tracks },
    '@/core/list': { setTempList: async (id, rows) => { writes++; listState.tempListMeta.id = id; tracks = rows }, addListMusics: async (_, rows) => { tracks.push(...rows) } },
  })
  const feed = createGenreFeed('粤语')
  assert.equal(await radio.startRadioQueue('粤语', feed, () => true), true)
  assert.equal(tracks.map(track => track.id).join(','), 'kg_2,kg_1')
  assert.equal(calls.some(call => call.id === 'kw'), false)
  assert(calls.every(call => call.query === '粤语' && call.page === 1 && call.limit === 20))
  const current = radio.activeQishuiRadio('temp')
  assert.equal((await radio.nextQishuiRadioTrack(current, 1)).id, 'kg_3')
  assert.equal(tracks.map(track => track.id).join(','), 'kg_2,kg_1,kg_3')
  assert.equal(calls.filter(call => call.id === 'kg').map(call => call.page).join(','), '1,2')
  assert.equal(shuffled, 2)
  const exhaustedCalls = calls.length
  assert.equal((await feed()).length, 0); assert.equal(calls.length, exhaustedCalls)
  empty = true
  await assert.rejects(radio.startRadioQueue('华语', createGenreFeed('华语'), () => true), /暂时没有返回/)
  assert.equal(writes, 1); assert.equal(tracks.length, 3)
  const offline = load('src/core/player/genreRadio.ts', { '@/utils/musicSdk': { searchMusic: async () => [] } })
  await assert.rejects(radio.startRadioQueue('粤语', offline.createGenreFeed('粤语'), () => true), /检查网络/)
  assert.equal(writes, 1)
  assert.equal(await radio.startRadioQueue('已离开页面', async () => [{ id: 'cancelled' }], () => false), false)
  assert.equal(writes, 1)
  let release
  const stale = radio.startRadioQueue('旧请求', () => new Promise(resolve => { release = resolve }), () => true)
  assert.equal(await radio.startRadioQueue('新请求', async () => [{ id: 'new' }], () => true), true)
  release([{ id: 'old' }]); assert.equal(await stale, false)
  assert.equal(tracks[0].id, 'new'); assert.equal(writes, 2)
  await sdk.searchMusic({ name: '普通搜索', singer: '', source: 'local', limit: 5, timeoutMs: 20 })
  assert(calls.filter(call => call.query === '普通搜索').every(call => call.page === 1))
  console.log('PASS: enabled providers, timeout isolation, shuffled pages, queue deduplication, dislikes, exhaustion, empty/cancelled/stale requests, default search page')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
