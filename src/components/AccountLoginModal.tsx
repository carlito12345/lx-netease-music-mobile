import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native'
import { createList, overwriteListMusics } from '@/core/list'
import { setNavActiveId } from '@/core/common'
import {
  getQishuiPlaylist, getQishuiUser, listQishuiPlaylists, logoutQishui, pollQishuiQr, QishuiAuthError, startQishuiQr,
} from '@/core/qishui'
import { type PlatformId } from '@/core/platformAccounts'
import { getQQMusicUser } from '@/core/qqMusicAccount'
import { Choice, Glyph, Sheet } from '@/screens/Home/Auralis/Primitives'
import listState from '@/store/list/state'
import { useSettingValue } from '@/store/setting/hook'
import { useAuralis } from '@/theme/auralis'
import WyQrLogin from './WyQrLoginModal'
import QQMusicAccount from './QQMusicAccount'
import PlatformAccountPanel, { libraries } from './PlatformAccountPanel'

export type LoginProvider = 'wy' | 'qishui' | 'tx' | PlatformId
const providers = {
  wy: { name: '网易云音乐', detail: '扫码登录 · 账号歌单', icon: 'qr-code' },
  qishui: { name: '汽水音乐', detail: '抖音扫码 · 账号歌单', icon: 'graphic-eq' },
  tx: { name: 'QQ 音乐', detail: '账号连接 · 账号歌单', icon: 'headset' },
  kg: { name: '酷狗音乐', detail: '扫码登录 · 账号歌单', icon: 'queue-music' },
  kw: { name: '酷我音乐', detail: '微信扫码 · 账号歌单', icon: 'library-music' },
  bodian: { name: '波点音乐', detail: '扫码登录 · 账号歌单', icon: 'graphic-eq' },
  youtube: { name: 'YouTube Music', detail: 'Google 网页登录 · 歌单导入', icon: 'play-circle-outline' },
  spotify: { name: 'Spotify', detail: '账号网页登录 · 歌单导入', icon: 'album' },
  apple: { name: 'Apple Music', detail: 'MusicKit 授权 · 资料库浏览', icon: 'music-note' },
} as const

function AccountProviders({ wy, select }: { wy: boolean, select: (id: LoginProvider) => void }) {
  const c = useAuralis()
  const [status, setStatus] = useState<Partial<Record<LoginProvider, string>>>({})
  useEffect(() => {
    let active = true
    const accounts = {
      qishui: getQishuiUser,
      tx: getQQMusicUser,
      kg: libraries.kg.user,
      kw: libraries.kw.user,
      bodian: libraries.bodian.user,
      youtube: libraries.youtube.user,
      spotify: libraries.spotify.user,
      apple: libraries.apple.user,
    }
    for (const id of Object.keys(accounts) as Array<keyof typeof accounts>) {
      void accounts[id]().then(user => {
        if (active && user) setStatus(current => ({ ...current, [id]: typeof user === 'object' && 'publicOnly' in user && user.publicOnly ? '已添加公开来源' : '已连接' }))
      }).catch(() => {})
    }
    return () => { active = false }
  }, [])
  return <>{(Object.keys(providers) as LoginProvider[]).map(id => {
    const item = providers[id]
    return <Choice key={id} label={item.name} detail={id === 'wy' && wy ? '已连接' : status[id] ?? item.detail}
      leading={<View style={[styles.platformIcon, { backgroundColor: c.raised }]}><Glyph name={item.icon} color={c.gold} /></View>}
      onPress={() => { select(id) }} />
  })}</>
}

function QishuiAccount() {
  const c = useAuralis()
  const [user, setUser] = useState<Awaited<ReturnType<typeof getQishuiUser>>>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [image, setImage] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsLogin, setNeedsLogin] = useState(false)
  const [playlists, setPlaylists] = useState<Awaited<ReturnType<typeof listQishuiPlaylists>> | null>(null)
  const [limit, setLimit] = useState(20)
  const pending = useRef(false)
  const active = useRef(true)

  useEffect(() => {
    active.current = true
    void getQishuiUser().then(value => { if (active.current) setUser(value) })
      .catch(() => { if (active.current) setMessage('账号凭证不可用，可以重新扫码') })
      .finally(() => { if (active.current) setLoading(false) })
    return () => { active.current = false }
  }, [])

  useEffect(() => {
    if (!attempt) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = async () => {
      try {
        const qr = await startQishuiQr()
        if (!current) return
        setImage(qr.image)
        setMessage('请用手机抖音扫码授权汽水音乐')
        const poll = async () => {
          try {
            const status = await pollQishuiQr(qr, () => current)
            if (!current) return
            if (status === 'waiting' || status === 'scanned') {
              setMessage(status === 'scanned' ? '已扫码，请在手机上确认授权' : '请用手机抖音扫码授权汽水音乐')
              timer = setTimeout(() => { void poll() }, 2000)
              return
            }
            if (status === 'confirmed') {
              const saved = await getQishuiUser()
              if (!current) return
              setUser(saved)
              setPlaylists(null)
              setNeedsLogin(false)
            }
            setMessage(status === 'confirmed' ? '汽水音乐已登录' : '二维码已过期，请重新获取')
          } catch (error) {
            if (!current) return
            setMessage(error instanceof Error ? error.message : '汽水音乐扫码失败')
          }
          setImage('')
          setAttempt(0)
        }
        timer = setTimeout(() => { void poll() }, 2000)
      } catch {
        if (!current) return
        setMessage('无法获取汽水音乐二维码，请重试')
        setAttempt(0)
      }
    }
    void run()
    return () => { current = false; if (timer) clearTimeout(timer) }
  }, [attempt])

  const run = useCallback(async (action: () => Promise<void>) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    try { await action() } catch (error) {
      if (active.current) {
        if (error instanceof QishuiAuthError && error.needsLogin) setNeedsLogin(true)
        setMessage(error instanceof Error ? error.message : '汽水音乐操作失败')
      }
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }, [])
  const readPlaylists = useCallback(() => run(async () => {
    const result = await listQishuiPlaylists()
    if (!active.current) return
    setPlaylists(result)
    setLimit(20)
    setNeedsLogin(result.needsLogin)
    if (result.failed.length) setMessage(result.failed.join('\n'))
    else if (!result.lists.length) setMessage('汽水车机接口未返回「我喜欢」、自建或收藏歌单')
  }), [run])

  useEffect(() => {
    if (user) void readPlaylists()
  }, [user, readPlaylists])

  const start = () => {
    setImage('')
    setMessage('正在获取二维码…')
    setAttempt(value => value + 1)
  }
  return <>
    {!!attempt && <View style={styles.qrPanel}>
      <View style={styles.qr}>
        {image ? <Image accessibilityLabel="汽水音乐扫码二维码" source={{ uri: image }} style={{ width: 210, height: 210 }} />
          : <ActivityIndicator color="#141414" />}
      </View>
    </View>}
    {!!message && <Text accessibilityLiveRegion="polite" style={[styles.message, { color: c.muted }]}>{message}</Text>}
    {loading && <ActivityIndicator color={c.gold} />}
    {!loading && (attempt ? <>
      <Choice label="刷新二维码" onPress={start} />
      <Choice label="取消扫码" onPress={() => { setAttempt(0); setImage(''); setMessage('') }} />
    </> : <>
      {user && <Text style={[styles.message, { color: c.text }]}>{user.name} · {needsLogin ? '需要重新授权' : '已登录'}</Text>}
      <Choice label={needsLogin ? '重新扫码授权' : user ? '扫码切换汽水账号' : '汽水音乐扫码登录'} detail="使用抖音确认授权" disabled={busy} onPress={start} />
      {user && <>
        <Choice label={busy ? '正在处理…' : '读取汽水音乐歌单'} detail="我喜欢、自建与收藏歌单" disabled={busy} onPress={() => { void readPlaylists() }} />
        {playlists?.lists.slice(0, limit).map(list => <Choice key={list.id} label={list.name} disabled={busy}
          detail={`${list.type === 1 ? '收藏歌曲' : list.owned ? '自建歌单' : '收藏歌单'} · 导入或刷新本地副本`}
          onPress={() => { void run(async () => {
            const result = await getQishuiPlaylist(playlists.accountId, list)
            if (!active.current) return
            if (listState.userList.some(item => item.id === result.id)) {
              await overwriteListMusics(result.id, result.tracks)
            } else {
              await createList({ id: result.id, name: result.name, list: result.tracks })
            }
            if (active.current) setMessage(`「${result.name}」已同步 ${result.tracks.length} 首`)
          }) }} />)}
        {!!playlists && limit < playlists.lists.length && <Choice label="显示更多歌单" disabled={busy} onPress={() => { setLimit(value => value + 20) }} />}
        <Choice label="退出汽水账号" disabled={busy} onPress={() => { void run(async () => {
          await logoutQishui()
          if (active.current) { setUser(null); setPlaylists(null); setNeedsLogin(false) }
        }) }} />
      </>}
    </>)}
  </>
}

export default function AccountLoginModal({ initial, onClose }: { initial?: LoginProvider, onClose: () => void }) {
  const [provider, setProvider] = useState(initial)
  const [wyQr, setWyQr] = useState(initial === 'wy')
  const cookie = useSettingValue('common.wy_cookie')
  const finishWy = useCallback(() => { setWyQr(false) }, [])
  return <Sheet visible title={provider ? providers[provider].name : '账号中心'} onClose={onClose}>
    {provider == null ? <AccountProviders wy={!!cookie} select={setProvider} /> : <>
      <Choice label="全部平台" leading={<Glyph name="arrow-back" size={20} />} onPress={() => { setProvider(undefined); setWyQr(false) }} />
      {provider === 'qishui' ? <QishuiAccount /> : provider === 'tx' ? <QQMusicAccount /> : provider === 'wy'
        ? wyQr ? <WyQrLogin onClose={finishWy} /> : <>
          <Choice label={cookie ? '扫码登录或切换账号' : '网易云音乐扫码登录'} detail="使用网易云音乐 App 扫码" onPress={() => { setWyQr(true) }} />
          {!!cookie && <Choice label="打开网易云账号歌单" onPress={() => { onClose(); setNavActiveId('nav_my_playlist') }} />}
        </> : <PlatformAccountPanel key={provider} provider={provider} />}
    </>}
  </Sheet>
}

const styles = StyleSheet.create({
  platformIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  qrPanel: { alignItems: 'center', paddingVertical: 16 },
  qr: { width: 226, height: 226, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 10 },
  message: { fontSize: 15, lineHeight: 22, paddingVertical: 10, textAlign: 'center' },
})
