import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import CookieManager from '@react-native-cookies/cookies';
import QRCode from 'react-native-qrcode-svg';
import ButtonPrimary from '@/components/common/ButtonPrimary';
import Text from '@/components/common/Text';
import { useTheme } from '@/store/theme/hook';
import { toast } from '@/utils/tools';
import wyApi from '@/utils/musicSdk/wy/user';
import { setWyUid, setWySubscribedPlaylists } from '@/store/user/action';
import type { SubscribedPlaylistInfo } from '@/store/user/state';
import settingState from '@/store/setting/state';
import { saveWyAccountCookie } from '@/utils/musicSdk/wy/accountCookie';
import { checkQrCode, clearQrWebSession, createQrCode, getQrKey, setQrWebSession } from '@/utils/musicSdk/wy/qrLogin';
import { checkWebViewMediaCompatibility } from '@/core/webMusicAccount';

const POLL_INTERVAL = 2000;
type LoginStatus = 'loading' | 'waiting' | 'scanned' | 'expired' | 'error';

export default function WyQrLogin({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const keyRef = useRef('');
  const generation = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<LoginStatus>('loading');
  const [qrValue, setQrValue] = useState('');
  const [error, setError] = useState('');
  const [loadHiddenWebView, setLoadHiddenWebView] = useState(false);
  const webViewRef = useRef<WebView>(null);
  const webReadyResolverRef = useRef<(() => void) | null>(null);
  const webReadyPromiseRef = useRef<Promise<void> | null>(null);
  const webReadyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishHiddenWebSession = useCallback(() => {
    if (webReadyTimerRef.current !== null) clearTimeout(webReadyTimerRef.current);
    webReadyTimerRef.current = null;
    webReadyResolverRef.current?.();
    webReadyResolverRef.current = null;
  }, []);

  const prepareHiddenWebSession = useCallback((attempt: number): Promise<void> => {
    if (webReadyPromiseRef.current) return webReadyPromiseRef.current;
    webReadyPromiseRef.current = checkWebViewMediaCompatibility().catch(() => false).then(compatible => {
      if (!compatible || attempt !== generation.current) return;
      return new Promise<void>(resolve => {
        webReadyResolverRef.current = resolve;
        webReadyTimerRef.current = setTimeout(finishHiddenWebSession, 10000);
        setLoadHiddenWebView(true);
      });
    });
    return webReadyPromiseRef.current;
  }, [finishHiddenWebSession]);

  const handleHiddenWebMessage = useCallback(async (event: WebViewMessageEvent) => {
    const attempt = generation.current;
    if (!webReadyResolverRef.current) return;
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { token?: string; sDeviceId?: string };
      const cookies = await CookieManager.get('https://music.163.com/', true);
      if (attempt !== generation.current || !webReadyResolverRef.current) return;
      const cookie = Object.values(cookies)
        .filter(item => item.value)
        .map(item => `${item.name}=${item.value}`)
        .join('; ');
      setQrWebSession({
        ydDeviceToken: payload.token,
        sDeviceId: payload.sDeviceId || cookies.sDeviceId?.value,
        cookie,
      });
      finishHiddenWebSession();
    } catch {
      if (attempt !== generation.current) return;
      finishHiddenWebSession();
    }
  }, [finishHiddenWebSession]);

  const handleHiddenWebLoad = useCallback(() => {
    if (!webReadyResolverRef.current) return;
    webViewRef.current?.injectJavaScript(`
      (function pollNeteaseFingerprint() {
        try {
          if (typeof createNEFingerprint !== 'function') {
            setTimeout(pollNeteaseFingerprint, 500);
            return;
          }
          var cookies = document.cookie.split(';').reduce(function(result, item) {
            var pair = item.trim().split('=');
            if (pair[0]) result[pair[0]] = pair.slice(1).join('=');
            return result;
          }, {});
          var instance = createNEFingerprint({ appId: '9d0ef7e0905d422cba1ecf7e73d77e67', timeout: 6000 });
          instance.getToken().then(function(result) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              token: result && result.token || '',
              sDeviceId: cookies.sDeviceId || ''
            }));
          }).catch(function() { window.ReactNativeWebView.postMessage(JSON.stringify({ sDeviceId: cookies.sDeviceId || '' })); });
        } catch (error) {
          setTimeout(pollNeteaseFingerprint, 500);
        }
      })(); true;
    `);
  }, []);

  const getNativeMusicCookie = useCallback(async (): Promise<string> => {
    const cookies = await CookieManager.get('https://music.163.com/', true);
    return Object.values(cookies)
      .filter(item => item.value)
      .map(item => `${item.name}=${item.value}`)
      .join('; ');
  }, []);

  const mergeCookies = useCallback((...values: string[]): string => {
    const cookies = new Map<string, string>();
    for (const value of values) {
      for (const part of value.split(';')) {
        const separator = part.indexOf('=');
        if (separator <= 0) continue;
        const name = part.slice(0, separator).trim();
        const cookieValue = part.slice(separator + 1).trim();
        if (name && cookieValue && !['path', 'domain', 'expires', 'max-age', 'httponly', 'secure', 'samesite'].includes(name.toLowerCase())) {
          cookies.set(name, cookieValue);
        }
      }
    }
    return Array.from(cookies, ([name, cookieValue]) => `${name}=${cookieValue}`).join('; ');
  }, []);

  const stopPolling = useCallback(() => {
    generation.current += 1;
    keyRef.current = '';
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const close = useCallback(() => {
    stopPolling();
    finishHiddenWebSession();
    clearQrWebSession();
    onClose();
  }, [finishHiddenWebSession, onClose, stopPolling]);

  const poll = useCallback(async (attempt: number): Promise<void> => {
    if (attempt !== generation.current || !keyRef.current) return;
    try {
      const result = await checkQrCode(keyRef.current);
      if (attempt !== generation.current) return;
      if (result.code === 803) {
        const nativeCookie = await getNativeMusicCookie();
        const cookie = mergeCookies(nativeCookie, result.cookie || '');
        if (!cookie.includes('MUSIC_U=')) throw new Error('登录成功但未获取到 MUSIC_U Cookie');
        const uid = await wyApi.getUid(cookie);
        if (attempt !== generation.current) return;
        // 登录成功后必须写入 uid,否则“我的歌单”页面因 uid 为空而空白
        setWyUid(uid);
        setWySubscribedPlaylists([]);
        // 后台刷新用户歌单,供“我的歌单”页面直接使用
        wyApi.getUserPlaylists(uid, cookie)
          .then((playlists: SubscribedPlaylistInfo[]) => { if (settingState.setting['common.wy_cookie'] === cookie) setWySubscribedPlaylists(playlists); })
          .catch(() => {});
        saveWyAccountCookie(cookie);
        toast('网易云音乐已登录');
        close();
        return;
      }
      if (result.code === 800) {
        setStatus('expired');
        stopPolling();
        return;
      }
      setStatus(result.code === 802 ? 'scanned' : 'waiting');
      timerRef.current = setTimeout(() => { void poll(attempt); }, POLL_INTERVAL);
    } catch {
      if (attempt !== generation.current) return;
      setError('无法确认网易云登录状态，请重新扫码');
      setStatus('error');
      stopPolling();
    }
  }, [close, getNativeMusicCookie, mergeCookies, stopPolling]);

  const loadQrCode = useCallback(async (): Promise<void> => {
    stopPolling();
    const attempt = generation.current;
    setStatus('loading');
    setError('');
    setQrValue('');
    try {
      await prepareHiddenWebSession(attempt);
      if (attempt !== generation.current) return;
      const unikey = await getQrKey();
      if (attempt !== generation.current) return;
      const qrCode = await createQrCode(unikey);
      if (attempt !== generation.current) return;
      keyRef.current = unikey;
      setQrValue(qrCode.qrurl);
      setStatus('waiting');
      void poll(attempt);
    } catch {
      if (attempt !== generation.current) return;
      setError('无法获取网易云二维码，请重试');
      setStatus('error');
      stopPolling();
    }
  }, [poll, prepareHiddenWebSession, stopPolling]);

  useEffect(() => {
    void loadQrCode();
    return () => {
      stopPolling();
      finishHiddenWebSession();
      webReadyPromiseRef.current = null;
      clearQrWebSession();
    };
  }, [finishHiddenWebSession, loadQrCode, stopPolling]);

  const message = status === 'loading' ? '正在获取二维码...'
    : status === 'waiting' ? '请使用网易云音乐 App 扫码登录'
      : status === 'scanned' ? '已扫码,请在手机上确认登录'
        : status === 'expired' ? '二维码已过期,请重新获取'
          : error || '二维码登录失败';
  const retryable = status === 'expired' || status === 'error';

  return (
      <View style={styles.content}>
        {loadHiddenWebView && <WebView
          ref={webViewRef}
          source={{ uri: 'https://music.163.com/' }}
          onLoadEnd={handleHiddenWebLoad}
          onMessage={handleHiddenWebMessage}
          onError={finishHiddenWebSession}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          userAgent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0"
          pointerEvents="none"
          style={styles.hiddenWebView}
        />}
          <View style={styles.qrBox}>
            {qrValue && !retryable
              ? <QRCode value={qrValue} size={210} color="#000" backgroundColor="#fff" />
              : status === 'loading'
                ? <ActivityIndicator size="large" color={theme['c-primary-light-1000']} />
                : <Text size={14}>{retryable ? '二维码不可用' : ''}</Text>}
          </View>
          <Text size={14} style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            {retryable && <ButtonPrimary onPress={() => { void loadQrCode(); }}>重新获取</ButtonPrimary>}
            <ButtonPrimary onPress={close}>取消</ButtonPrimary>
          </View>
      </View>
  );
}

const styles = StyleSheet.create({
  hiddenWebView: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  content: { alignItems: 'center', paddingVertical: 20 },
  qrBox: { width: 220, height: 220, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  message: { marginTop: 16, marginBottom: 16, textAlign: 'center' },
  actions: { flexDirection: 'row' },
});
