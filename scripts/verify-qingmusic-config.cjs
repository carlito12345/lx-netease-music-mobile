const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

const source = fs.readFileSync('src/core/music/qingMusicConfig.ts', 'utf8')
const context = { exports: {} }
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, context)
const { parseQingMusicConfig, pickQingMusicQuality } = context.exports
const json = '{"lines":[{"id":"kw","name":"小窝源","enabled":false,"searchApi":"fetchSearchMusic","detailApi":"fetchMusicDetail","levels":["standard","lossless","lossless"]},{"id":"bili","name":"哔哩哔哩","searchApi":"biliSearchMusic","detailApi":"biliMusicDetail","levels":["bili192"]},{"id":"kw","name":"错误的接口","searchApi":"https://example.org","detailApi":"fetchMusicDetail","levels":["standard"]}]}'
const parsed = parseQingMusicConfig('\uFEFF/** @name 青听音源 */\n' + json)
assert.deepEqual(JSON.parse(JSON.stringify(parsed)), {
  lines: [{ id: 'kw', name: '小窝源', enabled: false, qualities: ['128k', 'flac'] }],
  unsupported: ['哔哩哔哩', '错误的接口'],
})
assert.throws(() => parseQingMusicConfig({ plugins: [] }), /线路/)
assert.throws(() => parseQingMusicConfig(' '.repeat(256_001)), /256 KB/)
const ranks = ['hires', 'flac', '320k', '128k']
assert.equal(pickQingMusicQuality('hires', parsed.lines[0].qualities, { flac: {} }, ranks), 'flac')
assert.equal(pickQingMusicQuality('hires', parsed.lines[0].qualities, { '128k': {} }, ranks), '128k')
assert.equal(pickQingMusicQuality('128k', ['flac'], {}, ranks), 'flac')
if (process.argv[2]) {
  const config = parseQingMusicConfig(fs.readFileSync(process.argv[2], 'utf8'))
  assert.ok(config.lines.some(line => line.id === 'kw' && line.enabled))
  console.log('Official config lines:', config.lines.map(line => line.id).join(', '), 'unsupported:', config.unsupported.join(', '))
}
console.log('PASS QingMusic import, disabled lines, handler matching and playback quality')
