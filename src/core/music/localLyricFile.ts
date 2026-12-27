import iconv from 'iconv-lite'
import { readFile, stat } from '@/utils/fs'
import { parseKrcLyric } from '@/utils/musicSdk/kg/lyric'
import { decodeLyric } from '@/utils/musicSdk/kg/util'
import { existTimeExp } from './utils'
import { parseTtmlLyric } from './ttmlLyric'

const MAX_LYRIC_BYTES = 10 * 1024 * 1024

export const readSidecarLyric = async (filePath: string): Promise<LX.Music.LyricInfo | null> => {
  if (filePath.startsWith('content:') && !/^content:\/\/com\.android\.externalstorage\.documents\/tree\/[^/]+\/document\//.test(filePath)) return null
  const basePath = filePath.replace(/\.[^./\\%]+$/, '')
  if (filePath === basePath) return null

  for (const extension of ['lrc', 'LRC', 'krc', 'KRC', 'ttml', 'TTML']) {
    const path = `${basePath}.${extension}`
    try {
      const info = await stat(path)
      if (!info.size || info.size > MAX_LYRIC_BYTES) continue
      const encoded = await readFile(path, 'base64')
      const bytes = Buffer.from(encoded, 'base64')
      if (!bytes.length || bytes.length > MAX_LYRIC_BYTES) continue
      if (extension.toLowerCase() === 'krc') {
        if (bytes.toString('ascii', 0, 4) !== 'krc1') continue
        const result = parseKrcLyric(await decodeLyric(encoded, MAX_LYRIC_BYTES))
        if (existTimeExp.test(result.lyric)) return result
        continue
      }
      const utf8 = bytes.toString('utf8')
      const lyric = bytes[0] === 0xff && bytes[1] === 0xfe ? iconv.decode(bytes, 'utf16le')
        : bytes[0] === 0xfe && bytes[1] === 0xff ? iconv.decode(bytes, 'utf16be')
          : utf8.includes('\ufffd') ? iconv.decode(bytes, 'gb18030') : utf8.replace(/^\ufeff/, '')
      if (extension.toLowerCase() === 'ttml') {
        const result = parseTtmlLyric(lyric)
        if (result) return result
        continue
      }
      if (existTimeExp.test(lyric)) return { lyric }
    } catch {
      // An unreadable sidecar still allows embedded or catalog lyrics.
    }
  }
  return null
}
