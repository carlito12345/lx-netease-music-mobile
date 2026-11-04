import { memo, useState } from 'react'
import { Pressable, View } from 'react-native'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import ScannerPage from './ScannerPage'
import Library from './Library'

// One entry for USB scanning/tag embedding and the download-aware library.
export default memo(() => {
  const theme = useTheme()
  const [tab, setTab] = useState<'scan' | 'library'>('library')
  return <View style={{ flex: 1 }}>
    <View style={{ flexDirection: 'row', paddingHorizontal: 12, gap: 8 }}>
      {(['library', 'scan'] as const).map(id => <Pressable
        key={id}
        accessibilityRole="tab"
        accessibilityState={{ selected: tab === id }}
        onPress={() => setTab(id)}
        style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 2, borderBottomColor: tab === id ? theme['c-primary'] : 'transparent' }}
      ><Text color={tab === id ? theme['c-primary'] : theme['c-font']}>{id === 'scan' ? '本地扫描与 USB' : '音乐库'}</Text></Pressable>)}
    </View>
    {tab === 'scan' ? <ScannerPage /> : <Library />}
  </View>
})
