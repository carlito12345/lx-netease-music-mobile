import { memo } from 'react'

import { View } from 'react-native'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'

export default memo(
  ({ title, children }: { title: string; children: React.ReactNode | React.ReactNode[] }) => {
    return (
      <View style={styles.container}>
        <Text size={17} style={styles.title}>{title}</Text>
        {children}
      </View>
    )
  }
)

const styles = createStyle({
  container: {
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  title: {
    marginLeft: -10,
    marginBottom: 10,
    // lineHeight: 16,
  },
})
