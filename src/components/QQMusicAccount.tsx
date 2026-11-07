import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import CookieManager, { type Cookies } from '@react-native-cookies/cookies'
import WebView from 'react-native-webview'
import { createList, overwriteListMusics } from '@/core/list'
import {
  getQQMusicPlaylist, getQQMusicUser, listQQMusicPlaylists, logoutQQMusic,
  parseQQMusicCookie, QQ_MUSIC_DESKTOP_AGENT, QQ_MUSIC_LOGIN_URL, saveQQMusicCookie,
} from '@/core/qqMusicAccount'
import { Choice } from '@/screens/Home/Auralis/Primitives'
import listState from '@/store/list/state'
import { useAuralis } from '@/theme/auralis'

const musicCookies = ['qm_keyst', 'qqmusic_key', 'music_key', 'wxskey']
const cookieSites = [QQ_MUSIC_LOGIN_URL, 'https://u.y.qq.com/cgi-bin/musicu.fcg']

async function clearWebLogin() {
  await Promise.all(cookieSites.flatMap(url => musicCookies.flatMap(name => [
    CookieManager.setFromResponse(url, `${name}=; Max-Age=0; Path=/`),
    CookieManager.setFromResponse(url, `${name}=; Max-Age=0; Path=/; Domain=.y.qq.com`),
    CookieManager.setFromResponse(url, `${name}=; Max-Age=0; Path=/; Domain=.qq.com`),
  ])))
  await CookieManager.flush()
}

export default function QQMusicAccount() {
  const c = useAuralis()
  const [user, setUser] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [web, setWeb] = useState(false)
  const [message, setMessage] = useState('')
  const [playlists, setPlaylists] = useState<Awaited<ReturnType<typeof listQQMusicPlaylists>> | null>(null)
  const [limit, setLimit] = useState(20)
  const active = useRef(true)
  const pending = useRef(false)

  const run = async (work: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    try { await work() }
    catch (error) {
      if (active.current) setMessage(error instanceof Error ? error.message : 'QQ 音乐操作失败')
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }

  const loadLists = async () => {
    const result = await listQQMusicPlaylists()
    if (!active.current) return
    setPlaylists(result)
    setLimit(20)
    if (result.partial) setMessage('部分 QQ 音乐歌单读取失败，可以刷新重试')
  }

  useEffect(() => {
    active.current = true
    void run(async () => {
      try {
        const current = await getQQMusicUser()
        if (!active.current) return
        setUser(current)
        if (current) await loadLists()
      } finally { if (active.current) setLoading(false) }
    })
    return () => { active.current = false }
  }, [])

  useEffect(() => {
    if (!web) return
    let current = true
    let timer: ReturnType<typeof setTimeout>
    let lastCookie = ''
    const poll = async () => {
      try {
        const cookies: Cookies = Object.assign({}, ...(await Promise.all(cookieSites.map(url => CookieManager.get(url)))))
        const account = parseQQMusicCookie(Object.fromEntries(Object.entries(cookies).map(([key, value]) => [key, value.value])))
        if (!current) return
        if (account && account.cookie !== lastCookie) {
          lastCookie = account.cookie
          await saveQQMusicCookie(account, () => current && active.current)
          if (!current || !active.current) return
          setUser(account.uin)
          setWeb(false)
          setPlaylists(null)
          void run(loadLists)
          return
        }
      } catch (error) {
        if (current) setMessage(error instanceof Error ? error.message : 'QQ 音乐授权失败')
      }
      if (current) timer = setTimeout(() => { void poll() }, 2000)
    }
    timer = setTimeout(() => { void poll() }, 1200)
    return () => { current = false; clearTimeout(timer) }
  }, [web])

  return <>
    {!!message && <Text accessibilityLiveRegion="polite" style={{ color: c.muted, textAlign: 'center', padding: 12 }}>{message}</Text>}
    {loading ? <ActivityIndicator color={c.gold} /> : web ? <>
      <Text style={{ color: c.muted, paddingVertical: 8 }}>在 QQ 音乐网页点击登录，再用手机 QQ 扫码</Text>
      <View style={{ height: 420, overflow: 'hidden', borderRadius: 12 }}>
        <WebView source={{ uri: QQ_MUSIC_LOGIN_URL }} userAgent={QQ_MUSIC_DESKTOP_AGENT} setSupportMultipleWindows={false}
          allowFileAccess={false} mixedContentMode="never" startInLoadingState
          onShouldStartLoadWithRequest={({ url }) => /^https:\/\/([\w-]+\.)*qq\.com(?:\/|$)/i.test(url)}
          onError={() => { setMessage('QQ 音乐登录网页加载失败，请返回重试') }} />
      </View>
      <Choice label="返回账号管理" onPress={() => { setWeb(false); setMessage('') }} />
    </> : <>
      {user && <Text style={{ color: c.text, textAlign: 'center', padding: 12 }}>QQ {user}</Text>}
      <Choice label={user ? '重新扫码或切换 QQ 音乐账号' : 'QQ 音乐扫码登录'} detail="打开 QQ 音乐授权页" disabled={busy}
        onPress={() => { void run(async () => { await clearWebLogin(); if (active.current) setWeb(true) }) }} />
      {user && <>
        <Choice label={busy ? '正在处理…' : '读取 QQ 音乐歌单'} detail="我喜欢、自建与收藏歌单" disabled={busy}
          onPress={() => { void run(loadLists) }} />
        {playlists?.lists.slice(0, limit).map(list => <Choice key={list.id} label={list.name} disabled={busy}
          detail={list.kind === 'liked' ? '收藏歌曲 · 导入或刷新' : list.kind === 'created' ? '自建歌单 · 导入或刷新' : '收藏歌单 · 导入或刷新'}
          onPress={() => { void run(async () => {
            const result = await getQQMusicPlaylist(list)
            if (!active.current) return
            if (listState.userList.some(item => item.id === result.id)) await overwriteListMusics(result.id, result.tracks)
            else await createList({ id: result.id, name: result.name, list: result.tracks })
            if (active.current) setMessage(`「${result.name}」已同步 ${result.tracks.length} 首`)
          }) }} />)}
        {!!playlists && limit < playlists.lists.length && <Choice label="显示更多歌单" disabled={busy} onPress={() => { setLimit(value => value + 20) }} />}
        <Choice label="退出 QQ 音乐账号" disabled={busy} onPress={() => { void run(async () => {
          await logoutQQMusic()
          if (active.current) { setUser(null); setPlaylists(null) }
          await clearWebLogin()
        }) }} />
      </>}
    </>}
  </>
}
