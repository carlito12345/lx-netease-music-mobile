const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript')
const root = path.resolve(__dirname, '..'), data = new Map(), enabled = new Set(['wy', 'kw', 'youtube', 'spotify'])
const song = (id, singer = '常听歌手', source = 'wy', name = id) => ({ id, name, singer, source, interval: '3:00', meta: { albumName: '', songId: id } })
const usb = { ...song('usb', '本地歌手', 'local'), meta: { filePath: '/usb/song.mp3' } }
const youtube = { ...song('account', '在线歌手', 'local'), meta: { platformTrack: { provider: 'youtube', id: 'jNQXAC9IVRw' } } }
const chart = Array.from({ length: 60 }, (_, i) => song('候选' + i, i < 20 ? '常听歌手' : '新歌手' + i, i % 2 ? 'wy' : 'kw'))
const favorites = chart.slice(0, 8), requests = []
let temp = [], releaseQishui
const listState = { userList: [{ id: 'love' }], tempListMeta: {} }, playerState = { playInfo: { playerListId: 'temp' } }
const mocks = {
  'react-native-background-timer': { __esModule: true, default: { setTimeout: (fn, delay) => setTimeout(fn, Math.min(delay, 30)), clearTimeout } },
  '@/utils/musicSdk': { __esModule: true, default: { sources: ['wy', 'kw', 'kg'].map(id => ({ id })) }, searchMusic: async () => [] },
  '@/core/leaderboard': { getBoardsList: async source => { requests.push(source); return [{ id: source + '__0' }] }, getListDetail: async id => ({ list: chart.filter(track => track.source === id.split('__')[0]) }) },
  '@/core/list': {
    getListMusics: async () => [...favorites, youtube, usb],
    setTempList: async (id, songs) => { listState.tempListMeta.id = id; temp = [...songs] },
    addListMusics: async (_, songs) => { temp.push(...songs) },
  },
  '@/core/dislikeList': { hasDislike: track => track.id === 'disliked' },
  '@/core/qishui': { openQishuiFeed: () => new Promise(resolve => { releaseQishui = resolve }) },
  '@/core/music/sourceAvailability': { isMusicSourceEnabled: source => enabled.has(source) },
  '@/config/constant': { LIST_IDS: { LOVE: 'love', TEMP: 'temp' } },
  '@/utils/data': { getPlayHistory: async () => [] },
  '@/plugins/storage': { getData: async key => data.get(key), saveData: async (key, value) => { data.set(key, JSON.parse(JSON.stringify(value))) } },
  '@/utils': { toNewMusicInfo: row => row },
  '@/store/list/state': { __esModule: true, default: listState },
  '@/store/player/state': { __esModule: true, default: playerState },
  '@/store/setting/state': { __esModule: true, default: { setting: { 'common.disabledMusicSources': 'kg,qishui', 'common.apiSource': 'user_api' } } },
  '@/utils/listManage': { getListMusicSync: () => temp },
}
const cache = new Map()
function load(name, parent = root + '/src/core/main.ts') {
  if (mocks[name]) return mocks[name]
  const base = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : path.resolve(path.dirname(parent), name)
  const file = base + (fs.existsSync(base + '.ts') ? '.ts' : '.js')
  if (cache.has(file)) return cache.get(file)
  const mod = { exports: {} }; cache.set(file, mod.exports)
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  vm.runInNewContext(js, { exports: mod.exports, module: mod, require: id => load(id, file), console, setTimeout, clearTimeout, Date, Math }, { filename: file })
  return mod.exports
}
async function main() {
  const rec = load('./recommendations'), empty = { skipped: {}, hidden: {}, shown: {} }
  const now = Date.now(), taste = rec.recommendationTaste(favorites, [])
  const pool = [...chart, { ...chart[0], id: 'duplicate', source: 'kw' }, usb, youtube, song('blocked', '常听歌手', 'kg'), song('disliked')]
  const ranked = rec.rankRecommendations(pool, taste, empty, 24, () => 0.5, now)
  assert.equal(ranked.length, 24)
  assert.equal(ranked[0].reason, '常听歌手')
  assert.equal(ranked[3].reason, '发现新音乐', 'A slot remains for exploration instead of only repeating favorite artists')
  assert.equal(new Set(ranked.map(row => rec.recommendationIdentity(row.music))).size, ranked.length)
  assert.ok(ranked.every(row => !['usb', 'blocked', 'disliked'].includes(row.music.id)))
  assert.ok(new Set(ranked.map(row => row.music.source)).size >= 2)
  const history = [{ musicInfo: song('history', '另一歌手'), playTime: 170, maxTime: 180, playedAt: now }]
  assert.ok(rec.recommendationTaste([], history).artists.get('另一歌手') > 1)
  assert.ok(rec.recommendationTaste([], [{ ...history[0], playedAt: now - 50 * 86400000 }]).artists.size === 0)
  const key = rec.recommendationIdentity(chart[0])
  const hidden = rec.rankRecommendations(pool, taste, { ...empty, hidden: { [key]: now } }, 24, () => 0.5, now)
  assert.ok(hidden.every(row => rec.recommendationIdentity(row.music) !== key))
  const shown = Object.fromEntries(ranked.map(row => [rec.recommendationIdentity(row.music), now]))
  const next = rec.rankRecommendations(pool, taste, { ...empty, shown }, 12, () => 0.5, now)
  assert.ok(next.filter(row => !shown[rec.recommendationIdentity(row.music)]).length >= 8)
  await rec.skipRecommendation(chart[0], 0, 180)
  await rec.skipRecommendation(chart[0], 150, 180)
  assert.equal(data.size, 0, 'Buffering and late Next do not generate a dislike')
  await rec.skipRecommendation(chart[0], 5, 180)
  await rec.hideRecommendation(chart[1])
  const saved = data.get('recommendation.feedback.v1')
  assert.ok(saved.skipped[key]); assert.ok(saved.hidden[rec.recommendationIdentity(chart[1])])
  const fetched = await rec.getRecommendations()
  assert.ok(fetched.length > 0); assert.ok(!requests.includes('kg'))
  assert.ok(fetched.every(row => !['usb', chart[0].id, chart[1].id].includes(row.music.id)))
  console.log('PASS production personalization: favorite/listening affinity, exploration, source/artist diversity, deduplication, repeat cooldown, early Next feedback, hidden songs, disabled sources and USB exclusion')
  const radio = load('./player/qishuiRadio')
  const old = radio.startQishuiRadioQueue(null, () => true)
  assert.equal(await radio.startRadioQueue('为你推荐', async () => [chart[2]], () => true, [chart[0]]), true)
  const active = radio.activeQishuiRadio('temp')
  releaseQishui(async () => [chart[1]])
  assert.equal(await old, false, 'Late Qishui selection must not replace a newer personalized radio')
  assert.equal(active.label, '为你推荐'); assert.equal(temp[0].id, chart[0].id)
  const nextRadio = await radio.nextQishuiRadioTrack(active, 0)
  assert.equal(nextRadio.id, chart[2].id)
  let release
  await radio.startRadioQueue('为你推荐', () => new Promise(resolve => { release = resolve }), () => true, [chart[3]])
  const stale = radio.activeQishuiRadio('temp'), waiting = radio.nextQishuiRadioTrack(stale, 0)
  await radio.startRadioQueue('为你推荐', async () => [], () => true, [chart[4]])
  release([chart[5]])
  assert.equal(await waiting, undefined); assert.equal(temp.length, 1); assert.equal(temp[0].id, chart[4].id)
  console.log('PASS real shared radio queue: personalized continuation, preserved Qishui selection generation and no stale append after switching queues')
  const visual = load('../screens/PlayDetail/visualEffects')
  assert.equal(visual.visualMode('particle-lyrics'), 'particle-lyrics')
  assert.equal(visual.visualMode('holo-mirror'), 'off')
  const particles = load('../screens/PlayDetail/particleLyrics')
  assert.equal(particles.coverSwipeDirection({ x: 100, y: 100 }, { x: 20, y: 105 }, 210), 'NEXT')
  assert.equal(particles.coverSwipeDirection({ x: 100, y: 100 }, { x: 180, y: 105 }, 210), 'PREVIOUS')
  assert.equal(particles.coverSwipeDirection({ x: 100, y: 100 }, { x: 90, y: 100 }, 210), null)
  assert.equal(particles.coverSwipeDirection({ x: 100, y: 100 }, { x: 20, y: 220 }, 210), null)
  console.log('PASS finger-coordinate cover gestures: left NEXT, right PREVIOUS; tap/vertical motion do not switch tracks')
  const pixels = new Uint8Array(8 * 8 * 4)
  pixels[(1 * 8 + 3) * 4 + 3] = 255
  pixels[(5 * 8 + 5) * 4 + 3] = 255
  const rect = { x: 300, y: 100, width: 80, height: 80 }
  const points = particles.sampleLyricParticles(pixels, 8, 8, rect, 4, 1)
  assert.equal(points.length, 2)
  assert.equal(points[0].x, 330); assert.equal(points[0].y, 110)
  assert.equal(points[0].bright, false); assert.equal(points[1].bright, true)
  const origin = { x: 80, y: 180, spread: 100 }
  for (const dot of points) {
    for (const t of [0, 0.2, 0.5, 0.8, 1]) assert.ok(Object.values(particles.lyricParticlePosition(dot, t, origin, 800, 600)).every(Number.isFinite))
    const end = particles.lyricParticlePosition(dot, 1, origin, 800, 600)
    assert.equal(end.x, dot.x); assert.equal(end.y, dot.y)
  }
  assert.equal(particles.sampleLyricParticles(new Uint8Array(8 * 8 * 4), 8, 8, rect, 4, 1).length, 0)
  const dense = new Uint8Array(100 * 100 * 4).fill(255)
  assert.equal(particles.sampleLyricParticles(dense, 100, 100, rect, 50, 1, 200).length, 200)
  console.log('PASS actual alpha-mask targets, transparent-pixel exclusion, bounded glyph particles, finite flight and exact glyph endpoints')
  const stalled = particles.lyricRevealFrame(0, 1900)
  assert.equal(stalled.elapsed, 160, 'A cold renderer stall cannot consume the visible flight')
  assert.equal(stalled.handoff, 0)
  let clock = particles.lyricRevealFrame(0, 0), heldFrames = 0, frames = 0
  while (!clock.finished && frames++ < 200) {
    clock = particles.lyricRevealFrame(clock.elapsed, 16)
    if (clock.flight === 1 && clock.handoff === 0) heldFrames++
    if (clock.flight < 1) assert.equal(clock.handoff, 0, 'Native text cannot precede glyph convergence')
  }
  assert.ok(clock.finished && heldFrames >= 10, 'Hold readable particle glyphs before native text takeover')
  assert.equal(clock.handoff, 1)
  let slow = particles.lyricRevealFrame(0, 0), advances = 0
  while (!slow.finished && advances++ < 30) {
    const previous = slow
    slow = particles.lyricRevealFrame(slow.elapsed, 350)
    if (slow.handoff > 0) assert.equal(previous.flight, 1, 'Low-frame-rate text takeover must follow a presented glyph endpoint')
  }
  assert.equal(advances, 11, 'Slow hardware must not stretch the reveal into 51 advancing callbacks')
  console.log('PASS frame-bounded reveal clock: startup-stall protection, held glyph endpoint and ordered native-text handoff')
  const released = []
  let rasterWidth = 0, rasterHeight = 0, paints = 0
  const paragraphStyles = [], paragraphWidths = []
  // Match the installed native exports: ParagraphBuilder has no dispose(), unlike paragraph/image/surface.
  mocks['@shopify/react-native-skia'] = {
    AlphaType: { Unpremul: 3 }, ColorType: { RGBA_8888: 4 }, TextAlign: { Center: 2 },
    Skia: {
      Color: () => new Float32Array([1, 1, 1, 1]),
      Surface: { Make: (width, height) => {
        rasterWidth = width; rasterHeight = height
        return { getCanvas: () => ({ clear() {}, save() {}, scale() {}, restore() {} }), flush() {}, dispose: () => released.push('surface'),
          makeImageSnapshot: () => ({ readPixels: () => new Uint8Array(width * height * 4).fill(255), dispose: () => released.push('image') }) }
      } },
      ParagraphBuilder: { Make: () => {
        const builder = { pushStyle: style => { paragraphStyles.push(style); return builder }, addText: () => builder,
          build: () => ({ layout(width) { paragraphWidths.push(width) }, getHeight: () => 18, paint: () => { paints++ }, dispose: () => released.push('paragraph') }) }
        return builder
      } },
    },
  }
  const raster = load('../screens/PlayDetail/lyricParticleField')
  const glyphs = raster.lyricParticleField(['中文歌词', 'Latin lyrics'], { x: 10, y: 20, width: 800, height: 128 }, 64, 18, 0)
  assert.ok(glyphs.length > 0 && glyphs.length <= 1800)
  assert.equal(rasterWidth, 640); assert.ok(rasterHeight > 0); assert.equal(paints, 2)
  assert.equal(released.filter(value => value === 'paragraph').length, 2)
  assert.ok(released.includes('surface') && released.includes('image'))
  assert.deepEqual(paragraphStyles.map(style => style.fontSize), [18, 18], 'Raster bounds must not re-shape text at a smaller font size')
  assert.deepEqual(paragraphWidths, [776, 776], 'Sampled and visible paragraphs share full-size layout width')
  assert.ok(paragraphStyles.every(style => style.heightMultiplier === 24 / 18 && !('halfLeading' in style)))
  const visibleParagraph = raster.lyricParagraph('中文 Latin 换行歌词', 776, 18, true, '#abcdef')
  assert.equal(paragraphStyles[2].fontSize, paragraphStyles[0].fontSize)
  assert.equal(paragraphStyles[2].fontStyle.weight, paragraphStyles[0].fontStyle.weight)
  assert.equal(paragraphWidths[2], paragraphWidths[0])
  visibleParagraph.dispose()
  console.log('PASS native raster API contract: GC-owned builder without dispose, bounded bitmap, glyph sampling and image/surface cleanup')
  const ring = load('../screens/Home/Auralis/circularWall')
  const front = ring.circularWallPose(0, 0, 12, 160, 16, 1100, true)
  assert.equal(front.x, 0); assert.equal(front.turn, 0); assert.equal(front.scale, 1.5)
  const left = ring.circularWallPose(11, 0, 12, 160, 16, 1100, true)
  const right = ring.circularWallPose(1, 0, 12, 160, 16, 1100, true)
  assert.ok(left.x < 0 && right.x > 0 && left.turn < 0 && right.turn > 0)
  assert.equal(left.scale, right.scale); assert.ok(right.scale < front.scale)
  assert.ok(right.scale < 0.8 && ring.circularWallPose(2, 0, 12, 160, 16, 1100, true).scale < 0.55)
  assert.equal(front.roundness, 0); assert.equal(right.roundness, 1)
  assert.deepEqual(ring.circularWallPose(1, 12, 12, 160, 16, 1100, true), right)
  assert.equal(ring.circularWallPose(6, 0, 12, 160, 16, 1100, true).visible, false)
  assert.equal(ring.circularWallPose(1, 0, 12, 160, 16, 1100, false).turn, 0)
  const flat = ring.circularWallPose(1, 0, 12, 160, 16, 1100, true, 0)
  assert.equal(flat.x, 176); assert.equal(flat.scale, 1); assert.equal(flat.turn, 0)
  const between = ring.circularWallPose(1, 0, 12, 160, 16, 1100, true, 0.5)
  assert.equal(between.x, (flat.x + right.x) / 2)
  assert.equal(between.turn, right.turn / 2)
  assert.deepEqual(ring.circularWallPose(1, 12, 12, 160, 16, 1100, true, 0), flat)
  assert.equal(ring.circularWallPose(1, 0, 12, 160, 16, 1100, false, 0.5).turn, 0)
  console.log('PASS native cylindrical ring: front focus, receding symmetric neighbors, complete wrap, back-face exclusion and reduced-motion flattening')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
