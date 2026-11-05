import { useCallback, useEffect } from 'react'
import { View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useHorizontalMode } from '@/utils/hooks'

import Vertical from './Vertical'
import Horizontal from './Horizontal'
import AuralisPlayer from './Auralis'
import ImmersiveLyricStage from './ImmersiveLyricStage'
import { Action } from '../Home/Auralis/Primitives'
import { useSettingValue } from '@/store/setting/hook'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId, updateSetting } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'

export default ({ componentId }: { componentId: string }) => {
  const isHorizontalMode = useHorizontalMode()
  const playerLayout = useSettingValue('ui.playerLayout')
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const immersive = useSettingValue('ui.immersive')
  const immersivePlayer = useSettingValue('ui.immersivePlayer')
  const enterImmersive = useCallback(() => { updateSetting({ 'ui.immersivePlayer': true, 'ui.immersiveExperience': 'lyrics' }) }, [])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
  }, [])

  useEffect(() => {
    const hidden = immersive || immersivePlayer || (playerLayout === 'auralis' && fullscreen)
    Navigation.mergeOptions(componentId, { statusBar: { visible: !hidden }, navigationBar: { visible: !hidden }, hardwareBackButton: { popStackOnPress: !immersivePlayer } })
  }, [componentId, immersive, immersivePlayer, playerLayout, fullscreen])

  return (
    <PageContent>
      <StatusBar hidden={immersive || immersivePlayer || (playerLayout === 'auralis' && fullscreen)} />
      {immersivePlayer ? <ImmersiveLyricStage componentId={componentId} /> : <View style={{ flex: 1 }}>
      {playerLayout === 'auralis' ? <AuralisPlayer componentId={componentId} onEnterImmersive={enterImmersive} /> : isHorizontalMode ? (
        <Horizontal componentId={componentId} />
      ) : (
        <Vertical componentId={componentId} />
      )}
      {playerLayout !== 'auralis' && <View style={{ position: 'absolute', right: 16, top: 24 }}><Action label="进入沉浸歌词" icon="auto-awesome" onPress={enterImmersive} /></View>}
      </View>}
    </PageContent>
  )
}
