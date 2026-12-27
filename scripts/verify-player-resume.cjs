const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript')
const source = fs.readFileSync('src/core/player/player.ts', 'utf8')
const utils = fs.readFileSync('src/plugins/player/utils.ts', 'utf8')
const playlist = fs.readFileSync('src/plugins/player/playList.ts', 'utf8')
const guards = utils.match(/const emptyIdRxp = .*/)[0] + '\n' + utils.match(/const tempIdRxp = .*/)[0] + '\n' +
  utils.match(/export const isEmpty = [\s\S]*?\n\}/)[0].replace('export ', '') + '\n' +
  utils.match(/export const isTempId = .*/)[0].replace('export ', '') + '\n' +
  playlist.match(/export const isTempTrack = .*/)[0].replace('export ', '')
const functions = source.slice(source.indexOf('const getLoadedTrackId ='), source.indexOf('export const pause ='))
const code = ts.transpileModule(guards + '\n' + functions + '\nexports.resumeTrack = resumeTrack', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText

async function resume(jsId, nativeId) {
  const events = [], track = { id: 'song-1' }, global = { lx: { playerTrackId: jsId } }, exports = {}
  const context = { exports, global, playerState: { playMusicInfo: { musicInfo: track } },
    urlRevision: 1, startingTrack: false, failedTrack: null, hasPlaybackFailure: () => false,
    wantsPlayback: () => true, setPlaybackIntent() {}, savePlaybackCheckpoint() {},
    getCurrentTrack: async () => ({ id: nativeId, musicId: track.id }),
    setPlay: async () => { events.push('play') }, setMusicUrl: () => { events.push('resolve') },
  }
  global.app_event = { playerLoadstart() {}, playerError() {} }
  vm.runInNewContext(code, context)
  await exports.resumeTrack(track)
  return { events, id: global.lx.playerTrackId }
}

;(async () => {
  assert.deepEqual((await resume('song//default//restorePlay', 'song//default//restorePlay')).events, ['resolve'])
  const native = await resume(undefined, 'loaded-song-1')
  assert.deepEqual(native.events, ['play']); assert.equal(native.id, 'loaded-song-1')
  assert.deepEqual((await resume('loaded-song-1', 'loaded-song-1')).events, ['play'])
  console.log('PASS cold resume resolves placeholders and reuses real native tracks')
})().catch(error => { console.error(error); process.exitCode = 1 })
