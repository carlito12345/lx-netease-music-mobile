import { httpFetch } from '../../request'
import { weapi } from './utils/crypto'
import settingState from '@/store/setting/state'

const getSongId = songInfo => songInfo.songmid || songInfo.meta?.songId

export class WyAccountPlaybackError extends Error {
  constructor(message, reason) {
    super(message)
    this.reason = reason
  }
}

const getNoCopyrightRcmdSongId = songInfo => {
  const noCopyrightRcmd = songInfo.noCopyrightRcmd || songInfo.meta?.noCopyrightRcmd
  if (!noCopyrightRcmd) return null

  return noCopyrightRcmd.songId || noCopyrightRcmd.id || noCopyrightRcmd.song?.id || null
}

const createFallbackSongInfo = (songInfo, songId) => ({
  ...songInfo,
  songmid: songId,
  meta: {
    ...songInfo.meta,
    songId,
    originalSongId: getSongId(songInfo),
  },
})

export const getMusicUrl = (songInfo, type, retryNum = 0, noCopyrightFallbackUsed = false, fullAccountAccess = false) => {
  if (retryNum > 2) {
    const requestObj = {}
    requestObj.promise = Promise.reject(new Error('try max num'))
    requestObj.cancelHttp = () => { }
    return requestObj
  }

  const songId = getSongId(songInfo)
  const targetPrefer = {
    level: 'standard', // standard, higher, exhigh, lossless, hires, jyeffect, jymaster
    encodeType: 'flac',
  }
  switch (type) {
    case '128k':
      targetPrefer.level = 'standard'
      break
    case '320k':
      targetPrefer.level = 'exhigh'
      break
    case 'flac':
      targetPrefer.level = 'lossless'
      targetPrefer.encodeType = 'aac'
      break
    case 'hires':
      targetPrefer.level = 'hires'
      targetPrefer.encodeType = 'flac'
      break
    case 'master':
      targetPrefer.level = 'jymaster'
      targetPrefer.encodeType = 'flac'
      break
    default:
      targetPrefer.level = 'exhigh'
      break
  }

  const cookie = settingState.setting['common.wy_cookie']
  if (fullAccountAccess && (!/(?:^|;\s*)MUSIC_U=[^;\s]+/.test(cookie) || !/^\d{1,20}$/.test(String(songId)))) {
    return { promise: Promise.reject(new WyAccountPlaybackError('请登录网易云账号并选择有效曲目')), cancelHttp() {} }
  }
  const requestObj = httpFetch('https://music.163.com/weapi/song/enhance/player/url/v1', {
    method: 'post',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36 Edg/108.0.1462.54',
      origin: 'https://music.163.com',
      Referer: 'https://music.163.com',
      cookie,
    },
    form: weapi({
      ids: `[${songId}]`,
      level: targetPrefer.level,
      encodeType: targetPrefer.encodeType,
      csrf_token: (cookie.match(/_csrf=([^(;|$)]+)/) || [])[1] || '',
    }),
  })

  requestObj.promise = requestObj.promise.then(({ body, statusCode }) => {
    if (statusCode !== 200 || body?.code !== 200) {
      if (fullAccountAccess) {
        const code = statusCode === 200 ? Number(body?.code) : statusCode
        const detail = Number.isSafeInteger(code) ? `（${code}）` : ''
        throw new WyAccountPlaybackError(`网易云播放请求失败${detail}，请检查登录状态或稍后重试`, code === 403 ? 'restricted' : undefined)
      }
      throw new Error('Cookie request failed')
    }

    const data = body.data?.[0]
    if (fullAccountAccess) {
      const code = Number(data?.code)
      if (code === 403) throw new WyAccountPlaybackError('网易云拒绝了这首歌的完整播放请求（403）', 'restricted')
      if (code !== 200) throw new WyAccountPlaybackError('网易云未提供这首歌的完整播放地址')
      if (String(data.id) !== String(songId)) throw new WyAccountPlaybackError('网易云返回的曲目与所选原曲不符')
      if (data.freeTrialInfo) throw new WyAccountPlaybackError('网易云当前只提供这首歌的试听片段', 'restricted')
      const url = typeof data.url === 'string' ? data.url.replace(/^http:\/\//i, 'https://') : ''
      if (!url) throw new WyAccountPlaybackError('网易云未返回所选音质的完整播放地址', 'quality-unavailable')
      if (!/^https:\/\/(?:[\w-]+\.)*music\.126\.net\/[^\s\\]+$/i.test(url)) {
        throw new WyAccountPlaybackError('网易云返回的音频地址无法验证')
      }
      return { type, url, level: data.level }
    }
    if (!data?.url) {
      const fallbackSongId = getNoCopyrightRcmdSongId(songInfo)
      console.log(`wy api-cookie no url for songId: ${songId}, noCopyrightRcmd songId: ${fallbackSongId || 'none'}`)
      if (
        fallbackSongId &&
        !noCopyrightFallbackUsed &&
        String(fallbackSongId) !== String(songId)
      ) {
        console.log(`wy api-cookie fallback to noCopyrightRcmd songId: ${songId} -> ${fallbackSongId}`)
        const newRequestObj = getMusicUrl(
          createFallbackSongInfo(songInfo, fallbackSongId),
          type,
          0,
          true
        )
        requestObj.cancelHttp = newRequestObj.cancelHttp
        return newRequestObj.promise
      }
      if (data?.fee === 1 || data?.fee === 4) {
        return Promise.reject(new Error('VIP 歌曲或无版权，无法通过 Cookie 获取'))
      }
      return Promise.reject(new Error('未能获取到播放链接'))
    }

    return {
      type,
      url: data.url,
      level: data.level,
    }
  }).catch(err => {
    if (fullAccountAccess || err.message.includes('VIP') || err.message.includes('未能获取')) {
      throw err
    }

    console.log('wy api-cookie getMusicUrl error, retrying...', retryNum + 1)
    const newRequestObj = getMusicUrl(songInfo, type, retryNum + 1, noCopyrightFallbackUsed)
    requestObj.cancelHttp = newRequestObj.cancelHttp
    return newRequestObj.promise
  })

  return requestObj
}

export const getAuthorizedMusicUrl = (songInfo, type) => getMusicUrl(songInfo, type, 0, true, true)
