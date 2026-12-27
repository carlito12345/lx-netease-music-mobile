const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const accounts = new Map(), imported = [], requests = []
const listState = { userList: [] }
let loggedIn = true, menu = { activeAccountHeaderRenderer: { accountName: { simpleText: 'Cabin' } } }
let anonymous = false, rejectHash = false, clockGate, clockStarted
let youtubeAudioAvailable = false, youtubeAudioCalls = 0, youtubeAudioRefresh = false
let musicSearchCalls = 0, musicSearchRows = []
let sourceBudgetExpired = false
const playlistId = '0123456789012345678901', trackId = '1123456789012345678901'
const ytPlaylist = id => ({ musicTwoRowItemRenderer: { title: { runs: [{ text: 'Playlist ' + id }] }, navigationEndpoint: { browseEndpoint: { browseId: 'VL' + id } } } })
const ytTrack = (id, name, isPlayable = true) => ({ musicResponsiveListItemRenderer: {
  playlistItemData: { videoId: id }, flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: name }] } } },
    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Artist' }] } } }], isPlayable,
  fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: { runs: [{ text: '3:00' }] } } }],
} })
function reply(data, status = 200) { return { status, body: JSON.stringify(data) } }
const bridge = {
  async searchYouTubeMusic(query, cookie) {
    musicSearchCalls++
    assert.ok(query.includes('Artist') || query.includes('Eason Chan'))
    assert.ok(cookie.includes('SAPISID=test-sapisid')); assert.equal(cookie.includes('sp_dc='), false)
    return musicSearchRows
  },
  async resolveYouTubeAudio(id, cookie, refresh) {
    youtubeAudioCalls++; youtubeAudioRefresh = refresh
    assert.match(id, /^[\w-]{11}$/); assert.ok(cookie.includes('SAPISID=test-sapisid'))
    if (!youtubeAudioAvailable) throw Error('fixture YouTube unavailable')
    return { url: 'https://rr1---sn-fixture.googlevideo.com/videoplayback?itag=140', userAgent: 'native-audio-agent', duration: 180, expiresAt: Date.now() + 300000 }
  },
  async readMusicAccount(provider) { return accounts.get(provider) ?? null },
  async saveMusicAccount(provider, value) { accounts.set(provider, value) },
  async webMusicCookies() { return '' },
  async webMusicTotp(secret, seconds) { assert.equal(secret, 'JBSWY3DPEHPK3PXP'); assert.ok(seconds > 1e9); return '123456' },
  async requestWebMusicAccount(address, raw, headers) {
    const url = new URL(address), body = raw ? JSON.parse(raw) : undefined
    requests.push({ url, body, headers })
    if (url.hostname === 'gist.githubusercontent.com') {
      assert.equal(headers.Cookie, undefined); assert.equal(headers.Authorization, undefined)
      return reply([{ s: 'JBSWY3DPEHPK3PXP', v: 61 }])
    }
    if (url.hostname === 'raw.githubusercontent.com') {
      assert.equal(headers.Cookie, undefined); assert.equal(headers.Authorization, undefined)
      return { status: 200, body: '"profileAttributes" to "' + 'b'.repeat(64) + '"' }
    }
    if (url.pathname === '/api/server-time') {
      clockStarted?.()
      if (clockGate) await clockGate
      return reply({ serverTime: Math.floor(Date.now() / 1000) })
    }
    if (url.pathname === '/api/token') {
      assert.equal(headers.Cookie, 'sp_dc=test-session; sp_key=test-key')
      assert.equal(url.searchParams.get('totpVer'), '61')
      return reply({ isAnonymous: anonymous, accessToken: 'test-access', accessTokenExpirationTimestampMs: Date.now() + 3600000 })
    }
    if (url.hostname === 'api-partner.spotify.com') {
      assert.equal(headers.Authorization, 'Bearer test-access'); assert.equal(headers.Cookie, undefined)
      if (body.operationName === 'profileAttributes') {
        if (rejectHash) { rejectHash = false; return reply({ errors: [{ message: 'PersistedQueryNotFound' }] }) }
        return reply({ data: { me: { profile: { uri: 'spotify:user:cabin', name: 'Cabin' } } } })
      }
      if (body.operationName === 'libraryV3') return reply({ data: { me: { libraryV3: {
        totalCount: 2, items: body.variables.offset ? [{ item: { _uri: 'spotify:playlist:' + playlistId, data: { __typename: 'Playlist', name: 'Duplicate' } } }]
          : [{ item: { _uri: 'spotify:playlist:' + playlistId, data: { __typename: 'Playlist', name: 'Road' } } }],
      } } } })
      if (body.operationName === 'fetchPlaylist') return reply({ data: { playlistV2: { content: { totalCount: 2, items: [
        { itemV2: { _uri: 'spotify:track:' + trackId, data: { name: 'Track', artists: { items: [{ profile: { name: 'Artist' } }] }, duration: { totalMilliseconds: 180000 } } } },
        { itemV2: { _uri: 'spotify:episode:episode', data: { name: 'Podcast' } } },
      ] } } } })
      assert.fail('Unexpected Spotify operation')
    }
    assert.equal(url.hostname, 'music.youtube.com')
    if (url.pathname === '/') return { status: 200, body: JSON.stringify({ LOGGED_IN: loggedIn, INNERTUBE_API_KEY: 'test-key', INNERTUBE_CLIENT_VERSION: '1.20261119', SESSION_INDEX: '1', USER_SESSION_ID: 'account-id' }) }
    assert.equal(headers.Cookie.includes('SAPISID=test-sapisid'), true)
    assert.match(headers.Authorization, /^SAPISIDHASH \d+_[a-f0-9]{40}$/)
    assert.equal(headers['X-Goog-AuthUser'], '1')
    if (url.pathname.endsWith('/account/account_menu')) return reply(menu)
    if (body.browseId === 'FEmusic_liked_playlists') return reply({ contents: { items: [ytPlaylist('PLone')], continuations: [{ nextContinuationData: { continuation: 'page-two' } }] } })
    if (body.continuation === 'page-two') return reply({ continuationContents: { items: [ytPlaylist('PLtwo'), ytPlaylist('PLone')] } })
    if (body.browseId === 'VLPLone') return reply({ contents: { items: [ytTrack('abcdefghijk', 'Road'), ytTrack('lmnopqrstuv', 'Private', false)] } })
    assert.fail('Unexpected YouTube browse')
  },
}
const cache = new Map()
const mocks = {
  'react-native-background-timer': { __esModule: true, default: {
    setTimeout: (callback, delay) => setTimeout(callback, sourceBudgetExpired ? 0 : delay), clearTimeout,
  } },
  'react-native': { NativeModules: { CryptoModule: bridge } },
  '@/core/list': {
    async createList(list) { listState.userList.push({ id: list.id }); imported.push(list) },
    async overwriteListMusics(id, list) { imported.push({ id, list }) },
  },
  '@/store/list/state': { default: listState, __esModule: true },
  '@/utils/common': { formatPlayTime: seconds => '3:00' },
  '@/utils/nativeModules/crypto': { hashSHA1: async value => createHash('sha1').update(value).digest('hex') },
}
function load(name, parent = root + '/src/core/entry.ts') {
  if (mocks[name]) return mocks[name]
  const base = name.startsWith('@/') ? path.resolve(root, 'src', name.slice(2)) : path.resolve(path.dirname(parent), name)
  const resolved = base + (fs.existsSync(base + '.ts') ? '.ts' : '.js')
  if (cache.has(resolved)) return cache.get(resolved)
  const mod = { exports: {} }; cache.set(resolved, mod.exports)
  const js = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: id => load(id, resolved), URL, console, Date, setTimeout, clearTimeout, setImmediate, AbortController, fetch }, { filename: resolved })
  return mod.exports
}

async function main() {
  const web = load('./webMusicAccount'), platform = load('./platformAccounts')
  for (const host of ['accounts.youtube.com', 'myaccount.google.com', 'accounts.google.com', 'music.youtube.com']) {
    assert.equal(web.isWebMusicLoginUrl('https://' + host + '/accounts/SetSID', 'youtube'), true)
  }
  for (const address of ['https://google.com.evil.test/', 'https://notgoogle.com/', 'https://youtube.com@evil.test/',
    'https://open.spotify.com/', 'intent://music.youtube.com/', 'http://accounts.google.com/']) {
    assert.equal(web.isWebMusicLoginUrl(address, 'youtube'), false)
  }
  assert.equal(web.hasYouTubeLoginCookies('SID=only'), false)
  assert.equal(web.hasYouTubeLoginCookies('__Secure-3PAPISID=ready'), true)
  for (const url of ['https://accounts.google.com/a', 'https://accounts.spotify.com/login', 'https://music.youtube.com/', 'https://www.facebook.com/login/', 'https://m.facebook.com/login/']) assert.equal(web.isWebMusicLoginUrl(url), true)
  for (const url of ['http://accounts.google.com/', 'https://accounts.google.com.evil.test/', 'https://www.facebook.com.evil.test/login/', 'https://evil.test/@accounts.google.com', 'https://accounts.google.com:444/', 'javascript:alert(1)', 'file:///sdcard/a']) assert.equal(web.isWebMusicLoginUrl(url), false)
  assert.throws(() => web.cookieValues('SAPISID=a\r\nAuthorization: b'))
  assert.throws(() => web.cookieValues('x'.repeat(32769)))
  const yt = load('./youtubeWebAccount')
  const cookie = 'SAPISID=test-sapisid; SID=test-sid; unwanted=discard'
  const session = await yt.verifyYouTubeWebLogin(cookie)
  assert.equal(session.user.name, 'Cabin'); assert.equal(session.context.authUser, '1'); assert.equal(session.cookie.includes('unwanted'), false)
  menu = { accounts: [{ accountItemRenderer: { accountName: { simpleText: 'Wrong' } } }, { accountItemRenderer: { accountName: { simpleText: 'Other' } } }] }
  await assert.rejects(yt.verifyYouTubeWebLogin(cookie), /当前 Google 账号/)
  menu.accounts[1].accountItemRenderer.isSelected = true
  assert.equal((await yt.verifyYouTubeWebLogin(cookie)).user.name, 'Other')
  loggedIn = false; await assert.rejects(yt.verifyYouTubeWebLogin(cookie), platform.PlatformAuthError); loggedIn = true
  await platform.savePlatformAccount('youtube', session)
  const playlists = await yt.listYouTubeWebPlaylists()
  assert.equal(playlists.map(p => p.id).join(','), 'PLone,PLtwo')
  const tracks = await yt.listYouTubeWebTracks(playlists[0])
  assert.equal(tracks.length, 1); assert.equal(tracks[0].name, 'Road'); assert.equal(tracks[0].artist, 'Artist')
  const before = requests.length
  await platform.savePlatformPlaylist('youtube', session.user.id, playlists[0], tracks)
  await platform.savePlatformPlaylist('youtube', session.user.id, playlists[0], tracks)
  assert.equal(requests.length, before, 'Import must not resolve audio for every track')
  assert.equal(imported[0].id, imported[1].id); assert.equal(listState.userList.length, 1)
  assert.equal(imported[0].list[0].meta.platformTrack.provider, 'youtube'); assert.equal(imported[0].list[0].meta.filePath, '')
  await assert.rejects(platform.collectPages(async () => ({ items: [], next: 'repeat' })), /分页未读取完整/)
  console.log('PASS official login URL and cookie boundaries; real YouTube account selection, ordered pagination, private-track filtering and metadata-only idempotent import')

  const spotify = load('./spotifyAccount')
  await assert.rejects(spotify.verifySpotifyWebLogin(''), platform.PlatformAuthError)
  anonymous = true; await assert.rejects(spotify.verifySpotifyWebLogin('sp_dc=test-session; sp_key=test-key'), platform.PlatformAuthError); anonymous = false
  rejectHash = true
  const connected = await spotify.verifySpotifyWebLogin('sp_dc=test-session; sp_key=test-key; unrelated=discard')
  assert.equal(connected.user.id, 'cabin'); assert.equal(connected.cookie.includes('unrelated'), false)
  assert.equal(requests.filter(r => r.url.hostname === 'raw.githubusercontent.com').length, 1)
  await platform.savePlatformAccount('spotify', connected)
  const lists = await spotify.spotifyLibrary.playlists(); assert.equal(lists.length, 1)
  const songs = await spotify.spotifyLibrary.tracks(lists[0]); assert.equal(songs.length, 1); assert.equal(songs[0].duration, 180)
  await platform.savePlatformPlaylist('spotify', connected.user.id, lists[0], songs)
  assert.equal(imported.at(-1).list[0].meta.platformTrack.provider, 'spotify')
  // Exercise the real player dispatch with the imported metadata, not a second resolver implementation.
  let matches = [{ id: 'wy__matched', source: 'wy', name: 'Track', singer: 'Artist' }], streamUnavailable = false, pendingStream
  const noFile = () => assert.fail('Foreign account metadata reached a device-file or direct provider-stream path')
  const forbidden = { getMusicUrl: noFile, getPicUrl: noFile, getLyricInfo: noFile }
  mocks['./fs'] = { existsFile: noFile }
  mocks['@/utils/music'] = load('../utils/music')
  mocks['./online'] = forbidden; mocks['./download'] = forbidden
  mocks['./local'] = { ...forbidden, getLyricInfo: async options => { assert.equal(options.skipFileLyric, true); return { lyric: 'matched lyric' } } }
  mocks['@/core/oneDrive/music'] = forbidden; mocks['@/core/subsonic'] = {}; mocks['@/core/qishui'] = {}
  mocks['@/utils/data'] = { getMusicUrl: async () => '' }
  mocks['@/store/setting/state'] = { default: { setting: {} }, __esModule: true }
  mocks['./utils'] = { getOtherSource: async track => { assert.ok(track.meta.platformTrack); return matches },
    getOnlineOtherSourceMusicUrl: async options => { assert.equal(options.musicInfos[0].source, 'wy'); if (pendingStream) { await pendingStream; options.onToggleSource(options.musicInfos[0]) } if (streamUnavailable) throw Error('LX stream unavailable'); return { url: 'https://lx-source.test/audio.mp3' } } }
  mocks['@/core/music/utils'] = { getPlayQuality: () => '128k' }
  mocks['@/core/youtubeAudio'] = load('./youtubeAudio')
  mocks['@/store/download/state'] = { default: { tasks: [] }, __esModule: true }; mocks['@/utils/fs'] = { existsFile: noFile }
  const player = load('./music/index'), offline = load('./player/offlineAudio')
  for (const track of [imported[0].list[0], imported.at(-1).list[0]]) {
    assert.equal(await mocks['@/utils/music'].getLocalFilePath(track), '')
    assert.equal(offline.isDeviceTrack(track), false); assert.equal(await offline.findOfflineAudio(track), null)
    assert.equal(await player.getMusicUrl({ musicInfo: track }), 'https://lx-source.test/audio.mp3')
    assert.equal(await player.getPicPath({ musicInfo: track }), track.meta.picUrl ?? '')
    assert.equal((await player.getLyricInfo({ musicInfo: track })).lyric, 'matched lyric')
  }
  matches = []
  await assert.rejects(player.getMusicUrl({ musicInfo: imported.at(-1).list[0] }), /Spotify.*匹配音源/)
  const audio = load('./youtubeAudio'), audioCallsBefore = youtubeAudioCalls
  youtubeAudioAvailable = true
  const direct = await player.getMusicUrl({ musicInfo: imported[0].list[0], isRefresh: true })
  assert.match(direct, /^https:\/\/rr1---sn-fixture\.googlevideo\.com\//)
  assert.equal(youtubeAudioCalls, audioCallsBefore + 1); assert.equal(youtubeAudioRefresh, true)
  assert.equal(audio.getYouTubeAudioHeaders(direct)['User-Agent'], 'native-audio-agent')
  assert.equal(audio.getYouTubeAudioHeaders(direct).Cookie, undefined)
  assert.equal(audio.getYouTubeAudioHeaders('https://evil.test/videoplayback'), undefined)
  matches = [{ id: 'wy__matched', source: 'wy', name: 'Track', singer: 'Artist' }]
  assert.equal(await player.getMusicUrl({ musicInfo: imported[0].list[0], excludedUrl: direct, isRefresh: true }), 'https://lx-source.test/audio.mp3')
  assert.equal(youtubeAudioCalls, audioCallsBefore + 1, 'Media3 loading failure must use LX fallback instead of retrying the same original channel')
  matches = []
  await assert.rejects(player.getMusicUrl({ musicInfo: imported.at(-1).list[0] }), /Spotify.*匹配音源/)
  assert.equal(youtubeAudioCalls, audioCallsBefore + 1, 'Spotify must not resolve unverified or missing music matches')
  const spotifyTrack = imported.at(-1).list[0]
  const matchingSong = { id: 'abcdefghijk', name: spotifyTrack.name, singer: spotifyTrack.singer, duration: 180 }
  musicSearchRows = [matchingSong]
  assert.match(await player.getMusicUrl({ musicInfo: spotifyTrack, isRefresh: true }), /googlevideo\.com/)
  assert.equal(youtubeAudioRefresh, true)
  for (const change of [{ name: spotifyTrack.name + ' (Live)' }, { singer: 'Other Artist' }, { duration: 30 }]) {
    musicSearchRows = [{ ...matchingSong, ...change }]
    await assert.rejects(player.getMusicUrl({ musicInfo: spotifyTrack }), /Spotify.*匹配音源/)
  }
  musicSearchRows = [matchingSong]
  matches = [{ id: 'wy__matched', source: 'wy', name: 'Track', singer: 'Artist' }]; streamUnavailable = true
  assert.match(await player.getMusicUrl({ musicInfo: spotifyTrack }), /googlevideo\.com/)
  streamUnavailable = false
  sourceBudgetExpired = true
  let releaseStream, toggles = 0
  pendingStream = new Promise(resolve => { releaseStream = resolve })
  assert.match(await player.getMusicUrl({ musicInfo: spotifyTrack, onToggleSource: () => { toggles++ } }), /googlevideo\.com/)
  assert.equal(toggles, 1)
  releaseStream(); await new Promise(resolve => setImmediate(resolve))
  assert.equal(toggles, 1, 'Late LX completion must not change the status of successful backup playback')
  pendingStream = undefined; sourceBudgetExpired = false
  const searchesBefore = musicSearchCalls
  assert.equal(await player.getMusicUrl({ musicInfo: spotifyTrack, excludedUrl: direct }), 'https://lx-source.test/audio.mp3')
  assert.equal(musicSearchCalls, searchesBefore, 'A rejected backup media URL must return to LX, not loop through the same channel')
  const eason = { ...spotifyTrack, name: '怪物', singer: 'Eason Chan', interval: '3:12' }
  musicSearchRows = [{ id: 'b7WWNBIJaKM', name: '怪物', singer: 'Eason Chan', duration: 195 },
    { id: 'badlive00001', name: '怪物 (Live)', singer: 'Eason Chan', duration: 194 },
    { id: 'other000001', name: '怪物', singer: 'YOASOBI', duration: 195 }]
  matches = []
  assert.match(await player.getMusicUrl({ musicInfo: eason }), /googlevideo\.com/)
  youtubeAudioAvailable = false
  await assert.rejects(player.getMusicUrl({ musicInfo: imported[0].list[0] }), audio.YouTubeAudioUnavailable)
  console.log('PASS Spotify player falls back from empty LX search or unavailable LX stream to verified YouTube Music song metadata; wrong artists, Live versions, previews and failed-media loops rejected')
  console.log('PASS actual reported 怪物 / Eason Chan matches a full-length song without Spotify cookies reaching the audio catalog')
  console.log('PASS actual player still prefers original YouTube audio with refresh and scoped media headers, and falls back to LX on failure')
  console.log('PASS actual LX player dispatch resolves imported YouTube/Spotify metadata through LX sources, avoids device-file IO, and reports an unavailable match')
  await platform.savePlatformAccount('spotify', { ...connected, expiresAt: 0 })
  const started = new Promise(resolve => { clockStarted = resolve })
  let release; clockGate = new Promise(resolve => { release = resolve })
  const count = requests.filter(r => r.url.pathname === '/api/token').length
  const pending = [spotify.spotifyLibrary.playlists(), spotify.spotifyLibrary.playlists()]
  await started
  await spotify.spotifyLibrary.logout()
  release(); await Promise.all(pending)
  assert.equal(accounts.get('spotify'), null, 'Logout must survive a late token refresh')
  assert.equal(requests.filter(r => r.url.pathname === '/api/token').length, count + 1, 'Concurrent refreshes must share one exchange')
  console.log('PASS Spotify anonymous rejection, authenticated identity, public hash refresh without credentials, library/track pagination, source import and logout during shared refresh')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
