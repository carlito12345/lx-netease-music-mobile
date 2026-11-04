import { useEffect, useRef, useState } from 'react'
import { Share, Text, View } from 'react-native'
import { getLogs } from '@/utils/log'
import { toast } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import { Choice, Sheet } from './Primitives'

const platforms = [
  ['网易云音乐', 'https://music.163.com/robots.txt'],
  ['酷我音乐', 'https://www.kuwo.cn/robots.txt'],
  ['酷狗音乐', 'https://www.kugou.com/robots.txt'],
  ['QQ 音乐', 'https://y.qq.com/robots.txt'],
] as const

export default function Diagnostics({ visible, onClose }: { visible: boolean, onClose: () => void }) {
  const c = useAuralis()
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<string[]>([])
  const [log, setLog] = useState('')
  const request = useRef(0)
  const controllers = useRef<AbortController[]>([])
  useEffect(() => {
    if (!visible) { request.current++; controllers.current.forEach(controller => { controller.abort() }); setRunning(false) }
    return () => { request.current++; controllers.current.forEach(controller => { controller.abort() }) }
  }, [visible])
  const run = async () => {
    if (running) return
    const token = ++request.current
    setRunning(true); setResults(platforms.map(() => '正在连接…'))
    await Promise.all(platforms.map(async ([, url], index) => {
      const controller = new AbortController()
      controllers.current.push(controller)
      const timeout = setTimeout(() => { controller.abort() }, 8000)
      const start = Date.now()
      let result: string
      try {
        const response = await fetch(url, { method: 'HEAD', signal: controller.signal })
        result = `${Date.now() - start} ms · HTTP ${response.status}`
      } catch { result = '连接失败或超时' }
      finally { clearTimeout(timeout) }
      if (token === request.current) setResults(previous => previous.map((value, position) => position === index ? result : value))
    }))
    if (token === request.current) { controllers.current = []; setRunning(false) }
  }
  return <Sheet visible={visible} title="网络与诊断" onClose={onClose}>
    <Text style={{ color: c.muted, fontSize: 16, lineHeight: 25 }}>检查音乐平台的 HTTPS 连通性和响应时间。连接成功不代表音源脚本或某首歌曲一定可用。</Text>
    <Choice label={running ? '正在检测…' : '检测平台连通性'} onPress={() => { void run() }} />
    {results.map((result, index) => <View key={index} style={{ paddingVertical: 16, flexDirection: 'row', gap: 16 }}><Text style={{ flex: 1, color: c.text, fontSize: 17 }}>{platforms[index][0]}</Text><Text style={{ color: c.muted, fontSize: 15 }}>{result}</Text></View>)}
    <Choice label="查看运行日志" onPress={() => { void getLogs().then(value => { setLog(value.slice(-40000) || '暂无运行日志') }).catch(() => { toast('日志读取失败') }) }} />
    {!!log && <><Choice label="分享运行日志" onPress={() => { void Share.share({ title: 'LX-N Music 运行日志', message: log }).catch(() => { toast('分享未完成') }) }} /><Text selectable style={{ color: c.muted, fontSize: 13, lineHeight: 20, paddingVertical: 16 }}>{log}</Text></>}
  </Sheet>
}
