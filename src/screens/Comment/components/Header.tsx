import { memo } from 'react'
import { View } from 'react-native'
import { pop } from '@/navigation'
import StatusBar from '@/components/common/StatusBar'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { useStatusbarHeight } from '@/store/common/hook'
import { useAuralis } from '@/theme/auralis'
import { PlayerAction } from '@/screens/Home/Auralis/Primitives'

export default memo(({ componentId, musicInfo }: { componentId: string, musicInfo: LX.Music.MusicInfo }) => {
  const t = useI18n()
  const statusBarHeight = useStatusbarHeight()
  const c = useAuralis()

  const back = () => {
    void pop(componentId)
  }

  return (
    <View style={{ paddingTop: statusBarHeight, backgroundColor: c.background }}>
      <StatusBar />
      <View style={styles.container}>
        <PlayerAction label="返回播放器" icon="arrow-back" onPress={back} />
        <Text accessibilityRole="header" numberOfLines={2} size={22} color={c.text} style={styles.title}>
          {t('comment_title', { name: musicInfo.name, singer: musicInfo.singer })}
        </Text>
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  title: {
    flex: 1,
    fontWeight: '700',
  },
})
