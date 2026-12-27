import { useEffect, useRef, useState } from 'react'
import Clipboard from '@react-native-clipboard/clipboard'
import Svg, { Path } from 'react-native-svg'
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { useAuralis } from '@/theme/auralis'
import { Choice, Glyph } from './Primitives'

const AnimatedPath = Animated.createAnimatedComponent(Path)
export default function CopyChoice({ label, text }: { label: string, text: string }) {
  const c = useAuralis(), motion = useInterfaceMotion()
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  const generation = useRef(0), pending = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const stroke = useSharedValue(22)
  useEffect(() => { stroke.value = copied ? motion ? withTiming(0, { duration: 180, easing: Easing.bezier(0.23, 1, 0.32, 1) }) : 0 : 22 }, [copied, motion, stroke])
  useEffect(() => () => { generation.current++; clearTimeout(timer.current) }, [])
  const props = useAnimatedProps(() => ({ strokeDashoffset: stroke.value }))
  const copy = async () => {
    if (pending.current) return
    const current = ++generation.current
    pending.current = true
    try {
      Clipboard.setString(text)
      if (await Clipboard.getString() !== text) throw new Error('Clipboard write failed')
      if (current !== generation.current) return
      setCopied(true); setError(false); clearTimeout(timer.current)
      timer.current = setTimeout(() => { setCopied(false) }, 1800)
    } catch { if (current === generation.current) { setCopied(false); setError(true) } }
    finally { pending.current = false }
  }
  return <Choice label={copied ? '已复制' : error ? '复制失败，点击重试' : label} onPress={() => { void copy() }}
    trailing={copied ? <Svg accessible={false} width={24} height={24} viewBox="0 0 24 24"><AnimatedPath animatedProps={props} d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke={c.gold} strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="22 22" /></Svg> : <Glyph name="content-copy" />} />
}
