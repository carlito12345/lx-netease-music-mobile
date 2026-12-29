import { useCallback, useContext, useEffect } from 'react'
import { NativeModules, Platform } from 'react-native'
import { Navigation } from 'react-native-navigation'
import NativePlayer from './NativePlayer'
import { ImmersiveLyricStage, useImmersivePlugin } from '@/plugins/features/views'
import { usePluginView } from '@/plugins/features/runtime'
import commonState from '@/store/common/state'
import { useSettingValue } from '@/store/setting/hook'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { removeComponentId, setComponentId, updateSetting } from '@/core/common'
import { useIsPlay } from '@/store/player/hook'
import { COMPONENT_IDS } from '@/config/constant'
import SceneTransition from '@/components/common/SceneTransition'
import { ScreenMotionContext } from '@/components/common/ScreenMotion'
import { immersiveDelaySeconds } from './lyricStyles'
import { useOneOsPlayback } from '@/plugins/oneOsMedia'

const AuralisPlayer = Platform.OS === 'android' ? null : require('./Auralis').default
const SimplePlayer = Platform.OS === 'android' ? null : require('./SimplePlayer').default
const OneOsMedia = Platform.OS === 'android' ? null : require('../Home/Auralis/OneOsMedia').default

export default ({ componentId, fromMiniPlayer = false }: { componentId: string, fromMiniPlayer?: boolean }) => {
  const immersivePlugin = useImmersivePlugin()
  usePluginView(Platform.OS === 'android' ? '' : immersivePlugin, 'ImmersiveLyricStage')
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const simple = useSettingValue('ui.simpleMode')
  const immersive = useSettingValue('ui.immersive')
  const preferImmersive = useSettingValue('ui.immersivePlayer')
  const { playback: oem } = useOneOsPlayback()
  const immersivePlayer = Platform.OS !== 'android' && preferImmersive && !oem
  const autoEnter = useSettingValue('ui.immersiveAutoEnter')
  const screensaver = useSettingValue('ui.immersiveScreensaver')
  const delay = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const playing = useIsPlay()
  const visible = useContext(ScreenMotionContext)
  const hidden = !immersivePlayer && (immersive || fullscreen)
  const enterImmersive = useCallback(() => {
    if (commonState.componentIds.some(item => item.id === componentId)) updateSetting({ 'ui.immersivePlayer': true, 'ui.immersiveExperience': 'lyrics' })
  }, [componentId])

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
    return () => {
      removeComponentId(COMPONENT_IDS.playDetail)
      NativeModules.MiniPlayerModule?.configureImmersiveLyrics?.(false, 0)
    }
  }, [componentId])

  useEffect(() => {
    NativeModules.MiniPlayerModule?.configureImmersiveLyrics?.(playing && (autoEnter || immersivePlayer), autoEnter && !immersivePlayer && !screensaver ? delay * 1000 : 0)
  }, [playing, autoEnter, immersivePlayer, delay, screensaver])

  useEffect(() => {
    // Hiding system bars consumes the first edge gesture just to reveal them.
    // Keep both available on the lyric page so edge Back can exit immediately.
    Navigation.mergeOptions(componentId, { statusBar: { visible: !hidden, drawBehind: true, backgroundColor: 'transparent' }, navigationBar: { visible: !hidden } })
  }, [componentId, hidden])

  useEffect(() => {
    Navigation.mergeOptions(componentId, { hardwareBackButton: { popStackOnPress: !immersivePlayer && !fromMiniPlayer } })
  }, [componentId, immersivePlayer, fromMiniPlayer])

  useEffect(() => {
    if (!fromMiniPlayer || !visible) return
    const subscription = Navigation.events().registerComponentListener({
      navigationButtonPressed: ({ buttonId }) => {
        if (buttonId !== 'RNN.hardwareBackButton') return
        const close: Promise<boolean> | undefined = NativeModules.NativeImmersiveLyrics?.requestPlayerClose?.()
        void (close?.catch(() => false) ?? Promise.resolve(false))
          .then(handled => { if (!handled) return Navigation.pop(componentId) })
          .catch(() => {})
      },
    }, componentId)
    return () => subscription.remove()
  }, [componentId, fromMiniPlayer, visible])

  return (
    <PageContent>
      <StatusBar hidden={hidden} />
      <SceneTransition sceneKey={immersivePlayer ? 'lyrics' : 'player'} duration={120} deferEffects>
        {Platform.OS === 'android' ? <NativePlayer componentId={componentId} onEnterImmersive={enterImmersive} fromMiniPlayer={fromMiniPlayer} /> : oem ? <OneOsMedia onClose={() => { void Navigation.pop(componentId) }} /> : immersivePlayer ? <ImmersiveLyricStage componentId={componentId} /> : simple ? <SimplePlayer componentId={componentId} onEnterImmersive={enterImmersive} /> : <AuralisPlayer componentId={componentId} onEnterImmersive={enterImmersive} />}
      </SceneTransition>
    </PageContent>
  )
}
