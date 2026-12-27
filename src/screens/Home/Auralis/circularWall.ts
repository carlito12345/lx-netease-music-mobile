export function circularWallPose(index: number, position: number, count: number, size: number, gap: number, perspective: number, motion: boolean, amount = 1) {
  'worklet'
  const distance = ((index - position + count / 2) % count + count) % count - count / 2
  const blend = motion && count >= 3 ? Math.max(0, Math.min(1, amount)) : 0
  const flat = distance * (size + gap), near = Math.abs(distance) < 4
  if (!blend) return { x: flat, scale: 1, turn: 0, depth: -Math.abs(distance), roundness: 0, visible: near, opacity: near ? 1 : 0 }
  const angle = distance * Math.PI * 2 / count
  const radius = (size + gap) / (2 * Math.sin(Math.PI / Math.max(3, count)))
  const depth = radius * (Math.cos(angle) - 1)
  const projection = perspective / (perspective - depth)
  const scale = 1.5 / (1 + Math.abs(distance) * 0.9)
  const front = Math.abs(angle) < Math.PI / 2 - 0.0001
  return { x: flat + (radius * Math.sin(angle) * projection - flat) * blend, scale: 1 + (scale - 1) * blend,
    turn: angle * 180 / Math.PI * blend, depth: -Math.abs(distance) + (depth + Math.abs(distance)) * blend,
    roundness: Math.min(1, Math.abs(distance)) * blend,
    visible: near && (front || blend < 1), opacity: near ? front ? 1 : 1 - blend : 0 }
}
