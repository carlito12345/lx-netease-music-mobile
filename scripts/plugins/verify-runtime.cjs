const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const vm = require('node:vm')
const { bundleRuntime } = require('./bundle-runtime.cjs')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-plugin-runtime-'))
try {
  fs.mkdirSync(path.join(root, 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'src/view.tsx'), "import host from 'host'; export default function View() { return global.app_event === host }")
  const spec = { privateRoot: root, id: 'test.runtime', version: 4, files: ['src/view.tsx'], exports: { View: { file: 'src/view.tsx' } } }
  const built = bundleRuntime(spec), event = {}, registered = [], rejected = []
  const sdk = { api: 1, require: name => { assert.equal(name, 'host'); return { __esModule: true, default: event } }, register: (...args) => registered.push(args), reject: (...args) => rejected.push(args) }
  // Hermes split scripts have globalThis, but not Metro's local `global` alias.
  const context = vm.createContext({ __LX_PLUGIN_SDK_V1: sdk, app_event: event })
  assert.equal(vm.runInContext('typeof global', context), 'undefined')
  vm.runInContext(built.code.toString(), context)
  assert.equal(registered.length, 1)
  assert.equal(registered[0][0], spec.id)
  assert.equal(registered[0][2], built.token)
  assert.equal(registered[0][3].View(), true)
  assert.equal(rejected.length, 0)
  assert.doesNotThrow(() => vm.runInNewContext(built.code.toString(), {}))
  fs.writeFileSync(path.join(root, 'src/view.tsx'), "throw new Error('fixture import failure'); export default function View() {}")
  vm.runInContext(bundleRuntime(spec).code.toString(), context)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0][3], 'fixture import failure')
  fs.writeFileSync(path.join(root, 'src/unused.tsx'), "throw new Error('unselected function must not load'); export default function Other() {}")
  fs.writeFileSync(path.join(root, 'src/view.tsx'), "import Other from './unused'; export default function View({ style }) { if (style === 'rhythm') return Other(); return 'ONLY_FLOW'; }")
  const single = bundleRuntime({ ...spec, files: ['src/view.tsx', 'src/unused.tsx'], specialize: { '*': { bindings: { style: 'flow' } } } })
  assert.deepEqual(single.modules, ['@/view'])
  assert(!single.code.includes(Buffer.from('unselected function must not load')))
  const current = []
  vm.runInNewContext(single.code.toString(), { __LX_PLUGIN_SDK_V1: { ...sdk, register: (...args) => current.push(args) } })
  assert.equal(current[0][3].View({ style: 'rhythm' }), 'ONLY_FLOW')
  console.log('PASS split runtime: no Metro global alias, shared host identity, SDK registration, missing SDK fallback and caught import failure')
  console.log('PASS single-function runtime: selected branch only; unused private module excluded from executable bundle')
} finally { fs.rmSync(root, { recursive: true, force: true }) }
