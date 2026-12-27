import useInterfaceMotion from './common/useInterfaceMotion'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Modal, SafeAreaView, StyleSheet, Text, View } from 'react-native'
import WebView, { type WebViewMessageEvent } from 'react-native-webview'
import { hasYouTubeLoginCookies, isWebMusicLoginUrl, WEB_LOGIN_URLS, webMusicCookies, webMusicUserAgent, type WebMusicProvider } from '@/core/webMusicAccount'
import { verifySpotifyWebLogin } from '@/core/spotifyAccount'
import { verifyYouTubeWebLogin, type YouTubeLoginContext } from '@/core/youtubeWebAccount'
import { useAuralis } from '@/theme/auralis'
import { Action, Choice } from '@/screens/Home/Auralis/Primitives'

// Read account context only; passwords and form fields stay inside the official page.
const contextScript = `(() => {
  try { if (location.hostname === 'music.youtube.com' && window.ytcfg) {
    window.ReactNativeWebView.postMessage(JSON.stringify({kind:'yt-context',
      authUser:String(ytcfg.get('SESSION_INDEX') || '0'), pageId:String(ytcfg.get('DELEGATED_SESSION_ID') || '')}));
  }} catch (_) {} return true;
})();`

export default function WebMusicLoginModal({ provider, onClose, onConnected }: {
  provider: WebMusicProvider, onClose: () => void,
  onConnected: (session: Awaited<ReturnType<typeof verifySpotifyWebLogin>> | Awaited<ReturnType<typeof verifyYouTubeWebLogin>>) => Promise<void>,
}) {
  const c = useAuralis()
  const motion = useInterfaceMotion()
  const web = useRef<WebView>(null)
  const active = useRef(true)
  const foreground = useRef(AppState.currentState === 'active')
  const pending = useRef(false)
  const connected = useRef(false)
  const lastCheck = useRef(0)
  const complete = useRef<(silent?: boolean) => Promise<void>>(async () => {})
  const context = useRef<YouTubeLoginContext>({})
  const pageUrl = useRef(WEB_LOGIN_URLS[provider])
  const [agent, setAgent] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [canGoBack, setCanGoBack] = useState(false)
  useEffect(() => {
    active.current = true
    void webMusicUserAgent().then(value => { if (active.current) setAgent(value) })
      .catch(() => { if (active.current) { setError('系统 WebView 不可用，请更新后重试'); setLoading(false) } })
    const subscription = AppState.addEventListener('change', state => { foreground.current = state === 'active' })
    const timer = setInterval(() => { if (provider === 'youtube') void complete.current(true) }, 2000)
    return () => { active.current = false; subscription.remove(); clearInterval(timer) }
  }, [provider])
  const close = () => { active.current = false; web.current?.stopLoading(); onClose() }
  const finish = async (silent = false) => {
    if (pending.current || connected.current || !foreground.current || !active.current) return
    if (silent && Date.now() - lastCheck.current < 8000) return
    pending.current = true
    try {
      const cookie = await webMusicCookies(provider)
      if (silent && !hasYouTubeLoginCookies(cookie)) return
      lastCheck.current = Date.now()
      if (!silent) { setBusy(true); setError('') }
      const session = provider === 'youtube' ? await verifyYouTubeWebLogin(cookie, context.current) : await verifySpotifyWebLogin(cookie)
      if (!active.current || !foreground.current) return
      await onConnected(session)
      connected.current = true
    } catch (cause) {
      if (active.current && !silent) setError(cause instanceof Error ? cause.message : '登录验证未完成，请稍后重试')
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }
  complete.current = finish
  const message = (event: WebViewMessageEvent) => {
    if (provider !== 'youtube' || !/^https:\/\/music\.youtube\.com(?:[/?#]|$)/.test(event.nativeEvent.url) || event.nativeEvent.data.length > 1024) return
    try {
      const data = JSON.parse(event.nativeEvent.data)
      if (data.kind === 'yt-context') context.current = {
        authUser: /^\d{1,3}$/.test(data.authUser) ? data.authUser : '0',
        pageId: /^[\w-]{1,256}$/.test(data.pageId) ? data.pageId : '',
      }
    } catch {}
  }
  return <Modal visible animationType={motion ? 'fade' : 'none'} onRequestClose={() => {
    if (canGoBack && !busy) web.current?.goBack()
    else close()
  }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <View style={[s.header, { borderBottomColor: c.border }]}>
        <Action icon="close" label="关闭网页登录" onPress={close} />
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20, color: c.text, fontWeight: '600' }}>
          {provider === 'youtube' ? 'Google 账号登录' : 'Spotify 账号登录'}
        </Text>
        <Action icon="refresh" label="刷新登录页面" onPress={() => { if (!busy) { setError(''); web.current?.reload() } }} />
      </View>
      {!!error && <Text accessibilityLiveRegion="polite" style={[s.note, { color: c.gold }]}>{error}</Text>}
      {agent ? <WebView ref={web} source={{ uri: WEB_LOGIN_URLS[provider] }} userAgent={agent}
        style={{ flex: 1, backgroundColor: '#fff' }} javaScriptEnabled domStorageEnabled sharedCookiesEnabled thirdPartyCookiesEnabled
        mixedContentMode="never" allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
        setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false} mediaPlaybackRequiresUserAction
        originWhitelist={['https://*']}
        onShouldStartLoadWithRequest={request => {
          // Embedded platform challenges may use another HTTPS origin; only top-level navigation is restricted.
          if (request.isTopFrame === false) return /^https:\/\//i.test(request.url) || request.url === 'about:blank'
          const allowed = request.url === 'about:blank' || isWebMusicLoginUrl(request.url, provider)
          if (!allowed) setError('已阻止跳转到平台登录以外的页面')
          return allowed
        }}
        onNavigationStateChange={navigation => { pageUrl.current = navigation.url; setCanGoBack(navigation.canGoBack) }}
        onLoadStart={() => { setLoading(true); setError('') }} onLoadEnd={() => {
          setLoading(false); web.current?.injectJavaScript(contextScript)
          if (provider === 'youtube') void finish(true)
        }}
        onMessage={message}
        onError={() => { setLoading(false); setError('登录页加载失败，请检查网络或更新系统 WebView 后重试') }}
        onHttpError={event => { if (event.nativeEvent.url === pageUrl.current && event.nativeEvent.statusCode >= 400) setError('平台暂时无法打开登录页，请刷新后重试') }}
      /> : <View style={{ flex: 1 }} />}
      {(loading || busy) && <View pointerEvents="none" style={[s.progress, { backgroundColor: c.surface }]}>
        <ActivityIndicator color={c.gold} /><Text accessibilityLiveRegion="polite" style={{ color: c.text }}>{busy ? '正在验证账号…' : '正在打开登录页…'}</Text>
      </View>}
      <View style={{ padding: 12, backgroundColor: c.surface }}>
        <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>{provider === 'youtube'
          ? '完成 Google 验证后会自动连接。若页面未返回，可点下方按钮重试连接。'
          : '在平台网页完成登录，再点下方按钮连接资料库。'}</Text>
        <Choice label={busy ? '正在验证账号…' : '完成登录，连接账号'} disabled={busy || !agent} selected onPress={() => { void finish() }} />
      </View>
    </SafeAreaView>
  </Modal>
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth },
  note: { paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, lineHeight: 22 },
  progress: { position: 'absolute', top: 78, left: 16, right: 16, padding: 12, borderRadius: 10, flexDirection: 'row', gap: 12, alignItems: 'center' },
})
