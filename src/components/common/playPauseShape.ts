const left = [[8, 5, 12, 7.4, 12, 16.6, 8, 19], [6, 5, 10, 5, 10, 19, 6, 19]]
const right = [[12, 7.4, 20, 12, 20, 12, 12, 16.6], [14, 5, 18, 5, 18, 19, 14, 19]]

export function playPausePoints(progress: number, second = false) {
  'worklet'
  const shape = second ? right : left
  const t = Math.max(0, Math.min(1, progress))
  return shape[0].map((value, index) => value + (shape[1][index] - value) * t).join(' ')
}
