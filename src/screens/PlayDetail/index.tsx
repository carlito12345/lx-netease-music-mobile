import { useCallback, useEffect } from 'react'
import { Navigation } from 'react-native-navigation'
import AuralisPlayer from './Auralis'
import ImmersiveLyricStage from './ImmersiveLyricStage'
import { useSettingValue } from '@/store/setting/hook'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId, updateSetting } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'
import SceneTransition from '@/components/common/SceneTransition'

export default ({ componentId }: { componentId: string }) => {
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const immersive = useSettingValue('ui.immersive')
  const immersivePlayer = useSettingValue('ui.immersivePlayer')
  const enterImmersive = useCallback(() => { updateSetting({ 'ui.immersivePlayer': true, 'ui.immersiveExperience': 'lyrics' }) }, [])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
  }, [])

  useEffect(() => {
    const hidden = immersive || immersivePlayer || fullscreen
    Navigation.mergeOptions(componentId, { statusBar: { visible: !hidden }, navigationBar: { visible: !hidden }, hardwareBackButton: { popStackOnPress: !immersivePlayer } })
  }, [componentId, immersive, immersivePlayer, fullscreen])

  return (
    <PageContent>
      <StatusBar hidden={immersive || immersivePlayer || fullscreen} />
      <SceneTransition sceneKey={immersivePlayer ? 'lyrics' : 'player'} duration={160}>
        {immersivePlayer ? <ImmersiveLyricStage componentId={componentId} /> : <AuralisPlayer componentId={componentId} onEnterImmersive={enterImmersive} />}
      </SceneTransition>
    </PageContent>
  )
}
