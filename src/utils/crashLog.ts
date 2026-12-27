/** Local diagnostic logs are stored only in app-private storage. */

import { appendFile, writeFile, existsFile, privateStorageDirectoryPath } from '@/utils/fs'
import { NativeModules } from 'react-native'

const FALLBACK_NAME = 'crash.log'

let inited = false

const pad = (n: number) => String(n).padStart(2, '0')

export const nowStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

// 串行写入队列:保证顺序,防止并发 writeFile/appendFile 互相覆盖
let queue: Promise<void> = Promise.resolve()

const doWrite = async (content: string) => {
  try {
    const priv = `${privateStorageDirectoryPath}/${FALLBACK_NAME}`
    if (await existsFile(priv)) {
      await appendFile(priv, content)
    } else {
      await writeFile(priv, content)
    }
  } catch {
    // 双失败则静默
  }
}

/**
 * 写入一条日志(带时间戳)。fire-and-forget,串行执行,不阻塞业务。
 */
export const crashLog = (msg: string) => {
  if (!inited) return
  const line = `[${nowStr()}] ${msg}\n`
  // 同步输出到 console/logcat,进程被杀时仍有痕迹
  if (__DEV__) console.log(`[crashLog] ${line.trim()}`)
  queue = queue.then(() => doWrite(line)).catch(() => {})
}

/**
 * 记录一次启动
 */
export const initCrashLog = () => {
  inited = true
  crashLog(`===== APP START ${nowStr()} =====`)
  crashLog(`platform=android dev=${__DEV__}`)
  NativeModules.NativeLogger?.checkPreviousExit?.()
}
