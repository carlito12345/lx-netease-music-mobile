import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { getRecommendations, hideRecommendation, recommendationSource, type Recommendation } from '@/core/recommendations'
import { startRadioQueue } from '@/core/player/qishuiRadio'
import { playList } from '@/core/player/player'
import { LIST_IDS } from '@/config/constant'
import { useSettingValue } from '@/store/setting/hook'
import { useWindowSize } from '@/utils/hooks'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { toast } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { Action } from './Primitives'
import { CircularRecommendationWall } from '@/plugins/features/views'
import { SOURCE_NAMES } from './sources'
import { isMusicSourceEnabled } from '@/core/music/sourceAvailability'
import { installedPlugin, useInstalledPlugins } from '@/plugins/features'
import { usePluginChoice } from '@/plugins/features/PluginSlot'
import type { NativeBrowseSection } from '@/components/common/NativeBrowse'

const sourceName = (item: Recommendation) => {
  const source = recommendationSource(item.music)
  return SOURCE_NAMES[source as LX.Source] ?? (source === 'qishui' ? '汽水音乐' : source === 'youtube' ? 'YouTube Music' : source === 'spotify' ? 'Spotify' : source)
}
export function useRecommendationShelf(active = true) {
  useInstalledPlugins()
  const choose = usePluginChoice(), wallReady = !!installedPlugin('visual.recommendation-wall')
  const disabled = useSettingValue('common.disabledMusicSources'), api = useSettingValue('common.apiSource')
  const [items, setItems] = useState<Recommendation[]>([]), [loading, setLoading] = useState(active), [error, setError] = useState('')
  const [busy, setBusy] = useState(false), [selected, setSelected] = useState(0)
  const generation = useRef(0), alive = useRef(true), starting = useRef(false)
  const refresh = useCallback(async () => {
    const request = ++generation.current
    setLoading(true); setError('')
    try { const rows = await getRecommendations(); if (request === generation.current) setItems(rows) }
    catch (cause) { if (request === generation.current) setError(cause instanceof Error ? cause.message : '推荐加载失败，请重试') }
    finally { if (request === generation.current) setLoading(false) }
  }, [disabled, api])
  useEffect(() => { alive.current = active; setItems([]); if (active) void refresh(); else setLoading(false); return () => { alive.current = false; generation.current++ } }, [refresh, active])
  const play = async (item: Recommendation) => {
    if (starting.current) return
    if (!isMusicSourceEnabled(recommendationSource(item.music))) { toast('该平台已停用，请换一批推荐'); return }
    starting.current = true; setBusy(true)
    try {
      const ordered = [item, ...items.filter(row => row.music.id !== item.music.id)].map(row => row.music)
      if (await startRadioQueue('为你推荐', async () => (await getRecommendations()).map(row => row.music), () => alive.current, ordered)) {
        await playList(LIST_IDS.TEMP, 0)
      }
    } catch { toast('推荐播放失败，请检查音源或重试') }
    finally { starting.current = false; if (alive.current) setBusy(false) }
  }
  const hide = async (item: Recommendation) => {
    await hideRecommendation(item.music)
    if (alive.current) setItems(rows => rows.filter(row => row.music.id !== item.music.id))
  }
  const current = items[Math.min(selected, items.length - 1)]
  return { items, loading, error, busy, selected, setSelected, wallReady, choose, refresh, play, hide, current }
}

export function recommendationSections(state: ReturnType<typeof useRecommendationShelf>): NativeBrowseSection[] {
  const { items, loading, busy, error, current } = state
  return [
    { key: 'recommend-title', title: '为你推荐', detail: '全部已启用平台 · 根据你的收听偏好', actionLabel: '换一批推荐', actionIcon: 'refresh', actionDisabled: loading || busy, onAction: () => { void state.refresh() },
      items: state.wallReady ? [] : [{ key: 'wall-download', title: '下载 3D 封面墙', icon: 'view-carousel', onPress: () => { state.choose('visual.recommendation-wall', () => {}) } }] },
    ...(loading || error || busy ? [{ key: 'recommend-status', kind: 'status' as const, items: [{ key: 'state', title: error || (loading ? '正在挑选好歌…' : '正在播放推荐歌曲…'), loading, icon: error ? 'refresh' : 'music-note', onPress: error ? () => { void state.refresh() } : undefined }] }] : []),
    { key: 'recommend-wall', kind: 'wall', selected: state.selected, onSelect: state.setSelected, motion: state.wallReady, loading: busy,
      items: items.map(item => ({ key: item.music.id, title: item.music.name, detail: item.music.singer, image: item.music.meta.picUrl, disabled: busy, onPress: () => { void state.play(item) } })) },
    ...(current ? [{ key: 'recommend-current', items: [{ key: current.music.id, title: current.music.name, detail: `${sourceName(current)} · ${current.reason}`, icon: 'play-arrow', disabled: busy,
      onPress: () => { void state.play(current) }, secondaryIcon: 'block', secondaryLabel: '减少这首歌的推荐', onSecondary: () => { void state.hide(current).catch(() => toast('暂时无法保存偏好')) } }] }] : []),
  ]
}

export default function RecommendationShelf() {
  const { items, loading, error, busy, selected, setSelected, wallReady, choose, refresh, play, hide, current } = useRecommendationShelf()
  const c = useAuralis(), window = useWindowSize(), motion = useInterfaceMotion()
  const [width, setWidth] = useState(Math.max(280, window.width - 45))
  return <View onLayout={event => { setWidth(event.nativeEvent.layout.width) }} style={{ marginTop: 16, marginBottom: 8, overflow: 'visible', zIndex: 20 }}>
    <View style={s.heading}>
      <View style={{ flex: 1, minWidth: 0 }}><Text accessibilityRole="header" style={[musicType.section, { color: c.text }]}>为你推荐</Text>
        <Text numberOfLines={2} style={[musicType.detail, { color: c.muted, marginTop: 4 }]}>全部已启用平台 · 根据你的收听偏好</Text></View>
      <Action label="换一批推荐" icon="refresh" disabled={loading || busy} onPress={() => { void refresh() }} />
      {!wallReady && <Action label="下载 3D 封面墙" icon="view-carousel" onPress={() => { choose('visual.recommendation-wall', () => {}) }} />}
    </View>
    <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
      {loading && <View style={s.status}><ActivityIndicator color={c.gold} /><Text style={[musicType.detail, { color: c.muted }]}>正在挑选好歌…</Text></View>}
      {!!error && <View style={s.status}><Text accessibilityRole="alert" style={[musicType.detail, { color: c.muted, flex: 1 }]}>{error}</Text><Action label="重试推荐" icon="refresh" onPress={() => { void refresh() }} /></View>}
      {busy && <Text style={[musicType.detail, { color: c.gold, marginBottom: 8 }]}>正在播放推荐歌曲…</Text>}
    </View>
    {!!items.length && <CircularRecommendationWall items={items} width={width} maxSize={210} motion={motion && wallReady} busy={busy}
      selected={selected} onSelect={setSelected} onPlay={item => { void play(item) }} />}
    {current && <View style={[s.footer, { borderTopColor: c.border }]}>
      <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={[musicType.title, { color: c.text }]}>{current.music.name}</Text>
        <Text numberOfLines={1} style={[musicType.detail, { color: c.muted, marginTop: 3 }]}>{sourceName(current)} · {current.reason}</Text></View>
      <Action label="减少这首歌的推荐" icon="block" disabled={busy} onPress={() => { void hide(current).catch(() => toast('暂时无法保存偏好')) }} />
      <Action label={'播放推荐 ' + current.music.name} icon="play-arrow" accent disabled={busy} onPress={() => { void play(current) }} />
    </View>}
  </View>
}
const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 7 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
})
