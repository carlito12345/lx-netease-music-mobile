import { useEffect, useRef, useState } from 'react'
import { NativeModules, Text } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { toast } from '@/utils/tools'
import { Choice } from './Primitives'

export default function DisplayScaleControl() {
  const c = useAuralis(), mounted = useRef(true), pending = useRef(false)
  const [scale, setScale] = useState<{ saved: number, running: number } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    mounted.current = true
    void (NativeModules.UtilsModule.getAppDisplayScale() as Promise<{ saved: number, running: number }>)
      .then(value => { if (mounted.current) setScale(value) }).catch(() => { toast('显示大小暂时无法读取') })
    return () => { mounted.current = false }
  }, [])
  const save = async (value: number) => {
    if (pending.current) return
    pending.current = true; setBusy(true)
    try {
      const next = await NativeModules.UtilsModule.setAppDisplayScale(value)
      if (mounted.current) setScale(next)
    } catch { toast('显示大小保存失败，请重试') }
    finally { pending.current = false; if (mounted.current) setBusy(false) }
  }
  return <>
    <Text style={{ color: c.muted, fontSize: 16, lineHeight: 25, marginBottom: 16 }}>仅调整 LX 的显示大小。退出 LX 并重新启动后生效。</Text>
    {([[0.85, '紧凑 · 85%'], [1, '标准 · 100%'], [1.15, '较大 · 115%'], [1.3, '大号 · 130%']] as const).map(([value, label]) =>
      <Choice key={value} label={label} disabled={busy || !scale} selected={scale?.saved === value} onPress={() => { void save(value) }} />)}
    <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: 16, lineHeight: 25, marginTop: 16 }}>{!scale ? '正在读取…' : scale.saved === scale.running
      ? '当前显示大小已生效' : '已保存 ' + Math.round(scale.saved * 100) + '%，退出并重新启动 LX 后应用'}</Text>
  </>
}
