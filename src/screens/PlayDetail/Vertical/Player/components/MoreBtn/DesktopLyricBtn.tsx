import Btn from './Btn'
import { useSettingValue } from '@/store/setting/hook'
import DesktopLyricEnable, { type DesktopLyricEnableType } from '@/components/DesktopLyricEnable'
import { memo, useRef } from 'react'
import { toggleDesktopLyricLock } from '@/core/desktopLyric'
import { updateSetting } from '@/core/common'
import settingState from '@/store/setting/state'
import { Choice } from '@/screens/Home/Auralis/Primitives'

export default memo(({ auralis = false }: { auralis?: boolean }) => {
  const enabledLyric = useSettingValue('desktopLyric.enable')
  const locked = useSettingValue('desktopLyric.isLock')
  const desktopLyricEnableRef = useRef<DesktopLyricEnableType>(null)
  const update = () => {
    desktopLyricEnableRef.current?.setEnabled(!enabledLyric)
  }
  const updateLock = () => {
    const isLock = !settingState.setting['desktopLyric.isLock']
    void toggleDesktopLyricLock(isLock).then(() => {
      updateSetting({ 'desktopLyric.isLock': isLock })
    })
  }

  return (
    <>
      {auralis ? <>
        <Choice label="桌面歌词" detail={enabledLyric ? '已开启' : '已关闭'} onPress={update} />
        {enabledLyric && <Choice label="锁定桌面歌词" detail={locked ? '已锁定' : '可移动'} onPress={updateLock} />}
      </> : <Btn
        icon={enabledLyric ? 'lyric-on' : 'lyric-off'}
        onPress={update}
        onLongPress={updateLock}
      />}
      <DesktopLyricEnable ref={desktopLyricEnableRef} />
    </>
  )
})
