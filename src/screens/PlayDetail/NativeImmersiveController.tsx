import { useEffect, useMemo, useState } from 'react'
import { NativeEventEmitter, NativeModules, Platform, processColor } from 'react-native'
import { useSetting } from '@/store/setting/hook'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { useAuralis, THEME_COLLECTIONS } from '@/theme/auralis'
import { BUNDLED_THEME_COLLECTIONS } from '@/theme/pluginThemes'
import { applyCollection } from '@/theme/appearance'
import { INTERFACE_FONT } from '@/theme/interfaceFont'
import { updateSetting } from '@/core/common'
import { play, pause, playNext, playPrev, playList } from '@/core/player/player'
import { addTempPlayList, removeTempPlayList } from '@/core/player/tempPlayList'
import { getListMusicSync } from '@/utils/listManage'
import { installedPlugin, ensurePlugin, pluginReady, loadPluginFont, pluginData, pluginFile, usePlugins, lyricPlugin, externalPlugin } from '@/plugins/features'
import { getLyricOffset, useLrcSet } from '@/plugins/lyric'
import { useOneOsPlayback } from '@/plugins/oneOsMedia'
import { subscribeAudioSpectrum } from '@/components/echo/useAudioSpectrum'
import { lyricPalette, lyricTokens, parseTimedLyrics, LYRIC_STYLES, RIPPLE_MATERIALS } from './lyricStyles'
import { lyricFonts, lyricGradientStops, lyricGradientPalettes } from './lyricAppearance'
import { BACKGROUNDS, appearancePolicy, backgroundScrim } from './playbackAppearance'
import { EFFECT_GROUPS, resolveExternalEffect } from './immersiveEffects'
import { backgroundShader } from './auralisBackgroundShaders'
import { openFontLibrary } from './FontLibrary'
import DecorationCenter from './DecorationCenter'
import { openDecorationCenter, type DecorationPage } from './decorationNavigation'
import { toggleTranslation } from '@/core/lyric'
import { useVisualRecovery } from './useVisualRecovery'
import { toast } from '@/utils/tools'
import { getPosition } from '@/plugins/player'
import { saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'
import { coverCollection, switchCoverMode, type CoverMode } from './coverWorld'

const native = NativeModules.NativeImmersiveLyrics
const emitter = native && Platform.OS === 'android' ? new NativeEventEmitter(native) : null
const choice = (label: string, value: unknown, plugin = '') => ({ label, value, plugin })
const group = (name: string, rows: object[]) => rows.map(row => ({ ...row, group: name }))
const unwrap = (entry: LX.Player.PlayMusic) => 'progress' in entry ? entry.metadata.musicInfo : entry

/** 仅传送曲目、配置与播放锚点；沉浸页的界面和每帧绘制不经过 React。 */
export default function NativeImmersiveController() {
  const settings = useSetting(), theme = useAuralis(), plugins = usePlugins()
  const music = usePlayerMusicInfo(), playing = useIsPlay(), lines = useLrcSet()
  const [duration, setDuration] = useState(playerState.progress.maxPlayTime)
  const { playback: oem } = useOneOsPlayback()
  const [fontRevision, setFontRevision] = useState(0)
  const [nativeVisible, setNativeVisible] = useState(false)
  const style = settings['ui.immersiveLyricStyle'], material = settings['ui.immersiveRippleMaterial']
  const palette = lyricPalette(theme, style, settings['ui.immersiveFollowTheme'], material)
  const effect = resolveExternalEffect(settings['ui.immersiveExternalEffect'])
  const effectId = effect ? externalPlugin(effect.engine, effect.mode) : ''
  const readyEffect = !effectId || pluginReady(effectId)
  const effectIdentity = effect ? `${effect.engine}:${effect.mode}:native-${installedPlugin(effectId)?.descriptor.native?.api ?? 0}:${installedPlugin(effectId)?.version ?? 0}` : `native:${style}`
  const recovery = useVisualRecovery('immersive', nativeVisible ? effectIdentity : null, true)
  const policy = appearancePolicy(settings['player.appearance.performance'], settings['player.appearance.motion'], settings['player.appearance.lyricBlur'], settings['player.appearance.lyricSpring'], settings['player.appearance.coverAnimation'], settings['player.appearance.fps'])
  const fontId = settings['player.lyrics.artFont'] && installedPlugin('font.' + settings['player.lyrics.font']) ? 'font.' + settings['player.lyrics.font'] : settings['ui.font'] === 'source-han' ? INTERFACE_FONT : undefined
  const font = fontId && installedPlugin(fontId)
  useEffect(() => {
    if (!native || !fontId || !font) return
    let active = true
    const ids = [...new Set([fontId, ...(settings['ui.font'] === 'source-han' && installedPlugin(INTERFACE_FONT) ? [INTERFACE_FONT] : [])])]
    void Promise.all(ids.map(id => loadPluginFont(id))).then(() => { if (active) setFontRevision(value => value + 1) }).catch(() => {})
    return () => { active = false }
  }, [fontId, font && font.directory, settings['ui.font'], installedPlugin(INTERFACE_FONT)?.directory])

  const track = useMemo(() => {
    const timed = parseTimedLyrics(music.lxlrc)
    const rows = lines.map((line, index) => {
      const end = lines[index + 1]?.time ?? Math.max(line.time + 5000, duration * 1000)
      const words = lyricTokens(line.text, line.time, end, timed)
      return { text: words.map(word => word.text).join('') || line.text, time: line.time, extra: line.extendedLyrics ?? [], words }
    })
    const revision = Array.from(music.id || 'idle').reduce((value, ch) => (Math.imul(value, 31) + ch.charCodeAt(0)) >>> 0, 0)
    const artworkRef = music.pic ? `https://appassets.androidplatform.net/music-wallpaper-media/artwork/${revision}` : null
    return JSON.stringify({ id: music.id, title: music.name, artist: music.singer, artwork: music.pic ?? '', revision, lines: rows,
      external: { trackRevision: revision, title: music.name, artist: music.singer, album: music.album, artworkRef,
        lyricLines: rows.map((line, index) => {
          let offset = 0
          return { t: line.time / 1000, duration: ((rows[index + 1]?.time ?? Math.max(line.time + 5000, duration * 1000)) - line.time) / 1000,
            text: line.text, translation: settings['player.isShowLyricTranslation'] ? line.extra[0] : undefined,
            words: line.words.map(word => { const c0 = offset; offset += word.text.length; return { c0, c1: offset, t: word.start / 1000, d: (word.end - word.start) / 1000 } }) }
        }) } })
  }, [music.id, music.name, music.singer, music.album, music.pic, music.lxlrc, lines, duration, settings['player.isShowLyricTranslation']])

  const configuration = useMemo(() => {
    const color = (key: 'background' | 'text' | 'muted' | 'gold' | 'onGold' | 'surface') => processColor(palette[key])
    const stops = lyricGradientStops(palette, settings['playDetail.effect.lyricGradient.preset'], settings['playDetail.effect.lyricGradient.enabled'] && !!installedPlugin('lyrics.ink-gradient'))
    const fonts = lyricFonts().filter(item => installedPlugin('font.' + item.id))
    const toggle = (label: string, key: keyof LX.AppSetting, plugin = '') => ({ type: 'toggle', label, key, value: settings[key], plugin })
    const menu = (label: string, key: keyof LX.AppSetting, choices: ReturnType<typeof choice>[]) => ({ label, key, value: settings[key], choices })
    const range = (label: string, key: keyof LX.AppSetting, min: number, max: number, step: number) => ({ type: 'range', label, key, value: settings[key], min, max, step })
    const nativeData = pluginData<{ shaders?: Record<string, string> }>(lyricPlugin(style, material))
    const background = settings['ui.immersiveBackground']
    return JSON.stringify({ style, material, effect: effect ? `${effect.engine}:${effect.mode}` : 'native',
      effectPlugin: effect ? externalPlugin(effect.engine, effect.mode) : '', effectLyrics: true,
      effectsAllowed: recovery.allowed, effectsBlocked: recovery.blocked,
      selectedPlugin: effect ? externalPlugin(effect.engine, effect.mode) : lyricPlugin(style, material),
      selectedInstalled: pluginReady(effect ? externalPlugin(effect.engine, effect.mode) : lyricPlugin(style, material)) && readyEffect,
      background: color('background'), text: color('text'), muted: color('muted'), gold: color('gold'), onGold: color('onGold'), surface: color('surface'),
      raised: processColor(palette.raised), isDark: palette.isDark, uiMaterial: theme.material, scrim: backgroundScrim(palette),
      externalPalette: [palette.gold, palette.background, palette.muted, palette.text],
      foliaBackground: settings['ui.immersiveFoliaBackground'], foliaBackgroundUrl: settings['ui.immersiveFoliaBackgroundUrl'],
      backgroundMode: background, shader: background === 'theme' ? style === 'ripple' && nativeData?.shaders?.ripple ? `#define MATERIAL_${material.toUpperCase()}\n${nativeData.shaders.ripple}` : nativeData?.shaders?.[style] ?? '' : backgroundShader(background) ?? '',
      shaderPalette: [palette.raised, palette.surface, palette.text].map(value => processColor(value)),
      shaderAmplitude: style === 'ripple' ? palette.isDark ? 1 : .48 : .06,
      petArtwork: pluginFile('lyrics.pet', 'lyric-puppy.webp') ? 'file://' + pluginFile('lyrics.pet', 'lyric-puppy.webp') : '',
      interfaceFamily: settings['ui.font'] === 'source-han' ? installedPlugin(INTERFACE_FONT)?.descriptor.family ?? 'sans-serif' : 'sans-serif',
      fontRatio: settings['playDetail.vertical.style.lrcFontSize'] / 200, alignment: settings['player.lyrics.alignment'],
      translation: settings['player.isShowLyricTranslation'], drag: settings['ui.immersiveLyricDrag'], offset: getLyricOffset(),
      low: policy.low, motion: policy.motion, spring: policy.spring, blur: policy.blur, fps: policy.fps || 20,
      intensity: settings['ui.immersiveRippleIntensity'], fontRevision,
      lyric: { family: font ? font.descriptor.family : 'sans-serif', fontPlugin: fontId ?? '', art: !!font && fontId !== INTERFACE_FONT,
        text: palette.text, muted: palette.muted, colors: stops, weight: settings['player.lyrics.weight'], spacing: settings['player.lyrics.lineSpacing'],
        glow: settings['player.lyrics.glow'] && !policy.low && !!installedPlugin('lyrics.ink-glow'),
        focus: settings['player.lyrics.focus'] && !!installedPlugin('lyrics.line-focus'),
        alternate: settings['player.lyrics.alternate'] && !!installedPlugin('lyrics.depth-alternate'),
        dance: settings['player.lyrics.animation'] === 'kinetic' || style === 'rhythm', tilt: style === 'rhythm', shadow: style === 'ripple' },
      looks: [...LYRIC_STYLES.map(item => ({ label: item.name, style: item.id, effect: 'native', plugin: lyricPlugin(item.id, material), installed: pluginReady(lyricPlugin(item.id, material)) })),
        ...EFFECT_GROUPS.flatMap(group => group.modes.map(([mode, label]) => ({ label, detail: `${group.title} · 原生视效`, effect: `${group.engine}:${mode}`, preview: true, plugin: externalPlugin(group.engine, mode), installed: pluginReady(externalPlugin(group.engine, mode)) })))],
      materials: RIPPLE_MATERIALS.map(item => ({ label: item.name, key: 'ui.immersiveRippleMaterial', value: item.id, plugin: 'lyrics.ripple.' + item.id })),
      themes: THEME_COLLECTIONS.map(item => ({
        label: item.name, key: '$theme', value: item.id,
        plugin: !BUNDLED_THEME_COLLECTIONS.some(collection => collection.id === item.id) && plugins.catalog.some(entry => entry.id === 'theme.' + item.id)
          ? 'theme.' + item.id : '',
      })),
      settings: [
        ...group('外观与动态效果', [
          ...(recovery.blocked ? [{ label: '重试已暂停的视效', action: 'retryVisual' }] : []), toggle('跟随全局主题', 'ui.immersiveFollowTheme'),
          { ...menu('歌词背景', 'ui.immersiveBackground', BACKGROUNDS.map(item => ({ ...choice(item.name, item.id, ['aurora', 'metal', 'fluid'].includes(item.id) ? 'background.' + item.id : ''), previewType: 'background', shader: backgroundShader(item.id) ?? '' }))), presentation: 'gallery' },
          menu('性能', 'player.appearance.performance', [choice('标准', 'standard'), choice('低内存', 'low-memory'), choice('自定义', 'custom')]),
          ...(!policy.low ? [toggle('动态背景', 'player.appearance.motion'), toggle('歌词景深', 'player.appearance.lyricBlur'), toggle('歌词弹性', 'player.appearance.lyricSpring'), toggle('封面动画', 'player.appearance.coverAnimation'), ...(policy.motion ? [menu('背景帧率', 'player.appearance.fps', [choice('20 帧／秒', 20), choice('30 帧／秒', 30)])] : [])] : []),
        ]),
        ...group('歌词排版', [range('歌词字号', 'playDetail.vertical.style.lrcFontSize', 140, 340, 10), range('行间距', 'player.lyrics.lineSpacing', 1.1, 2, .1), range('当前句字重', 'player.lyrics.weight', 400, 800, 100), menu('歌词位置', 'player.lyrics.alignment', [choice('跟随歌词样式', 'auto'), choice('居左', 'left'), choice('居中', 'center'), choice('居右', 'right')]), toggle('显示歌词翻译', 'player.isShowLyricTranslation'), toggle('拖动歌词', 'ui.immersiveLyricDrag')]),
        ...group('字体', [toggle('艺术字体', 'player.lyrics.artFont', 'font.' + settings['player.lyrics.font']), ...(settings['player.lyrics.artFont'] && fonts.length ? [menu('已下载字体', 'player.lyrics.font', fonts.map(item => choice(item.name, item.id)))] : []), { label: '在线艺术字体库', detail: '在线预览，下载后应用', action: 'fonts', icon: 'format-size' }]),
        ...group('歌词高亮', [menu('歌词高亮', 'player.lyrics.animation', [choice('标准高亮', 'off'), choice('逐字流光高亮', 'highlight', 'visual.lyric-highlight'), choice('韵律弹性歌词', 'kinetic', 'visual.lyric-kinetic')]), toggle('歌词自发光', 'player.lyrics.glow', 'lyrics.ink-glow'), toggle('渐变高亮', 'playDetail.effect.lyricGradient.enabled', 'lyrics.ink-gradient'), ...(settings['playDetail.effect.lyricGradient.enabled'] ? [{ ...menu('渐变配色', 'playDetail.effect.lyricGradient.preset', lyricGradientPalettes().map(item => ({ ...choice(item.name, item.id, 'visual.lyric-prism'), lyricColors: lyricGradientStops(palette, item.id, true) }))), presentation: 'gallery', previewSetting: true }] : []), toggle('前后行 3D 交替', 'player.lyrics.alternate', 'lyrics.depth-alternate'), toggle('当前行放大聚焦', 'player.lyrics.focus', 'lyrics.line-focus')]),
        ...group('音乐律动', [range('律动强度', 'ui.immersiveRippleIntensity', 0, 2, .05)]),
      ] })
  }, [settings, plugins.installed, theme.collection, theme.isDark, fontRevision, recovery.allowed, recovery.blocked])

  useEffect(() => { if (native) native.updateTrack(track) }, [track])
  useEffect(() => { if (nativeVisible && effectId && !readyEffect) void ensurePlugin(effectId).catch(error => { native.message(error instanceof Error ? error.message : '视效暂未更新，可在插件中心重试') }) }, [nativeVisible, effectId, readyEffect])
  useEffect(() => { if (native) native.configure(configuration) }, [configuration])
  useEffect(() => {
    if (!native) return
    let active = true
    const sync = (position = playerState.progress.nowPlayTime) => {
      const length = playerState.progress.maxPlayTime
      setDuration(length)
      native.updatePlayback(position * 1000, length * 1000, settingState.setting['player.playbackRate'], playerState.isPlay)
    }
    const onProgress = () => { sync() }
    const onState = () => {
      const id = playerState.musicInfo.id, running = playerState.isPlay
      void getPosition().then(position => {
        if (active && id === playerState.musicInfo.id && running === playerState.isPlay && Number.isFinite(position)) sync(position)
      }).catch(() => { if (active) sync() })
    }
    // 共用播放器的后台进度事件，独立原生页面继续接收跳转与暂停锚点。
    global.state_event.on('playProgressChanged', onProgress)
    global.state_event.on('playStateChanged', onState)
    sync()
    return () => { active = false; global.state_event.off('playProgressChanged', onProgress); global.state_event.off('playStateChanged', onState) }
  }, [settings['player.playbackRate']])
  useEffect(() => { if (native && settings['ui.immersivePlayer'] && !oem) native.open() }, [settings['ui.immersivePlayer'], !!oem, configuration])
  useEffect(() => { if (native && nativeVisible && oem) native.close() }, [nativeVisible, !!oem])
  useEffect(() => {
    if (!native || !nativeVisible || !playing || policy.low) return
    return subscribeAudioSpectrum(() => {}, () => {}, true)
  }, [nativeVisible, playing, policy.low])
  useEffect(() => {
    if (!emitter) return
    const subscription = emitter.addListener('lxNativeImmersiveAction', (event: { action: string, value?: any }) => {
      void (async () => {
        const value = event.value
        const install = async (id?: string) => { if (id) await ensurePlugin(id) }
        switch (event.action) {
          case 'visibility': setNativeVisible(!!value); break
          case 'retryVisual': await recovery.retry(); break
          case 'installCurrent': await install(String(value)); native.message(''); break
          case 'exit': updateSetting({ 'ui.immersivePlayer': false }); break
          case 'play': play(); break
          case 'pause': await pause(); break
          case 'next': await playNext(); break
          case 'previous': await playPrev(); break
          case 'seek': global.app_event.setProgress(Number(value) / 1000); break
          case 'seekLine': { const target = JSON.parse(String(value)); if (playerState.musicInfo.id === target.id) { global.app_event.setProgress(target.position / 1000); if (!playerState.isPlay) play() }; break }
          case 'fonts': await native.closeForGallery(); openFontLibrary(); break
          case 'decorations': openDecorationCenter((value || 'lyrics') as DecorationPage); break
          case 'look': { const look = JSON.parse(String(value)); await install(look.plugin); updateSetting({ 'ui.immersiveExternalEffect': look.effect, ...(look.style ? { 'ui.immersiveLyricStyle': look.style } : {}) }); await saveData(storageDataPrefix.setting, settingState.setting); break }
          case 'setting': { const item = JSON.parse(String(value)); await install(item.plugin)
            if (item.key === '$theme') { const collection = THEME_COLLECTIONS.find(row => row.id === item.value); if (collection) applyCollection(collection, settingState.setting['common.isAutoTheme'] ? 'system' : theme.isDark ? 'dark' : 'light') }
            else { updateSetting({ [item.key]: item.value }); if (item.key === 'player.isShowLyricTranslation') void toggleTranslation(item.value) }
            await saveData(storageDataPrefix.setting, settingState.setting)
            break
          }
          case 'queue':
          case 'queueData': {
            const id = playerState.playInfo.playerListId
            const upcoming = playerState.tempPlayList.map((entry, index) => { const song = unwrap(entry.musicInfo); return { label: song.name, detail: `接下来 · ${song.singer}`, previewUri: song.meta.picUrl, temp: index, id: song.id, selected: song.id === music.id } })
            const rows = id ? getListMusicSync(id).map((entry, index) => { const song = unwrap(entry); return { label: song.name, detail: song.singer, previewUri: song.meta.picUrl, listId: id, index, id: song.id, selected: song.id === music.id } }) : []
            const value = JSON.stringify([...upcoming, ...rows]); native.syncQueue(value)
            if (event.action === 'queue') native.showQueue(value)
            break
          }
          case 'coverCollection': await coverCollection(String(value)); break
          case 'coverMode': await switchCoverMode(value as CoverMode); break
          case 'queuePlay': { const row = JSON.parse(String(value)); if (row.temp != null) { const index = playerState.tempPlayList.findIndex(entry => unwrap(entry.musicInfo).id === row.id), entry = playerState.tempPlayList[index]; if (entry) { removeTempPlayList(index); addTempPlayList([{ ...entry, isTop: true }]); await playNext() } } else if (row.listId) { const index = getListMusicSync(row.listId).findIndex(entry => unwrap(entry).id === row.id); if (index >= 0) void playList(row.listId, index) }; break }
        }
      })().catch(error => { const message = error instanceof Error ? error.message : '操作未完成，请重试'; native.message(message); toast(message) })
    })
    return () => { subscription.remove() }
  }, [theme.isDark, recovery.retry])
  return <DecorationCenter appearance={JSON.parse(configuration)} />
}
