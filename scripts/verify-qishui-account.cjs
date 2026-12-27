const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')

const source = readFileSync(join(__dirname, '../src/core/qishui.ts'), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const sourceLabels = { exports: {}, require: name => { assert.equal(name, '@/utils/music'); return { isRetiredMusicFreeTrack: () => false } } }
const labelSource = readFileSync(join(__dirname, '../src/screens/Home/Auralis/sources.ts'), 'utf8')
runInNewContext(ts.transpileModule(labelSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, sourceLabels)
const { getQishuiSourceLabel, SOURCE_NAMES } = sourceLabels.exports
const md5 = value => createHash('md5').update(value).digest('hex')
const userId = '7330012381767123456'
const songId = '7440012381767123456'
const publicPlaylist = { id: '7096700219496368135', title: '汽水推荐歌单' }
const webCover = { urls: ['https://p3-luna.douyinpic.com/img/'], uri: 'tos-cn-v-123/cover', template_prefix: 'tplv-luna' }
const carCover = { ...webCover, uri: 'tos-cn-i-123/car-cover' }
const webCoverUrl = 'https://p3-luna.douyinpic.com/img/tos-cn-v-123/cover~tplv-luna-resize:480:480.image'
const carCoverUrl = 'https://p3-luna.douyinpic.com/img/tos-cn-i-123/car-cover~tplv-luna-image.image'
const key = 'key-a'
let credential
let status = 'new'
let nextCursor = 'next'
let renewalCount = 0
let catalogCount = 0
let lyricRequests = 0
let lyricContent = '[1234,800]<0,350,0>测<350,450,0>试'
let feedPage = 0
let rejectedTicket
let badCollection = false
let renewBlocked = false
let now = Date.now()
let webPlayer
let mediaMode = 'catalog'
let signedMediaRequests = 0
let catalogMediaRequests = 0
class TestDate extends Date {
  static now() { return now }
}
const removedKeys = []
const bridge = {
  async requestQishui(address, body, headers) {
    const url = new URL(address)
    const input = body && headers['Content-Type'] === 'application/json' ? JSON.parse(body) : undefined
    const reply = (data, guard) => ({ status: 200, body: JSON.stringify({ data }), guard })
    if (url.hostname === 'api.qishui.com') {
      assert.equal(body, null)
      assert.deepEqual(Object.keys(headers), [])
      if (url.pathname === '/luna/h5/track_v2') {
        assert.ok([songId, '1'].includes(url.searchParams.get('track_id')))
        lyricRequests++
        await new Promise(setImmediate)
        return reply({ lyric: { content: lyricContent }, track: { album: { url_cover: webCover } }, ...(webPlayer ? { track_player: webPlayer } : {}) })
      }
      if (url.pathname === '/luna/playlist/detail') {
        assert.equal(url.searchParams.get('playlist_id'), publicPlaylist.id)
        const cursor = url.searchParams.get('cursor')
        assert.ok(cursor === '0' || cursor === 'next' || cursor === 'end')
        if (cursor === 'end') return reply({ playlist: publicPlaylist, next_cursor: 'end' })
        return reply({ playlist: publicPlaylist, next_cursor: cursor === '0' ? 'next' : 'end', media_resources: cursor === '0' ? [
          { type: 'track', entity: { track_wrapper: { track: { id: songId, name: '公开歌单歌曲', album: { url_cover: webCover } } } } },
        ] : [{ type: 'track', entity: { track: { id: 'second', name: '下一页' } } }] })
      }
      assert.equal(url.searchParams.get('q'), '汽水')
      const isTrack = url.pathname === '/luna/search/track'
      return reply({ result_groups: [{
        id: isTrack ? 'tracks' : 'playlists', has_more: true, next_cursor: '20',
        data: [{ entity: isTrack ? { track: { id: songId, name: '搜索结果', artists: [{ name: '歌手' }], album: { url_cover: webCover } } } : { playlist: publicPlaylist } }],
      }] })
    }
    if (url.hostname === 'beta-luna.douyin.com') {
      assert.equal(url.pathname, '/luna/discover/mix')
      assert.deepEqual(Object.keys(headers), ['Content-Type'])
      return reply({ inner_block: [{ resources: [{ entity: { playlist: publicPlaylist } }] }] })
    }
    if (url.hostname === 'vod-luna.douyin.com') {
      assert.equal(body, null)
      assert.deepEqual(Object.keys(headers), [])
      return reply({ Result: { Data: { PlayInfoList: [
        { MainPlayUrl: 'https://audio.douyinvod.com/protected.m4a', EncryptionMethod: 'aes', PlayAuthID: 'protected' },
        { MainPlayUrl: 'https://audio.douyinvod.com/standard.m4a', Encrypt: '0', EncryptionMethod: '' },
      ] } } })
    }
    switch (url.pathname) {
      case '/oauth/get_qrcode/':
        assert.equal(url.hostname, 'open.douyin.com')
        return reply({ token: 'token', qrcode: 'aW1hZ2U=' })
      case '/oauth/check_qrcode/':
        assert.equal(url.searchParams.get('token'), 'token')
        return reply({ status, code: 'code' })
      case '/api/luna/v1/platform/access/code/get/':
        assert.equal(url.hostname, 'open.qishui.com')
        assert.equal(url.searchParams.get('auth_code'), 'code')
        return reply({ access_code: 'access', open_id: 'openid', expires_time: 6000 })
      case '/api/luna/v1/platform/access/code/refresh/':
        assert.equal(url.hostname, 'open.qishui.com')
        assert.equal(url.searchParams.get('access_code'), renewalCount ? `renewed-${renewalCount}` : 'access')
        if (renewBlocked) return { status: 200, body: '{"err_no":28001007}' }
        return reply({ access_code: `renewed-${++renewalCount}`, expires_time: 6000 })
      case '/api/luna/v1/platform/client/token/get/':
        assert.equal(url.hostname, 'open.qishui.com')
        assert.equal(url.searchParams.get('trigger_type'), 'cold_start')
        return reply({ client_token: `catalog-${++catalogCount}` })
      case '/passport/open/get_access_ticket/':
        assert.equal(url.hostname, 'open-client.douyin.com')
        if (new URLSearchParams(body).get('access_code').startsWith('renewed-')) {
          assert.equal(headers['bd-ticket-guard-client-cert'], 'cert')
        } else {
          assert.equal(headers['bd-ticket-guard-client-csr'], 'csr')
        }
        return reply({}, Buffer.from(JSON.stringify({ ticket: `ticket-${renewalCount}`, ts_sign: 'ts', client_cert: 'cert' })).toString('base64'))
      default:
        assert.equal(url.hostname, 'open.douyin.com')
    }
    const token = headers['access-token']
    const usingCatalog = token.startsWith('catalog-')
    if (usingCatalog) {
      assert.equal(headers['bd-ticket-guard-client-data'], undefined)
      if (token === 'catalog-1') return { status: 200, body: '{"err_no":28001008}' }
      if (input.playlist_id === '2') return { status: 403 }
    } else {
      assert.equal(JSON.parse(Buffer.from(headers['bd-ticket-guard-client-data'], 'base64')).req_sign, 'signature')
      if (token === rejectedTicket) return { status: 200, body: '{"err_no":28001008}' }
      assert.equal(token, `ticket-${renewalCount}`)
    }
    switch (url.pathname) {
      case '/api/luna/v1/platform/me/info/':
        return { status: 200, body: `{"data":{"my_info":{"id":${userId},"nickname":"Test account"}}}` }
      case '/api/luna/v1/platform/me/playlist/':
        assert.equal(input.common_params.user_id, userId)
        assert.equal(input.item_types, undefined)
        return reply({ playlist_list: [
          { base_info: { id: '3', title: '自建' } },
          { playlist: { base_info: { id: '1', title: '我喜欢的音乐', type: 1, owner_id: userId } } },
        ] })
      case '/api/luna/v1/platform/me/collection/mixed/':
        if (badCollection) return reply({})
        return reply({ mixed_collections: [{ playlist: { base_info: { id: '1' } } }, { playlist: { base_info: { id: '2', title: '收藏' } } }] })
      case '/api/luna/v1/platform/feed/mode/':
        assert.equal(usingCatalog, true)
        return reply({ feed_mode_block: [{ feed_mode: [{ entity: { feed_mode: { text: '通勤', scene_mode: { scene_mode_id: 7 } } } }] }] })
      case '/api/luna/v1/platform/feed/song-tab/':
        assert.equal(usingCatalog, true)
        assert.equal(input.is_first_request, feedPage === 0)
        assert.equal(input.feed_preference.scene_mode_id, 7)
        assert.equal(input.feed_preference.current_mode_request_count, ++feedPage)
        return reply({
          items: [{ type: 'track', entity: { media: { track_entity: {
            base_info: { id: String(feedPage), name: '推荐曲目' }, display_info: { cover_url: carCover },
            related_info: { album_link: { name: '专辑' }, artist_links: [{ name: '汽水歌手' }] },
          } } } }],
          has_more: feedPage === 1,
        })
      case '/api/luna/v1/platform/media/mget/':
        if (usingCatalog) catalogMediaRequests++
        else signedMediaRequests++
        if (mediaMode === 'empty' || (!usingCatalog && mediaMode === 'catalog')) return reply({ media_list: [{ media_id: input.media_list[0].id, track_entity: {} }] })
        return reply({ media_list: [{ media_id: input.media_list[0].id, track_entity: {
          player_info: { full: { video_model_info: {
            video_model: { video_list: [{ main_url: 'https://audio.douyinvod.com/inline.m4a', encrypt_info: { encrypt: true } }] },
            url_player_info: 'https://vod-luna.douyin.com/?mode=metadata',
          } } },
        } }] })
      case '/api/luna/v1/platform/playlist/detail/':
        if (input.playlist_id === publicPlaylist.id) {
          assert.equal(usingCatalog, true)
          return reply({ playlist: publicPlaylist, media_entities: [
            { track_entity: { base_info: { id: songId, name: '公开歌单歌曲' } } },
          ] })
        }
        if (input.playlist_id === '2') {
          assert.equal(usingCatalog, false)
          return reply({ media_entities: [] })
        }
        assert.equal(usingCatalog, true)
        assert.equal(input.playlist_id, '1')
        assert.equal(input.owner_id, userId)
        assert.equal(input.type, 1)
        if (input.cursor === '') return reply({
          media_list: [{ track_entity: { base_info: { id: songId, name: '第一首', duration: 180000 }, display_info: { cover_url: carCover } } }],
          has_more: true, next_cursor: nextCursor,
        })
        return reply({ media_entities: [{ track_entity: { base_info: { id: 'second', name: '第二首' } } }] })
      default:
        assert.fail(`Unexpected endpoint ${url.pathname}`)
    }
  },
  async createQishuiTicket() { return { key, device: '8330012381767123456', csr: 'csr' } },
  async signQishuiTicket(id, content) {
    assert.equal(id, key)
    assert.match(content, /^ticket=ticket-\d+&path=\/api\/luna\/v1\/platform\/.+&timestamp=\d+$/)
    return 'signature'
  },
  async removeQishuiTicket(id) { removedKeys.push(id) },
  async readQishuiAccount() { return credential },
  async saveQishuiAccount(value) { credential = value },
}
const exportsObject = {}
const modules = {
  buffer: { Buffer },
  'react-native': { NativeModules: { CryptoModule: bridge } },
  'react-native-quick-md5': { stringMd5: md5 },
  '@/utils/common': { formatPlayTime: String },
}
runInNewContext(compiled, { exports: exportsObject, require: name => modules[name], Date: TestDate })
const qishui = exportsObject

async function verifyLyrics(track) {
  const beforeRequests = lyricRequests
  const load = (path, mocks) => {
    const source = readFileSync(join(__dirname, '..', path), 'utf8')
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
    const exports = {}
    runInNewContext(code, { exports, require: name => mocks[name], Buffer })
    return exports
  }
  const krc = load('src/utils/musicSdk/kg/lyric.js', { '../../index': { decodeName: value => value } })
  let raw = { lyric: '[00:02.000]跨源旧缓存' }
  let edited
  const local = load('src/core/music/local.ts', {
    '@/store/setting/state': { default: { setting: { 'player.lyrics.multiPlatform': false } } },
    '@/core/qishui': qishui,
    '@/utils/musicSdk/kg/lyric': krc,
    '@/utils/data': {
      async getPlayerLyric() { return { ...(edited ?? raw), rawlrcInfo: raw } },
      async saveLyric(_, info) { raw = info },
    },
    './utils': {
      buildLyricInfo: async info => ({ ...info, rawlrcInfo: info.rawlrcInfo ?? info }),
      existTimeExp: /\[\d{1,2}:.*\d{1,4}\]/,
      getOtherSource: async () => [],
    },
    './lrclib': { matchLrcLib: async () => ({ lyric: '[00:03.000]其他来源' }) },
    './localLyricOptions': { getLocalLyricOptions: async () => ({ offset: 0 }) },
  })
  const params = { musicInfo: track, isRefresh: false, skipFileLyric: true }
  assert.equal(await local.getPicUrl(params), carCoverUrl)
  const [info, recoveredCover] = await Promise.all([
    local.getLyricInfo(params), local.getPicUrl({ ...params, musicInfo: { ...track, meta: { ...track.meta, picUrl: undefined } } }),
  ])
  assert.equal(recoveredCover, webCoverUrl)
  assert.equal(info.lyric, '[00:01.234]测试')
  assert.equal(info.lxlyric, '[00:01.234]<0,350>测<350,450>试')
  assert.equal(raw.provider, 'qishui')
  assert.equal((await local.getLyricInfo(params)).lxlyric, info.lxlyric)
  assert.equal(lyricRequests, beforeRequests + 1)
  edited = { lyric: '[00:01.000]手动编辑' }
  assert.equal((await local.getLyricInfo(params)).lyric, edited.lyric)
  assert.equal(lyricRequests, beforeRequests + 1)
  lyricContent = ''
  assert.equal((await local.getLyricInfo({ ...params, isRefresh: true })).lyric, '[00:03.000]其他来源')
}

async function verifyRadioQueue() {
  const queueSource = readFileSync(join(__dirname, '../src/core/player/qishuiRadio.ts'), 'utf8')
  const queueCode = ts.transpileModule(queueSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports = {}
  const listState = { tempListMeta: { id: '' } }
  const playerState = { playInfo: { playerListId: 'temp' } }
  let tracks = []
  let appended = 0
  let unblock
  const late = new Promise(resolve => { unblock = resolve })
  const pages = [[{ id: 'first' }], [{ id: 'first' }, { id: 'second' }], late]
  const mocks = {
    '@/config/constant': { LIST_IDS: { TEMP: 'temp' } },
    '@/core/dislikeList': { hasDislike: () => false },
    '@/core/list': {
      async setTempList(id, list) { listState.tempListMeta = { id }; tracks = [...list] },
      async addListMusics(_, list) { appended++; tracks.push(...list) },
    },
    '@/core/qishui': { async openQishuiFeed() { return async () => pages.shift() } },
    '@/store/list/state': { default: listState },
    '@/store/player/state': { default: playerState },
    '@/utils/listManage': { getListMusicSync: () => tracks },
  }
  runInNewContext(queueCode, { exports, require: name => mocks[name] })
  assert.equal(await exports.startQishuiRadioQueue(null, () => true), true)
  const radio = exports.activeQishuiRadio('temp')
  const next = await Promise.all([exports.nextQishuiRadioTrack(radio, 0), exports.nextQishuiRadioTrack(radio, 0)])
  assert.deepEqual(next.map(track => track.id), ['second', 'second'])
  assert.equal(appended, 1)
  const oldPage = exports.nextQishuiRadioTrack(radio, 1)
  listState.tempListMeta.id = 'another-playlist'
  unblock([{ id: 'late' }])
  assert.equal(await oldPage, undefined)
  assert.equal(appended, 1)
}

async function verify() {
  assert.equal(await qishui.getQishuiUser(), null)
  const qr = await qishui.startQishuiQr()
  assert.match(qr.image, /^data:image\/png;base64,/)
  assert.equal(await qishui.pollQishuiQr(qr, () => true), 'waiting')
  status = 'scanned'
  assert.equal(await qishui.pollQishuiQr(qr, () => true), 'scanned')
  status = 'confirmed'
  let activeChecks = 0
  assert.equal(await qishui.pollQishuiQr(qr, () => ++activeChecks < 3), 'expired')
  assert.equal(credential, undefined)
  assert.deepEqual(removedKeys, [key])
  assert.equal(await qishui.pollQishuiQr(qr, () => true), 'confirmed')
  assert.equal((await qishui.getQishuiUser()).id, userId)
  rejectedTicket = 'ticket-0'
  const { accountId, lists } = await qishui.listQishuiPlaylists()
  assert.equal(accountId, userId)
  assert.equal(renewalCount, 1)
  assert.equal(JSON.parse(credential).accessCode, 'renewed-1')
  assert.equal(lists.length, 3)
  assert.equal(lists[0].name, '我喜欢的音乐')
  const result = await qishui.getQishuiPlaylist(accountId, lists[0])
  assert.equal(catalogCount, 2)
  assert.equal(renewalCount, 1)
  assert.equal(result.tracks.length, 2)
  assert.equal(result.tracks[0].meta.songId, songId)
  assert.equal(result.tracks[0].meta.picUrl, carCoverUrl)
  assert.equal(result.tracks[0].meta.qishui.accountId, userId)
  assert.equal(result.tracks[0].interval, '180')
  assert.equal(getQishuiSourceLabel(JSON.parse(JSON.stringify(result.tracks[0]))), '汽水音乐')
  assert.equal(getQishuiSourceLabel({ source: 'local', meta: { filePath: '/Music/example.mp3' } }), undefined)
  assert.equal(SOURCE_NAMES.local, '本地音乐')
  const songs = await qishui.searchQishui('汽水', 'track')
  assert.equal(songs.tracks[0].id, result.tracks[0].id)
  assert.equal(songs.tracks[0].singer, '歌手')
  assert.equal(songs.tracks[0].meta.picUrl, webCoverUrl)
  assert.equal(songs.cursor, '20')
  const playlists = await qishui.searchQishui('汽水', 'playlist')
  assert.equal(playlists.lists[0].id, publicPlaylist.id)
  assert.equal((await qishui.getQishuiRecommendations())[0].name, publicPlaylist.title)
  const publicDetail = await qishui.getQishuiPublicPlaylist({ id: publicPlaylist.id, name: '分享歌单', cover: '' })
  assert.equal(publicDetail.name, publicPlaylist.title)
  assert.equal(publicDetail.tracks[0].id, result.tracks[0].id)
  assert.equal(publicDetail.tracks[0].meta.picUrl, webCoverUrl)
  assert.equal(publicDetail.tracks[1].name, '下一页')
  assert.equal(qishui.parseQishuiPlaylistId(`分享 https://music.douyin.com/qishui/share/playlist?playlist_id=${publicPlaylist.id}&from=app`), publicPlaylist.id)
  assert.equal(qishui.parseQishuiPlaylistId(`https://example.com/?playlist_id=${publicPlaylist.id}`), '')
  assert.equal((await qishui.getQishuiRadioModes())[0].id, 7)
  const feed = await qishui.openQishuiFeed(7)
  const firstRadioTrack = (await feed())[0]
  assert.equal(firstRadioTrack.meta.songId, '1')
  assert.equal(firstRadioTrack.singer, '汽水歌手')
  assert.equal(firstRadioTrack.meta.picUrl, carCoverUrl)
  assert.equal(getQishuiSourceLabel(firstRadioTrack), '汽水音乐')
  assert.equal(await qishui.getQishuiStream(firstRadioTrack), 'https://audio.douyinvod.com/standard.m4a')
  assert.equal((await feed())[0].meta.songId, '2')
  assert.equal((await feed()).length, 0)
  assert.equal(feedPage, 2)
  const completeTrack = { ...result.tracks[0], interval: '04:00' }
  mediaMode = 'signed'
  const beforeWeb = lyricRequests
  const beforeCatalog = catalogMediaRequests
  const beforeSigned = signedMediaRequests
  assert.equal(await qishui.getQishuiStream(completeTrack), 'https://audio.douyinvod.com/standard.m4a')
  assert.equal(lyricRequests, beforeWeb)
  assert.equal(catalogMediaRequests, beforeCatalog)
  assert.equal(signedMediaRequests, beforeSigned + 1)
  mediaMode = 'empty'
  webPlayer = { video_model: JSON.stringify({ video_duration: 240, video_list: [{ main_url: 'https://audio.douyinvod.com/web.m4a', encrypt_info: { encrypt: '0' }, gear_des_key: '' }] }) }
  assert.equal(await qishui.getQishuiStream(completeTrack), 'https://audio.douyinvod.com/web.m4a')
  webPlayer = { video_model: '{', url_player_info: 'https://vod-luna.douyin.com/?mode=metadata' }
  assert.equal(await qishui.getQishuiStream(completeTrack), 'https://audio.douyinvod.com/standard.m4a')
  webPlayer = { video_model: { video_duration: 240, video_list: [{ main_url: 'https://example.com/audio.m4a', backup_url: 'https://audio.douyinvod.com/backup.m4a' }] } }
  assert.equal(await qishui.getQishuiStream(completeTrack), 'https://audio.douyinvod.com/backup.m4a')
  webPlayer = { video_model: { video_duration: 240, video_list: [{ main_url: 'https://audio.douyinvod.com/protected.m4a', gear_des_key: 'protected' }] } }
  await assert.rejects(qishui.getQishuiStream(completeTrack), error => error instanceof qishui.QishuiAudioUnavailable)
  webPlayer = { video_model: { video_duration: 30, video_list: [{ main_url: 'https://audio.douyinvod.com/preview.m4a' }] } }
  await assert.rejects(qishui.getQishuiStream(completeTrack), error => error instanceof qishui.QishuiAudioUnavailable)
  assert.ok(credential)
  webPlayer = undefined
  mediaMode = 'catalog'
  const privateResult = await qishui.getQishuiPlaylist(accountId, lists.find(list => list.id === '2'))
  assert.equal(privateResult.tracks.length, 0)
  nextCursor = 'next'
  // Return a repeated nonempty cursor on the second page.
  const originalRequest = bridge.requestQishui
  bridge.requestQishui = async (address, body, headers) => {
    if (new URL(address).pathname.endsWith('/playlist/detail/') && JSON.parse(body).cursor === 'next') {
      return { status: 200, body: '{"data":{"media_entities":[],"has_more":true,"next_cursor":"next"}}' }
    }
    return originalRequest(address, body, headers)
  }
  await assert.rejects(qishui.getQishuiPlaylist(accountId, lists[0]), /分页未完成/)
  bridge.requestQishui = originalRequest
  now += 6000000
  badCollection = true
  const partial = await qishui.listQishuiPlaylists()
  assert.equal(renewalCount, 2)
  assert.equal(partial.lists.length, 2)
  assert.match(partial.failed[0], /收藏歌单读取失败/)
  badCollection = false
  rejectedTicket = 'ticket-2'
  renewBlocked = true
  await assert.rejects(qishui.listQishuiPlaylists(), error => error.needsLogin === true && /续签被拒绝/.test(error.message))
  assert.equal((await qishui.getQishuiUser()).id, userId)
  await qishui.logoutQishui()
  assert.equal(credential, null)
  assert.deepEqual(removedKeys, [key, key])
  await assert.rejects(qishui.getQishuiPlaylist(accountId, lists[0]), /请登录/)
  await verifyRadioQueue()
  await verifyLyrics(result.tracks[0])
  console.log('Qishui account, catalog, radio and source lyrics passed')
}

verify().catch(error => { console.error(error); process.exitCode = 1 })
