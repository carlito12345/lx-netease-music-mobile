import { useMemo, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'

import Text from '@/components/common/Text'
import { useMyList } from '@/store/list/hook'
import ListItem, { styles as listStyles } from './ListItem'
import CreateUserList from './CreateUserList'
import { useAuralis } from '@/theme/auralis'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import {useWySubscribedPlaylists, useWyUid} from "@/store/user/hook.ts";
import { type SubscribedPlaylistInfo } from '@/store/user/state'

const styles = createStyle({
  list: {
    paddingHorizontal: 13,
    paddingBottom: 5,
    flexDirection: 'row',
    flexWrap: 'wrap',
    // backgroundColor: 'rgba(0,0,0,0.2)'
    // justifyContent: 'center',
  },
})
const EditListItem = ({ playlistType }: { playlistType: 'local' | 'online' }) => {
  const [isEdit, setEdit] = useState(false)
  const c = useAuralis()
  const t = useI18n()

  return (
    <View style={listStyles.listItem}>
      <TouchableOpacity
        style={{
          ...listStyles.button,
          borderColor: c.border,
          borderRadius: Math.min(14, c.radius),
          borderStyle: 'dashed',
        }}
        onPress={() => {
          setEdit(true)
        }}
      >
        <Text
          style={{ opacity: isEdit ? 0 : 1 }}
          numberOfLines={1}
          size={14}
          color={c.gold}
        >
          {t('list_create')}
        </Text>
      </TouchableOpacity>
      {isEdit ? (
        <CreateUserList
          isEdit={isEdit}
          onHide={() => {
            setEdit(false)
          }}
          playlistType={playlistType}
        />
      ) : null}
    </View>
  )
}

export default ({
  musicInfo,
  onPress,
  playlistType,
}: {
  musicInfo: LX.Music.MusicInfo
  onPress: (listInfo: LX.List.MyListInfo | SubscribedPlaylistInfo) => void
  playlistType: 'local' | 'online'
}) => {
  const localLists = useMyList()
  const onlinePlaylists = useWySubscribedPlaylists()
  const uid = useWyUid()

  const allList = useMemo(() => {
    if (playlistType === 'online') {
      return onlinePlaylists.filter(p => String(p.userId) === String(uid))
    }
    return localLists
  }, [playlistType, localLists, onlinePlaylists, uid])

  return (
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
      <View style={styles.list} onStartShouldSetResponder={() => true}>
        {allList.map((info) => (
          <ListItem
            key={info.id}
            listInfo={info}
            musicInfo={musicInfo}
            onPress={onPress}
          />
        ))}
        <EditListItem playlistType={playlistType} />
      </View>
    </ScrollView>
  )
}
