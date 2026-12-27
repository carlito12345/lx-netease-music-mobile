import { View } from 'react-native'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { BorderWidths } from '@/theme'
import { createStyle, toast } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import { useMusicExistsList } from '@/store/list/hook'
import { type SubscribedPlaylistInfo } from '@/store/user/state'

export default ({
  listInfo,
  onPress,
  musicInfo,
}: {
  listInfo: LX.List.MyListInfo | SubscribedPlaylistInfo
  onPress: (listInfo: LX.List.MyListInfo | SubscribedPlaylistInfo) => void
  musicInfo: LX.Music.MusicInfo
}) => {
  const c = useAuralis()
  const isExists = useMusicExistsList({ id: 'userId' in listInfo ? '' : listInfo.id }, musicInfo)

  const handlePress = () => {
    if (isExists) {
      toast(global.i18n.t('list_add_tip_exists'))
      return
    }
    onPress(listInfo)
  }

  return (
    <View style={styles.listItem}>
      <Button
        style={{
          ...styles.button,
          backgroundColor: c.raised,
          borderColor: c.border,
          borderRadius: Math.min(14, c.radius),
          opacity: isExists ? 0.4 : 1,
        }}
        onPress={handlePress}
      >
        <Text numberOfLines={1} size={14} color={c.text}>
          {listInfo.name}
        </Text>
      </Button>
    </View>
  )
}

export const styles = createStyle({
  listItem: {
    width: '50%',
    paddingHorizontal: 5,
  },
  button: {
    minHeight: 48,
    paddingLeft: 10,
    paddingRight: 10,
    marginBottom: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: BorderWidths.normal1,
  },
})
