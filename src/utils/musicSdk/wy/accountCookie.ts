import CookieManager from '@react-native-cookies/cookies'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'

const url = 'https://music.163.com/'
const attributes = new Set(['path', 'domain', 'expires', 'max-age', 'httponly', 'secure', 'samesite', 'priority', 'partitioned'])
let pending = Promise.resolve()

function entries(cookie: string) {
  const parsed = new Map<string, string>()
  for (const part of cookie.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 1) continue
    const name = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    if (/^[a-z\d_!#$%&'*+.^`|~-]+$/i.test(name) && value && !/[,\s;]/.test(value) && !attributes.has(name.toLowerCase())) {
      parsed.set(name, value)
    }
  }
  return parsed
}

export function saveWyAccountCookie(cookie: string) {
  updateSetting({ 'common.wy_cookie': cookie })
  const next = entries(cookie)
  pending = pending.then(async () => {
    if (!next.size) {
      const existing = await CookieManager.get(url, true)
      for (const name of entries(Object.values(existing).map(item => `${item.name}=${item.value}`).join('; ')).keys()) {
        await CookieManager.setFromResponse(url, `${name}=; Path=/; Max-Age=0`)
        await CookieManager.setFromResponse(url, `${name}=; Domain=163.com; Path=/; Max-Age=0`)
      }
    }
    for (const [name, value] of next) {
      await CookieManager.set(url, { name, value, domain: 'music.163.com', path: '/', secure: true })
    }
    await CookieManager.flush()
  }).catch(() => { toast('网易云网页登录状态同步失败') })
}
