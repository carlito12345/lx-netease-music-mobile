import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { getListMusics, addListMusics, removeListMusics } from '@/core/list'
import { updateSetting } from '@/core/common'
import { LIST_IDS } from '@/config/constant'
import { pop } from '@/navigation'
import settingState from '@/store/setting/state'
import { getNavigationBottomInset } from '@/utils/nativeModules/utils'
import { toast } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import ThemeBackdrop from '@/components/common/ThemeBackdrop'
import PlayerPlaylist, { type PlayerPlaylistType } from '@/components/player/PlayerPlaylist'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import { Action, Choice, Sheet } from '../Home/Auralis/Primitives'
import { getQishuiSourceLabel } from '../Home/Auralis/sources'
import ThemeCenter from '../Home/Auralis/ThemeCenter'
import ImmersiveArtwork from './ImmersiveArtwork'
import ImmersiveLyrics from './ImmersiveLyrics'
import CoverGallery from './CoverGallery'
import NativeSlider from './NativeSeekBar'
import ImmersiveLyricStage from './ImmersiveLyricStage'

const modes: Array<{ id: LX.AppSetting['player.togglePlayMethod'], name: string, icon: string }> = [
  { id: 'listLoop', name: '列表循环', icon: 'repeat' }, { id: 'random', name: '随机播放', icon: 'shuffle' },
  { id: 'singleLoop', name: '单曲循环', icon: 'repeat-one' }, { id: 'list', name: '顺序播放', icon: 'queue-music' },
]
export const IMMERSIVE_LAYOUTS = [
  { id: 'album', name: '封面与歌词', detail: '专辑封面和同步歌词同屏' },
  { id: 'lyrics', name: '歌词优先', detail: '更大的歌词视野，点击歌词跳转' },
  { id: 'record', name: '唱片空间', detail: '旋转唱片，材质跟随全局主题' },
  { id: 'gallery', name: '立体封面', detail: '浏览当前播放列表，滑动或点选切歌' },
] as const

function FullScreenPlayer({ componentId }: { componentId: string }) {
  const c = useAuralis()
  const window = useWindowDimensions()
  const [box, setBox] = useState({ width: window.width, height: window.height })
  const landscape = box.width > box.height
  const compact = box.width < 500 || box.height < 550
  const music = usePlayerMusicInfo()
  const info = usePlayMusicInfo()
  const track = info.musicInfo ? 'progress' in info.musicInfo ? info.musicInfo.metadata.musicInfo : info.musicInfo : null
  const playing = useIsPlay()
  const progress = useProgress()
  const status = useStatusText()
  const qishuiSource = getQishuiSourceLabel(track)
  const sourceCaption = qishuiSource ? [qishuiSource, status].filter(Boolean).join(' · ')
    : status || (track?.source === 'local' ? '本地音乐' : '')
  const mode = useSettingValue('player.togglePlayMethod')
  const layout = useSettingValue('ui.immersiveLayout')
  const margin = useSettingValue('ui.fullscreenMargin')
  const spin = useSettingValue('playDetail.isCoverSpin')
  const autoImmersive = useSettingValue('ui.immersiveAutoEnter')
  const lyricFont = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const [reduced, setReduced] = useState(false)
  const [active, setActive] = useState(AppState.currentState === 'active')
  const [inset, setInset] = useState(0)
  const [seek, setSeek] = useState<number | null>(null)
  const draggingSeek = useRef(false)
  const [liked, setLiked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState(false)
  const [themesOpen, setThemesOpen] = useState(false)
  const queue = useRef<PlayerPlaylistType>(null)
  const add = useRef<MusicAddModalType>(null)
  const timer = useRef<TimeoutExitEditModalType>(null)
  const timeInfo = useTimeInfo()
  const currentMode = modes.find(item => item.id === mode) ?? modes[0]
  const setLayout = (value: LX.AppSetting['ui.immersiveLayout']) => { updateSetting({ 'ui.immersiveLayout': value }) }
  useEffect(() => {
    let mounted = true
    void getNavigationBottomInset().then(value => { if (mounted) setInset(value) })
    return () => { mounted = false }
  }, [window.width, window.height])
  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value) })
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    const app = AppState.addEventListener('change', state => { setActive(state === 'active') })
    return () => { mounted = false; motion.remove(); app.remove() }
  }, [])
  useEffect(() => {
    let mounted = true
    const refresh = () => { void getListMusics(LIST_IDS.LOVE).then(list => { if (mounted) setLiked(list.some(item => item.id === track?.id)) }) }
    refresh(); global.app_event.on('myListMusicUpdate', refresh)
    return () => { mounted = false; global.app_event.off('myListMusicUpdate', refresh) }
  }, [track?.id])
  const like = async () => {
    if (!track || saving) return
    setSaving(true)
    try {
      if (liked) await removeListMusics(LIST_IDS.LOVE, [track.id])
      else await addListMusics(LIST_IDS.LOVE, [track], settingState.setting['list.addMusicLocationType'])
    } catch { toast('收藏失败，请重试') } finally { setSaving(false) }
  }
  const cycle = () => {
    const next = modes[(modes.findIndex(item => item.id === mode) + 1) % modes.length]
    updateSetting({ 'player.togglePlayMethod': next.id }); toast(next.name)
  }
  const horizontalInset = Math.max(18, margin)
  const bodyWidth = box.width - horizontalInset * 2
  const coverSize = Math.max(72, Math.min(landscape ? bodyWidth * 0.36 : bodyWidth * 0.56, box.height * (compact ? 0.23 : 0.31), 360))
  const title = <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: compact ? 4 : 12 }}>
    <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: c.text, fontSize: compact ? 20 : 26, fontWeight: '700', textAlign: 'center' }}>{music.name || '选择歌曲开始播放'}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: compact ? 14 : 16, marginTop: 5, textAlign: 'center' }}>{music.singer || '未知歌手'}</Text></View>
    <Action label={liked ? '从我喜欢移除' : '加入我喜欢'} icon={liked ? 'favorite' : 'favorite-border'} disabled={!track || saving} onPress={() => { void like() }} style={{ backgroundColor: 'transparent', borderWidth: 0, width: 48, minHeight: 48 }} />
  </View>
  const artwork = layout === 'gallery' ? <CoverGallery width={landscape ? bodyWidth * 0.51 : bodyWidth} height={coverSize + 38} reduced={reduced} /> : <ImmersiveArtwork size={coverSize} pic={music.pic} record={layout === 'record'} playing={playing && active && spin} reduced={reduced} onPress={() => { setLayout('lyrics') }} />
  const body = layout === 'lyrics' ? <View style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: 900, alignSelf: 'center' }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 }}><ImmersiveArtwork size={compact ? 48 : 64} pic={music.pic} record={false} playing={false} reduced /><View style={{ flex: 1 }}>{title}</View></View>
    <ImmersiveLyrics reduced={reduced} prominent />
  </View> : landscape ? <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap: 24, alignItems: 'center' }}>
    <View style={{ width: bodyWidth * (layout === 'gallery' ? 0.51 : 0.42), alignItems: 'center' }}>{artwork}</View>
    <View style={{ flex: 1, alignSelf: 'stretch', minHeight: 0 }}>{title}<ImmersiveLyrics reduced={reduced} /></View>
  </View> : <View style={{ flex: 1, minHeight: 0, alignItems: 'center' }}>
    {artwork}<View style={{ width: '100%', maxWidth: 620 }}>{title}</View><View style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: 720 }}><ImmersiveLyrics reduced={reduced} /></View>
  </View>
  return <View onLayout={event => { setBox(event.nativeEvent.layout) }} style={{ flex: 1, backgroundColor: c.background, paddingHorizontal: horizontalInset, paddingTop: Math.max(12, margin), paddingBottom: Math.max(16, margin) + inset }}>
    <ThemeBackdrop />
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 12, marginBottom: compact ? 8 : 18 }}>
      <Action label="收起播放器" icon="expand-more" onPress={() => { void pop(componentId) }} />
      <Text numberOfLines={1} style={{ color: c.muted, fontSize: 16, flex: 1 }}>全屏播放器</Text>
      <Action label="装扮中心" icon="palette" onPress={() => { setThemesOpen(true) }} />
      <Action label="沉浸播放设置" icon="tune" onPress={() => { setSettings(true) }} />
      <Action label="退出沉浸播放" icon="fullscreen-exit" onPress={() => { updateSetting({ 'ui.immersivePlayer': false }) }} />
    </View>
    {body}
    <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: 6, flexShrink: 0 }}>
      <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, textAlign: 'center', minHeight: 18 }}>{sourceCaption}</Text>
      <NativeSlider accessibilityRole="adjustable" accessibilityLabel="沉浸播放进度" accessibilityState={{ disabled: !progress.maxPlayTime }} accessibilityValue={{ min: 0, max: Math.max(1, progress.maxPlayTime), now: seek ?? progress.nowPlayTime }}
        accessibilityActions={[{ name: 'increment', label: '快进 10 秒' }, { name: 'decrement', label: '后退 10 秒' }]}
        onAccessibilityAction={event => { if (progress.maxPlayTime) global.app_event.setProgress(Math.max(0, Math.min(progress.maxPlayTime, progress.nowPlayTime + (event.nativeEvent.actionName === 'increment' ? 10 : -10)))) }}
        style={{ width: '100%', height: 48 }} minimumValue={0} maximumValue={Math.max(1, progress.maxPlayTime)} lowerLimit={0} upperLimit={Math.max(1, progress.maxPlayTime)} value={seek ?? progress.nowPlayTime} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.muted} thumbTintColor={c.gold} disabled={!progress.maxPlayTime}
        onRNCSliderSlidingStart={event => { draggingSeek.current = true; setSeek(event.nativeEvent.value) }}
        onChange={event => { if (event.nativeEvent.fromUser === false) return; if (draggingSeek.current) setSeek(event.nativeEvent.value); else global.app_event.setProgress(event.nativeEvent.value) }}
        onRNCSliderSlidingComplete={event => { draggingSeek.current = false; global.app_event.setProgress(event.nativeEvent.value); setSeek(null) }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 14, marginTop: -4 }}><Text style={{ color: c.muted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{seek == null ? progress.nowPlayTimeStr : `${Math.floor(seek / 60).toString().padStart(2, '0')}:${Math.floor(seek % 60).toString().padStart(2, '0')}`}</Text><Text style={{ color: c.muted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{progress.maxPlayTimeStr}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingTop: 10 }}>
        <Action label={currentMode.name} icon={currentMode.icon} onPress={cycle} style={styles.secondary} />
        <Action label="上一首" icon="skip-previous" iconSize={32} onPress={() => { void playPrev() }} style={styles.secondary} />
        <Action label={playing ? '暂停' : '播放'} icon={playing ? 'pause' : 'play-arrow'} iconSize={38} disabled={!music.id} onPress={() => { void togglePlay() }} accent style={{ width: compact ? 60 : 70, minHeight: compact ? 60 : 70, borderRadius: c.material === 'metal' ? 14 : 40 }} />
        <Action label="下一首" icon="skip-next" iconSize={32} onPress={() => { void playNext() }} style={styles.secondary} />
        <Action label="播放队列" icon="queue-music" onPress={() => { queue.current?.show() }} style={styles.secondary} />
      </View>
    </View>
    <Sheet visible={settings} title="全屏播放器样式" onClose={() => { setSettings(false) }}>
      <Choice label="进入沉浸歌词" detail="六款独立歌词样式" onPress={() => { updateSetting({ 'ui.immersiveExperience': 'lyrics' }) }} />
      {IMMERSIVE_LAYOUTS.map(item => <Choice key={item.id} label={item.name} detail={item.detail} selected={layout === item.id} onPress={() => { setLayout(item.id); setSettings(false) }} />)}
      <Choice label="15 秒后自动沉浸" detail={autoImmersive ? '已开启 · 正常播放页无操作时进入' : '已关闭'} onPress={() => { updateSetting({ 'ui.immersiveAutoEnter': !autoImmersive }) }} />
      <Choice label="唱片旋转" detail={spin ? '播放时旋转，暂停时停止' : '已关闭'} onPress={() => { updateSetting({ 'playDetail.isCoverSpin': !spin }) }} />
      <Choice label="歌词字号" detail={`${lyricFont / 10}`} onPress={() => { updateSetting({ 'playDetail.vertical.style.lrcFontSize': lyricFont >= 320 ? 180 : lyricFont + 20 }) }} />
      <Choice label="收藏到歌单" onPress={() => { setSettings(false); if (track) add.current?.show({ musicInfo: track, listId: info.listId ?? '', isMove: false }) }} />
      <Choice label="定时停止" detail={timeInfo.active ? '已开启' : '未开启'} onPress={() => { setSettings(false); timer.current?.show() }} />
    </Sheet>
    <ThemeCenter visible={themesOpen} onClose={() => { setThemesOpen(false) }} />
    <PlayerPlaylist ref={queue} /><MusicAddModal ref={add} /><TimeoutExitEditModal ref={timer} timeInfo={timeInfo} />
  </View>
}
export default function ImmersivePlayer({ componentId }: { componentId: string }) {
  const experience = useSettingValue('ui.immersiveExperience')
  return experience === 'player' ? <FullScreenPlayer componentId={componentId} /> : <ImmersiveLyricStage componentId={componentId} />
}
const styles = StyleSheet.create({ secondary: { backgroundColor: 'transparent', borderWidth: 0, width: 48, minHeight: 48 } })
