import { memo, useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { handleCollect, handlePlay } from './listAction'
import songlistState from '@/store/songlist/state'
import { useListInfo } from './state'
import { useAuralis } from '@/theme/auralis'
import { Glyph } from '@/screens/Home/Auralis/Primitives'
import { toast } from '@/utils/tools'

export default memo(({ title, compact = false, iconOnly = false }: { title?: ReactNode, compact?: boolean, iconOnly?: boolean }) => {
  const c = useAuralis()
  const info = useListInfo()
  const [busy, setBusy] = useState(false)
  const run = async (collect: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      if (collect) await handleCollect(info.id, info.source, songlistState.listDetailInfo.info.name || info.name)
      else await handlePlay(info.id, info.source, songlistState.listDetailInfo.list)
    } catch { toast(collect ? '收藏失败，请重试' : '播放失败，请检查音源设置') }
    finally { setBusy(false) }
  }
  const button = (collect: boolean) => {
    const label = collect ? '收藏歌单' : '播放全部'
    const color = collect ? c.text : c.onGold
    return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: busy, busy }}
      disabled={busy} onPress={() => { void run(collect) }}
      style={{ minWidth: 48, minHeight: compact ? 48 : 54, paddingHorizontal: iconOnly ? 0 : compact ? 12 : 16,
        borderRadius: 14, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
        backgroundColor: collect ? c.surface : c.gold, opacity: busy ? 0.6 : 1 }}>
      <Glyph name={collect ? 'favorite-border' : 'play-arrow'} color={color} />
      {!iconOnly && <Text numberOfLines={1} style={{ color, fontSize: compact ? 16 : 18, fontWeight: '600' }}>{label}</Text>}
    </Pressable>
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    {title}
    {button(false)}
    {button(true)}
  </View>
})
