import { AppState, Linking } from 'react-native'
import { RELEASES_PAGE_URL, RELEASE_UPDATES_ENABLED } from '@/config/publicServices'
import { downloadNewVersion, getVersionInfo, cancelDownloadUpdate, getDownloadedUpdate, updateApp } from '@/utils/version'
import { checkDue, newerRelease, promptDue, updateDay } from '@/utils/update-policy'
import versionActions from '@/store/version/action'
import versionState from '@/store/version/state'
import settingState from '@/store/setting/state'
import { getData, saveData } from '@/plugins/storage'
import { showVersionModal } from '@/navigation'
import { Navigation } from 'react-native-navigation'
import { toast } from '@/utils/tools'

const recordKey = '@app_update_daily_v1'
let record = { day: '', promptedDay: '', promptedCode: 0 }
let initialized: Promise<void> | undefined, checking: Promise<void> | undefined, downloading: Promise<void> | undefined
let failedAt = 0, started = false, downloadEpoch = 0

export const openReleasePage = async () => {
  try {
    await Linking.openURL(RELEASES_PAGE_URL)
  } catch {
    toast('无法打开 GitHub Releases')
  }
}

const initialize = () => initialized ??= (async () => {
  record = { ...record, ...await getData<typeof record>(recordKey) }
  const saved = await getDownloadedUpdate(versionState.versionInfo.versionCode)
  if (saved && newerRelease(versionState.versionInfo.versionCode, saved.info)) {
    versionActions.setVersionInfo({ newVersion: saved.info, status: saved.ready ? 'downloaded' : 'idle', isLatest: false })
    if (!saved.ready) downloadUpdate()
  }
})()

export const showModal = () => {
  if (!RELEASE_UPDATES_ENABLED || versionState.showModal) return
  versionActions.setVisibleModal(true)
  showVersionModal()
}

export const hideModal = (componentId: string) => {
  if (!versionState.showModal) return
  versionActions.setVisibleModal(false)
  void Navigation.dismissOverlay(componentId)
}

export const checkUpdate = async (silent = false) => {
  if (!RELEASE_UPDATES_ENABLED) return
  await initialize()
  if (!silent) showModal()
  if (downloading || checking) return checking
  const readyVersion = versionState.versionInfo.status === 'downloaded' ? versionState.versionInfo.newVersion?.versionCode : null
  versionActions.setVersionInfo({ status: 'checking', message: '' })
  checking = (async () => {
    try {
      const next = await getVersionInfo()
      const previous = versionState.versionInfo
      const ready = readyVersion === next.versionCode
      versionActions.setVersionInfo({
        newVersion: next, isLatest: !newerRelease(previous.versionCode, next), isUnknown: false,
        status: ready ? 'downloaded' : 'idle', message: '',
      })
      record.day = updateDay()
      if (versionState.showModal && newerRelease(previous.versionCode, next)) {
        record.promptedCode = next.versionCode
        record.promptedDay = record.day
      }
      failedAt = 0
      await saveData(recordKey, record)
    } catch (error: any) {
      failedAt = Date.now()
      versionActions.setVersionInfo({ status: readyVersion ? 'downloaded' : 'error', isUnknown: !readyVersion,
        message: readyVersion ? '已下载的更新可直接安装' : error.message || '暂时连不上更新服务，请稍后重试' })
    }
  })()
  try { await checking } finally { checking = undefined }
}

const dailyCheck = async () => {
  await initialize()
  if (!settingState.setting['version.autoCheckUpdate'] || !settingState.setting['common.isAgreePact']) return
  if (checkDue(record.day) && (!failedAt || Date.now() - failedAt >= 15 * 60 * 1000)) await checkUpdate(true)
  const info = versionState.versionInfo
  if (AppState.currentState !== 'active' || !['idle', 'downloaded'].includes(info.status) ||
      info.isUnknown || versionState.showModal || !newerRelease(info.versionCode, info.newVersion) ||
      !promptDue(record, info.newVersion!)) return
  record.promptedCode = info.newVersion!.versionCode
  record.promptedDay = updateDay()
  await saveData(recordKey, record)
  showModal()
}

export const startVersionChecks = () => {
  if (!RELEASE_UPDATES_ENABLED) return
  void dailyCheck()
  if (started) return
  started = true
  setInterval(() => { void dailyCheck() }, 60 * 60 * 1000)
  AppState.addEventListener('change', state => { if (state === 'active') void dailyCheck() })
}

export const downloadUpdate = () => {
  const info = versionState.versionInfo.newVersion
  if (!RELEASE_UPDATES_ENABLED || !info || downloading) return
  const epoch = ++downloadEpoch
  versionActions.setVersionInfo({ status: 'downloading', message: '' })
  versionActions.setProgress({ total: info.bytes, current: 0 })
  downloading = downloadNewVersion(info,
    (total: number, current: number) => { if (epoch === downloadEpoch) versionActions.setProgress({ total, current }) },
    () => { if (epoch === downloadEpoch) versionActions.setVersionInfo({ status: 'verifying' }) }
  ).then(() => {
    if (epoch === downloadEpoch) versionActions.setVersionInfo({ status: 'downloaded' })
  }).catch((error: Error) => {
    if (epoch === downloadEpoch) versionActions.setVersionInfo({ status: 'error', message: error.message || '下载未完成，请重试' })
  }).finally(() => { if (epoch === downloadEpoch) downloading = undefined })
}

export const cancelUpdate = async () => {
  if (!RELEASE_UPDATES_ENABLED) return
  downloadEpoch++
  versionActions.setVersionInfo({ status: 'verifying', message: '正在取消下载…' })
  try {
    await cancelDownloadUpdate()
    downloading = undefined
    versionActions.setVersionInfo({ status: 'idle', message: '' })
  } catch {
    versionActions.setVersionInfo({ status: 'error', message: '取消未完成，请稍后重试' })
  }
}

export const installUpdate = async () => {
  if (!RELEASE_UPDATES_ENABLED) return
  versionActions.setVersionInfo({ status: 'verifying', message: '' })
  try {
    if (await updateApp() === false) toast('允许安装后，返回这里点击“安装更新”')
    versionActions.setVersionInfo({ status: 'downloaded' })
  } catch (error: any) {
    versionActions.setVersionInfo({ status: 'error', message: error.message || '请重新下载安装包' })
  }
}
