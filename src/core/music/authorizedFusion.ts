import RNFS from 'react-native-fs'
import { readFile, stat } from '@/utils/fs'

const asset = 'sources/lx-fusion-v2.0.0.js'
const marker = 'const authorizedLines = []'
const configLimit = 256 * 1024
const platforms = ['wy', 'tx', 'kg', 'kw', 'mg']
const qualities = ['128k', '320k', 'flac', 'hires', 'master']

function httpsOrigin(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048 || /[^\x21-\x7e]|[\\?#]/.test(value)) throw new Error('授权线路需要有效的 HTTPS 地址')
  const match = /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[a-f0-9:]+\])(?::([1-9][0-9]{0,4}))?(?=\/|$)/i.exec(value)
  if (!match || Number(match[2]) > 65535) throw new Error('授权线路需要有效的 HTTPS 地址')
  const port = match[2] && match[2] !== '443' ? ':' + match[2] : ''
  return { origin: 'https://' + match[1].toLowerCase() + port, path: value.slice(match[0].length) }
}

function parseLine(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('授权线路配置格式不正确')
  const line = value as Record<string, unknown>
  const endpoint = httpsOrigin(line.endpoint)
  if (!Array.isArray(line.mediaOrigins) || !line.mediaOrigins.length) throw new Error('请指定获准返回的播放来源')
  const mediaOrigins = line.mediaOrigins.map((item: unknown) => {
    const media = httpsOrigin(item)
    if (media.path && media.path !== '/') throw new Error('播放来源只填写 HTTPS 域名与端口')
    return media.origin
  })
  if (!line.platforms || typeof line.platforms !== 'object') throw new Error('请为线路指定支持的平台和音质')
  const entries = Object.entries(line.platforms)
  if (!entries.length || entries.some(([platform, supported]) =>
    !platforms.includes(platform) || !Array.isArray(supported) || !supported.length ||
    supported.some((quality: unknown) => typeof quality !== 'string' || !qualities.includes(quality)),
  )) throw new Error('授权线路的平台或音质配置有误')
  return { endpoint: endpoint.origin + endpoint.path, mediaOrigins, platforms: Object.fromEntries(entries) }
}

export async function readAuthorizedFusionScript(path: string) {
  if (((await stat(path)).size ?? 0) > configLimit) throw new Error('授权线路配置不能超过 256 KB')
  const text = await readFile(path)
  if (text.length > configLimit) throw new Error('授权线路配置不能超过 256 KB')
  let lines: unknown
  try { lines = JSON.parse(text)?.lines }
  catch { throw new Error('请选择有效的授权线路 JSON 配置') }
  if (!Array.isArray(lines) || !lines.length) throw new Error('配置中需要至少一条已授权线路')
  const config = lines.map(parseLine)
  const script = await RNFS.readFileAssets(asset, 'utf8')
  if (!script.includes(marker)) throw new Error('安装包中的融合音源模板不可用')
  return script.replace(marker, () => 'const authorizedLines = ' + JSON.stringify(config))
}
