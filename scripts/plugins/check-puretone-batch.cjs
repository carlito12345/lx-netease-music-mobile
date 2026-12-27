require('./check-lyric-cleanup.cjs')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript')
const root = path.resolve(__dirname, '../..')
function load(file, require) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const context = vm.createContext({ exports: {}, require });vm.runInContext(code, context);return context.exports
}
;(async () => {
  const pending = {}, applied = []
  const covers = load('src/screens/PlayDetail/coverWorld.ts', name => name === 'react-native' ? { NativeModules: { NativeImmersiveLyrics: { coverWorldMode: value => applied.push(JSON.parse(value).mode) } } } : name === '@/plugins/features' ? {
    ensurePlugin: id => new Promise(resolve => { pending[id] = resolve }), pluginData: () => ({ native: {} }),
  } : {})
  const first = covers.switchCoverMode('flow'), second = covers.switchCoverMode('mosaic')
  pending['visual.cover-world']();await second;pending['visual.cover-flow']();await first
  assert.deepEqual(applied, ['mosaic'])
  const source = '[00:01.00]作词：甲\n[00:02.00]真实歌词', received = []
  class Parser { constructor(options) { this.options = options } setLyric(raw) { received.push(raw);this.options.onSetLyric([{ time: 2000, text: '真实歌词' }]) } }
  const lyrics = load('src/plugins/lyric.ts', name => name === 'react' ? { useState: value => [value, () => {}], useEffect() {} } : name === 'lrc-file-parser' ? { default: Parser } : { cleanLyric: raw => raw.replace('[00:01.00]作词：甲\n', '') })
  await lyrics.init();lyrics.setLyric(source)
  assert.equal(received[0], '[00:02.00]真实歌词')
  assert.equal(lyrics.useLrcDocument().lyricText, source)
  console.log('PASS latest cover-mode request and original lyric identity for effect plugins')
})().catch(error => { console.error(error);process.exitCode = 1 })
