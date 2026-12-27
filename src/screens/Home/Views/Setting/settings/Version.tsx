import { memo } from 'react'
import { View } from 'react-native'
import Section from '../components/Section'
import Button from '../components/Button'
import Text from '@/components/common/Text'
import { useVersionInfo } from '@/store/version/hook'
import { openReleasePage } from '@/core/version'

export default memo(() => {
  const info = useVersionInfo()
  return <Section title="在线升级">
    <View style={{ padding: 16 }}>
      <Text size={17}>当前版本 {info.version}（{info.versionCode}）</Text>
      <Text size={14} style={{ marginTop: 8 }}>
        请在 GitHub Releases 选择适配设备的正式 APK 手动更新
      </Text>
      <View style={{ marginTop: 16 }}><Button onPress={() => { void openReleasePage() }}>打开 GitHub Releases</Button></View>
    </View>
  </Section>
})
