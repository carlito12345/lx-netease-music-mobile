import { useEffect, useRef, useState } from 'react'
import { Animated, PanResponder, Pressable, Text, View } from 'react-native'
import { usePlayInfo, usePlayerMusicInfo } from '@/store/player/hook'
import { getListMusicSync } from '@/utils/listManage'
import { playList, playNext, playPrev } from '@/core/player/player'
import { useAuralis } from '@/theme/auralis'
import ImmersiveArtwork from './ImmersiveArtwork'

const unwrap = (item: LX.Player.PlayMusic) => 'progress' in item ? item.metadata.musicInfo : item

export default function CoverGallery({ width, height, reduced }: { width: number, height: number, reduced: boolean }) {
  const c = useAuralis()
  const play = usePlayInfo()
  const music = usePlayerMusicInfo()
  const [songs, setSongs] = useState<LX.Player.PlayMusic[]>([])
  const translate = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const update = () => { setSongs(play.playerListId ? [...getListMusicSync(play.playerListId)] : []) }
    update(); global.app_event.on('myListMusicUpdate', update)
    return () => { global.app_event.off('myListMusicUpdate', update) }
  }, [play.playerListId, music.id])
  const gesture = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_, g) => { translate.setValue(Math.max(-60, Math.min(60, g.dx * 0.3))) },
    onPanResponderRelease: (_, g) => { if (g.dx < -45) void playNext(); else if (g.dx > 45) void playPrev(); Animated.spring(translate, { toValue: 0, useNativeDriver: true, overshootClamping: true }).start() },
    onPanResponderTerminate: () => { translate.setValue(0) },
  })).current
  const index = songs.findIndex(item => unwrap(item).id === music.id)
  const size = Math.max(100, Math.min(height - 36, width * 0.47, 350))
  const indices = index >= 0 ? [index - 2, index - 1, index, index + 1, index + 2].filter(i => i >= 0 && i < songs.length).sort((a, b) => Math.abs(b - index) - Math.abs(a - index)) : []
  return <View style={{ width, height, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }} {...gesture.panHandlers}>
    <Animated.View style={{ width, height: size + 32, transform: [{ translateX: reduced ? 0 : translate }] }}>
      {indices.length ? indices.map(i => {
        const song = unwrap(songs[i]); const offset = i - index; const center = offset === 0
        return <Pressable key={`${song.id}-${i}`} accessibilityRole="button" accessibilityLabel={center ? `正在播放：${song.name}` : `播放：${song.name}`} accessibilityState={{ selected: center }} onPress={() => { if (!center && play.playerListId) void playList(play.playerListId, i) }} style={{ position: 'absolute', left: (width - size) / 2 + offset * size * 0.48, top: center ? 0 : 18, opacity: center ? 1 : 0.72, transform: reduced ? [] : [{ perspective: 850 }, { rotateY: `${offset * -23}deg` }, { scale: center ? 1 : 0.82 }] }}>
          <View pointerEvents="none"><ImmersiveArtwork size={size} pic={center ? music.pic : song.meta.picUrl} record={false} playing={false} reduced /></View>
        </Pressable>
      }) : <View style={{ alignItems: 'center' }}><ImmersiveArtwork size={size} pic={music.pic} record={false} playing={false} reduced /></View>}
    </Animated.View>
    <Text style={{ color: c.muted, fontSize: 14, position: 'absolute', bottom: 0 }}>{index >= 0 ? `${index + 1} / ${songs.length} · 左右滑动切歌` : '左右滑动切歌'}</Text>
  </View>
}
