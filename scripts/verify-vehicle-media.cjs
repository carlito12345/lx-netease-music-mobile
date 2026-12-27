const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

let current, owner = true
const element = (type, props) => ({ type, props })
const deps = {
  react: { useState: initial => { current ??= typeof initial === 'function' ? initial() : initial; return [current, value => { current = value }] } },
  'react/jsx-runtime': { jsx: element, jsxs: element },
  'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: value => value } },
  '@/theme/auralis': { AURALIS: { gutter: 22 }, useAuralis: () => ({ miniClearance: 132 }) },
  '@/theme/musicTypography': { musicType: { label: {} } },
  '@/plugins/oneOsMedia': { isFactoryMediaActive: () => owner },
  '../Views/LocalMusic': { default: 'LocalMusic' },
  './OneOsMedia': { default: 'OneOsMedia' },
}
const context = { exports: {}, require: name => { assert.ok(name in deps, name); return deps[name] } }
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/screens/Home/Auralis/VehicleMedia.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText, context)
const render = () => context.exports.default()
function find(node, predicate) {
  if (!node || typeof node !== 'object') return
  if (predicate(node)) return node
  for (const child of [node.props?.children].flat(Infinity)) { const match = find(child, predicate); if (match) return match }
}
let tree = render()
assert.ok(find(tree, node => node.type === 'OneOsMedia'), 'An active factory player initially opens its information')
find(tree, node => node.props?.accessibilityLabel === '本地 / USB').props.onPress()
tree = render()
assert.equal(find(tree, node => node.type === 'LocalMusic').props.active, true, 'Embedded library must scan outside nav_local')
owner = false
find(tree, node => node.props?.accessibilityLabel === '原车播放').props.onPress()
assert.ok(find(render(), node => node.type === 'OneOsMedia'))
current = undefined
assert.ok(find(render(), node => node.type === 'LocalMusic'), 'LX ownership initially opens local music')
console.log('PASS actual vehicle media component: shared local library activation, factory information retained, browsing tabs never request playback or source changes')
