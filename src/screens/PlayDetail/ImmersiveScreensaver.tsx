import { useEffect, useRef, useState } from 'react'
import { AppState, DeviceEventEmitter, findNodeHandle, Modal, NativeModules, Platform, Pressable, StyleSheet, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { COMPONENT_IDS } from '@/config/constant'
import { useComponentIds } from '@/store/common/hook'
import { useIsPlay } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useSettingValue } from '@/store/setting/hook'
import { ImmersiveLyricStage } from '@/plugins/features/views'
import { immersiveDelaySeconds } from './lyricStyles'

export default function ImmersiveScreensaver({ componentId }: { componentId: string }) {
  const enabled = useSettingValue('ui.immersiveScreensaver')
  const delay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay')) * 1000
  const immersive = useSettingValue('ui.immersivePlayer')
  const playerOpen = useComponentIds().some(item => item.name === COMPONENT_IDS.playDetail)
  const playing = useIsPlay()
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [open, setOpen] = useState(false)
  const content = useRef<View>(null)
  const eligible = enabled && playing && foreground && !(immersive && playerOpen)

  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => { setForeground(value === 'active') })
    return () => { subscription.remove() }
  }, [])

  useEffect(() => {
    if (!eligible) setOpen(false)
    if (!eligible || open) return
    const bridge = NativeModules.MiniPlayerModule
    if (!bridge?.configureImmersiveScreensaver) return
    const idle = DeviceEventEmitter.addListener('ImmersiveScreensaverIdle', () => {
      if (AppState.currentState === 'active' && playerState.isPlay) {
        if (Platform.OS === 'android') NativeModules.NativeImmersiveLyrics?.openScreensaver()
        else setOpen(true)
      }
    })
    const navigation = Navigation.events().registerComponentDidAppearListener(() => { bridge.configureImmersiveScreensaver(delay) })
    bridge.configureImmersiveScreensaver(delay)
    return () => {
      idle.remove()
      navigation.remove()
      bridge.configureImmersiveScreensaver(0)
    }
  }, [eligible, open, delay])

  const close = () => { setOpen(false) }
  const fullscreen = () => {
    const tag = findNodeHandle(content.current)
    if (tag != null) NativeModules.MiniPlayerModule?.hideScreensaverSystemBars?.(tag)
  }
  return <Modal visible={Platform.OS !== 'android' && eligible && open} animationType="fade" statusBarTranslucent hardwareAccelerated onShow={fullscreen} onRequestClose={close}>
    <View ref={content} collapsable={false} style={{ flex: 1 }}>
      <View style={{ flex: 1 }} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <ImmersiveLyricStage componentId={componentId} systemWindow />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="收起沉浸歌词屏保" style={StyleSheet.absoluteFill} onPress={close} />
    </View>
  </Modal>
}
