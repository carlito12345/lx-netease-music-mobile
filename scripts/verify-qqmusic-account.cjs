const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')

const source = readFileSync(join(__dirname, '../src/core/qqMusicAccount.ts'), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
let cookie = null
let authExpired = false
let collectedDown = false
const offsets = []
const track = { id: 11, mid: 'MusicMid', name: '测试歌曲', singer: [{ name: '歌手' }], album: { mid: 'AlbumMid', name: '专辑' }, interval: 180 }
const bridge = {
  async readQQMusicAccount() { return cookie },
  async saveQQMusicAccount(value) { cookie = value },
  async requestQQMusic(address, payload, credentials) {
    const url = new URL(address)
    const reply = data => ({ status: 200, body: JSON.stringify(data) })
    assert.match(credentials, /uin=o000123456/)
    assert.match(credentials, /qqmusic_key=example-key/)
    assert.doesNotMatch(credentials, /other_cookie/)
    if (authExpired) return reply({ code: 301 })
    if (url.pathname.endsWith('/fcg_user_created_diss')) return reply({ code: 0, data: { disslist: [
      { dirid: 201, dissid: 0, diss_name: '我喜欢的音乐' },
      { dirid: 203, dissid: 123, diss_name: '自建' },
    ] } })
    if (url.pathname.endsWith('/fcg_get_profile_order_asset.fcg')) {
      return collectedDown ? { status: 503 } : reply({ code: 0, data: { cdlist: [
        { dissid: 123, dissname: '重复' },
        { dissid: 456, dissname: '收藏' },
      ] } })
    }
    assert.equal(url.href, 'https://u.y.qq.com/cgi-bin/musicu.fcg')
    const body = JSON.parse(payload)
    assert.equal(body.comm.uin, '123456')
    assert.equal(body.comm.authst, 'example-key')
    assert.equal(body.playlist.method, 'CgiGetDiss')
    const params = body.playlist.param
    assert.equal(params.dirid, 201)
    assert.equal(params.disstid, 0)
    offsets.push(params.song_begin)
    return reply({ playlist: { code: 0, data: params.song_begin === 0
      ? { songlist: [track], total_song_num: 2 }
      : { songlist: [{ ...track, id: 12, mid: 'SecondMid', album: undefined, singer: [{ name: '歌手', mid: 'SingerMid' }] }], total_song_num: 2 } } })
  },
}
const exportsObject = {}
const mocks = { 'react-native': { NativeModules: { CryptoModule: bridge } }, '@/utils/common': { formatPlayTime: String } }
runInNewContext(code, { exports: exportsObject, require: name => mocks[name] })
const qq = exportsObject

;(async () => {
  assert.equal(qq.parseQQMusicCookie({ uin: '123456' }), null)
  assert.equal(qq.parseQQMusicCookie({ uin: '123456', qqmusic_key: 'a\r\nb' }), null)
  const account = qq.parseQQMusicCookie({ uin: 'o000123456', qqmusic_key: 'example-key', other_cookie: 'private' })
  await qq.saveQQMusicCookie(account, () => false)
  assert.equal(await qq.getQQMusicUser(), null)
  await qq.saveQQMusicCookie(account, () => true)
  assert.equal(await qq.getQQMusicUser(), '123456')
  const lists = await qq.listQQMusicPlaylists()
  assert.deepEqual(Array.from(lists.lists, list => list.kind), ['liked', 'created', 'collected'])
  const imported = await qq.getQQMusicPlaylist(lists.lists[0])
  assert.equal(imported.tracks.length, 2)
  assert.equal(imported.tracks[0].id, 'tx_MusicMid')
  assert.equal(imported.tracks[0].source, 'tx')
  assert.equal(imported.tracks[0].meta.albumMid, 'AlbumMid')
  assert.match(imported.tracks[0].meta.picUrl, /T002R500x500M000AlbumMid\.jpg$/)
  assert.match(imported.tracks[1].meta.picUrl, /T001R500x500M000SingerMid\.jpg$/)
  assert.deepEqual(offsets, [0, 0, 0, 1])
  collectedDown = true
  assert.equal((await qq.listQQMusicPlaylists()).partial, true)
  authExpired = true
  await assert.rejects(qq.listQQMusicPlaylists(), /授权已失效/)
  await qq.logoutQQMusic()
  assert.equal(await qq.getQQMusicUser(), null)
  console.log('QQ Music credential validation, playlist pagination, import metadata and logout passed')
})().catch(error => { console.error(error); process.exitCode = 1 })
