import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { playOneOsItem, type OneOsItem, type oneOsBridge } from '@/plugins/oneOsMedia'
import { Action, Choice, Glyph } from './Primitives'

type MusicSource = 1 | 2 | 6
type LibraryView = 'devices' | 'folder' | 'queue'
type MediaItem = OneOsItem
type MusicBridge = Pick<NonNullable<typeof oneOsBridge>, 'browse'>

const PAGE_SIZE = 35
const itemName = (item: MediaItem) => item.title || item.path?.split('/').filter(Boolean).pop() || '未命名'
const isUsbPath = (path?: string | null) => !!path && /^(\/|file:\/\/|content:\/\/)/.test(path)
const hasStationId = (id?: string | null) => /^[1-9]\d*$/.test(id ?? '')
const normalizePath = (path: string) => path.replace(/\/+$/, '') || '/'
const parentPath = (path: string) => {
  const normalized = normalizePath(path)
  return normalized.slice(0, normalized.lastIndexOf('/')) || '/'
}

export default function OneOsMusicLibrary({ native, source, currentId, title, artist, busy, perform }: {
  native: MusicBridge, source: MusicSource, currentId?: string | null, title?: string | null, artist?: string | null, busy: boolean,
  perform: (action: () => Promise<void>) => Promise<void>,
}) {
  const c = useAuralis()
  const [tab, setTab] = useState<'browse' | 'queue'>(source === 1 ? 'browse' : 'queue')
  const [trail, setTrail] = useState<MediaItem[]>([])
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<MediaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const path = trail[trail.length - 1]?.path ?? null
  const view: LibraryView = tab === 'queue' ? 'queue' : path ? 'folder' : 'devices'
  const stationId = source === 6 ? currentId : null

  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    setLoading(true)
    setError('')
    setItems([])
    setLimit(PAGE_SIZE)
    const fetch = async (attempt: number) => {
      try {
        const entries = await native.browse(source, view, attempt === 0 && view === 'folder' ? path : null)
        if (!active) return
        const list = view === 'folder' && path
          ? entries.filter(item => item.path && parentPath(item.path) === normalizePath(path))
          : entries
        if (view === 'folder' && !list.length && attempt < 4) {
          timer = setTimeout(() => { void fetch(attempt + 1) }, 350)
          return
        }
        setItems(list)
        setLoading(false)
      } catch (cause) {
        if (!active) return
        setError(cause instanceof Error ? cause.message : '读取原车曲库失败')
        setLoading(false)
      }
    }
    void fetch(0)
    return () => { active = false; clearTimeout(timer) }
  }, [native, source, view, path, reload, stationId])

  const term = query.trim().toLocaleLowerCase()
  const filtered = items.filter(item => !term || [itemName(item), item.artist, item.album].some(value => value?.toLocaleLowerCase().includes(term)))
  const setPath = (next: MediaItem[]) => { setTrail(next); setQuery('') }
  const play = (item: MediaItem) => {
    if (source === 2 || (source === 1 ? !isUsbPath(item.path) : !hasStationId(item.id))) return
    void perform(() => playOneOsItem(source, item))
  }
  const empty = loading ? '正在读取曲库…'
    : term ? '当前列表里没有匹配的曲目或目录。'
      : source === 2 ? '原车蓝牙未提供手机曲库或队列。请在手机上浏览、搜索或选歌。'
        : source === 6 ? '原车网络电台暂无播放列表，可在原车电台选择节目。'
          : view === 'devices' ? '未找到原车已识别的 U 盘。'
            : view === 'folder' ? '当前目录没有可用的音乐。' : '原车播放列表暂无曲目。'

  return <View style={[s.library, { borderTopColor: c.border }]}>
    <View style={s.row}>
      {(source === 1 ? ['browse', 'queue'] as const : ['queue'] as const).map(item => <Pressable key={item}
        accessibilityRole="tab" accessibilityState={{ selected: tab === item }} onPress={() => { setTab(item); setQuery('') }}
        style={[s.chip, { backgroundColor: tab === item ? c.gold : c.raised, borderRadius: c.radius }]}>
        <Text style={[musicType.label, { color: tab === item ? c.onGold : c.text }]}>{item === 'browse' ? '浏览 U 盘' : '播放列表'}</Text>
      </Pressable>)}
      <View style={{ flex: 1 }} />
      <Action label="刷新原车曲库" icon="refresh" disabled={busy || loading} onPress={() => { setReload(value => value + 1) }} />
    </View>
    {view === 'folder' && <View style={s.row}>
      <Action label="返回上一级目录" icon="arrow-back" onPress={() => { setPath(trail.slice(0, -1)) }} />
      <Text style={[musicType.title, { color: c.text, flex: 1 }]} numberOfLines={2}>{trail.map(itemName).join(' / ')}</Text>
    </View>}
    {(source === 1 || items.length > 0) && <View style={[s.search, { borderColor: c.border, backgroundColor: c.background, borderRadius: c.radius }]}>
      <Glyph name="search" size={22} color={c.muted} />
      <TextInput value={query} onChangeText={value => { setQuery(value); setLimit(PAGE_SIZE) }}
        accessibilityLabel="搜索原车曲库" placeholder={view === 'folder' ? '搜索当前目录' : view === 'devices' ? '搜索设备' : '搜索播放列表'}
        placeholderTextColor={c.muted} style={[musicType.body, { color: c.text, flex: 1, minHeight: 48 }]} returnKeyType="search" />
    </View>}
    {(!!error || !filtered.length) && <Text accessibilityLiveRegion="polite" style={[musicType.detail, { color: c.muted }]}>{error || empty}</Text>}
    {source === 2 && !items.length && title && <View style={[s.search, { borderColor: c.border, borderRadius: c.radius, paddingVertical: 10 }]}>
      <Glyph name="music-note" color={c.gold} />
      <View style={{ flex: 1, minWidth: 0 }}><Text style={[musicType.title, { color: c.text }]} numberOfLines={2}>{title}</Text>
        <Text style={[musicType.detail, { color: c.muted }]} numberOfLines={1}>{artist || '当前蓝牙曲目'}</Text></View>
    </View>}
    {filtered.slice(0, limit).map((item, index) => {
      const folder = item.folder && item.path?.startsWith('/')
      const detail = item.folder ? item.count ? `${item.count} 项` : undefined : [item.artist, item.album].filter(Boolean).join(' · ') || undefined
      const key = `${item.id ?? item.path ?? itemName(item)}:${index}`
      if (source === 2) return <View key={key} style={[s.search, { borderColor: c.border, borderRadius: c.radius, paddingVertical: 10 }]}>
        <Glyph name="music-note" color={currentId && currentId === item.id ? c.gold : c.muted} />
        <View style={{ flex: 1 }}><Text style={[musicType.title, { color: c.text }]}>{itemName(item)}</Text>
          {detail && <Text style={[musicType.detail, { color: c.muted }]}>{detail}</Text>}</View>
      </View>
      return <Choice key={key} label={itemName(item)} detail={detail}
        selected={!item.folder && !!currentId && currentId === (item.id ?? item.path)}
        disabled={busy || (source === 6 ? !hasStationId(item.id) : item.folder ? !folder : !isUsbPath(item.path))}
        leading={<Glyph name={source === 6 ? 'radio' : item.folder ? view === 'devices' ? 'usb' : 'folder' : 'music-note'} color={c.gold} />}
        onPress={() => { if (folder) setPath([...trail, item]); else if (!item.folder) play(item) }} />
    })}
    {filtered.length > limit && <Choice label="显示更多曲目" detail={`已显示 ${limit} / ${filtered.length}`} onPress={() => { setLimit(value => value + PAGE_SIZE) }} />}
  </View>
}

const s = StyleSheet.create({
  library: { marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 7, justifyContent: 'center' },
  search: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderWidth: 1 },
})
