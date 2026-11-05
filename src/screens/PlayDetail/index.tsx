import { useCallback, useEffect } from 'react'
import { NativeModules } from 'react-native'
import { Navigation } from 'react-native-navigation'
import AuralisPlayer from './Auralis'
import ImmersiveLyricStage from './ImmersiveLyricStage'
import { useSettingValue } from '@/store/setting/hook'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { removeComponentId, setComponentId, updateSetting } from '@/core/common'
import { useIsPlay } from '@/store/player/hook'
import { COMPONENT_IDS } from '@/config/constant'
import SceneTransition from '@/components/common/SceneTransition'
import { immersiveDelaySeconds } from './lyricStyles'

export default ({ componentId }: { componentId: string }) => {
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const immersive = useSettingValue('ui.immersive')
  const immersivePlayer = useSettingValue('ui.immersivePlayer')
  const lyricStyle = useSettingValue('ui.immersiveLyricStyle')
  const externalEffect = useSettingValue('ui.immersiveExternalEffect')
  const autoEnter = useSettingValue('ui.immersiveAutoEnter')
  const delay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const playing = useIsPlay()
  const hidden = !immersivePlayer && (immersive || fullscreen)
  const enterImmersive = useCallback(() => { updateSetting({ 'ui.immersivePlayer': true, 'ui.immersiveExperience': 'lyrics' }) }, [])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
    return () => {
      removeComponentId(COMPONENT_IDS.playDetail)
      NativeModules.MiniPlayerModule?.configureImmersiveLyrics?.(false, 0)
    }
  }, [componentId])

  useEffect(() => {
    NativeModules.MiniPlayerModule?.configureImmersiveLyrics?.(playing && (autoEnter || immersivePlayer), autoEnter && !immersivePlayer ? delay * 1000 : 0)
  }, [playing, autoEnter, immersivePlayer, delay])

  useEffect(() => {
    // Hiding system bars consumes the first edge gesture just to reveal them.
    // Keep both available on the lyric page so edge Back can exit immediately.
    Navigation.mergeOptions(componentId, { statusBar: { visible: !hidden, drawBehind: true, backgroundColor: 'transparent' }, navigationBar: { visible: !hidden } })
  }, [componentId, hidden])

  useEffect(() => {
    Navigation.mergeOptions(componentId, { hardwareBackButton: { popStackOnPress: !immersivePlayer } })
  }, [componentId, immersivePlayer])

  return (
    <PageContent>
      <StatusBar hidden={hidden} />
      {/* Remove the Android GL surface before fading the restored player in. */}
      <SceneTransition sceneKey={immersivePlayer ? 'lyrics' : 'player'} duration={160} fadeExit={!immersivePlayer || (lyricStyle !== 'ripple' && externalEffect === 'native')}>
        {immersivePlayer ? <ImmersiveLyricStage componentId={componentId} /> : <AuralisPlayer componentId={componentId} onEnterImmersive={enterImmersive} />}
      </SceneTransition>
    </PageContent>
  )
}
