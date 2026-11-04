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
