type LyricScrollTarget<T> = {
  props: { data?: ArrayLike<T> | null }
  scrollToIndex: (options: { index: number, viewPosition: number, animated: boolean }) => void
}

// A queued lyric callback can outlive the list data it was created for.
export function followLyricIndex<T>(list: LyricScrollTarget<T> | null, lines: readonly T[], index: number, viewPosition: number, animated: boolean) {
  if (!list || list.props.data !== lines || !Number.isInteger(index) || index < 0 || index >= lines.length) return false
  list.scrollToIndex({ index, viewPosition, animated })
  return true
}
