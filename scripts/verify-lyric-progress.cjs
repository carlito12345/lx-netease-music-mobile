const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const babel = require('@babel/core')
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/plugins/lyric.ts'), 'utf8')
const code = babel.transformSync(source, { filename: 'lyric.ts', configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
// This dependency's CommonJS entry is shipped under a type:module package.
// Metro loads it correctly; run that same entry in a CommonJS context for Node.
const parser = { module: { exports: {} }, performance, setTimeout, clearTimeout }
vm.runInNewContext(fs.readFileSync(require.resolve('lrc-file-parser'), 'utf8'), parser)
const context = { exports: {}, require: id => id === 'react' ? {} : id === 'lrc-file-parser' ? parser.module.exports : require(id) }
vm.runInNewContext(code, context)
const lyric = context.exports
lyric.init()
lyric.setLyric('[00:00.00]Start\n[00:10.00]Ten\n[00:50.00]Fifty\n[01:20.00]Eighty\n[01:50.00]End')
assert.equal(lyric.getLyricLineAtTime(86000), 3, 'Paused startup must restore the current lyric')
assert.equal(lyric.getLyricLineAtTime(10000), 1, 'Paused seek backward must update the lyric')
assert.equal(lyric.getLyricLineAtTime(110000), 4, 'Paused seek forward must update the lyric')
lyric.setLyric('[offset:-2000]\n[00:00.00]Start\n[00:10.00]Ten')
assert.equal(lyric.getLyricLineAtTime(10000), 0, 'Respect negative LRC offsets')
assert.equal(lyric.getLyricLineAtTime(12000), 1)
lyric.setLyric('')
assert.equal(lyric.getLyricLineAtTime(86000), 0, 'Clearing lyrics must clear the restored selection')
console.log('PASS: paused restore, bidirectional seeking, LRC offset and empty-lyric reset')

function loadLyricModule(name, dependencies = {}) {
  const filename = require('node:path').join(__dirname, `../src/core/music/${name}.ts`)
  const { code } = babel.transformFileSync(filename, { configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] })
  const env = { exports: {}, require: id => dependencies[id] ?? require(id) }
  vm.runInNewContext(code, env, { filename })
  return env.exports
}

const { parseTtmlLyric } = loadLyricModule('ttmlLyric')
const ttml = parseTtmlLyric(`<tt xmlns:itunes="urn:itunes" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" itunes:timing="Word"><body><div begin="00:10.000"><p begin="00:12.100" end="00:14.000"><span begin="00:12.100" end="00:12.600">你</span> <span begin="00:12.800" end="00:13.500">好</span><span ttm:role="x-translation">Hello &amp; hi</span></p></div></body></tt>`)
assert.equal(ttml.lyric, '[00:12.100]你 好')
assert.equal(ttml.lxlyric, '[00:12.100]<0,500>你<500,1> <700,700>好')
assert.equal(ttml.tlyric, '[00:12.100]Hello & hi')
assert.equal(parseTtmlLyric('<tt><body begin="10s"><div><p begin="2s"><span begin="500ms" dur="800ms">world</span></p></div></body></tt>').lxlyric, '[00:12.000]<500,800>world')
assert.equal(parseTtmlLyric('<!DOCTYPE tt [<!ENTITY x "A">]><tt><body><p begin="1s">&x;</p></body></tt>'), null)
assert.equal(parseTtmlLyric('<tt><body><p>incomplete</body></tt>'), null)

const { applyLocalLyricOffset } = loadLyricModule('localLyricOptions', { '@react-native-async-storage/async-storage': {} })
const original = '[offset:-200]\n[00:10.00]Test'
const adjusted = applyLocalLyricOffset(original, 250)
assert.match(adjusted, /^\[offset:50\]/)
lyric.setLyric(adjusted)
assert.equal(lyric.getLyricOffset(), 150)
assert.equal(applyLocalLyricOffset(original, 0), original)
console.log('PASS: TTML relative and absolute word timing, translation, XML rejection and per-track offset')
