const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const rows = new Map()
let failWrite = false, afterRead, releaseRead
const tick = () => new Promise(setImmediate)
const native = {
  async getItem(key) {
    await tick()
    const result = rows.get(key) ?? null
    if (afterRead) { afterRead(); afterRead = undefined; await new Promise(resolve => { releaseRead = resolve }) }
    return result
  },
  async multiGet(keys) { await tick(); return keys.map(key => [key, rows.get(key) ?? null]) },
  async multiSet(values) {
    await tick()
    if (failWrite) throw new Error('Injected native write failure')
    // Android AsyncStorage commits a batch in one SQLite transaction.
    for (const [key, value] of values) rows.set(key, value)
  },
  async multiRemove(keys) { await tick(); for (const key of keys) rows.delete(key) },
  async removeItem(key) { await tick(); rows.delete(key) },
  async getAllKeys() { await tick(); return [...rows.keys()] },
  async clear() { await tick(); rows.clear() },
}
const file = process.argv[2] || 'src/plugins/storage.ts'
const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const moduleResult = { exports: {} }
vm.runInNewContext(code, { module: moduleResult, exports: moduleResult.exports, require: id => id === '@/utils/log'
  ? { log: { error() {}, warn() {} } } : { default: native, __esModule: true } }, { filename: file })
const storage = moduleResult.exports
const plain = value => JSON.parse(JSON.stringify(value))

async function main() {
  const setting = { background: 'metal', performance: 'low-memory', motion: true }
  await storage.saveData('setting', setting)
  failWrite = true
  await assert.rejects(storage.saveData('setting', { background: 'theme' }), /native write failure/)
  failWrite = false
  assert.deepEqual(plain(await storage.getData('setting')), setting, 'Failed replacement must preserve the last committed settings')
  await storage.saveData('setting', { ...setting, performance: 'standard' })
  assert.equal((await storage.getData('setting')).performance, 'standard', 'A rejected operation must not poison the storage queue')
  const large = { body: 'a'.repeat(1200000), name: 'original' }
  await storage.saveData('large', large)
  const reached = new Promise(resolve => { afterRead = resolve })
  const reading = storage.getData('large')
  await reached
  const writing = storage.saveData('large', { body: 'b'.repeat(650000), name: 'replacement' })
  releaseRead()
  assert.deepEqual(plain(await reading), large, 'A concurrent chunk read must remain complete')
  await writing
  assert.equal((await storage.getData('large')).body.length, 650000)
  await storage.saveData('large', 'small')
  assert.equal(await storage.getData('large'), 'small')
  assert.ok(![...rows.keys()].some(key => key.startsWith('@___PART_A___large')), 'Obsolete chunks must be removed after the new value commits')
  rows.set('legacy', '@___PART___legacy0,legacy1'); rows.set('legacy0', '{"ok":'); rows.set('legacy1', 'true}')
  assert.deepEqual(plain(await storage.getData('legacy')), { ok: true })
  await storage.saveDataMultiple([['legacy', 'new'], ['large', large]])
  assert.equal(rows.has('legacy0'), false)
  await storage.removeDataMultiple(['legacy', 'large'])
  assert.deepEqual(plain(await storage.getDataMultiple(['legacy', 'large'])), [['legacy', null], ['large', null]])
  assert.ok(![...rows.keys()].some(key => key.startsWith('@___PART')))
  await storage.clearAll(); assert.equal((await storage.getAllKeys()).length, 0)
  console.log('PASS failed native replacement retains settings; reads/writes and chunk cleanup serialize, large/small replacements, old chunk migration, batch removal and queue recovery')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
