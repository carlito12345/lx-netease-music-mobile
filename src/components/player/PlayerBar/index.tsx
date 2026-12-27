import { memo } from 'react'
import { View } from 'react-native'
import MiniPlayer from '@/screens/Home/Auralis/MiniPlayer'
import { useKeyboard } from '@/utils/hooks'
import { useSettingValue } from '@/store/setting/hook'
import commonState from '@/store/common/state'
import playerState from '@/store/player/state'
import { LIST_IDS } from '@/config/constant'

const locateTrack = () => {
  const listId = playerState.playMusicInfo.listId
  if (listId && listId !== LIST_IDS.DOWNLOAD) global.app_event.jumpListPosition()
}

export default memo(({ componentId }: { componentId?: string, isHome?: boolean }) => {
  const { keyboardShown } = useKeyboard()
  const autoHide = useSettingValue('common.autoHidePlayBar')
  const id = componentId ?? commonState.componentIds[commonState.componentIds.length - 1]?.id
  if (!id || (autoHide && keyboardShown)) return null
  return <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
    <MiniPlayer componentId={id} placement="docked" fullControls onLocateTrack={locateTrack} />
  </View>
})
