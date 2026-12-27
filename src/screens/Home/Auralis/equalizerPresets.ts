export interface EqualizerPreset { name: string, gains: string, gainDb: number }
export function readEqualizerPresets(raw: string): EqualizerPreset[] {
  try {
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    const names = new Set<string>()
    return list.filter((item): item is EqualizerPreset => {
      if (!item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 36 || /[\x00-\x1f]/.test(item.name) || names.has(item.name)) return false
      if (typeof item.gains !== 'string' || item.gains.split(',').length !== 10 || item.gains.split(',').some((v: string) => !v.trim() || !Number.isFinite(Number(v)) || Math.abs(Number(v)) > 6)) return false
      if (!Number.isFinite(item.gainDb) || item.gainDb < -12 || item.gainDb > 12) return false
      names.add(item.name); return true
    }).slice(0, 20)
  } catch { return [] }
}

export function saveEqualizerPreset(raw: string, preset: EqualizerPreset): string {
  const value = { ...preset, name: preset.name.trim() }
  if (!readEqualizerPresets(JSON.stringify([value])).length) throw new Error('请输入 1–36 字的预设名称')
  const list = readEqualizerPresets(raw).filter(item => item.name !== value.name)
  if (list.length >= 20) throw new Error('最多保存 20 个预设，请先删除不再使用的预设')
  return JSON.stringify([...list, value])
}
