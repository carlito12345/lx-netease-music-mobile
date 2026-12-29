import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native'
import { getLocalAudioPermission } from '@/utils/nativeModules/localAudioPermission'
import { isIgnoringBatteryOptimization, isNotificationsEnabled } from '@/utils/nativeModules/utils'

type RuntimePermission = Parameters<typeof PermissionsAndroid.request>[0]

export interface SetupPermission {
  id: string
  title: string
  description: string
  icon: string
  runtime?: RuntimePermission
  check: () => Promise<boolean>
  openSettings: () => Promise<void>
}

const sdk = Number(Platform.Version)
const audioPermission = getLocalAudioPermission()

export const setupPermissions: SetupPermission[] = Platform.OS === 'android' ? [
  {
    id: 'audio',
    title: '本地音乐',
    description: '读取设备上的音频文件，建立本地曲库。',
    icon: 'library-music',
    runtime: sdk >= 23 ? audioPermission : undefined,
    check: () => PermissionsAndroid.check(audioPermission),
    openSettings: () => Linking.openSettings(),
  },
  {
    id: 'notifications',
    title: '应用通知',
    description: '接收下载进度与应用消息。',
    icon: 'notifications-none',
    runtime: sdk >= 33 ? PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS : undefined,
    check: isNotificationsEnabled,
    openSettings: async () => {
      const opened = await NativeModules.UtilsModule.openNotificationPermissionActivity()
      if (!opened) await Linking.openSettings()
    },
  },
] : []

if (Platform.OS === 'android' && sdk >= 23) {
  setupPermissions.push({
    id: 'battery',
    title: '后台播放',
    description: '后台播放容易中断时，可调整电池优化设置。',
    icon: 'battery-charging-full',
    check: isIgnoringBatteryOptimization,
    openSettings: async () => {
      const opened = await NativeModules.UtilsModule.requestIgnoreBatteryOptimization()
      if (!opened) await Linking.openSettings()
    },
  })
}

export async function requestSetupPermission(item: SetupPermission, settingsOnly: boolean) {
  if (item.runtime && !settingsOnly) {
    return await PermissionsAndroid.request(item.runtime) === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
  }
  await item.openSettings()
  return false
}
