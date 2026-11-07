import { useRef, useState } from 'react'
import { Share, Text, TextInput } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, createList, getListMusics } from '@/core/list'
import { createPlaylistShare, extractPlaylistShare, normalizePlaylistShareCode } from '@/core/playlistShare'
import listState from '@/store/list/state'
import { useMyList } from '@/store/list/hook'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { Choice, Sheet } from './Primitives'

export default function PlaylistShare({ onClose, onOpenList }: { onClose: () => void, onOpenList: (id: string) => void }) {
  const c = useAuralis()
  const lists = useMyList()
  const [mode, setMode] = useState<'menu' | 'create' | 'extract'>('menu')
  const [code, setCode] = useState('')
  const [published, setPublished] = useState<Awaited<ReturnType<typeof createPlaylistShare>>>()
  const [received, setReceived] = useState<Awaited<ReturnType<typeof extractPlaylistShare>>>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)

  const run = async (task: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (cause) { setError(cause instanceof Error && cause.name !== 'AbortError' ? cause.message : '请求超时，请重试') }
    finally { pending.current = false; setBusy(false) }
  }
  const importPlaylist = async () => {
    if (!received) return
    const id = received.importId
    if (!listState.userList.some(list => list.id === id)) await createList({ id, name: received.title, list: received.tracks })
    else if (!(await getListMusics(id)).length) await addListMusics(id, received.tracks, 'bottom')
    toast('歌单已导入')
    onClose()
    onOpenList(id)
  }
  const displayCode = published?.code ?? ''
  const copyText = published ? `LX-N Music 歌单分享码 ${displayCode}` : ''
  const detail = { color: c.muted, fontSize: 16, lineHeight: 24, marginVertical: 10 }

  return <Sheet visible title="歌单分享码" onClose={onClose}>
    {mode === 'menu' && <>
      <Choice label="生成分享码" detail="选择我的歌单，生成可发送给其他用户的分享码" onPress={() => { setMode('create') }} />
      <Choice label="提取歌单" detail="输入对方的分享码，预览并保存到我的歌单" onPress={() => { setMode('extract') }} />
    </>}
    {mode === 'create' && (published ? <>
      <Text selectable style={{ color: c.gold, fontSize: 32, fontWeight: '700', textAlign: 'center', letterSpacing: 3, marginVertical: 16 }}>{displayCode}</Text>
      <Text style={detail}>已分享 {published.shared} 首{published.skipped ? `，跳过 ${published.skipped} 首本地或私有曲目` : ''}。分享码可重复提取，有效期 24 小时。</Text>
      <Choice label="复制分享码" onPress={() => { Clipboard.setString(displayCode); toast('分享码已复制') }} />
      <Choice label="发送给好友" onPress={() => { void Share.share({ message: copyText }).catch(() => { toast('未能打开分享面板') }) }} />
    </> : <>
      <Text style={detail}>选择要分享的歌单。对方可在 24 小时内提取歌单名和在线曲目信息，本地文件和账号凭证不会上传。</Text>
      {lists.map(list => <Choice key={list.id} label={list.id === LIST_IDS.LOVE ? '我喜欢' : list.id === LIST_IDS.DEFAULT ? '默认歌单' : list.name} disabled={busy}
        onPress={() => { void run(async () => {
          const name = list.id === LIST_IDS.LOVE ? '我喜欢' : list.id === LIST_IDS.DEFAULT ? '默认歌单' : list.name
          setPublished(await createPlaylistShare(name, await getListMusics(list.id)))
        }) }} />)}
    </>)}
    {mode === 'extract' && <>
      <TextInput accessibilityLabel="输入歌单分享码" placeholder="输入或粘贴 6 位分享码" placeholderTextColor={c.muted}
        value={code} editable={!busy} autoCapitalize="characters" autoCorrect={false} maxLength={80}
        onChangeText={value => { setCode(value); setReceived(undefined); setError('') }}
        style={{ color: c.text, backgroundColor: c.raised, fontSize: 20, padding: 16, borderRadius: 12 }} />
      <Choice label="提取歌单" disabled={busy || !code.trim()} onPress={() => { void run(async () => {
        const value = code.replace(/^\s*LX-N Music 歌单分享码\s*/i, '')
        const result = await extractPlaylistShare(value)
        setCode(normalizePlaylistShareCode(value))
        setReceived(result)
      }) }} />
      {received && <>
        <Text accessibilityRole="header" style={{ ...detail, color: c.text, fontWeight: '600' }}>{received.title} · {received.tracks.length} 首</Text>
        {received.tracks.slice(0, 3).map(track => <Text key={track.id} numberOfLines={1} style={detail}>{track.name}{track.singer ? ` · ${track.singer}` : ''}</Text>)}
        {!!received.skipped && <Text style={detail}>跳过 {received.skipped} 首重复或无法导入的曲目</Text>}
        <Choice label="保存到我的歌单" disabled={busy} onPress={() => { void run(importPlaylist) }} />
      </>}
    </>}
    {busy && <Text accessibilityLiveRegion="polite" style={detail}>正在处理…</Text>}
    {!!error && <Text accessibilityRole="alert" style={detail}>{error}</Text>}
    {mode !== 'menu' && <Choice label="返回分享菜单" disabled={busy} onPress={() => {
      setMode('menu'); setPublished(undefined); setReceived(undefined); setError('')
    }} />}
  </Sheet>
}
