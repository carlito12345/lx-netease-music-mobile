export type LyricParticle = { x: number, y: number, seed: number, bright: boolean }
export type ParticleOrigin = { x: number, y: number, spread: number }
export type ParticleRect = { x: number, y: number, width: number, height: number }
export type ParticleTrack = { seed: number, x0: number, x1: number, x2: number, x3: number, y0: number, y1: number, y2: number, y3: number }

export function coverSwipeDirection(start: { x: number, y: number }, end: { x: number, y: number }, size: number) {
  const dx = end.x - start.x, dy = end.y - start.y
  if (Math.abs(dx) <= Math.max(16, size * 0.12) || Math.abs(dx) <= Math.abs(dy) * 1.5) return null
  return dx < 0 ? 'NEXT' as const : 'PREVIOUS' as const
}

export function lyricRevealFrame(elapsed: number, frameMs: number, flightMs = 1250, handoffMs = 180) {
  'worklet'
  const flightDuration = Math.max(300, Math.min(3000, Number.isFinite(flightMs) ? flightMs : 1250))
  const handoffDuration = Math.max(80, Math.min(600, Number.isFinite(handoffMs) ? handoffMs : 180))
  const holdEnd = flightDuration + 180, finish = holdEnd + handoffDuration
  // A slow first frame must not consume the entire visible flight.
  const next = Math.min(finish, elapsed + Math.max(0, Math.min(160, frameMs)))
  return { elapsed: next, flight: Math.min(1, next / flightDuration),
    handoff: Math.max(0, Math.min(1, (next - holdEnd) / handoffDuration)), finished: next >= finish }
}

export function sampleLyricParticles(pixels: Uint8Array | Float32Array, width: number, height: number, rect: ParticleRect,
  rowHeight: number, highlighted: number, max = 1800): LyricParticle[] {
  const points: LyricParticle[] = []
  for (let y = 1; y < height; y += 2) for (let x = 1; x < width; x += 2) {
    if (pixels[(y * width + x) * 4 + 3] < (pixels instanceof Float32Array ? 0.25 : 64)) continue
    const index = points.length
    points.push({ x: rect.x + x * rect.width / width, y: rect.y + y * rect.height / height,
      seed: ((index * 137.508 + x * 13 + y * 7) % 997) / 997, bright: Math.floor(y / rowHeight) === highlighted })
  }
  if (points.length <= max) return points
  return Array.from({ length: max }, (_, i) => points[Math.floor(i * points.length / max)])
}

export function lyricParticlePosition(dot: LyricParticle, progress: number, origin: ParticleOrigin, width: number, height: number) {
  'worklet'
  const t = Math.max(0, Math.min(1, (progress - dot.seed * 0.12) / 0.88)), inverse = 1 - t
  const startX = origin.x + (dot.seed - 0.5) * 14
  const startY = origin.y + (dot.seed - 0.5) * origin.spread
  const reach = Math.max(80, Math.abs(dot.x - startX))
  const controlX = startX + reach * (0.5 + dot.seed * 0.4)
  const controlY = startY - Math.min(height * 0.32, 180) * (0.35 + dot.seed)
  const settleX = dot.x + Math.sin(dot.seed * 19) * Math.min(width * 0.12, 110)
  const settleY = dot.y - Math.cos(dot.seed * 13) * Math.min(height * 0.08, 70)
  return { x: inverse ** 3 * startX + 3 * inverse ** 2 * t * controlX + 3 * inverse * t ** 2 * settleX + t ** 3 * dot.x,
    y: inverse ** 3 * startY + 3 * inverse ** 2 * t * controlY + 3 * inverse * t ** 2 * settleY + t ** 3 * dot.y,
    radius: 0.65 + Math.sin(Math.PI * t) * (0.45 + dot.seed * 0.6) }
}

// The curve belongs to a lyric reveal, not a frame. Keep transcendental work off the frame clock.
export function prepareParticleTrack(dot: LyricParticle, origin: ParticleOrigin, width: number, height: number): ParticleTrack {
  const x0 = origin.x + (dot.seed - .5) * 14, y0 = origin.y + (dot.seed - .5) * origin.spread
  const controlX = x0 + Math.max(80, Math.abs(dot.x - x0)) * (.5 + dot.seed * .4)
  const controlY = y0 - Math.min(height * .32, 180) * (.35 + dot.seed)
  const settleX = dot.x + Math.sin(dot.seed * 19) * Math.min(width * .12, 110)
  const settleY = dot.y - Math.cos(dot.seed * 13) * Math.min(height * .08, 70)
  return { seed: dot.seed, x0, y0, x1: 3 * (controlX - x0), y1: 3 * (controlY - y0),
    x2: 3 * (x0 - 2 * controlX + settleX), y2: 3 * (y0 - 2 * controlY + settleY),
    x3: dot.x - x0 + 3 * (controlX - settleX), y3: dot.y - y0 + 3 * (controlY - settleY) }
}
export function particleTrackPosition(track: ParticleTrack, progress: number) {
  'worklet'
  const t = Math.max(0, Math.min(1, (progress - track.seed * .12) / .88))
  return { x: ((track.x3 * t + track.x2) * t + track.x1) * t + track.x0,
    y: ((track.y3 * t + track.y2) * t + track.y1) * t + track.y0 }
}
