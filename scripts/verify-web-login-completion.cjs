const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript')
const root = path.resolve(__dirname, '..'), hooks = [], effects = [], intervals = new Set()
let index = 0, foreground, cookies = '', verifies = 0, connects = 0, accepted = false, now = 100000
const React = {
  useRef: value => { const n = index++; return hooks[n] ??= { current: value } },
  useState: value => { const n = index++; if (!(n in hooks)) hooks[n] = value; return [hooks[n], next => { hooks[n] = next }] },
  useEffect: callback => effects.push(callback),
  createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
}
const mocks = {
  react: React, './common/useInterfaceMotion': { default: () => false },
  'react-native': { AppState: { currentState: 'active', addEventListener: (_, callback) => { foreground = callback; return { remove() {} } } },
    ActivityIndicator: 'Spinner', Modal: 'Modal', SafeAreaView: 'Safe', Text: 'Text', View: 'View', StyleSheet: { create: x => x } },
  'react-native-webview': { default: 'WebView' },
  '@/core/webMusicAccount': { webMusicUserAgent: async () => 'test-agent', webMusicCookies: async () => cookies,
    hasYouTubeLoginCookies: raw => raw.includes('SAPISID='), isWebMusicLoginUrl: () => true, WEB_LOGIN_URLS: { youtube: 'https://accounts.google.com/' } },
  '@/core/youtubeWebAccount': { verifyYouTubeWebLogin: async () => { verifies++; if (!accepted) throw Error('Not verified'); return { user: { id: 'fixture' } } } },
  '@/core/spotifyAccount': { verifySpotifyWebLogin: () => { throw Error('Wrong provider') } },
  '@/theme/auralis': { useAuralis: () => ({}) }, '@/screens/Home/Auralis/Primitives': { Action: 'Action', Choice: 'Choice' },
}
const mod = { exports: {} }, cleanups = []
const source = fs.readFileSync(path.join(root, 'src/components/WebMusicLoginModal.tsx'), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText
vm.runInNewContext(js, { module: mod, exports: mod.exports, React, require: id => { assert.ok(mocks[id], id); return mocks[id] },
  setInterval: callback => { intervals.add(callback); return callback }, clearInterval: callback => intervals.delete(callback),
  Date: { now: () => now }, console })
const settle = () => new Promise(resolve => setImmediate(resolve))
async function tick() { now += 9000; for (const callback of intervals) callback(); await settle() }
async function main() {
  mod.exports.default({ provider: 'youtube', onClose() {}, onConnected: async () => { connects++ } })
  for (const effect of effects) cleanups.push(effect())
  await settle(); await tick()
  assert.equal(verifies, 0)
  cookies = 'SAPISID=fixture'; await tick()
  assert.equal(verifies, 1); assert.equal(connects, 0)
  foreground('background'); accepted = true; await tick()
  assert.equal(verifies, 1)
  foreground('active'); await tick()
  assert.equal(connects, 1); await tick(); assert.equal(connects, 1)
  cleanups.forEach(cleanup => cleanup?.()); assert.equal(intervals.size, 0)
  console.log('PASS actual login component polls official session, rejects unverified cookies, pauses in background, connects once after verification and clears its timer on close')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
