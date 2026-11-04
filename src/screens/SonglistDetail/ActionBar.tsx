import { memo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { handleCollect, handlePlay } from './listAction'
import songlistState from '@/store/songlist/state'
import { useListInfo } from './state'
import { useAuralis } from '@/theme/auralis'
import { Glyph } from '@/screens/Home/Auralis/Primitives'
import { toast } from '@/utils/tools'

export default memo((_props: { onBack?: () => void, onMultiSelect?: () => void }) => {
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
  return <View style={{ flexDirection: 'row', gap: 18, flexWrap: 'wrap' }}>
    {[false, true].map(collect => <Pressable key={String(collect)} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => { void run(collect) }} style={{ minHeight: 54, paddingHorizontal: 24, borderRadius: 14, flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: collect ? c.surface : c.gold, opacity: busy ? 0.6 : 1 }}>
      <Glyph name={collect ? 'favorite-border' : 'play-arrow'} color={collect ? c.text : c.onGold} />
      <Text style={{ color: collect ? c.text : c.onGold, fontSize: 18, fontWeight: '600' }}>{collect ? '收藏歌单' : '播放全部'}</Text>
    </Pressable>)}
  </View>
})
