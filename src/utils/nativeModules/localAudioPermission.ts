import { PermissionsAndroid, Platform } from 'react-native'

export const getLocalAudioPermission = () =>
  Number(Platform.Version) >= 33
    ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
    : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
