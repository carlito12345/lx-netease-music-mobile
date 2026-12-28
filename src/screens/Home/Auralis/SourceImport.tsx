import { useEffect, useRef, useState } from 'react'
import { NativeEventEmitter, NativeModules, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import CopyChoice from './CopyChoice'
import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { readAuthorizedFusionScript } from '@/core/music/authorizedFusion'
import { importUserApi } from '@/core/userApi'
import { useAuralis } from '@/theme/auralis'
import { getUserApiList, getUserApiScript } from '@/utils/data'
import { toast } from '@/utils/tools'
import UserApiEditModal, { type UserApiEditModalType } from '../Views/Setting/settings/Basic/UserApiEditModal'
import { Choice, Sheet } from './Primitives'

const receiver = NativeModules.SourceTransfer as { start: () => Promise<string>, stop: () => void } | undefined
const fusionConfigFilter = ['json']

export default function SourceImport({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const c = useAuralis()
  const legacy = useRef<UserApiEditModalType>(null)
  const configPicker = useRef<ChoosePathType>(null)
  const importing = useRef(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [importError, setImportError] = useState('')
  const [script, setScript] = useState('')
  const [busy, setBusy] = useState(false)
  const [configPickerOpen, setConfigPickerOpen] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => { if (visible) setImportError('') }, [visible])
  useEffect(() => {
    if (!visible) return
    let active = true
    setUrl(''); setError(''); setScript('')
    if (!receiver) { setError('当前安装包不支持扫码传送，请使用链接或本地文件导入。'); return }
    const subscription = new NativeEventEmitter(NativeModules.SourceTransfer).addListener('sourceTransfer', (event: { status: string, script: string }) => {
      if (!active) return
      if (event.status === 'received') setScript(event.script)
      else { setUrl(''); setError('二维码已过期，请重新生成') }
    })
    void receiver.start().then(value => { if (active) setUrl(value) }).catch((reason: Error) => { if (active) setError(reason.message) })
    return () => { active = false; subscription.remove(); receiver.stop() }
  }, [visible, retry])
  const save = async (configPath?: string) => {
    if (importing.current || (!configPath && !script)) return
    importing.current = true
    setBusy(true)
    setImportError('')
    try {
      const source = configPath ? await readAuthorizedFusionScript(configPath) : script
      if (configPath) {
        for (const api of await getUserApiList()) {
          if (source !== await getUserApiScript(api.id)) continue
          toast('此音源已导入，可在选择音源中启用')
          onClose()
          return
        }
      }
      await importUserApi(source)
      setScript('')
      toast('音源已导入，请在选择音源中启用')
      onClose()
    } catch (reason) {
      setImportError(reason instanceof Error ? reason.message : '音源格式不正确，请选择洛雪 JS 音源')
    } finally {
      importing.current = false
      setBusy(false)
    }
  }
  return <>
    <Sheet visible={visible} title="导入音源" onClose={onClose}>
      <Choice label="导入授权融合线路" detail="使用自有或已获许可的 HTTPS 服务" disabled={busy} onPress={() => {
        setConfigPickerOpen(true)
        requestAnimationFrame(() => configPicker.current?.show({ title: '选择授权线路配置', dirOnly: false, filter: fusionConfigFilter }))
      }} />
      {!!importError && <Text accessibilityRole="alert" style={{ color: c.text, paddingVertical: 8 }}>{importError}</Text>}
      <Text style={{ color: c.text, fontSize: 19, fontWeight: '600', marginBottom: 10 }}>手机扫码传送</Text>
      <Text style={{ color: c.muted, fontSize: 16, lineHeight: 25, marginBottom: 22 }}>手机和播放器连接同一 Wi-Fi，用手机浏览器打开二维码中的地址，选择 .js 音源文件。二维码 10 分钟内有效。</Text>
      {!!url && <View style={{ alignItems: 'center', gap: 18 }}><View accessible accessibilityLabel="手机传送音源的二维码" style={{ padding: 18, backgroundColor: '#fff', borderRadius: 16 }}><QRCode value={url} size={220} /></View><Text selectable style={{ color: c.muted, fontSize: 14, textAlign: 'center' }}>{url}</Text></View>}
      {!url && !error && <Text style={{ color: c.muted, paddingVertical: 24 }}>正在启动局域网传送…</Text>}
      {!!error && <Choice label={error} detail="点击重新生成二维码" onPress={() => { setRetry(value => value + 1) }} />}
      {!!script && <Choice label={busy ? '正在导入…' : '文件已收到，确认导入'} detail={`${Math.ceil(script.length / 1024)} KB · 仅支持洛雪 JS 音源`} disabled={busy} onPress={() => { void save() }} />}
      {!!url && <CopyChoice label="复制传送地址" text={url} />}
      <Choice label="链接 / 本地文件导入" detail="也可以管理和选择已导入的音源" onPress={() => { onClose(); legacy.current?.show() }} />
    </Sheet>
    {configPickerOpen && <ChoosePath ref={configPicker} onConfirm={path => {
      setConfigPickerOpen(false)
      void save(path)
    }} onCancel={() => { setConfigPickerOpen(false) }} />}
    <UserApiEditModal ref={legacy} />
  </>
}
