import { Platform } from 'react-native'
import { httpGet } from '@/utils/request'
import { hash, existsFile } from '@/utils/fs'
import { getSupportedAbis, installApk, verifyUpdateApk, enqueueAppUpdate, appUpdateProgress, cancelAppUpdate } from '@/utils/nativeModules/utils'
import { APP_PROVIDER_NAME } from '@/config/constant'
import { getData, saveData, removeData } from '@/plugins/storage'
import { RELEASE_BASE, RELEASE_MIRROR, releaseVariant, releaseInfo } from './update-policy'
import { RELEASE_UPDATES_ENABLED } from '@/config/publicServices'

const savedKey = '@app_update_downloaded_v1'
let generation = 0, pending = null

const request = url => new Promise((resolve, reject) => {
  httpGet(url, { timeout: 10000, headers: { 'Cache-Control': 'no-cache' } }, (error, response, body) => {
    if (error || response?.statusCode !== 200) reject(error || new Error('更新服务暂不可用'))
    else resolve(body)
  })
})

export const getVersionInfo = async () => {
  if (!RELEASE_UPDATES_ENABLED) throw new Error("No release service configured; install a verified release manually.")
  const variant = releaseVariant(await getSupportedAbis(), Platform.Version)
  const sources = [
    RELEASE_BASE + '/' + variant.manifest + '.json',
    ...(RELEASE_MIRROR ? [RELEASE_MIRROR + '/raw/master/updates/' + variant.manifest + '.json'] : []),
  ]
  for (const url of sources) {
    try { return releaseInfo(await request(url), variant) } catch {}
  }
  throw new Error('暂时连不上更新服务，请稍后重试')
}

const load = async () => pending ??= await getData(savedKey)
const remove = async () => {
  if (pending) await cancelAppUpdate(pending.id)
  pending = null
  await removeData(savedKey)
}
const verify = async info => {
  if (!pending || !await existsFile(pending.path)) throw new Error('请重新下载安装包')
  if (await hash(pending.path, 'sha256') !== info.sha256) throw new Error('安装包未下载完整，请重新下载')
  await verifyUpdateApk(pending.path, info.versionCode)
}

export const cancelDownloadUpdate = async () => {
  generation++
  await load()
  await remove()
}

export const getDownloadedUpdate = async currentCode => {
  if (!RELEASE_UPDATES_ENABLED) return null
  await load()
  if (!pending) return null
  if (pending.info.versionCode <= currentCode) { await remove(); return null }
  try {
    const progress = await appUpdateProgress(pending.id)
    if (progress.status === 16) { await remove(); return null }
    if (progress.status === 8) await verify(pending.info)
    return { info: pending.info, ready: progress.status === 8 }
  } catch {
    await remove()
    return null
  }
}

export const downloadNewVersion = async (info, onProgress, onVerify) => {
  if (!RELEASE_UPDATES_ENABLED || !info.url.startsWith(RELEASE_BASE + "/")) throw new Error("No trusted release service configured.")
  const ticket = ++generation
  await load()
  if (pending && pending.info.versionCode !== info.versionCode) await remove()
  const mirror = RELEASE_MIRROR + '/releases/download/v' + info.version + '-' + info.versionCode + '/' + info.file
  let lastError
  for (const url of [...new Set([info.url, ...(RELEASE_MIRROR ? [mirror] : [])])]) {
    if (ticket !== generation) throw new Error('下载已取消')
    try {
      if (!pending) {
        pending = { ...await enqueueAppUpdate(url, info.file), info }
        await saveData(savedKey, pending)
      }
      while (ticket === generation) {
        const progress = await appUpdateProgress(pending.id)
        onProgress(progress.total || info.bytes, progress.current)
        if (progress.status === 16) throw new Error('下载未完成，请检查网络后重试')
        if (progress.status === 8) {
          if (info.bytes && progress.current !== info.bytes) throw new Error('安装包未下载完整，请重试')
          onVerify()
          await verify(info)
          if (ticket !== generation) throw new Error('下载已取消')
          return
        }
        await new Promise(resolve => setTimeout(resolve, 750))
      }
      throw new Error('下载已取消')
    } catch (error) {
      lastError = error
      if (ticket !== generation) throw error
      await remove()
    }
  }
  throw lastError
}

export const updateApp = async () => {
  if (!RELEASE_UPDATES_ENABLED) throw new Error("No release service configured.")
  await load()
  if (!pending) throw new Error('请重新下载安装包')
  await verify(pending.info)
  return installApk(pending.path, APP_PROVIDER_NAME)
}
