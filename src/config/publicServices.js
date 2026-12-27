// Optional services. Leave empty for an offline, self-contained build.
// Configure only HTTPS endpoints controlled by the builder and disclose their use.
// No user-private deployment or credentials are bundled with this edition.
const endpoint = value => {
  if (typeof value !== 'string' || !/^https:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(value)) return ''
  const authority = value.split('/')[2]
  if (!authority || authority.includes('@') || value.includes('\\')) return ''
  return value.replace(/\/$/, '')
}
export const PLAYLIST_SHARE_URL = endpoint('')
export const PROJECT_PAGE_URL = 'https://github.com/carlito12345/lx-netease-music-mobile'
export const RELEASES_PAGE_URL = `${PROJECT_PAGE_URL}/releases`
export const PLUGIN_REPOSITORY_PAGE_URL = 'https://gitee.com/carlito12345/lx-music-plugins'
export const PLUGIN_MIRROR_PAGE_URL = `${PROJECT_PAGE_URL}/tree/main/plugins`
export const GITEE_DOWNLOAD_PAGE_URL = 'https://gitee.com/carlito12345/lx-music-downloads'
export const FONT_REPOSITORY_PAGE_URL = 'https://github.com/wordshub/free-font'
export const RELEASE_BASE = endpoint('')
export const RELEASE_MIRROR = endpoint('')
export const RELEASE_UPDATES_ENABLED = Boolean(RELEASE_BASE)
