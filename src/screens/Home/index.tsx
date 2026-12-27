import { useCallback, useEffect, useRef } from 'react'
import PageContent from '@/components/PageContent'
import { setComponentId, setNavActiveId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'
import AuralisHome from './Auralis'
import { navigations } from '@/navigation'
import ArtistSelectorManager from '@/components/ArtistSelectorManager'
import settingState from '@/store/setting/state'
import { useI18n } from "@/lang"
import { BackHandler, Platform } from "react-native"
import NativeImmersiveController from '../PlayDetail/NativeImmersiveController'
import { toast } from "@/utils/tools.ts"
import commonState from '@/store/common/state'
import { useBackHandler } from "@/utils/hooks/useBackHandler.ts"
import WebLoginManager from "@/components/WebLoginManager.tsx"
import DownloadBall from "@/components/DownloadBall"
import VideoPlayerManager from "@/components/VideoPlayerManager.tsx"
import { setSearchText as setSearchState } from '@/core/search/search'
import GlobalSearchSuggestions from '@/components/GlobalSearchSuggestions'
import ImmersiveScreensaver from '../PlayDetail/ImmersiveScreensaver'
import { useImmersivePlugin } from '@/plugins/features/views'
import { usePluginView } from '@/plugins/features/runtime'

interface Props { componentId: string }
export default ({ componentId }: Props) => {
  const immersivePlugin = useImmersivePlugin()
  usePluginView(Platform.OS === 'android' ? '' : immersivePlugin, 'ImmersiveLyricStage')
  const t = useI18n()
  const lastBackPressed = useRef(0)
  useEffect(() => {
    setComponentId(COMPONENT_IDS.home, componentId)
    const timer = settingState.setting['player.startupPushPlayDetailScreen']
      ? setTimeout(() => { navigations.pushPlayDetailScreen(componentId, true) }, 1200)
      : undefined
    const handleGlobalSearch = (text: string) => {
      if (!text.trim()) return
      setSearchState(text.trim())
      setNavActiveId('nav_search')
    }
    global.app_event.on('triggerSearch', handleGlobalSearch)
    return () => {
      clearTimeout(timer)
      global.app_event.off('triggerSearch', handleGlobalSearch)
    }
  }, [componentId])

  useBackHandler(useCallback(() => {
    if (commonState.componentIds.length > 1) return false
    // Secondary pages own their back action; only root tabs offer app exit.
    if (!['nav_discover', 'nav_songlist', 'nav_top', 'nav_mine'].includes(commonState.navActiveId)) return false
    const now = Date.now()
    if (lastBackPressed.current && now - lastBackPressed.current < 2000) { BackHandler.exitApp(); return true }
    lastBackPressed.current = now
    toast(t('exit_app_tip_double_press'))
    return true
  }, [t]))

  return (
    <GlobalSearchSuggestions>
      {Platform.OS === 'android' && <NativeImmersiveController />}
      <PageContent><AuralisHome componentId={componentId} /></PageContent>
      <ArtistSelectorManager />
      <WebLoginManager />
      <VideoPlayerManager />
      <DownloadBall />
      <ImmersiveScreensaver componentId={componentId} />
    </GlobalSearchSuggestions>
  )
}
