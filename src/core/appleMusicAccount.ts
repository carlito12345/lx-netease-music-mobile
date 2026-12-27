import { NativeModules } from 'react-native'
import { collectPages, field, form, httpsCover, platformJson, PlatformAuthError, readPlatformAccount, savePlatformAccount, type PlatformLibrary, type PlatformPlaylist, type PlatformTrack } from './platformAccounts'

type Account = { developerToken: string, userToken: string, storefront: string }
const read = () => readPlatformAccount<Account>('apple')
const origin = 'https://api.music.apple.com'

async function api(path: string, account: Pick<Account, 'developerToken' | 'userToken'>) {
  if (!path.startsWith('/v1/me/')) throw new Error('Apple Music 返回了无效的分页地址')
  const { status, ok, body } = await platformJson(origin + path, {
    headers: { Authorization: `Bearer ${account.developerToken}`, 'Music-User-Token': account.userToken },
  })
  if (status === 401) throw new PlatformAuthError('Apple Music 开发者令牌无效或已过期')
  if (status === 403) throw new PlatformAuthError('Apple Music 用户授权不可用，请检查授权和订阅')
  if (!ok || !Array.isArray(body.data)) throw new Error('Apple Music 资料库暂不可用')
  return body
}

export const hasAppleMusicSdk = async (): Promise<boolean> => NativeModules.CryptoModule.hasAppleMusicSdk()

export async function connectAppleMusic(developerToken: string, suppliedToken: string, active: () => boolean) {
  developerToken = developerToken.trim()
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(developerToken)) throw new Error('请填写签发后的 Apple Music 开发者令牌')
  const userToken: string = suppliedToken.trim() || await NativeModules.CryptoModule.authorizeAppleMusic(developerToken)
  if (!active()) return
  const data = await api('/v1/me/storefront', { developerToken, userToken })
  const storefront = field(data.data[0]?.id)
  if (!/^[a-z]{2}$/i.test(storefront)) throw new Error('Apple Music 未返回账号地区')
  if (active()) await savePlatformAccount('apple', { developerToken, userToken, storefront })
}

async function library(path: string) {
  const account = await read()
  if (!account) throw new PlatformAuthError('请先连接 Apple Music')
  const rows = await collectPages<any>(async cursor => {
    const data = await api(cursor, account)
    return { items: data.data, next: field(data.next) }
  }, path)
  return { rows, storefront: account.storefront }
}

const artwork = (attrs: any) => httpsCover(field(attrs?.artwork?.url).replace('{w}', '300').replace('{h}', '300'))
const appleUrl = (url: unknown) => /^https:\/\/music\.apple\.com\//i.test(field(url)) ? field(url) : undefined

export const appleLibrary: PlatformLibrary = {
  async user() {
    const account = await read()
    return account ? { id: account.storefront, name: `Apple Music · ${account.storefront.toUpperCase()}` } : null
  },
  logout: () => savePlatformAccount('apple', null),
  async playlists() {
    const { rows } = await library('/v1/me/library/playlists?limit=100')
    return rows.flatMap((row): PlatformPlaylist[] => {
      const id = field(row.id)
      const name = field(row.attributes?.name)
      if (!id || !name) return []
      return [{ id, name, kind: '资料库歌单', cover: artwork(row.attributes), url: appleUrl(row.attributes?.url) }]
    })
  },
  async tracks(playlist) {
    const { rows, storefront } = await library(`/v1/me/library/playlists/${encodeURIComponent(playlist.id)}/tracks?${form({ limit: 100 })}`)
    return rows.flatMap((row): PlatformTrack[] => {
      const id = field(row.id)
      const attrs = row.attributes
      const name = field(attrs?.name)
      if (!id || !name) return []
      const catalogId = field(attrs?.playParams?.catalogId)
      const url = appleUrl(attrs?.url) ?? (/^\d+$/.test(catalogId) ? `https://music.apple.com/${storefront}/song/${catalogId}` : undefined)
      return [{ id, name, artist: field(attrs?.artistName), cover: artwork(attrs), url }]
    })
  },
}
