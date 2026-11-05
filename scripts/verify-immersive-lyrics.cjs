const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const babel = require('@babel/core')
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/screens/PlayDetail/lyricStyles.ts'), 'utf8')
const code = babel.transformSync(source, { filename: 'lyricStyles.ts', configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
const context = { exports: {}, require }
vm.runInNewContext(code, context)
const { parseTimedLyrics, lyricTokens, lyricPalette, LYRIC_STYLES, RIPPLE_MATERIALS, resolveRippleMaterial } = context.exports
const delay = context.exports.immersiveDelaySeconds
for (const [input, expected] of [[1,1],[15,15],[30,30],[0,1],[31,30],[14.6,15],[NaN,15],[undefined,15]]) assert.equal(delay(input), expected)
const timed = parseTimedLyrics('[offset:-200]\n[00:10.50]<0,500>你<500,800>好\n[01:02.003]<100,350>world')
assert.equal(timed[0].time, 10500)
assert.equal(timed[1].tokens[0].start, 62103)
assert.equal(timed[1].tokens[0].end, 62453)
const actual = lyricTokens('你好', 10500, 14000, timed)
assert.deepEqual(Array.from(actual, token => [token.text, token.start, token.end]), [['你', 10500, 11000], ['好', 11000, 11800]])
const fallback = lyricTokens('Different words', 10500, 14000, timed)
assert.equal(fallback.map(token => token.text).join(''), 'Different words')
assert.equal(fallback[0].start, 10500)
assert.equal(fallback.at(-1).end, 14000)
assert(lyricTokens('结束', 120000, 120000, []).every(token => token.end > token.start))
assert.equal(parseTimedLyrics(null).length, 0)
assert.equal(parseTimedLyrics('[00:10.00]ordinary\nmetadata').length, 0)
assert.equal(new Set(LYRIC_STYLES.map(style => style.id)).size, 7)
const theme = { background: '#123456', gold: '#abcdef', isDark: false, collection: { dark: { background: '#012345', gold: '#efabcd' } } }
for (const style of LYRIC_STYLES) {
  assert(lyricPalette(theme, style.id, false).text)
  assert.equal(lyricPalette(theme, style.id, true).background, style.id === 'cosmos' ? '#012345' : '#123456')
}
assert.equal(theme.isDark, false, 'The star scene must not switch the global theme appearance')
assert.equal(resolveRippleMaterial(undefined), 'chrome', 'An old backup must keep the default red material')
assert.equal(resolveRippleMaterial('unknown'), 'chrome')
assert.equal(new Set(RIPPLE_MATERIALS.map(({ id }) => lyricPalette(theme, 'ripple', false, id).background)).size, 5)
for (const { id } of RIPPLE_MATERIALS) {
  assert.equal(lyricPalette(theme, 'ripple', true, id), theme, 'Changing a material must not override theme following')
  assert.equal(lyricPalette(theme, 'flow', false, id), lyricPalette(theme, 'flow', false), 'Ripple materials must not affect other lyric styles')
}
console.log('PASS: 7 styles, 5 independent Ripple materials, palette fallback, actual LX timing, line-only fallback and wrapping')
