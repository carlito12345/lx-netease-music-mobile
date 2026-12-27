import { useWindowDimensions } from 'react-native'
import NativeBrowse, { type NativeBrowseSection } from '@/components/common/NativeBrowse'
import { Sheet } from '@/screens/Home/Auralis/Primitives'
import { useVersionDownloadProgressUpdated, useVersionInfo } from '@/store/version/hook'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { checkUpdate, downloadUpdate, cancelUpdate, hideModal, installUpdate } from '@/core/version'
import { sizeFormate } from '@/utils'

export default function VersionModal({ componentId }: { componentId: string }) {
  const info = useVersionInfo(), progress = useVersionDownloadProgressUpdated()
  const automatic = useSettingValue('version.autoCheckUpdate')
  const window = useWindowDimensions()
  const next = info.newVersion
  const available = !!next && next.versionCode > info.versionCode
  const downloading = info.status === 'downloading'
  const preparing = info.status === 'verifying'
  const checking = info.status === 'checking'
  const ready = info.status === 'downloaded'
  const busy = downloading || preparing || checking
  const fraction = progress.total ? Math.min(1, progress.current / progress.total) : undefined
  const current = info.version + '（' + info.versionCode + '）'
  const heading = checking ? '正在检查更新…' : downloading ? '正在下载更新' : preparing ? info.message || '正在准备更新…'
    : ready ? '更新已下载' : info.status === 'error' ? '暂时无法完成更新' : available ? '发现新版本' : info.isLatest ? '当前已是最新版本' : '检查应用更新'
  const description = downloading
    ? sizeFormate(progress.current) + (progress.total ? ' / ' + sizeFormate(progress.total) + '（' + Math.floor((fraction || 0) * 100) + '%）' : '')
    : info.status === 'error' ? info.message : available
      ? next!.version + '（' + next!.versionCode + '）\n当前版本 ' + current
      : '当前版本 ' + current

  const sections: NativeBrowseSection[] = [
    { key: 'update-status', kind: 'status', items: [{
      key: 'status', title: heading, detail: description, detailLines: 4,
      icon: ready || info.isLatest ? 'check' : 'download', loading: checking || preparing || downloading && !progress.total,
      progress: downloading ? fraction : undefined,
    }] },
    ...(available && next?.desc ? [{ key: 'update-notes', title: '更新内容', kind: 'status' as const,
      items: [{ key: 'notes', title: '本次更新', detail: next.desc, detailLines: 24, icon: 'lyrics' }] }] : []),
    { key: 'update-actions', kind: 'rows', items: [
      {
        key: 'primary', title: ready ? '安装更新' : available && !info.isUnknown ? '下载更新' : '检查更新',
        detail: ready ? '打开系统安装确认页，保留现有数据' : available && next?.bytes ? sizeFormate(next.bytes) : '',
        icon: ready ? 'download' : 'refresh', disabled: busy,
        onPress: () => { if (ready) void installUpdate(); else if (available && !info.isUnknown) downloadUpdate(); else void checkUpdate(true) },
      },
      ...(downloading ? [{ key: 'cancel', title: '取消下载', icon: 'close', onPress: () => { void cancelUpdate() } }] : []),
    ] },
    { key: 'update-schedule', title: '检查方式', kind: 'rows', items: [{
      key: 'automatic', title: '每天自动检查', detail: automatic ? '已开启 · 有新版才提示，点击后下载' : '已关闭 · 可手动检查',
      icon: automatic ? 'check' : 'timer', selected: automatic,
      onPress: () => { updateSetting({ 'version.autoCheckUpdate': !automatic }) },
    }] },
  ]
  return <Sheet visible title="版本更新" listHeight={Math.min(700, window.height * .78)}
    closeLabel={downloading ? '后台下载' : '稍后'} onClose={() => { hideModal(componentId) }}>
    <NativeBrowse scene="app-update" sections={sections} bottom={18} />
  </Sheet>
}
