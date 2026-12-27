const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript')
const root = path.resolve(__dirname, '../..')
const code = ts.transpileModule(fs.readFileSync(path.join(root, 'src/plugins/features/lyricCleanup.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const context = vm.createContext({ exports: {}, require: () => ({}), RegExp })
vm.runInContext(code, context)
const filter = context.exports.filterLrc, rules = JSON.parse(fs.readFileSync(path.join(root, 'plugins/puretone-batch.json'))).find(item => item.id === 'visual.lyric-cleanup').descriptor.cleanup
const lines = ['[offset:50]', '[00:01.00]作词：甲', '[00:02.00]演唱：乙', '[00:03.00]这一句是歌词', '[00:04.00]重复的副歌', '[00:05.00]重复的副歌', '[00:06.00]', '[00:07.00]QQ音乐', '[00:08.00]最后一句歌词'].join('\n')
assert.equal(filter(lines, 'off', rules), lines)
const standard = filter(lines, 'standard', rules)
assert(!standard.includes('作词：甲') && !standard.includes('QQ音乐'))
assert(standard.includes('演唱：乙') && standard.includes('[offset:50]') && standard.includes('[00:06.00]'))
assert.equal(standard.match(/重复的副歌/g).length, 2)
assert(!filter(lines, 'deep', rules).includes('演唱：乙'))
const body = Array.from({ length: 30 }, (_, i) => `[00:${String(i).padStart(2, '0')}.00]${i === 17 ? '作词：是我想唱的歌词' : '真实歌词'}`).join('\n')
assert(filter(body, 'deep', rules).includes('[00:17.00]作词：是我想唱的歌词'))
const short = '[00:01.00]作词：甲\n[00:02.00]演唱：乙'
assert.equal(filter(short, 'deep', rules), short)
assert.equal(filter(lines, 'standard'), lines)
console.log('PASS lyric metadata cleanup, timestamps, silence, repeated chorus, mid-song credits and disabled mode')
