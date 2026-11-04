import { useEffect } from 'react'
// import { View, StyleSheet } from 'react-native'
import { useHorizontalMode } from '@/utils/hooks'

import Vertical from './Vertical'
import Horizontal from './Horizontal'
import AuralisPlayer from './Auralis'
import { useSettingValue } from '@/store/setting/hook'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'

export default ({ componentId }: { componentId: string }) => {
  const isHorizontalMode = useHorizontalMode()
  const playerLayout = useSettingValue('ui.playerLayout')
  const fullscreen = useSettingValue('ui.playerFullscreen')
  const immersive = useSettingValue('ui.immersive')

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
  }, [])

  return (
    <PageContent>
      <StatusBar hidden={immersive || (playerLayout === 'auralis' && fullscreen)} />
      {playerLayout === 'auralis' ? <AuralisPlayer componentId={componentId} /> : isHorizontalMode ? (
        <Horizontal componentId={componentId} />
      ) : (
        <Vertical componentId={componentId} />
      )}
    </PageContent>
  )
}
