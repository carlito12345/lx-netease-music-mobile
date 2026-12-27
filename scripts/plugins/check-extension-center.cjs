const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), babel = require('@babel/core')
const filename = 'src/plugins/features/center.ts'
const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'] }).code
const moduleValue = { exports: {} }
vm.runInNewContext('(function(module,exports){' + code + '\n})', {})(moduleValue, moduleValue.exports)
const { extensionCategory, extensionEntries, extensionPreviewPage } = moduleValue.exports
const effect = { id: 'visual.folia.hanabi', kind: 'visual', name: '花火', version: 7 }
const spectrum = { id: 'visual.spectrum', kind: 'visual', name: '频谱', version: 1 }
assert.equal(extensionCategory(effect), 'immersive')
assert.equal(extensionCategory(spectrum), 'player')
assert.equal(extensionCategory({ id: 'lyrics.ink-gradient', kind: 'lyrics' }), 'function')
assert.equal(extensionPreviewPage(effect), 'lyrics')
assert.equal(extensionPreviewPage({ id: 'visual.recommendation-wall', kind: 'visual' }), undefined)
const local = { id: 'font.local', kind: 'font', version: 1, descriptor: { name: '本地字体' } }
const entries = extensionEntries([effect, spectrum], [{ ...effect, descriptor: { name: effect.name } }, local])
assert.equal(entries.length, 3)
assert.equal(entries.filter(item => item.id === effect.id).length, 1)
assert.equal(entries.find(item => item.id === local.id).name, '本地字体')
console.log('扩展中心：沉浸与播放器分类、预览入口、已安装合并均通过。')
