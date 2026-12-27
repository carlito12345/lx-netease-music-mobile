export { RELEASE_BASE, RELEASE_MIRROR } from '../config/publicServices'
import { RELEASE_BASE } from '../config/publicServices'

export const updateDay = (time = Date.now()) => {
  const date = new Date(time)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export const releaseVariant = (supportedAbis, sdk) => {
  const abi = supportedAbis.find(value => value === 'arm64-v8a' || value === 'x86_64')
  if (!abi || (Number(sdk) < 29 && abi !== 'arm64-v8a')) throw new Error('当前设备暂无可用的安装包')
  const android9 = Number(sdk) <= 28
  return {
    abi,
    manifest: android9 ? 'android9' : abi === 'x86_64' ? 'x86_64' : 'latest',
    suffix: android9 ? 'arm64-v8a-android9-r8.apk' : abi + '-r8-aes.apk',
  }
}

export const releaseInfo = (raw, variant) => {
  const value = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!value || !/^\d+\.\d+\.\d+$/.test(value.version) ||
      !Number.isSafeInteger(value.versionCode) || value.versionCode < 1 ||
      value.file !== 'LX-Music-' + value.version + '-' + value.versionCode + '-' + variant.suffix ||
      !/^[a-f0-9]{64}$/.test(value.sha256) ||
      (value.bytes != null && (!Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > 100 * 1024 * 1024))) {
    throw new Error('更新信息暂不可用，请稍后重试')
  }
  const directory = value.versionCode + '/' + value.file
  return {
    version: value.version,
    versionCode: value.versionCode,
    file: value.file,
    sha256: value.sha256,
    bytes: value.bytes || 0,
    desc: typeof value.desc === 'string' ? value.desc.slice(0, 16000) : '',
    url: RELEASE_BASE + '/' + directory,
  }
}

export const newerRelease = (currentCode, next) => !!next && next.versionCode > currentCode
export const checkDue = (day, now = Date.now()) => day !== updateDay(now)
export const promptDue = (record, next, now = Date.now()) =>
  record.promptedCode !== next.versionCode || record.promptedDay !== updateDay(now)
