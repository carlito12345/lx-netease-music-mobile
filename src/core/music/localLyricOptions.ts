import AsyncStorage from '@react-native-async-storage/async-storage'

export interface LocalLyricOptions {
  offset: number
  selection?: { id: number, label: string, lyric: string }
}

const storageKey = (id: string) => `@local_lyric_options:${id}`
const clampOffset = (value: number) => Number.isFinite(value) ? Math.max(-10000, Math.min(10000, Math.round(value))) : 0

export async function getLocalLyricOptions(id: string): Promise<LocalLyricOptions> {
  try {
    const options = JSON.parse((await AsyncStorage.getItem(storageKey(id))) ?? '{}') as Partial<LocalLyricOptions>
    return { offset: clampOffset(options.offset ?? 0), selection: options.selection }
  } catch {
    return { offset: 0 }
  }
}

export function saveLocalLyricOptions(id: string, options: LocalLyricOptions) {
  return options.offset || options.selection
    ? AsyncStorage.setItem(storageKey(id), JSON.stringify(options))
    : AsyncStorage.removeItem(storageKey(id))
}

export function applyLocalLyricOffset(lyric: string, offset: number) {
  if (!lyric || !offset) return lyric
  const tag = /\[offset:\s*([+-]?\d+)\s*\]/gi
  const original = Array.from(lyric.matchAll(tag)).pop()?.[1]
  return `[offset:${Number(original ?? 0) + offset}]\n${lyric.replace(tag, '')}`
}
