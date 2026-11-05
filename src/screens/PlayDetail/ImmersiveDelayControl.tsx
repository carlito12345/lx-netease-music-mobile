import { useState } from 'react'
import { Text, View } from 'react-native'
import Slider from '@react-native-community/slider'
import { useSettingValue } from '@/store/setting/hook'
import { updateSetting } from '@/core/common'
import { useAuralis } from '@/theme/auralis'
import { Action } from '../Home/Auralis/Primitives'
import { immersiveDelaySeconds } from './lyricStyles'

export default function ImmersiveDelayControl() {
  const c = useAuralis()
  const seconds = immersiveDelaySeconds(useSettingValue('ui.immersiveEnterDelay'))
  const [preview, setPreview] = useState<number | null>(null)
  const set = (value: number) => { updateSetting({ 'ui.immersiveEnterDelay': immersiveDelaySeconds(value) }); setPreview(null) }
  return <View style={{ paddingVertical: 12, gap: 8 }}>
    <Text style={{ color: c.muted, fontSize: 16 }}>播放中停止操作后的等待时间</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
      <Action label="减少等待时间 1 秒" icon="remove" disabled={seconds <= 1} onPress={() => { set(seconds - 1) }} />
      <Text accessibilityLiveRegion="polite" style={{ color: c.text, fontSize: 28, fontWeight: '600' }}>{preview ?? seconds} 秒</Text>
      <Action label="增加等待时间 1 秒" icon="add" disabled={seconds >= 30} onPress={() => { set(seconds + 1) }} />
    </View>
    <Slider accessibilityLabel="沉浸歌词等待时间，1 至 30 秒" style={{ height: 48 }} minimumValue={1} maximumValue={30} step={1} value={preview ?? seconds} minimumTrackTintColor={c.gold} maximumTrackTintColor={c.border} thumbTintColor={c.gold} onSlidingStart={setPreview} onValueChange={setPreview} onSlidingComplete={set} />
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.muted }}>1 秒</Text><Text style={{ color: c.muted }}>30 秒</Text></View>
  </View>
}
