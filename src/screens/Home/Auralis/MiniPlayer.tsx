import { useRef } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Image from '@/components/common/Image'
import { useIsPlay, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { togglePlay } from '@/core/player/player'
import { navigations } from '@/navigation'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import { useAuralis } from '@/theme/auralis'
import { Glyph } from './Primitives'
import RecordArtwork from './RecordArtwork'
import { useWindowSize } from '@/utils/hooks'

export default function MiniPlayer({ componentId, bottom = 30, onHeight, docked = false }: {
  componentId: string, bottom?: number, onHeight?: (height: number) => void, docked?: boolean,
}) {
  const c = useAuralis()
  const { width } = useWindowSize()
  const music = usePlayerMusicInfo()
  const playing = useIsPlay()
  const progress = useProgress()
  const status = useStatusText()
  const queue = useRef<PlayerPlaylistType>(null)
  const percent = progress.maxPlayTime > 0 ? Math.max(0, Math.min(100, progress.nowPlayTime / progress.maxPlayTime * 100)) : 0
  return <>
    <View onLayout={event => { onHeight?.(event.nativeEvent.layout.height) }} style={[s.capsule, { bottom, width: Math.min(382, width - 54), backgroundColor: c.surface, borderColor: c.material === 'metal' ? c.gold : c.border, borderRadius: c.material === 'metal' ? 12 : c.material === 'glass' ? 24 : 50 }, docked && s.docked]}>
      <Pressable accessibilityRole="button" accessibilityLabel={music.id ? `打开播放器：${music.name}` : '未播放，选择歌曲开始播放'} accessibilityHint="长按打开播放队列" onLongPress={() => { queue.current?.show() }} onPress={() => { if (music.id) navigations.pushPlayDetailScreen(componentId, true) }} style={s.body}>
        {docked ? <View style={[s.dockCover, { backgroundColor: c.raised, borderRadius: c.material === 'ember' ? 9 : 22 }]}>
          {music.pic ? <Image url={music.pic} style={StyleSheet.absoluteFill} /> : <Glyph name="album" color={c.gold} />}
        </View> : <View style={[s.disc, { borderColor: c.gold, backgroundColor: c.raised }]}><View style={[s.groove, { borderColor: c.border }]}>{music.pic ? <Image url={music.pic} style={s.cover} /> : <RecordArtwork size={70} />}</View></View>}
        <View style={s.info}>
          <Text numberOfLines={1} style={{ fontSize: 19, fontWeight: '700', color: c.text }}>{music.name || '未播放'}</Text>
          <Text numberOfLines={1} style={{ fontSize: 14, color: c.muted, marginTop: 3 }}>{music.id ? (status || music.singer || '未知歌手') : '选择歌曲开始播放'}</Text>
          <View style={[s.track, { backgroundColor: c.border }]}><View style={{ height: 3, width: `${percent}%`, backgroundColor: c.gold }} /></View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? '暂停' : '播放'} accessibilityState={{ disabled: !music.id }} disabled={!music.id} onPress={() => { void togglePlay() }} style={({ pressed }) => [s.play, { borderColor: c.gold, opacity: pressed ? 0.6 : 1 }, docked && { width: 48, height: 48, borderColor: c.border, backgroundColor: c.raised }]}>
        <Glyph name={playing ? 'pause' : 'play-arrow'} size={32} color={music.id ? c.gold : c.muted} />
      </Pressable>
    </View>
    <PlayerPlaylist ref={queue} />
  </>
}
const s = StyleSheet.create({
  capsule: { position: 'absolute', bottom: 30, left: 27, minHeight: 94, padding: 3, paddingRight: 9, borderRadius: 50, borderWidth: 1, flexDirection: 'row', alignItems: 'center', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.3, shadowRadius: 16 },
  docked: { position: 'relative', bottom: 0, left: 0, width: '100%', minHeight: 62, paddingHorizontal: 9, borderRadius: 19, elevation: 0 },
  dockCover: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  disc: { width: 88, height: 88, borderRadius: 44, borderWidth: 2, backgroundColor: '#080d13', alignItems: 'center', justifyContent: 'center' },
  groove: { borderWidth: 1, width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  cover: { width: 59, height: 59, borderRadius: 30 }, info: { flex: 1, minWidth: 0, paddingRight: 11, paddingVertical: 10 }, track: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 7 },
  play: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
})
