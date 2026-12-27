import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { getLocalLyricOptions, saveLocalLyricOptions, type LocalLyricOptions } from '@/core/music/localLyricOptions'
import { searchLrcLib, type LrcLibTrack } from '@/core/music/lrclib'
import { loadTrackLyrics, updateTrackLyricOffset } from '@/core/player/player'
import { usePlayMusicInfo } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { Action, Choice } from '../Home/Auralis/Primitives'

export default function LocalLyricControls() {
  const { musicInfo } = usePlayMusicInfo()
  if (!musicInfo) return null
  return <TrackControls key={musicInfo.id} track={musicInfo} />
}

function TrackControls({ track }: { track: LX.Player.PlayMusic }) {
  const c = useAuralis()
  const local = !('progress' in track) && track.source === 'local' && !('oneDrive' in track.meta)
  const metadata = 'progress' in track ? track.metadata.musicInfo : track
  const [options, setOptions] = useState<LocalLyricOptions>()
  const [query, setQuery] = useState([metadata.name, metadata.singer].filter(Boolean).join(' '))
  const [results, setResults] = useState<LrcLibTrack[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    void getLocalLyricOptions(track.id).then(value => { if (mounted.current) setOptions(value) })
    return () => { mounted.current = false }
  }, [track.id])

  const save = async (next: LocalLyricOptions) => {
    if (pending.current || playerState.playMusicInfo.musicInfo?.id !== track.id) return
    pending.current = true
    setSaving(true)
    try {
      await saveLocalLyricOptions(track.id, next)
      if (mounted.current) setOptions(next)
      if (playerState.playMusicInfo.musicInfo?.id === track.id) {
        if (next.selection !== options?.selection) await loadTrackLyrics(track)
        else updateTrackLyricOffset(track, next.offset)
      }
    } catch {
      if (mounted.current) toast('歌词设置保存失败')
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
    }
  }
  const search = async () => {
    if (!query.trim() || searching) return
    setSearching(true)
    setResults(null)
    try {
      const matches = await searchLrcLib(query)
      if (mounted.current) setResults(matches)
    } catch {
      if (mounted.current) toast('LRCLIB 暂时无法连接')
    } finally {
      if (mounted.current) setSearching(false)
    }
  }

  if (!options) return null
  const changeOffset = (amount: number) => { void save({ ...options, offset: Math.max(-10000, Math.min(10000, options.offset + amount)) }) }
  return <View style={{ gap: 8, paddingVertical: 14 }}>
    <Text accessibilityRole="header" style={{ color: c.text, fontSize: 18, fontWeight: '600' }}>单曲歌词校准</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ color: c.text, flex: 1, fontSize: 16 }}>单曲偏移 {options.offset > 0 ? '+' : ''}{options.offset} ms</Text>
      <Action label="延后歌词 250 毫秒" icon="remove" onPress={() => { changeOffset(-250) }} />
      <Action label="提前歌词 250 毫秒" icon="add" onPress={() => { changeOffset(250) }} />
      <Action label="重置歌词偏移" icon="refresh" onPress={() => { void save({ ...options, offset: 0 }) }} />
    </View>
    {local && <>
    <Choice label="使用自动匹配" detail={options.selection?.label ?? '优先使用本地歌词文件'} selected={!options.selection} disabled={saving || !options.selection} onPress={() => { void save({ offset: options.offset }) }} />
    <TextInput accessibilityLabel="LRCLIB 歌词搜索关键词" value={query} onChangeText={setQuery} maxLength={200} returnKeyType="search"
      onSubmitEditing={() => { void search() }} placeholder="输入歌名或歌手" placeholderTextColor={c.muted}
      style={{ minHeight: 52, borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingHorizontal: 12, color: c.text, fontSize: 16 }} />
    <Choice label={searching ? '正在搜索…' : '搜索 LRCLIB 歌词'} disabled={searching || !query.trim()} onPress={() => { void search() }} />
    {results?.length === 0 && <Text style={{ color: c.muted }}>没有找到带时间轴的歌词</Text>}
    {results?.map(result => <Choice key={result.id} label={result.trackName} detail={[result.artistName, result.albumName, `${Math.round(result.duration)} 秒`].filter(Boolean).join(' · ')} selected={options.selection?.id === result.id}
      disabled={saving} onPress={() => { void save({ ...options, selection: { id: result.id, label: `${result.trackName} · ${result.artistName}`, lyric: result.syncedLyrics } }) }} />)}
    </>}
  </View>
}
