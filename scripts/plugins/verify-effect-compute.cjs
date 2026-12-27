const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const ts = require('typescript')
function load(name) {
  const source = fs.readFileSync(path.join(__dirname, '../../src/screens/PlayDetail', name + '.ts'), 'utf8')
  const exports = {}
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports })
  return exports
}
const particles = load('particleLyrics'), visuals = load('visualEffects')
let positions = 0, vertices = 0
for (const [width, height] of [[360, 780], [720, 960], [1920, 1440], [1440, 1920]]) {
  for (let i = 0; i < 1800; i++) {
    const dot = { x: i * 137.508 % width, y: i * 39.7 % height, seed: (i * 137.508 % 997) / 997, bright: i % 2 === 0 }, origin = { x: width * .45, y: height * .25, spread: height * .1 }
    const track = particles.prepareParticleTrack(dot, origin, width, height)
    for (const t of [-1, 0, .001, .1, .25, .5, .7, .9, 1, 1.5]) {
      const before = particles.lyricParticlePosition(dot, t, origin, width, height), after = particles.particleTrackPosition(track, t)
      assert(Math.abs(after.x - before.x) < 1e-9 && Math.abs(after.y - before.y) < 1e-9); positions++
    }
  }
  for (let frame = -2; frame <= 102; frame++) {
    const phase = frame / 100, points = [], face = { moveTo: (...p) => points.push(p), lineTo: (...p) => points.push(p), close() {} }
    visuals.drawAeroShards(face, width, height, phase, .3, .1)
    let index = 0
    // Original geometric equations, before seed precomputation and angle addition.
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 11; i++) {
      const unit = Math.min(width / 11, height / 3.8), seed = i * 2.37 + layer * 4.21
      const t = ((i / 11 + layer * .091 + phase * (layer + 1)) % 1 + 1) % 1
      const x = t * (width + 3 * unit) - 1.5 * unit, y = height * (.49 + (layer - 1) * .18 + Math.sin(t * 5.7 + layer * .75 + phase * 3) * (.14 + .3 * .09))
      const w = unit * (.46 + layer * .25 + Math.sin(seed) * .16) * (1 + .3 * .28 + .1 * .13), h = w * (.32 + .16 * Math.cos(seed)), tilt = w * (.33 + .16 * Math.sin(seed + phase * 12))
      for (const expected of [[x - w, y + tilt], [x + w * .53, y - h - tilt], [x + w, y - tilt], [x - w * .42, y + h + tilt]]) {
        expected.forEach((v, axis) => { assert(Math.abs(v - points[index][axis]) < 1e-9); vertices++ }); index++
      }
    }
  }
}
const reference = ({ bins, waveform = [] }) => !Array.isArray(bins) || bins.length < 32 ? null : {
  bins: Array.from({ length: 32 }, (_, i) => {
    const from = Math.floor(i * bins.length / 32), to = Math.floor((i + 1) * bins.length / 32)
    let sum = 0; for (let j = from; j < to; j++) sum += visuals.visualNumber(bins[j], 0, 0, 1)
    return sum / (to - from)
  }), waveform: Array.from({ length: 64 }, (_, i) => visuals.visualNumber(waveform[Math.floor(i * waveform.length / 64)], 0, -1, 1)),
}
for (const size of [0, 31, 32, 33, 64, 128, 257]) for (const length of [0, 1, 16, 64, 129]) {
  const data = { bins: Array.from({ length: size }, (_, i) => i % 7 === 0 ? NaN : Math.sin(i * .77) * 2), waveform: Array.from({ length }, (_, i) => Math.cos(i * .31) * 2) }
  assert.deepEqual(JSON.parse(JSON.stringify(visuals.visualFrame(data))), reference(data))
  const changed = { bins: data.bins.map(() => .7), waveform: [] }
  assert.deepEqual(JSON.parse(JSON.stringify(visuals.visualFrame(changed))), reference(changed))
}
assert.equal(particles.lyricRevealFrame(1600, 160).finished, true)
assert.equal(particles.lyricRevealFrame(0, 1000).elapsed, 160)
assert.equal(particles.lyricRevealFrame(0, 16, NaN, Infinity).elapsed, 16)
console.log(`PASS effect computation: ${positions} particle positions, ${vertices} vertex coordinates, 35 spectrum shapes, bounded clocks and no retained audio samples`)
