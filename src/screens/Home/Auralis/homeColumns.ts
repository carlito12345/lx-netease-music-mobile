export function homeColumns(width: number, fontScale: number) {
  const available = Number.isFinite(width) ? Math.max(0, width) : 320
  const scale = Number.isFinite(fontScale) ? Math.max(1, fontScale) : 1
  return Math.max(1, Math.min(3, Math.floor((available + 10) / (180 * scale + 10))))
}
