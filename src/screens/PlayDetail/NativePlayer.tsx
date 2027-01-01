import { useEffect, useMemo, useRef, useState } from 'react'
import { NativeEventEmitter, NativeModules, requireNativeComponent, StatusBar, View, type ViewProps } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useSetting } from '@/store/setting/hook'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo, useStatusText } from '@/store/player/hook'
import { subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import playerState from '@/store/player/state'
import { updateSetting } from '@/core/common'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { hasPlaybackFailure, play, playAvailableOffline, playNext, playPrev, togglePlay } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import { navigations, pop } from '@/navigation'
import { playerComposition, useAuralis } from '@/theme/auralis'
import { useNativePalette } from '@/components/common/NativeGallery'
import { ensurePlugin, pluginData, useInstalledPlugins } from '@/plugins/features'
import { controlOneOs, oneOsFrequency, oneOsName, oneOsTitle, useOneOsPlayback, type OneOsCommand } from '@/plugins/oneOsMedia'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import MoreActions, { type MoreActionsType } from './Vertical/Player/components/MoreBtn'
import { EqualizerSheet } from '@/plugins/features/views'
import ExtensionCenter from '../Home/Auralis/ExtensionCenter'
import { backgroundShader } from './auralisBackgroundShaders'
import { usePlaybackAppearance } from './playbackAppearance'
import { usePlayerVisualSettings } from './VisualControls'
import { toast } from '@/utils/tools'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { openOverlaySettings } from '@/plugins/miniplayer'
import { getRemoteTrackLabel, SOURCE_NAMES } from '../Home/Auralis/sources'
import { openCoverWorld } from './coverWorld'
import { LYRIC_STYLES } from './lyricStyles'

const Player = requireNativeComponent<ViewProps & { configuration: string, details: string, active: boolean, expandFromMiniPlayer: boolean }>('LXNativePlayer')
const native = NativeModules.NativeImmersiveLyrics
const events = new NativeEventEmitter(native)
const modes: LX.AppSetting['player.togglePlayMethod'][] = ['listLoop', 'random', 'singleLoop', 'list']
const modeNames = ['列表循环', '随机播放', '单曲循环', '顺序播放']
const action = (label: string, action: string, detail = '') => ({ label, action, detail, icon: ({ immersive: 'lyrics', add: 'playlist-add', queue: 'queue-music', eq: 'graphic-eq', looks: 'auto-awesome', fonts: 'format-size', overlay: 'settings', fullscreen: 'fullscreen', timer: 'timer', more: 'more-horiz', comments: 'chat-bubble-outline', releaseOem: 'play-arrow' } as Record<string, string>)[action] })
const group = (name: string, items: object[]) => items.map(item => ({ ...item, group: name }))

/** 保留现有播放、账号和列表业务；Android 持有整个播放器及每帧效果。 */
export default function NativePlayer({ componentId, onEnterImmersive, fromMiniPlayer = false }: {
  componentId: string, onEnterImmersive: () => void, fromMiniPlayer?: boolean,
}) {
  const settings = useSetting(), c = useAuralis(), palette = useNativePalette(), motion = useInterfaceMotion()
  const music = usePlayerMusicInfo(), info = usePlayMusicInfo(), status = useStatusText(), playing = useIsPlay()
  const { playback: oem, busy } = useOneOsPlayback(), appearance = usePlaybackAppearance(), visual = usePlayerVisualSettings()
  useInstalledPlugins()
  const [visible, setVisible] = useState(true), [eq, setEq] = useState(false), [extensions, setExtensions] = useState(false), [liked, setLiked] = useState(false), [saving, setSaving] = useState(false)
  const add = useRef<MusicAddModalType>(null), timer = useRef<TimeoutExitEditModalType>(null), more = useRef<MoreActionsType>(null), timeInfo = useTimeInfo()
  const track = !oem && info.musicInfo ? 'progress' in info.musicInfo ? info.musicInfo.metadata.musicInfo : info.musicInfo : null
  const mode = settings['player.togglePlayMethod']
  useEffect(() => { if (visible && playing && !oem && !appearance.low && visual.mode !== 'off') return subscribeAudioSpectrum(() => {}, () => {}, true) }, [visible, playing, !!oem, appearance.low, visual.mode])
  useEffect(() => { native.requestQueueData() }, [music.id, visual.mode])
  useEffect(() => {
    const shown = Navigation.events().registerComponentDidAppearListener(event => { if (event.componentId === componentId) setVisible(true) })
    const hidden = Navigation.events().registerComponentDidDisappearListener(event => { if (event.componentId === componentId) setVisible(false) })
    return () => { shown.remove(); hidden.remove() }
  }, [componentId])
  useEffect(() => {
    let alive = true
    const refresh = () => { void getListMusics(LIST_IDS.LOVE).then(rows => { if (alive) setLiked(rows.some(row => row.id === track?.id)) }) }
    refresh(); global.app_event.on('myListMusicUpdate', refresh)
    return () => { alive = false; global.app_event.off('myListMusicUpdate', refresh) }
  }, [track?.id])
  const details = JSON.stringify({ oem: !!oem, oemTrack: oem ? { id: oem.id || String(oem.source), title: oneOsTitle(oem), artist: oneOsFrequency(oem) || oem.subtitle, artwork: oem.artwork } : undefined,
    oemPlaying: !!oem?.playing, oemPosition: oem?.position ?? 0, oemDuration: oem?.duration ?? 0,
    controls: oem ? !busy && oem.controlsAvailable : !!music.id, seekEnabled: !oem,
    source: oem ? oneOsName[oem.source] : getRemoteTrackLabel(track) || (track ? SOURCE_NAMES[track.source] ?? '本地音乐' : ''), status: oem ? oem.message : status,
    liked, saving, canFavorite: !!track, failed: !oem && hasPlaybackFailure(), mode, modeLabel: modeNames[Math.max(0, modes.indexOf(mode))] })
  const configuration = useMemo(() => {
    const select = (label: string, key: string, choices: Array<{ label: string, value: any, plugin?: string, detail?: string }>, presentation: 'gallery' | 'choices' = 'choices', previewSetting = false) => ({ label, key, value: settings[key as keyof LX.AppSetting], choices, presentation, previewSetting })
    const range = (label: string, key: keyof LX.AppSetting, min: number, max: number, step: number, unit = '') => ({ label, key, type: 'range', value: settings[key], min, max, step, unit })
    const toggle = (label: string, key: keyof LX.AppSetting) => ({ label, key, type: 'toggle', value: settings[key] })
    return JSON.stringify({ ...palette, simple: settings['ui.simpleMode'], composition: playerComposition(c.material), material: c.material,
      systemTop: settings['ui.playerFullscreen'] || settings['ui.immersive'] ? 0 : StatusBar.currentHeight ?? 0,
      coverStyle: settings['playDetail.cover.style'], spin: settings['playDetail.isCoverSpin'] && appearance.coverAnimation && motion,
      lyricsPage: settings['playDetail.lastPage'] === 1, alignment: settings['playDetail.style.align'], radius: 16, low: appearance.low, fps: appearance.fps || 20, motion: appearance.motion && motion,
      backgroundMode: settings['ui.simpleMode'] && appearance.background === 'theme' ? 'cover' : appearance.background,
      shader: backgroundShader(appearance.background) ?? '', visual: { ...visual, profile: pluginData('visual.' + visual.mode)?.native },
      options: [
        ...group('播放与歌曲', [
          ...(!oem ? [select('播放顺序', 'player.togglePlayMethod', modes.map((value, index) => ({ label: modeNames[index], value })))] : []),
          ...(oem ? [action('返回 LX 播放队列', 'releaseOem', '暂停原车音源并返回此前的 LX 曲目')] : [action('进入沉浸歌词', 'immersive', '全屏歌词与独立视效'), ...(track ? [action('收藏到歌单', 'add', '将当前歌曲加入歌单')] : []), action('播放队列', 'queue', '点选歌曲立即播放')]),
          action('音效均衡器', 'eq', '十段调音、声音预设与原车音效'),
          ...(!oem && track ? [action('歌曲操作', 'more', '下载、分享、专辑与歌手'), ...(track.source === 'local' ? [] : [action('歌曲评论', 'comments')])] : []),
        ]),
        ...group('外观', [
          ...(!oem ? [{
            ...select('沉浸歌词样式', 'ui.immersiveLyricStyle', LYRIC_STYLES.map(({ id, name, detail }) => ({ label: name, value: id, detail }))),
            value: settings['ui.immersiveExternalEffect'] === 'native' ? settings['ui.immersiveLyricStyle'] : undefined,
            detail: '点选后立即应用经典排版',
          }] : []),
          action('扩展中心', 'decorations', '主题、沉浸歌词、字体、视效与 EQ，统一管理'),
          ...(!oem ? [
            action('封面视界', 'coverWorld', '歌单、专辑、歌手与在播队列'),
            select('歌词位置', 'playDetail.style.align', [{ label: '居左', value: 'left' }, { label: '居中', value: 'center' }, { label: '居右', value: 'right' }]),
            select('歌词净化', 'player.lyrics.cleanup', [{ label: '关闭', value: 'off' }, { label: '标准', value: 'standard', plugin: 'visual.lyric-cleanup' }, { label: '深度', value: 'deep', plugin: 'visual.lyric-cleanup' }]),
          ] : []),
        ]),
        ...group('性能与动态效果', [
          select('性能', 'player.appearance.performance', [{ label: '标准', value: 'standard' }, { label: '低内存', value: 'low-memory' }, { label: '自定义', value: 'custom' }]),
          ...(!appearance.low ? [toggle('动态背景', 'player.appearance.motion'), toggle('封面动画', 'player.appearance.coverAnimation'), ...(appearance.motion ? [select('背景帧率', 'player.appearance.fps', [{ label: '20 帧／秒', value: 20 }, { label: '30 帧／秒', value: 30 }])] : [])] : []),
        ]),
        ...group('播放习惯', [
          ...(!oem ? [toggle('自动进入沉浸歌词', 'ui.immersiveAutoEnter'), ...(settings['ui.immersiveAutoEnter'] ? [range('等待时间', 'ui.immersiveEnterDelay', 1, 30, 1, ' 秒'), action('后台唤起权限', 'overlay', '允许在后台自动进入沉浸歌词')] : [])] : []),
          action(settings['ui.playerFullscreen'] ? '退出全屏' : '全屏播放', 'fullscreen'), action('定时停止', 'timer', timeInfo.active ? '定时停止已开启' : '播放一段时间后自动停止'),
        ]),
      ] })
  }, [settings, c.material, JSON.stringify(palette), motion, appearance, visual, !!oem, track?.id, timeInfo.active])
  const latest = useRef({ oem, busy, track, liked, saving, settings, palette, onEnterImmersive }); latest.current = { oem, busy, track, liked, saving, settings, palette, onEnterImmersive }
  useEffect(() => {
    const subscription = events.addListener('lxNativeImmersiveAction', (event: { action: string, value?: any }) => {
      if (!event.action.startsWith('player:')) return
      void (async () => {
        const state = latest.current
        const send = async (command: OneOsCommand) => { if (state.oem && !state.busy && state.oem.controlsAvailable) await controlOneOs(command) }
        const name = event.action.slice(7), value = event.value
        const run = async (command: string) => {
          switch (command) {
            case 'close': await pop(componentId); break
            case 'retryVisual': native.performAction('retryVisual'); break
            case 'toggle': if (state.oem) await send(state.oem.playing ? 'PAUSE' : 'PLAY'); else await togglePlay(); break
            case 'next': if (state.oem) await send('NEXT'); else await playNext(); break
            case 'previous': if (state.oem) await send('PREVIOUS'); else await playPrev(); break
            case 'seek': if (!state.oem) global.app_event.setProgress(Number(value) / 1000); break
            case 'seekLine': { const row = JSON.parse(String(value)); if (row.id === playerState.musicInfo.id) global.app_event.setProgress(row.position / 1000); break }
            case 'page': updateSetting({ 'playDetail.lastPage': value ? 1 : 0 }); break
            case 'mode': if (!state.oem) updateSetting({ 'player.togglePlayMethod': modes[(modes.indexOf(state.settings['player.togglePlayMethod']) + 1) % modes.length] }); break
            case 'favorite': if (state.track && !state.saving) { setSaving(true); try { if (state.liked) await removeListMusics(LIST_IDS.LOVE, [state.track.id]); else await addListMusics(LIST_IDS.LOVE, [state.track], state.settings['list.addMusicLocationType']) } finally { setSaving(false) } }; break
            case 'immersive': if (!state.oem) state.onEnterImmersive(); break
            case 'queue': native.requestQueue(); break
            case 'queueData': native.requestQueueData(); break
            case 'eq': setEq(true); break
            case 'add': if (state.track) add.current?.show({ musicInfo: state.track, listId: info.listId ?? '', isMove: false }); break
            case 'timer': timer.current?.show(); break
            case 'more': more.current?.show(); break
            case 'comments': await navigations.pushCommentScreen(componentId); break
            case 'decorations': setExtensions(true); break
            case 'coverWorld': await openCoverWorld('mosaic', state.palette); break
            case 'overlay': await openOverlaySettings(); break
            case 'fullscreen': updateSetting({ 'ui.playerFullscreen': !state.settings['ui.playerFullscreen'], 'ui.immersive': false }); break
            case 'releaseOem': play(); break
            case 'retry': play(); break
            case 'offline': await playAvailableOffline(); break
            case 'interaction': break
          }
        }
        if (name !== 'option') { await run(name); return }
        const item = JSON.parse(String(value))
        if (item.action) { await run(item.action); return }
        if (item.key === 'ui.immersiveLyricStyle') {
          const style = LYRIC_STYLES.find(choice => choice.id === item.value)
          if (style) updateSetting({ 'ui.immersiveLyricStyle': style.id, 'ui.immersiveExternalEffect': 'native', 'ui.immersiveExperience': 'lyrics' })
          return
        }
        if (item.key) {
          if (item.plugin) await ensurePlugin(item.plugin)
          updateSetting({ [item.key]: item.value })
        }
      })().catch(error => { const text = error instanceof Error ? error.message : '操作未完成，请重试'; native.message(text); toast(text) })
    })
    return () => { subscription.remove() }
  }, [componentId, info.listId])
  return <View style={{ flex: 1 }}><Player style={{ flex: 1 }} configuration={configuration} details={details}
    active={visible && !eq && !extensions} expandFromMiniPlayer={fromMiniPlayer} />
    <ExtensionCenter visible={extensions} onClose={() => { setExtensions(false) }} />
    {eq && <EqualizerSheet quick original={!!oem} onClose={() => { setEq(false) }} />}
    <MusicAddModal ref={add} /><TimeoutExitEditModal ref={timer} timeInfo={timeInfo} /><MoreActions ref={more} componentId={componentId} presentation="sheet" />
  </View>
}
