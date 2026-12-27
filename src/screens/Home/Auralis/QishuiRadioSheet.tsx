import { useEffect, useRef, useState } from 'react'
import { Text } from 'react-native'
import { LIST_IDS } from '@/config/constant'
import { playList } from '@/core/player/player'
import { startQishuiRadioQueue } from '@/core/player/qishuiRadio'
import { getQishuiRadioModes, getQishuiUser } from '@/core/qishui'
import { useAuralis } from '@/theme/auralis'
import { Choice, Sheet } from './Primitives'

export default function QishuiRadioSheet({ onClose, onRandomPlaylist }: {
  onClose: () => void, onRandomPlaylist?: () => void
}) {
  const theme = useAuralis()
  const active = useRef(true)
  const starting = useRef(false)
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<Awaited<ReturnType<typeof getQishuiUser>>>(null)
  const [modes, setModes] = useState<Awaited<ReturnType<typeof getQishuiRadioModes>>>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    active.current = true
    void getQishuiUser().then(async user => {
      if (!active.current) return
      setUser(user)
      setReady(true)
      if (!user) return
      const result = await getQishuiRadioModes()
      if (active.current) setModes(result)
    }).catch(error => {
      if (active.current) {
        setReady(true)
        setMessage(error instanceof Error ? error.message : '汽水电台暂时不可用')
      }
    })
    return () => { active.current = false }
  }, [])

  const start = async (scene: number | null) => {
    if (starting.current) return
    starting.current = true
    setBusy(true)
    setMessage('')
    try {
      if (await startQishuiRadioQueue(scene, () => active.current)) {
        await playList(LIST_IDS.TEMP, 0)
        if (active.current) onClose()
      }
    } catch (error) {
      if (active.current) setMessage(error instanceof Error ? error.message : '汽水电台启动失败')
    } finally {
      starting.current = false
      if (active.current) setBusy(false)
    }
  }

  return <Sheet visible title="随心听" onClose={onClose}>
    {onRandomPlaylist && <Choice label="随机歌单" detail="从当前平台选一张歌单" disabled={busy} onPress={onRandomPlaylist} />}
    {ready && (user
      ? <Choice label={busy ? '正在加载汽水推荐…' : '汽水个性推荐'} detail="按推荐顺序播放，播到队尾自动续播" disabled={busy} onPress={() => { void start(null) }} />
      : <Choice label="登录汽水音乐" detail="扫码授权后开启汽水推荐" onPress={() => {
        onClose()
        requestAnimationFrame(() => { global.app_event.showAccountLogin('qishui') })
      }} />)}
    {modes.map(mode => <Choice key={mode.id} label={mode.name} detail="汽水场景电台" disabled={busy} onPress={() => { void start(mode.id) }} />)}
    {!!message && <Text accessibilityLiveRegion="polite" style={{ color: theme.muted, paddingVertical: 12 }}>{message}</Text>}
  </Sheet>
}
