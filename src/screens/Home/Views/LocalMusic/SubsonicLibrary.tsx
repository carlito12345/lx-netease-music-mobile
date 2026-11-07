import { useEffect, useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { LIST_IDS } from '@/config/constant'
import { createList, overwriteListMusics, setActiveList } from '@/core/list'
import { clearPlayedList } from '@/core/player/playedList'
import { playList } from '@/core/player/player'
import { connectSubsonic, disconnectSubsonic, getSubsonicConnection, getSubsonicPlaylist, listSubsonicPlaylists, searchSubsonic } from '@/core/subsonic'
import listAction from '@/store/list/action'
import listState from '@/store/list/state'
import { useAuralis } from '@/theme/auralis'
import { Choice, Sheet } from '../../Auralis/Primitives'

export default function SubsonicLibrary({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const c = useAuralis()
  const [connection, setConnection] = useState<Awaited<ReturnType<typeof getSubsonicConnection>>>(null)
  const [server, setServer] = useState('')
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [query, setQuery] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [tracks, setTracks] = useState<LX.Music.MusicInfoLocal[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [playlists, setPlaylists] = useState<Awaited<ReturnType<typeof listSubsonicPlaylists>> | null>(null)
  const [playlistLimit, setPlaylistLimit] = useState(30)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const pending = useRef(false)

  useEffect(() => {
    let active = true
    void getSubsonicConnection().then(saved => {
      if (!active || pending.current) return
      setConnection(saved)
      if (saved) { setServer(saved.server); setUser(saved.user) }
    }).catch(() => { if (active) setStatus('无法读取 NAS 账号，请重新连接') })
    return () => { active = false }
  }, [])

  const run = async (action: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setStatus('')
    try { await action() } catch (error) {
      setStatus(error instanceof Error ? error.message : 'NAS 曲库操作失败')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const search = (append = false) => run(async () => {
    const term = append ? searchTerm : query.trim()
    if (!term) return
    const results = await searchSubsonic(term, append ? tracks.length : 0)
    setSearchTerm(term)
    setTracks(append ? [...tracks, ...results] : results)
    setHasMore(results.length === 30)
    if (!results.length && !append) setStatus('没有找到歌曲')
  })
  const input = { minHeight: 52, paddingHorizontal: 12, marginVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: c.border, color: c.text, fontSize: 16 }

  return <Sheet visible={visible} onClose={() => { setPassword(''); onClose() }} title="NAS 曲库" wide>
    {!!status && <Text accessibilityLiveRegion="polite" style={{ color: c.text, marginBottom: 12, fontSize: 15 }}>{status}</Text>}
    {connection ? <>
      <Text style={{ color: c.muted, marginBottom: 8 }}>{connection.user} · {connection.server}</Text>
      <Choice label="断开账号" disabled={busy} onPress={() => { void run(async () => {
        await disconnectSubsonic()
        setConnection(null); setTracks([]); setHasMore(false); setPlaylists(null)
      }) }} />
      {playlists ? <>
        <Choice label="返回歌曲搜索" disabled={busy} onPress={() => { setPlaylists(null); setStatus('') }} />
        {playlists.lists.slice(0, playlistLimit).map(playlist => <Choice key={playlist.id} label={playlist.name} detail={playlist.songCount == null ? '导入或刷新' : `${playlist.songCount} 首 · 导入或刷新`} disabled={busy} onPress={() => { void run(async () => {
          const { id, name, tracks } = await getSubsonicPlaylist(playlists.profile, playlist)
          if (!listState.userList.some(list => list.id === id)) await createList({ id, name })
          await overwriteListMusics(id, tracks)
          setStatus(`「${name}」已同步 ${tracks.length} 首`)
        }) }} />)}
        {playlistLimit < playlists.lists.length && <Choice label="显示更多歌单" disabled={busy} onPress={() => { setPlaylistLimit(value => value + 30) }} />}
      </> : <>
      <Choice label="读取服务器歌单" detail="导入到我的歌单。刷新时以服务器曲目覆盖本地副本" disabled={busy} onPress={() => { void run(async () => {
        const result = await listSubsonicPlaylists()
        setPlaylistLimit(30)
        setPlaylists(result)
        if (!result.lists.length) setStatus('服务器没有可读取的歌单')
      }) }} />
      <TextInput style={input} accessibilityLabel="搜索 NAS 曲库" placeholder="搜索歌曲、歌手或专辑" placeholderTextColor={c.muted} value={query} onChangeText={setQuery} maxLength={160} returnKeyType="search" onSubmitEditing={() => { void search() }} />
      <Choice label="搜索歌曲" disabled={busy || !query.trim()} onPress={() => { void search() }} />
      {tracks.map((track, index) => <Choice key={`${track.id}:${index}`} label={track.name} detail={[track.singer, track.meta.albumName, track.interval].filter(Boolean).join(' · ')} disabled={busy} onPress={() => { void run(async () => {
        await overwriteListMusics(LIST_IDS.TEMP, tracks)
        listAction.setTempListMeta({ id: 'subsonic_search' })
        clearPlayedList()
        setActiveList(LIST_IDS.TEMP)
        await playList(LIST_IDS.TEMP, index)
        onClose()
      }) }} />)}
      {hasMore && <Choice label="加载更多歌曲" disabled={busy} onPress={() => { void search(true) }} />}
      </>}
    </> : <View>
      <Text style={{ color: c.muted, fontSize: 15 }}>连接 Navidrome 或兼容 OpenSubsonic 的服务器</Text>
      <TextInput style={input} accessibilityLabel="NAS HTTPS 服务器地址" placeholder="https://music.example.com" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" value={server} onChangeText={setServer} />
      <TextInput style={input} accessibilityLabel="NAS 账号" placeholder="账号" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} value={user} onChangeText={setUser} />
      <TextInput style={input} accessibilityLabel="NAS 密码" placeholder="密码" placeholderTextColor={c.muted} secureTextEntry value={password} onChangeText={setPassword} />
      <Choice label={busy ? '正在连接…' : '连接曲库'} disabled={busy || !server.trim() || !user.trim() || !password} onPress={() => { void run(async () => {
        await connectSubsonic(server, user, password)
        setConnection(await getSubsonicConnection())
        setPassword('')
      }) }} />
    </View>}
  </Sheet>
}
