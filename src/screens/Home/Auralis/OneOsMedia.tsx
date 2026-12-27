import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Image from '@/components/common/Image'
import { AURALIS, useAuralis } from '@/theme/auralis'
import { musicType } from '@/theme/musicTypography'
import { controlOneOs, oneOsBridge, oneOsFrequency, oneOsIcon, oneOsName, refreshOneOs, useOneOsMedia } from '@/plugins/oneOsMedia'
import { toast } from '@/utils/tools'
import { Action, Choice, Glyph } from './Primitives'

const time = (value = 0) => { const seconds = Math.floor(Math.max(0, value) / 1000); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }
export default function OneOsMedia({ onClose }: { onClose?: () => void }) {
  const c = useAuralis()
  const { snapshot, message, busy } = useOneOsMedia()
  const source = snapshot?.source
  const connected = snapshot?.connected
  const duration = snapshot?.duration ?? 0, position = snapshot?.position ?? 0
  const percent = duration > 0 ? Math.max(0, Math.min(100, position / duration * 100)) : 0
  return <ScrollView contentContainerStyle={[s.page, { paddingBottom: c.miniClearance }]}>
    {onClose && <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={onClose} style={s.back}>
      <Glyph name="arrow-back" color={c.text} /><Text style={[musicType.nav, { color: c.text }]}>原车播放信息</Text>
    </Pressable>}
    <View style={[s.status, { backgroundColor: c.surface, borderColor: c.border, borderRadius: c.radius }]}>
      {source ? <>
        <View style={[s.cover, { backgroundColor: c.raised, borderRadius: c.radius }]}>
          {snapshot?.artwork ? <Image url={snapshot.artwork} style={StyleSheet.absoluteFill} /> : <Glyph name={oneOsIcon[source]} color={c.gold} size={72} />}
        </View>
        <Text style={[musicType.detail, { color: c.muted }]}>{oneOsName[source]} · {snapshot?.playing ? '正在播放' : '已暂停'}</Text>
        <Text style={[musicType.title, { color: c.text }]}>{snapshot?.title || oneOsFrequency(snapshot!) || oneOsName[source]}</Text>
        {!!snapshot?.subtitle && <Text style={[musicType.detail, { color: c.muted }]}>{snapshot.subtitle}</Text>}
        {duration > 0 && <>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: duration, now: Math.min(position, duration) }} style={[s.progress, { backgroundColor: c.border }]}>
            <View style={{ width: `${percent}%`, height: 3, backgroundColor: c.gold }} />
          </View>
          <Text style={[musicType.detail, { color: c.muted }]}>{time(position)} / {time(duration)}</Text>
        </>}
      </> : <Text style={[musicType.title, { color: c.text }]}>{connected ? '暂无原车播放信息' : '原车媒体连接'}</Text>}
      <Text style={[musicType.detail, { color: c.muted }]}>播放由原车多媒体执行，音源切换请使用原车控制。</Text>
      {!connected && <Text accessibilityLiveRegion="polite" style={[musicType.detail, { color: c.muted }]}>{message || snapshot?.message || (oneOsBridge ? '正在读取原车播放信息…' : '此设备没有原车媒体接口。')}</Text>}
      {!!source && connected && <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
        {(['PREVIOUS', snapshot?.playing ? 'PAUSE' : 'PLAY', 'NEXT'] as const).map((command, index) => <Action key={index}
          label={index === 0 ? '上一首' : index === 2 ? '下一首' : snapshot?.playing ? '暂停' : '播放'}
          icon={index === 0 ? 'skip-previous' : index === 2 ? 'skip-next' : snapshot?.playing ? 'pause' : 'play-arrow'}
          disabled={busy || !snapshot?.controlsAvailable} onPress={() => {
            void controlOneOs(command).catch(error => toast(error instanceof Error ? error.message : '原车多媒体未响应'))
          }} />)}
      </View>}
      {!!oneOsBridge && <Choice label="刷新播放信息" onPress={refreshOneOs} />}
    </View>
  </ScrollView>
}
const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 1020, alignSelf: 'center', paddingHorizontal: AURALIS.gutter, paddingTop: 12 },
  status: { borderWidth: 1, padding: 20, gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginBottom: 12 },
  cover: { width: 240, height: 240, maxWidth: '100%', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  progress: { height: 3, borderRadius: 2, overflow: 'hidden' },
})
