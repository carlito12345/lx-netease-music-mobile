import { useTheme } from '@/store/theme/hook'
import { StatusBar as RNStatusBar } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'

const StatusBar = function ({ hidden }: { hidden?: boolean } = {}) {
  const theme = useTheme()
  const immersive = useSettingValue('ui.immersive')
  const statusBarStyle = theme.isDark ? 'light-content' : 'dark-content'
  return (
    <RNStatusBar hidden={hidden ?? immersive} backgroundColor="rgba(0,0,0,0)" barStyle={statusBarStyle} translucent={true} />
  )
}

StatusBar.currentHeight = RNStatusBar.currentHeight ?? 0
StatusBar.setBarStyle = RNStatusBar.setBarStyle

export default StatusBar
