import BackgroundTimer from 'react-native-background-timer'

/** 账号先出发，备用线路延后启动；第一条成功后结束选择。 */
export function firstPlayback<T>(primary: () => Promise<T | null>, backup: () => Promise<T>, delay = 250): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false, launched = false, failed = 0
    const finish = (value: T | null) => {
      if (done) return
      if (value == null) { failure(new Error('账号暂无可用音频')); return }
      done = true
      BackgroundTimer.clearTimeout(timer)
      resolve(value)
    }
    const startBackup = () => {
      if (done || launched) return
      launched = true
      void Promise.resolve().then(backup).then(finish, failure)
    }
    const failure = (error: unknown) => {
      if (done) return
      if (++failed === 2) { done = true; BackgroundTimer.clearTimeout(timer); reject(error); return }
      startBackup()
    }
    const timer = BackgroundTimer.setTimeout(startBackup, delay)
    void Promise.resolve().then(primary).then(finish, failure)
  })
}

/** 未标到期时间的地址短期使用，已标到期时间的地址提前失效。 */
export function streamExpiresAt(url: string, lifetime = 60000, now = Date.now()): number {
  let expires = now + lifetime
  const query = url.split('?')[1]?.split('#')[0] ?? ''
  for (const item of query.split('&')) {
    const [name, value] = item.split('=')
    if (!/^(expires?|expiration|deadline)$/i.test(name) || !/^\d{10,13}$/.test(value ?? '')) continue
    expires = Math.min(expires, Number(value) * (value.length <= 10 ? 1000 : 1) - 5000)
  }
  return expires
}
