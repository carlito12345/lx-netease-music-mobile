/**
 * @name LX 全平台融合音源
 * @description 从已授权线路获取播放地址，按平台与音质选择并缓存。
 * @version 2.0.0
 * @author 本地融合维护
 */
(() => {
  'use strict'

  const host = globalThis.lx
  // 每条线路包含 endpoint、mediaOrigins 和 platforms（平台到音质列表）。
  // 网关接收 { source, songId, quality }，验证播放权限后返回
  // { authorized: true, url, expiresAt }，expiresAt 为毫秒时间戳。
  const authorizedLines = []
  const platforms = ['wy', 'tx', 'kg', 'kw', 'mg']
  const qualities = ['128k', '320k', 'flac', 'hires', 'master']
  const routes = new Map()
  const sources = {}
  const pending = new Map()
  const cache = new Map()

  function httpsOrigin(url) {
    if (typeof url !== 'string' || url.length > 2048 || /[^\x21-\x7e]|[\\#]/.test(url)) return ''
    const match = /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[a-f0-9:]+\])(?::([1-9][0-9]{0,4}))?(?=[/?]|$)/i.exec(url)
    if (!match || Number(match[2]) > 65535) return ''
    const port = match[2] && match[2] !== '443' ? ':' + match[2] : ''
    return 'https://' + match[1].toLowerCase() + port
  }

  for (const line of authorizedLines) {
    if (!httpsOrigin(line?.endpoint) || !Array.isArray(line.mediaOrigins)) continue
    const media = new Set(line.mediaOrigins.filter(origin => origin && httpsOrigin(origin) === origin))
    if (!media.size) continue
    for (const source of platforms) {
      const supported = line.platforms?.[source]
      if (!Array.isArray(supported)) continue
      for (const quality of qualities) {
        if (!supported.includes(quality)) continue
        const key = source + ':' + quality
        if (!routes.has(key)) routes.set(key, [])
        routes.get(key).push({ endpoint: line.endpoint, media })
        sources[source] ??= { type: 'music', actions: ['musicUrl'], qualitys: [] }
        if (!sources[source].qualitys.includes(quality)) sources[source].qualitys.push(quality)
      }
    }
  }

  function requestGrant(line, track, cancellations) {
    return new Promise((resolve, reject) => {
      let abort, completed = false
      abort = host.request(line.endpoint, { method: 'post', body: track, timeout: 4500 }, (failure, response) => {
        completed = true
        cancellations.delete(abort)
        if (failure) { reject(new Error('授权线路请求失败')); return }
        const status = response?.statusCode
        const result = response?.body
        if (status === 401 || status === 403 || result?.authorized === false) {
          reject(Object.assign(new Error('未获该曲目的播放授权'), { denied: true }))
          return
        }
        const expiresAt = result?.expiresAt
        if (status !== 200 || result?.authorized !== true || !line.media.has(httpsOrigin(result.url)) ||
            !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
          reject(new Error('线路未返回有效的播放授权'))
          return
        }
        resolve({ url: result.url, expires: Math.min(expiresAt, Date.now() + 30000) })
      })
      if (!completed && typeof abort === 'function') cancellations.add(abort)
    })
  }

  function resolveMusic(lines, track, key) {
    const cancellations = new Set()
    let cursor = 0, active = 0, done = false
    return new Promise((resolve, reject) => {
      const finish = (failure, grant) => {
        if (done) return
        done = true
        clearTimeout(deadline)
        clearTimeout(hedge)
        for (const abort of cancellations) {
          try { abort() } catch {}
        }
        cancellations.clear()
        if (failure) { reject(failure); return }
        if (cache.size >= 64) cache.delete(cache.keys().next().value)
        cache.set(key, grant)
        resolve(grant.url)
      }
      const launch = () => {
        if (done || active >= 2 || cursor >= lines.length) return
        const line = lines[cursor++]
        active++
        requestGrant(line, track, cancellations).then(grant => finish(null, grant), failure => {
          if (done) return
          active--
          if (failure?.denied) { finish(failure); return }
          if (cursor < lines.length) launch()
          else if (!active) finish(failure)
        })
      }
      const deadline = setTimeout(() => finish(new Error('授权线路请求超时')), 10000)
      const hedge = setTimeout(launch, 180)
      launch()
    })
  }

  host.on(host.EVENT_NAMES.request, event => {
    const source = event?.source
    const quality = event?.info?.type
    const lines = routes.get(source + ':' + quality)
    if (event?.action !== 'musicUrl' || !lines) {
      return Promise.reject(new Error('此平台或音质没有已授权线路'))
    }
    const music = event.info.musicInfo
    const id = music?.meta?.hash || music?.meta?.songId || music?.hash || music?.songmid || music?.id
    if ((typeof id !== 'string' && typeof id !== 'number') || String(id).trim() === '') {
      return Promise.reject(new Error('歌曲缺少平台编号'))
    }
    const songId = String(id)
    const key = JSON.stringify([source, songId, quality])
    const saved = cache.get(key)
    if (saved?.expires > Date.now()) return Promise.resolve(saved.url)
    cache.delete(key)
    if (pending.has(key)) return pending.get(key)
    if (pending.size >= 6) return Promise.reject(new Error('音源正在处理其他歌曲，请稍后重试'))
    const result = resolveMusic(lines, { source, songId, quality }, key).finally(() => pending.delete(key))
    pending.set(key, result)
    return result
  })

  host.send(host.EVENT_NAMES.inited, { status: true, sources })
})()
