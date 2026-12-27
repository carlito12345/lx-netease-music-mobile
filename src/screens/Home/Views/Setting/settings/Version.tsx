import { memo } from 'react'
import { View } from 'react-native'
import Section from '../components/Section'
import Button from '../components/Button'
import Text from '@/components/common/Text'
import { useVersionInfo } from '@/store/version/hook'
import { checkUpdate } from '@/core/version'
import IsAutoCheckUpdate from './Version/IsAutoCheckUpdate'

export default memo(() => {
  const info = useVersionInfo()
  const available = info.newVersion && info.newVersion.versionCode > info.versionCode
  return <Section title="在线升级">
    <View style={{ padding: 16 }}>
      <Text size={17}>当前版本 {info.version}（{info.versionCode}）</Text>
      <Text size={14} style={{ marginTop: 8 }}>
        {available ? '发现新版 ' + info.newVersion!.version + '（' + info.newVersion!.versionCode + '）' : '每天自动检查，有新版才提示下载'}
      </Text>
      <View style={{ marginTop: 16 }}><Button onPress={() => { void checkUpdate() }}>检查更新</Button></View>
      <IsAutoCheckUpdate />
    </View>
  </Section>
})
