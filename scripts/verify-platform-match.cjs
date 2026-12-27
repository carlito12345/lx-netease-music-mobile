const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const ts = require('typescript'), root = path.resolve(__dirname, '..')
function load(file) {
  const mod = { exports: {} }
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: id => load(path.join(root, id.replace(/^@\//, 'src/')) + '.js') })
  return mod.exports
}
const { findPlatformMusic, platformSongTitle } = load(path.join(root, 'src/utils/musicSdk/platformMatch.js'))
const song = { name: '再見亦是淚', singer: 'Alan Tam', albumName: 'Foreign edition', interval: '4:25', source: 'local' }
const row = (source, singer = '谭咏麟', interval = '4:24', name = '再见亦是泪') => ({ source, singer, interval, name, songmid: source + singer, albumName: '本地专辑' })
async function run(results, info = song) {
  const calls = []
  const result = await findPlatformMusic(info, async query => {
    calls.push(query)
    assert.equal(query.name, '再见亦是泪')
    return [{ list: query.singer ? [] : results }]
  })
  assert.equal(calls.length, 2)
  assert.equal(calls[1].singer, '')
  return result
}
async function main() {
  assert.equal(platformSongTitle('我的歌聲裡 (You Exist In My Song)', '曲婉婷'), '我的歌声里')
  assert.equal(platformSongTitle('曲婉婷《我的歌聲裡》【官方完整版】', '曲婉婷'), '我的歌声里')
  assert.equal(platformSongTitle('Alan Tam - 再見亦是淚 (2018 Remastered)', 'Alan Tam'), '再见亦是泪')
  assert.equal(platformSongTitle('再見亦是淚 (Live)', 'Alan Tam'), '再见亦是泪 (Live)')
  const wanting = { name: '我的歌聲裡', singer: '曲婉婷', interval: '3:36', source: 'local' }
  const real = { name: '我的歌声里', singer: '曲婉婷', interval: '3:36', source: 'wy', songmid: 'wanting' }
  assert.equal((await findPlatformMusic(wanting, async query => { assert.equal(query.name, '我的歌声里'); return [{ list: [real] }] })).length, 1)
  assert.equal((await findPlatformMusic(wanting, async () => [{ list: [{ ...real, name: '我的歌声里 (Live)' }] }])).length, 0)
  assert.equal((await run([row('tx'), row('wy')], { ...song, name: 'Alan Tam - 再見亦是淚 (2018 Remastered)' })).length, 2)
  assert.equal((await run([row('tx'), row('wy'), row('tx')])).length, 2)
  assert.equal((await run([row('kw', '谭咏麟', '4:30', '再见亦是泪!?'), row('wy', '譚詠麟', '4:30')], { ...song, interval: '4:30' })).length, 2)
  assert.equal((await run([row('tx')])).length, 0)
  assert.equal((await run([row('tx'), row('wy', '其他歌手')])).length, 0)
  assert.equal((await run([row('tx'), row('wy'), row('kg', '同名歌曲的其他歌手')])).length, 2)
  assert.equal((await run([row('tx'), row('wy'), row('kg', '其他歌手'), row('kw', '其他歌手')])).length, 0)
  assert.equal((await run([row('tx', '谭咏麟', '4:35'), row('wy', '谭咏麟', '4:35')])).length, 0)
  assert.equal((await run([row('tx', '谭咏麟', '4:25', '再见亦是泪 (Live)'), row('wy', '谭咏麟', '4:25', '再见亦是泪 (Live)')])).length, 0)
  assert.equal((await run([row('tx'), row('wy')], { ...song, interval: '' })).length, 0)
  assert.equal((await run([row('tx', 'Alan Tam (谭咏麟)')])).length, 1)
  assert.equal((await run([{ ...row('tx'), albumName: song.albumName }])).length, 1)
  let calls = 0
  assert.equal((await findPlatformMusic(song, async () => { calls++; return [{ list: [row('tx', 'Alan Tam')] }] })).length, 1)
  assert.equal(calls, 1)
  const monster = { name: '怪物', singer: 'Eason Chan', interval: '3:12', albumName: 'Foreign edition', source: 'local' }
  const chineseArtist = { name: '怪物', singer: '陈奕迅', singerAliases: ['Eason Chan'], source: 'kw', songmid: 'monster', interval: '3:13' }
  assert.equal((await findPlatformMusic(monster, async () => [{ list: [chineseArtist] }])).length, 1)
  assert.equal((await findPlatformMusic(monster, async () => [{ list: [{ ...chineseArtist, singerAliases: ['Unrelated Singer'] }] }])).length, 0)
  assert.equal((await findPlatformMusic(monster, async () => [{ list: [{ ...chineseArtist, interval: '0:30' }] }])).length, 0)
  console.log('PASS foreign-track title simplification, title-only fallback, bilingual artist identity, two-provider translated-artist agreement, duration/version/ambiguous-cover rejection and source deduplication')
  console.log('PASS actual reported 我的歌聲裡 variant, artist prefixes, official-video labels, bilingual subtitles and remaster labels; Live performance remains distinct')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
