const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const babel = require('@babel/core')
const crypto = require('node:crypto')
const posix = path.posix
const specializeRuntime = require('./specialize-runtime.cjs')
const canonical = file => '@/' + file.replace(/^src\//, '').replace(/\.(tsx?|jsx?)$/, '')

// Reuse the host's React, native views, clocks and controllers. Private UI modules stay in this bundle.
function bundleRuntime({ privateRoot, id, version, files, exports: entries, specialize = {} }) {
  const modules = new Map(), external = new Set(), privateIds = new Set(files.map(canonical))
  for (const file of files) {
    const moduleId = canonical(file)
    const resolve = request => request.startsWith('.') ? posix.normalize(posix.join(posix.dirname(moduleId), request)).replace(/\.(tsx?|jsx?)$/, '') : request.replace(/\.(tsx?|jsx?)$/, '')
    const normalize = () => ({ visitor: {
      ImportDeclaration({ node }) { node.source.value = resolve(node.source.value) },
      ExportNamedDeclaration({ node }) { if (node.source) node.source.value = resolve(node.source.value) },
      CallExpression({ node }) { if (node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments[0]?.type === 'StringLiteral') node.arguments[0].value = resolve(node.arguments[0].value) },
    } })
    // Reanimated reads BABEL_ENV directly; envName alone leaves per-worklet Error stacks.
    const previousEnvironment = process.env.BABEL_ENV
    let result
    try {
      process.env.BABEL_ENV = 'production'
      const original = fs.readFileSync(path.join(privateRoot, file), 'utf8')
      const exportsForFile = Object.values(entries).filter(entry => entry.file === file).map(entry => entry.export ?? 'default')
      const ast = specializeRuntime(babel, original, file, { ...(specialize[file] ?? specialize['*']), ...(exportsForFile.length ? { exports: exportsForFile } : {}) })
      result = babel.transformFromAstSync(ast, original, { filename: file, configFile: false, babelrc: false, envName: 'production',
        presets: [['module:@react-native/babel-preset', { enableBabelRuntime: false }]],
        plugins: [normalize, ['react-native-reanimated/plugin', { relativeSourceLocation: true }]], compact: true, comments: false,
      })
    } finally {
      if (previousEnvironment === undefined) delete process.env.BABEL_ENV
      else process.env.BABEL_ENV = previousEnvironment
    }
    const ast = babel.parseSync(result.code, { configFile: false, babelrc: false })
    const visit = node => {
      if (!node || typeof node !== 'object') return
      if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'require') {
        if (node.arguments.length !== 1 || node.arguments[0].type !== 'StringLiteral') throw new Error('Dynamic require is not a plugin capability: ' + file)
        const required = node.arguments[0].value
        if (!privateIds.has(required)) external.add(required)
      }
      for (const [key, value] of Object.entries(node)) if (key !== 'loc' && key !== 'extra') {
        if (Array.isArray(value)) value.forEach(visit)
        else if (value && typeof value === 'object') visit(value)
      }
    }; visit(ast)
    modules.set(moduleId, result.code)
  }
  const reachable = new Set()
  const include = name => {
    if (reachable.has(name) || !modules.has(name)) return
    reachable.add(name)
    for (const match of modules.get(name).matchAll(/\brequire\("([^"\n]+)"\)/g)) include(match[1])
  }
  for (const entry of Object.values(entries)) include(canonical(entry.file))
  for (const name of modules.keys()) if (!reachable.has(name)) modules.delete(name)
  external.clear()
  for (const code of modules.values()) for (const match of code.matchAll(/\brequire\("([^"\n]+)"\)/g)) if (!privateIds.has(match[1])) external.add(match[1])
  const table = [...modules].map(([name, code]) => `${JSON.stringify(name)}:function(module,exports,require){${code}\n}`).join(',')
  const exportsCode = Object.entries(entries).map(([name, spec]) => `${JSON.stringify(name)}:require(${JSON.stringify(canonical(spec.file))})[${JSON.stringify(spec.export ?? 'default')}]`).join(',')
  const token = crypto.createHash('sha256').update(table + exportsCode).digest('hex')
  const code = `(function(global){'use strict';const sdk=global&&global.__LX_PLUGIN_SDK_V1;if(!sdk||sdk.api!==1)return;try{const factories={${table}},cache={};function require(name){if(!factories[name])return sdk.require(name);if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;factories[name](module,module.exports,require);return module.exports;}sdk.register(${JSON.stringify(id)},${version},${JSON.stringify(token)},{${exportsCode}});}catch(error){sdk.reject(${JSON.stringify(id)},${version},${JSON.stringify(token)},String(error&&error.message||error));}})(globalThis);`
  new vm.Script(code, { filename: id + '-runtime.js' })
  return { code: Buffer.from(code), token, external: [...external].sort(), modules: [...modules.keys()] }
}
module.exports = { bundleRuntime }
