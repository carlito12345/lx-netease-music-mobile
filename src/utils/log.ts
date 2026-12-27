// import { requestStoragePermission } from '@/utils/common'
import {
  temporaryDirectoryPath,
  existsFile,
  appendFile,
  writeFile,
  readFile,
} from '@/utils/fs'

// NativeLogger 原生日志桥(增强: 原生写文件, 支持大文件和分享)
let nativeLogger: any = null
const getNativeLogger = () => {
  if (nativeLogger != null) return nativeLogger
  try {
    const { NativeModules } = require('react-native')
    nativeLogger = NativeModules.NativeLogger ?? null
  } catch { nativeLogger = null }
  return nativeLogger
}
// 通过 JS 写文件共享的原生日志路径
export const getNativeLogPath = async (): Promise<string | null> => {
  try {
    const logger = getNativeLogger()
    if (!logger) return null
    return await logger.getLogPath()
  } catch { return null }
}

const logPath = temporaryDirectoryPath + '/error.log'

const logTools = {
  tempLog: [] as Array<{ time: string; type: 'LOG' | 'WARN' | 'ERROR'; text: string }> | null,
  writeLog(msg: string) {
    console.log(msg)
    void appendFile(logPath, '\n----lx log----\n' + msg)
  },
  async initLogFile() {
    try {
      let isExists = await existsFile(logPath)
      // console.log(isExists)
      if (!isExists) await writeFile(logPath, '')
      if (this.tempLog?.length)
        this.writeLog(
          this.tempLog.map((m) => `${m.time} ${m.type} ${m.text}`).join('\n----lx log----\n')
        )
      this.tempLog = null
    } catch (err) {
      console.log(err)
    }
  },
}

export const init = async () => {
  return logTools.initLogFile()
}

export const getLogs = async () => {
  const text = await readFile(logPath).catch(() => '')
  const report = await getRecoveryReport()
  return [text, report].filter(Boolean).join('\n----lx log----\n')
}

export const getRecoveryReport = async (): Promise<string> => {
  try { return await getNativeLogger()?.getRecoveryReport?.() ?? '' } catch { return '' }
}

export const clearLogs = async () => {
  await writeFile(logPath, '')
  getNativeLogger()?.clearRecoveryReport?.()
}

export const log = {
  info(...msgs: any[]) {
    // console.info(...msgs)
    const msg = msgs
      .map((m) =>
        typeof m == 'string' ? m : m instanceof Error ? (m.stack ?? m.message) : JSON.stringify(m)
      )
      .join(' ')
    if (msg.startsWith('%c')) return
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'LOG', time, text: msg })
    } else logTools.writeLog(`${time} LOG ${msg}`)
  },
  warn(...msgs: any[]) {
    // console.warn(...msgs)
    const msg = msgs
      .map((m) =>
        typeof m == 'string' ? m : m instanceof Error ? (m.stack ?? m.message) : JSON.stringify(m)
      )
      .join(' ')
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'WARN', time, text: msg })
    } else logTools.writeLog(`${time} WARN ${msg}`)
  },
  error(...msgs: any[]) {
    const msg = msgs
      .map((m) =>
        typeof m == 'string' ? m : m instanceof Error ? (m.stack ?? m.message) : JSON.stringify(m)
      )
      .join(' ')
    const time = new Date().toLocaleString()
    if (logTools.tempLog) {
      logTools.tempLog.push({ type: 'ERROR', time, text: msg })
    } else {
      logTools.writeLog(`${time} ERROR ${msg}`)
    }
    // 增强: 错误日志同步写入原生文件(可分享/持久)
    try {
      const logger = getNativeLogger()
      if (logger?.writeLog) logger.writeLog('LX-Netease', 'ERROR', msg)
    } catch {}
  },
}
/*
if (process.env.NODE_ENV !== 'development') {
  const logPath = externalDirectoryPath + '/debug.log'

  let tempLog = []

  const log = window.console.log
  const error = window.console.error
  const warn = window.console.warn

  const writeLog = msg => appendFile(logPath, '\n' + msg)

  window.console.log = (...msgs) => {
    log(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    if (msg.startsWith('%c')) return
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'LOG', time, text: msg })
    } else writeLog(`${time} LOG ${msg}`)
  }
  window.console.error = (...msgs) => {
    error(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'ERROR', time, text: msg })
    } else writeLog(`${time} ERROR ${msg}`)
  }
  window.console.warn = (...msgs) => {
    warn(...msgs)
    const msg = msgs.map(m => typeof m == 'string' ? m : JSON.stringify(m)).join(' ')
    const time = new Date().toLocaleString()
    if (tempLog) {
      tempLog({ type: 'WARN', time, text: msg })
    } else writeLog(`${time} WARN ${msg}`)
  }

  const init = async() => {
    try {
      let result = await requestStoragePermission()
      if (!result) return
      let isExists = await existsFile(logPath)
      console.log(logPath, isExists)
      if (!isExists) await writeFile(logPath, '')
      writeLog(tempLog(m => `${m.time} ${m.type} ${m.text}`).join('\n'))
      tempLog = null
    } catch (err) {
      console.error(err)
    }
  }


  init()
}

 */

// 通用调试日志: 写入原生文件(Download/LXMusic_Logs/) + console
// 供特效/功能组件调试使用,不依赖 adb logcat(小米/车机受限时也能抓)
export const debugLog = (tag: string, ...msgs: any[]) => {
  try {
    const msg = msgs
      .map((m) =>
        typeof m == 'string' ? m : m instanceof Error ? (m.stack ?? m.message) : JSON.stringify(m)
      )
      .join(' ')
    const logger = getNativeLogger()
    if (logger?.writeLog) {
      logger.writeLog(tag, 'DEBUG', msg)
    }
    console.log(`[${tag}] ${msg}`)
  } catch {}
}
