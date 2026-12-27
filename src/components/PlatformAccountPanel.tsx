import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Linking, StyleSheet, Text, TextInput, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { appleLibrary, connectAppleMusic, hasAppleMusicSdk } from '@/core/appleMusicAccount'
import { kugouLibrary, pollKugouLogin, startKugouLogin } from '@/core/kugouAccount'
import { connectKuwoProfile, pollKuwoLogin, startKuwoLogin, kuwoLibrary } from '@/core/kuwoAccount'
import { PlatformAuthError, savePlatformAccount, savePlatformPlaylist, type PlatformId, type PlatformPlaylist, type PlatformTrack, type PlatformUser } from '@/core/platformAccounts'
import { pollYouTubeLogin, startYouTubeLogin, youtubeLibrary } from '@/core/youtubeMusicAccount'
import { spotifyLibrary } from '@/core/spotifyAccount'
import { bodianLibrary, pollBodianLogin, startBodianLogin } from '@/core/bodianAccount'
import WebMusicLoginModal from './WebMusicLoginModal'
import { Choice, Glyph } from '@/screens/Home/Auralis/Primitives'
import { useAuralis } from '@/theme/auralis'

export const libraries = { kg: kugouLibrary, kw: kuwoLibrary, youtube: youtubeLibrary, spotify: spotifyLibrary, apple: appleLibrary, bodian: bodianLibrary }
const pageSize = 24
type Scan = { url: string, code?: string }

export default function PlatformAccountPanel({ provider }: { provider: PlatformId }) {
  const c = useAuralis()
  const library = libraries[provider]
  const mounted = useRef(false)
  const pending = useRef(false)
  const scanGeneration = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const [user, setUser] = useState<PlatformUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scan, setScan] = useState<Scan>()
  const [appleSdk, setAppleSdk] = useState(false)
  const [webLogin, setWebLogin] = useState(false)
  const [message, setMessage] = useState('')
  const [value, setValue] = useState('')
  const [secret, setSecret] = useState('')
  const [expired, setExpired] = useState(false)
  const [playlists, setPlaylists] = useState<PlatformPlaylist[] | null>(null)
  const [detail, setDetail] = useState<{ playlist: PlatformPlaylist, tracks: PlatformTrack[] }>()
  const [limit, setLimit] = useState(pageSize)

  useEffect(() => {
    mounted.current = true
    void library.user().then(result => { if (mounted.current) setUser(result) })
      .catch(() => { if (mounted.current) setMessage('本机凭证不可用，请重新连接') })
      .finally(() => { if (mounted.current) setLoading(false) })
    if (provider === 'apple') {
      void hasAppleMusicSdk().then(available => { if (mounted.current) setAppleSdk(available) }).catch(() => {})
    }
    return () => {
      mounted.current = false
      scanGeneration.current++
      clearTimeout(timer.current)
    }
  }, [library, provider])

  function fail(error: unknown) {
    if (!mounted.current) return
    if (error instanceof PlatformAuthError) setExpired(true)
    setMessage(error instanceof Error ? error.message : '平台请求失败，请重试')
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    try { await action() } catch (error) { fail(error) } finally {
      pending.current = false
      if (mounted.current) setBusy(false)
    }
  }

  function stopScan() {
    scanGeneration.current++
    clearTimeout(timer.current)
    setScan(undefined)
    setScanning(false)
  }

  async function connected() {
    const profile = await library.user()
    if (!mounted.current) return
    setUser(profile)
    setExpired(false)
    setSecret('')
    setValue('')
    setPlaylists(null)
    setLimit(pageSize)
  }

  async function startScan() {
    if (pending.current || scanning) return
    const generation = ++scanGeneration.current
    const active = () => mounted.current && scanGeneration.current === generation
    setMessage('')
    setScanning(true)
    try {
      const session = provider === 'kg' ? { provider, ...await startKugouLogin() } as const
        : provider === 'kw' ? { provider, ...await startKuwoLogin() } as const
          : provider === 'bodian' ? { provider, ...await startBodianLogin() } as const
          : { provider: 'youtube', ...await startYouTubeLogin(value, secret) } as const
      if (!active()) return
      setScan({ url: session.url, code: session.provider === 'youtube' ? session.userCode : undefined })
      const interval = () => session.provider === 'youtube' ? session.ticket.interval * 1000 : 2000
      const poll = async () => {
        try {
          const result = session.provider === 'kg' ? await pollKugouLogin(session.ticket)
            : session.provider === 'kw' ? await pollKuwoLogin(session.ticket)
              : session.provider === 'bodian' ? await pollBodianLogin(session.ticket)
              : await pollYouTubeLogin(session.ticket)
          if (!active()) return
          if (result.status === 'waiting' || result.status === 'scanned') {
            if (result.status === 'scanned') setMessage('已扫码，请在手机上确认授权')
            timer.current = setTimeout(() => { void poll() }, interval())
            return
          }
          if (result.status === 'authorized') {
            await savePlatformAccount(session.provider, result.account)
            if (!active()) return
            await connected()
            if (active()) setMessage('已连接，可以读取歌单')
          } else {
            setMessage('授权码已过期，请重新生成')
          }
        } catch (error) {
          if (active()) fail(error)
        }
        if (active()) stopScan()
      }
      timer.current = setTimeout(() => { void poll() }, interval())
    } catch (error) {
      if (active()) { fail(error); stopScan() }
    }
  }

  const input = (label: string, text: string, change: (text: string) => void, secure = false, numeric = false) => <View style={s.field}>
    <Text style={[s.note, { color: c.text }]}>{label}</Text>
    <TextInput accessibilityLabel={label} value={text} onChangeText={change}
      editable={!busy && !scanning} secureTextEntry={secure} autoCapitalize="none" autoCorrect={false}
      keyboardType={numeric ? 'number-pad' : 'default'} maxLength={secure ? 16384 : 200}
      style={[s.input, { color: c.text, backgroundColor: c.raised, borderColor: c.border }]} />
  </View>
  const cover = (url?: string) => url
    ? <Image source={{ uri: url }} style={s.cover} />
    : <Glyph name="music-note" size={27} color={c.muted} />
  const open = (url: string) => { void Linking.openURL(url).catch(() => { fail(new Error('此设备无法打开平台链接')) }) }

  if (loading) return <ActivityIndicator color={c.gold} style={s.activity} />
  const localImport = provider === 'kg' || provider === 'kw' || provider === 'youtube' || provider === 'spotify' || provider === 'bodian'
  const entries = detail?.tracks ?? playlists ?? []
  const reconnect = !user || expired
  return <>
    {webLogin && (provider === 'youtube' || provider === 'spotify') && <WebMusicLoginModal provider={provider}
      onClose={() => { setWebLogin(false) }} onConnected={async account => {
        if (!mounted.current) return
        await savePlatformAccount(provider, account)
        if (!mounted.current) return
        setWebLogin(false)
        await connected()
        if (mounted.current) setMessage('已连接，可以读取并导入歌单')
      }} />}
    {!!message && <Text accessibilityLiveRegion="polite" style={[s.note, { color: c.gold }]}>{message}</Text>}
    {busy && <ActivityIndicator color={c.gold} style={s.activity} />}
    {scanning ? <>
      {scan ? <View style={s.scan}>
        <View accessible accessibilityLabel="平台授权二维码" style={s.qr}>
          {provider === 'kw' ? <Image source={{ uri: scan.url }} style={{ width: 168, height: 168 }} /> : <QRCode value={scan.url} size={168} />}
        </View>
        <Text style={[s.note, { color: c.muted }]}>{scan.code ? '用手机扫码打开 Google 授权页，再输入设备码'
          : provider === 'kw' ? '用微信扫描二维码并确认授权' : provider === 'bodian' ? '用手机波点音乐扫码并确认授权' : '用手机酷狗音乐扫码并确认授权'}</Text>
        {!!scan.code && <Text selectable style={[s.code, { color: c.text }]}>{scan.code}</Text>}
      </View> : <ActivityIndicator color={c.gold} style={s.activity} />}
      {!!scan?.code && <Choice label="打开 Google 授权页" detail="也可以用手机扫码并输入设备码" onPress={() => { open(scan.url) }} />}
      <Choice label="取消授权" onPress={() => { stopScan(); setMessage('') }} />
    </> : reconnect ? <>
      {provider === 'kg' && <Choice label="酷狗音乐扫码登录" detail="扫码后可读取账号歌单" onPress={() => { void startScan() }} />}
      {provider === 'bodian' && <Choice label="波点音乐扫码登录" detail="扫码后读取歌单，导入 LX 播放" onPress={() => { void startScan() }} />}
      {provider === 'kw' && <>
        <Choice label="微信扫码登录酷我" detail="授权后读取账号歌单" disabled={busy} onPress={() => { void startScan() }} />
        <Text style={[s.note, { color: c.muted }]}>也可输入酷我 UID 查看和导入公开歌单。</Text>
        {input('酷我 UID', value, setValue, false, true)}
        <Choice label="添加公开歌单来源" disabled={busy || !value.trim()} onPress={() => { void run(async () => {
          const result = await connectKuwoProfile(value, () => mounted.current)
          if (!result || !mounted.current) return
          await connected()
          if (mounted.current) setPlaylists(result)
        }) }} />
      </>}
      {(provider === 'youtube' || provider === 'spotify') && <>
        <Text style={[s.note, { color: c.muted }]}>登录后读取账号歌单，导入 LX 后使用可用音源匹配播放。</Text>
        <Choice label={provider === 'youtube' ? 'Google 账号网页登录' : 'Spotify 账号网页登录'} disabled={busy} onPress={() => { setWebLogin(true) }} />
      </>}
      {provider === 'apple' && <>
        <Text style={[s.note, { color: c.muted }]}>{appleSdk ? '填写签发后的开发者令牌，再通过 Apple Music 授权。' : '此安装包未包含 Apple MusicKit 授权 SDK。可使用已有的开发者令牌和用户令牌连接资料库。'}</Text>
        {input('Apple Music 开发者令牌', value, setValue, true)}
        {!appleSdk && input('Apple Music 用户令牌', secret, setSecret, true)}
        <Choice label={appleSdk ? '打开 Apple Music 授权' : '验证并连接 Apple Music'} disabled={busy || !value.trim() || (!appleSdk && !secret.trim())} onPress={() => { void run(async () => {
          await connectAppleMusic(value, secret, () => mounted.current)
          if (mounted.current) await connected()
        }) }} />
      </>}
    </> : <>
      <Text style={[s.note, { color: c.muted }]}>{user.name}{user.publicOnly ? ' · 公开歌单来源' : ' · 已连接'}</Text>
      {detail ? <>
        <Choice label="返回歌单" disabled={busy} onPress={() => { setDetail(undefined); setLimit(pageSize); setMessage('') }} />
        <Text accessibilityRole="header" style={[s.title, { color: c.text }]}>{detail.playlist.name}</Text>
        {localImport && <Choice label="导入或更新 LX 歌单" disabled={busy || !detail.tracks.length} onPress={() => { void run(async () => {
          const count = await savePlatformPlaylist(provider, user.id, detail.playlist, detail.tracks)
          if (mounted.current) setMessage(`已同步 ${count} 首${count < detail.tracks.length ? `，跳过 ${detail.tracks.length - count} 首` : ''}`)
        }) }} />}
        {!!detail.playlist.url && <Choice label="在来源平台打开歌单" onPress={() => { if (detail.playlist.url) open(detail.playlist.url) }} />}
        {detail.tracks.slice(0, limit).map((track, index) => track.url
          ? <Choice key={`${track.id}-${index}`} label={track.name} detail={track.artist} leading={cover(track.cover)} onPress={() => { if (track.url) open(track.url) }} />
          : <View key={`${track.id}-${index}`} style={[s.track, { borderBottomColor: c.border }]}>
            {cover(track.cover)}
            <View style={s.trackText}><Text style={[s.note, { color: c.text }]}>{track.name}</Text>
              {!!track.artist && <Text style={{ color: c.muted, fontSize: 14 }}>{track.artist}</Text>}</View>
          </View>)}
        {!detail.tracks.length && <Text style={[s.note, { color: c.muted }]}>这张歌单暂无可显示的曲目</Text>}
      </> : <>
        {user.publicOnly && <Choice label="微信扫码登录酷我" disabled={busy} onPress={() => { void startScan() }} />}
        <Choice label={playlists ? '刷新歌单' : '读取歌单'} disabled={busy} onPress={() => { void run(async () => {
          const result = await library.playlists()
          if (mounted.current) { setPlaylists(result); setLimit(pageSize) }
        }) }} />
        {playlists?.slice(0, limit).map(playlist => <Choice key={`${playlist.source ?? ''}:${playlist.id}`} label={playlist.name}
          detail={`${playlist.kind}${playlist.count == null ? '' : ` · ${playlist.count} 首`}`} leading={cover(playlist.cover)}
          disabled={busy} onPress={() => { void run(async () => {
            const tracks = await library.tracks(playlist)
            if (mounted.current) { setDetail({ playlist, tracks }); setLimit(pageSize) }
          }) }} />)}
        {playlists?.length === 0 && <Text style={[s.note, { color: c.muted }]}>暂无可读取的歌单</Text>}
      </>}
      {entries.length > limit && <Choice label={detail ? '显示更多曲目' : '显示更多歌单'} onPress={() => { setLimit(current => current + pageSize) }} />}
    </>}
    {!!user && !detail && !scanning && <Choice label={user.publicOnly ? '移除公开歌单来源' : '断开本机连接'} disabled={busy} onPress={() => { void run(async () => {
      await library.logout()
      if (mounted.current) await connected()
    }) }} />}
  </>
}

const s = StyleSheet.create({
  note: { fontSize: 17, lineHeight: 25, paddingVertical: 8 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  activity: { padding: 16 },
  scan: { alignItems: 'center', paddingVertical: 14 },
  qr: { backgroundColor: '#fff', padding: 14, borderRadius: 12 },
  code: { fontSize: 26, letterSpacing: 4, fontWeight: '700', paddingVertical: 8 },
  field: { marginBottom: 8 },
  input: { minHeight: 52, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, lineHeight: 24 },
  cover: { width: 52, height: 52, borderRadius: 10 },
  track: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  trackText: { flex: 1, paddingBottom: 6 },
})
