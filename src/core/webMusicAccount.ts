import { NativeModules } from 'react-native'
import { field } from './platformAccounts'

export type WebMusicProvider = 'youtube' | 'spotify'
export const WEB_LOGIN_URLS = {
  youtube: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F',
  spotify: 'https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F',
}
const loginHosts = new Set(['accounts.google.com', 'music.youtube.com', 'www.youtube.com', 'youtube.com', 'm.youtube.com', 'consent.youtube.com',
  'consent.google.com', 'accounts.spotify.com', 'open.spotify.com', 'challenge.spotify.com', 'appleid.apple.com', 'www.facebook.com', 'm.facebook.com', 'facebook.com'])
export const isWebMusicLoginUrl = (url: string, provider?: WebMusicProvider) => {
  const match = /^https:\/\/([a-z0-9.-]+)(?::443)?(?:[/?#]|$)/i.exec(url)
  if (!match) return false
  const host = match[1].toLowerCase()
  // Google completes sign-in through accounts.youtube.com/SetSID and Google subdomains.
  const google = host === 'google.com' || host.endsWith('.google.com')
  const youtube = host === 'youtube.com' || host.endsWith('.youtube.com')
  return provider === 'youtube' ? google || youtube : google || youtube || loginHosts.has(host)
}
export const hasYouTubeLoginCookies = (raw: string) => {
  const values = cookieValues(raw)
  return !!(values.SAPISID || values['__Secure-3PAPISID'] || values['__Secure-1PAPISID'])
}
export const webMusicCookies = (provider: WebMusicProvider, clear = false): Promise<string> => NativeModules.CryptoModule.webMusicCookies(provider, clear)
export const webMusicUserAgent = (): Promise<string> => NativeModules.CryptoModule.webMusicUserAgent()
export const checkWebViewMediaCompatibility = async (): Promise<boolean> => NativeModules.CryptoModule.checkWebViewMediaCompatibility()

export function cookieValues(raw: string): Record<string, string> {
  if (raw.length > 32768 || /[\r\n\0]/.test(raw)) throw new Error('网页登录状态无效，请重新登录')
  const result: Record<string, string> = Object.create(null)
  for (const pair of raw.split(';')) {
    const equals = pair.indexOf('=')
    const key = pair.slice(0, equals).trim(), value = pair.slice(equals + 1).trim()
    if (equals > 0 && /^[\w-]{1,128}$/.test(key) && value) result[key] = value
  }
  return result
}

export async function webAccountRequest(address: string, body?: object, headers: Record<string, string> = {}) {
  const response: { status: number, body?: string } = await NativeModules.CryptoModule.requestWebMusicAccount(
    address, body == null ? null : JSON.stringify(body), { ...(body != null && { 'Content-Type': 'application/json' }), ...headers })
  return { status: response.status, ok: response.status >= 200 && response.status < 300, text: response.body ?? '' }
}

export async function webAccountJson(address: string, body?: object, headers: Record<string, string> = {}) {
  const response = await webAccountRequest(address, body, headers)
  let data: any = {}
  try { data = JSON.parse(response.text) } catch { if (response.ok) throw new Error('平台未返回有效数据，请稍后重试') }
  return { ...response, data }
}

export function rendererValues(root: unknown, names: readonly string[]): any[] {
  const pending: unknown[] = [root], result: unknown[] = []
  let visited = 0
  while (pending.length) {
    if (++visited > 100000) throw new Error('平台返回的数据过大，请稍后重试')
    const node = pending.pop()
    if (!node || typeof node !== 'object') continue
    for (const [key, value] of Object.entries(node)) {
      if (names.includes(key) && value && typeof value === 'object') result.push(value)
      if (value && typeof value === 'object') pending.push(value)
    }
  }
  // Stack traversal visits array items backwards; restore the platform's order.
  return result.reverse()
}
export const rendererText = (value: any): string => field(value?.simpleText ?? value?.text ??
  (Array.isArray(value?.runs) ? value.runs.map((run: any) => field(run?.text)).join('') : value))
