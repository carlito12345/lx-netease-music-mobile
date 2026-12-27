const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const babel = require('@babel/core')
const stage = path.join(__dirname, '../src/screens/PlayDetail')
const source = fs.readFileSync(path.join(stage, 'lyricStyles.ts'), 'utf8')
const code = babel.transformSync(source, { filename: 'lyricStyles.ts', configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
// Synthetic registered plugin data tests routing without coupling the host to shipped palettes.
const base = { ...require('../src/theme/coreCollections.json')[0].dark, isDark: true }
let plugin = { palettes: Object.fromEntries(['flow', 'sleeve', 'focus', 'cosmos', 'depth', 'pet', 'ripple', 'rhythm'].map((id, i) => [id, { ...base, background: '#' + String(i + 1).repeat(6) }])),
  materialPalettes: Object.fromEntries(['gradient', 'slices', 'molten', 'grid'].map((id, i) => [id, { ...base, background: '#' + String(i + 1).repeat(5) + 'f' }])) }
const context = { exports: {}, require: id => id === '@/plugins/features' ? { pluginData: () => plugin, lyricPlugin: (style, material = 'chrome') => style === 'ripple' ? `lyrics.ripple.${material}` : `lyrics.${style}` } : require(id) }
vm.runInNewContext(code, context)
const { parseTimedLyrics, lyricTokens, rhythmLyricTokens, lyricDragIndex, lyricPalette, LYRIC_STYLES, RIPPLE_MATERIALS, resolveRippleMaterial } = context.exports
const delay = context.exports.immersiveDelaySeconds
for (const [input, expected] of [[1,1],[15,15],[30,30],[0,1],[31,30],[14.6,15],[NaN,15],[undefined,15]]) assert.equal(delay(input), expected)
const timed = parseTimedLyrics('[offset:-200]\n[00:10.50]<0,500>你<500,800>好\n[01:02.003]<100,350>world')
assert.equal(timed[0].time, 10500)
assert.equal(timed[1].tokens[0].start, 62103)
assert.equal(timed[1].tokens[0].end, 62453)
const actual = lyricTokens('你好', 10500, 14000, timed)
assert.deepEqual(Array.from(actual, token => [token.text, token.start, token.end]), [['你', 10500, 11000], ['好', 11000, 11800]])
assert.deepEqual(Array.from(rhythmLyricTokens(actual), token => [token.text, token.start, token.end]), [['你', 10500, 11000], ['好', 11000, 11800]])
assert.deepEqual(Array.from(rhythmLyricTokens([{ text: 'Go', start: 1000, end: 1500 }]), token => [token.text, token.start, token.end]), [['G', 1000, 1250], ['o', 1250, 1500]])
const traditional = '聽見樂聲𠀀禰\u{e0100}'
const traditionalTokens = lyricTokens(traditional, 12000, 18000, [])
assert.deepEqual(Array.from(rhythmLyricTokens(traditionalTokens), token => [token.text, token.start, token.end]),
  [['聽', 12000, 13000], ['見', 13000, 14000], ['樂', 14000, 15000], ['聲', 15000, 16000], ['𠀀', 16000, 17000], ['禰\u{e0100}', 17000, 18000]])
const traditionalTimed = parseTimedLyrics('[00:01.00]<0,200>聽<200,350>見<550,600>樂聲')
assert.deepEqual(Array.from(rhythmLyricTokens(lyricTokens('聽見樂聲', 1000, 4000, traditionalTimed)), token => [token.text, token.start]),
  [['聽', 1000], ['見', 1200], ['樂', 1550], ['聲', 1850]])
for (const [start, dy, count, expected] of [[2,0,5,2],[2,-44,5,3],[2,44,5,1],[0,500,5,0],[4,-500,5,4]]) assert.equal(lyricDragIndex(start, dy, count), expected)
const fallback = lyricTokens('Different words', 10500, 14000, timed)
assert.equal(fallback.map(token => token.text).join(''), 'Different words')
assert.equal(fallback[0].start, 10500)
assert.equal(fallback.at(-1).end, 14000)
assert(lyricTokens('结束', 120000, 120000, []).every(token => token.end > token.start))
assert.equal(parseTimedLyrics(null).length, 0)
assert.equal(parseTimedLyrics('[00:10.00]ordinary\nmetadata').length, 0)
assert.equal(new Set(LYRIC_STYLES.map(style => style.id)).size, 8)
const theme = { background: '#123456', gold: '#abcdef', isDark: false, collection: { dark: { background: '#012345', gold: '#efabcd' } } }
for (const style of LYRIC_STYLES) {
  assert(lyricPalette(theme, style.id, false).text)
  assert.equal(lyricPalette(theme, style.id, true).background, ['cosmos', 'rhythm'].includes(style.id) ? '#012345' : '#123456')
}
assert.equal(theme.isDark, false, 'The star scene must not switch the global theme appearance')
assert.equal(resolveRippleMaterial(undefined), 'chrome', 'An old backup must keep the default red material')
assert.equal(resolveRippleMaterial('unknown'), 'chrome')
assert.equal(new Set(RIPPLE_MATERIALS.map(({ id }) => lyricPalette(theme, 'ripple', false, id).background)).size, 5)
for (const { id } of RIPPLE_MATERIALS) {
  assert.equal(lyricPalette(theme, 'ripple', true, id), theme, 'Changing a material must not override theme following')
  assert.equal(lyricPalette(theme, 'flow', false, id), lyricPalette(theme, 'flow', false), 'Ripple materials must not affect other lyric styles')
}
plugin = undefined
assert.equal(lyricPalette(theme, 'flow', false), theme, 'Missing plugin falls back without changing saved selection')
const mineradio = path.join(__dirname, '../android/app/src/main/assets/immersive/effects/mineradio')
const THREE = require(path.join(mineradio, 'vendor/three.r128.min.js'))
const host = { THREE }
vm.runInNewContext(fs.readFileSync(path.join(mineradio, 'mineradio-stage.js'), 'utf8'), { window: host })
const cameraStage = Object.assign(Object.create(host.MineradioStage.prototype), {
  callbacks: { orbitCamera: true }, available: true, reducedMotion: false, currentPreset: 3,
  gestureRotation: { x: 0, y: 0 }, particleSpin: { vx: 0, vy: 0 }, pointerDrag: { active: true },
  camera: new THREE.PerspectiveCamera(42), pointerCameraOrbit: new THREE.Spherical(),
})
cameraStage.camera.position.set(0, 0, 6)
cameraStage.applyPointerSpinDrag(110, -50, 0.04)
const { y: dragYaw } = cameraStage.gestureRotation
cameraStage.tickPointerRotation(1 / 30)
assert.equal(cameraStage.gestureRotation.y, dragYaw, 'The camera stops following when the held finger stops')
cameraStage.applyPointerCamera()
assert(cameraStage.camera.position.x < -1)
assert(Math.abs(cameraStage.camera.position.length() - 6) < 1e-6, 'A one-finger drag orbits at the original distance')
assert.equal(cameraStage.camera.fov, 42)
cameraStage.pointerDrag.active = false
cameraStage.tickPointerRotation(1 / 30)
assert(cameraStage.gestureRotation.y > dragYaw, 'Releasing the drag keeps its inertia')

async function verifyMiniPlayerPlayback() {
  const filename = path.join(__dirname, '../src/plugins/miniplayer/playback.ts')
  const compiled = babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, configFile: false, babelrc: false, presets: ['module:@react-native/babel-preset'] }).code
  const player = { isPlay: true, musicInfo: { id: 'first', lrc: 'lyric' }, progress: { nowPlayTime: 1 } }
  const lyricEvents = []
  let position = 14, ticks = 0, onLine, poll
  const modules = {
    'react-native': { NativeModules: { LyricModule: { setMiniPlayerLyricEvents: async active => { lyricEvents.push(active); return active } } } },
    'react-native-background-timer': { setInterval(fn) { poll = fn; return ++ticks }, clearInterval() { poll = undefined } },
    '@/plugins/player': { getPosition: async () => position, getDuration: async () => 120 },
    '@/store/player/state': player,
    '@/utils/nativeModules/lyricDesktop': {
      onLyricLinePlay(handler) { onLine = handler; return () => { onLine = undefined } },
      setLyric: async () => {}, play: async () => {},
    },
  }
  const sandbox = { exports: {}, require: name => modules[name] ?? require(name) }
  vm.runInNewContext(compiled, sandbox)
  const { subscribeMiniPlayerPlayback } = sandbox.exports
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
  let screensaver, miniPlayer, text
  const stopMini = subscribeMiniPlayerPlayback({ onProgress: frame => { miniPlayer = frame }, onLyric: line => { text = line } })
  const stopSaver = subscribeMiniPlayerPlayback({ onProgress: frame => { screensaver = frame } })
  await flush()
  assert.equal(ticks, 1, 'The mini player and screensaver share one background poll')
  assert.equal(screensaver.positionMs, 14000, 'Use TrackPlayer even when the UI progress is stale')
  assert.equal(miniPlayer, screensaver)
  position = 25
  onLine({ text: 'next line' })
  await flush()
  assert.equal(text, 'next line')
  assert.equal(screensaver.positionMs, 25000, 'A native lyric event refreshes the shared clock immediately')
  poll()
  player.musicInfo = { id: 'second', lrc: 'new lyric' }
  position = 0
  await flush()
  assert.equal(screensaver.musicId, 'first', 'Discard an in-flight position from the previous song')
  poll()
  await flush()
  assert.equal(screensaver.musicId, 'second')
  assert.equal(screensaver.positionMs, 0, 'A new song can start at zero')
  stopSaver()
  assert.deepEqual(lyricEvents, [true])
  stopMini()
  assert.deepEqual(lyricEvents, [true, false])
  assert.equal(poll, undefined)
  assert.equal(onLine, undefined)
}

verifyMiniPlayerPlayback().then(() => {
  console.log('PASS: lyric styles, timed glyphs, Mineradio orbit, and shared MiniPlayer lyric playback')
}).catch(error => { console.error(error); process.exitCode = 1 })
