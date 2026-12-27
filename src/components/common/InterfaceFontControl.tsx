import { useState } from 'react'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { ensurePlugin, usePlugins } from '@/plugins/features'
import { INTERFACE_FONT } from '@/theme/interfaceFont'
import { Choice, Sheet } from '@/screens/Home/Auralis/Primitives'
import { toast } from '@/utils/tools'

export default function InterfaceFontControl({ initiallyOpen = false, hideRow = false, onClose }: { initiallyOpen?: boolean, hideRow?: boolean, onClose?: () => void } = {}) {
  const [open, setOpen] = useState(initiallyOpen), font = useSettingValue('ui.font'), plugins = usePlugins()
  const close = () => { setOpen(false); onClose?.() }
  const installed = plugins.installed.some(item => item.id === INTERFACE_FONT)
  const select = async () => {
    try { await ensurePlugin(INTERFACE_FONT); updateSetting({ 'ui.font': 'source-han' }); close() }
    catch { toast('思源黑体暂未下载完成，可稍后重试') }
  }
  return <>{!hideRow && <Choice label="全局字体" detail={font === 'source-han' ? installed ? '思源黑体 · 已下载' : '思源黑体 · 联网后自动下载' : '系统字体'} onPress={() => { setOpen(true) }} />}
    <Sheet visible={open} title="全局字体" onClose={close}>
      <Choice label="思源黑体" detail={installed ? '标题、正文和按钮使用同一字族，歌词可单独选择艺术字体' : plugins.busy === INTERFACE_FONT ? '正在下载，播放器可继续使用' : '独立加密字体包，首次下载后离线使用'} selected={font === 'source-han'} disabled={!!plugins.busy} onPress={() => { void select() }} />
      <Choice label="系统字体" detail="使用设备默认字族" selected={font === 'system'} onPress={() => { updateSetting({ 'ui.font': 'system' }); close() }} />
    </Sheet>
  </>
}
