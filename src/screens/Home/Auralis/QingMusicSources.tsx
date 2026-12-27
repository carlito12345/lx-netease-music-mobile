import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { LIST_IDS } from '@/config/constant'
import { fetchData } from '@/core/init/userApi/request'
import { setTempList } from '@/core/list'
import { importQingMusicConfig, isQingMusicLineEnabled, readQingMusicConfig, searchQingMusic } from '@/core/music/qingMusic'
import { MAX_QING_MUSIC_CONFIG_SIZE, type QingMusicLine } from '@/core/music/qingMusicConfig'
import { playList } from '@/core/player/player'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { readFile, stat } from '@/utils/fs'
import { Choice, Sheet } from './Primitives'
import SongRow from './SongRow'
import { QISHUI_SOURCE_LABEL, SOURCE_NAMES } from './sources'

const fileFilter = ['json']
const qualityNames: Record<LX.Quality, string> = {
  '128k': '标准', '320k': '高品质', flac: '无损', hires: 'Hi-Res', atmos: '全景声', atmos_plus: '增强全景声', master: '母带',
}

export default function QingMusicSources({ onClose, initialQuery = '' }: { onClose: () => void, initialQuery?: string }) {
  const theme = useAuralis()
  const disabledSources = useSettingValue('common.disabledMusicSources')
  const player = usePlayerMusicInfo()
  const picker = useRef<ChoosePathType>(null)
  const locked = useRef(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [config, setConfig] = useState<Awaited<ReturnType<typeof readQingMusicConfig>>>(null)
  const [selected, setSelected] = useState<QingMusicLine | null>(null)
  const [url, setUrl] = useState('')
  const [query, setQuery] = useState(initialQuery)
  const [tracks, setTracks] = useState<LX.Music.MusicInfo[]>([])
  const [next, setNext] = useState<{ page: number, cursor: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputStyle = { ...musicType.body, color: theme.text, borderColor: theme.border, borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 12, marginTop: 10 }

  useEffect(() => {
    let active = true
    void readQingMusicConfig().then(data => { if (active) setConfig(data) }, () => {
      if (active) setError('读取青听音源配置失败')
    })
    return () => { active = false }
  }, [])

  const run = async (action: () => Promise<void>) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (reason) { setError(reason instanceof SyntaxError ? '青听配置不是有效的 JSON' : reason instanceof Error ? reason.message : '青听音源操作失败') }
    finally { locked.current = false; setBusy(false) }
  }

  const importUrl = () => run(async () => {
    const address = url.trim()
    if (address.length > 8192 || !/^https?:\/\/[^/\s]+[^\s]*$/i.test(address)) throw new Error('请输入有效的 HTTP(S) 配置地址')
    const response = await fetchData(address, { rawBody: true, omitCredentials: true }).request
    if (!response.ok) throw new Error(`读取青听配置失败（HTTP ${response.statusCode}）`)
    setConfig(await importQingMusicConfig(response.body))
    setUrl('')
  })

  const importFile = (path: string) => {
    setPickerOpen(false)
    void run(async () => {
      if (((await stat(path)).size ?? 0) > MAX_QING_MUSIC_CONFIG_SIZE) throw new Error('青听音源配置不能超过 256 KB')
      setConfig(await importQingMusicConfig(await readFile(path)))
    })
  }

  const choose = (line: QingMusicLine | null) => {
    setSelected(line)
    setTracks([])
    setNext(null)
    setError('')
  }

  const search = (page = 1, cursor = '') => run(async () => {
    if (!selected || !query.trim()) return
    if (page === 1) { setTracks([]); setNext(null) }
    const result = await searchQingMusic(selected, query.trim(), page, cursor)
    const newTracks = [...new Map((page === 1 ? result.tracks : [...tracks, ...result.tracks]).map(track => [track.id, track])).values()]
    if (!newTracks.length) throw new Error('没有找到歌曲，请换个关键词')
    setTracks(newTracks)
    setNext(result.hasMore && result.tracks.length ? { page: page + 1, cursor: result.cursor } : null)
  })

  return <>
    <Sheet visible={!pickerOpen} title={selected?.name ?? '青听音源'} onClose={onClose} wide>
      {selected ? <>
        <Choice label="全部青听线路" disabled={busy} onPress={() => { choose(null) }} />
        <TextInput accessibilityLabel="搜索青听歌曲" placeholder="歌名或歌手" placeholderTextColor={theme.muted}
          style={inputStyle} value={query} editable={!busy} onChangeText={value => {
            setQuery(value); setTracks([]); setNext(null); setError('')
          }} onSubmitEditing={() => { void search() }} returnKeyType="search" />
        <Choice label="搜索歌曲" disabled={busy || !query.trim()} onPress={() => { void search() }} />
        {tracks.map((track, index) => <SongRow key={track.id} item={track} index={index} selectedList={[]} playingId={player.id}
          onPress={() => { void run(async () => {
            if (!isQingMusicLineEnabled(selected)) throw new Error('这条青听线路已停用')
            await setTempList('qingmusic:' + selected.id, tracks)
            await playList(LIST_IDS.TEMP, index)
            onClose()
          }) }} />)}
        {next && <Choice label="加载更多" disabled={busy} onPress={() => { void search(next.page, next.cursor) }} />}
      </> : <>
        <Text style={[musicType.detail, { color: theme.muted }]}>导入青听的 music.json 后，选择线路搜索歌曲。播放使用 LX 已连接的账号或启用的音源。</Text>
        <TextInput accessibilityLabel="青听配置链接" placeholder="粘贴 music.json 链接" placeholderTextColor={theme.muted}
          style={inputStyle} value={url} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={setUrl} />
        <Choice label="从链接导入" disabled={busy || !url.trim()} onPress={() => { void importUrl() }} />
        <Choice label="从本地文件导入" disabled={busy} onPress={() => {
          setPickerOpen(true)
          requestAnimationFrame(() => picker.current?.show({ title: '选择青听音源配置', dirOnly: false, filter: fileFilter }))
        }} />
        {config?.lines.map(line => {
          const enabled = isQingMusicLineEnabled(line, disabledSources)
          const platform = line.id === 'qs' ? QISHUI_SOURCE_LABEL : SOURCE_NAMES[line.id]
          const detail = !line.enabled ? '配置已停用' : !enabled ? 'LX 在线平台已停用'
            : line.id === 'qs' ? '音质由汽水音乐账号和播放器决定' : line.qualities.map(quality => qualityNames[quality]).join(' · ')
          return <Choice key={line.id} label={line.name} detail={`${platform} · ${detail}`} disabled={busy || !enabled}
            onPress={() => { choose(line) }} />
        })}
        {!!config?.unsupported.length && <Text style={[musicType.detail, { color: theme.muted, paddingVertical: 12 }]}>
          暂不支持：{config.unsupported.join('、')}
        </Text>}
      </>}
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.text, paddingVertical: 12 }}>{error}</Text>}
      {busy && <Text accessibilityLiveRegion="polite" style={{ color: theme.muted, paddingVertical: 10 }}>正在处理…</Text>}
      <View style={{ height: 12 }} />
    </Sheet>
    {pickerOpen && <ChoosePath ref={picker} onConfirm={importFile} onCancel={() => { setPickerOpen(false) }} />}
  </>
}
