import { useEffect, useRef } from 'react'
import { Animated, Easing, Image as RNImage, Pressable } from 'react-native'
import Image from '@/components/common/Image'
import RecordArtwork from '../Home/Auralis/RecordArtwork'
import { useAuralis } from '@/theme/auralis'

export default function ImmersiveArtwork({ size, pic, record, playing, reduced, onPress }: { size: number, pic: string | null | undefined, record: boolean, playing: boolean, reduced: boolean, onPress?: () => void }) {
  const c = useAuralis()
  const angle = useRef(new Animated.Value(0)).current
  const rotation = useRef(0)
  useEffect(() => {
    if (!record || !playing || reduced) return
    let animation: Animated.CompositeAnimation
    let disposed = false
    const rotate = () => {
      angle.setValue(rotation.current)
      animation = Animated.timing(angle, { toValue: 1, duration: (1 - rotation.current) * 24000, easing: Easing.linear, useNativeDriver: true })
      animation.start(({ finished }) => { if (finished && !disposed) { rotation.current = 0; rotate() } })
    }
    rotate()
    return () => { disposed = true; animation?.stop(); angle.stopAnimation(value => { rotation.current = value % 1 }) }
  }, [record, playing, reduced, angle])
  const metal = record && c.material === 'metal'
  const frame = record && c.material === 'ceramic'
  const discSize = frame ? size * 0.70 : size
  return <Pressable accessible={!!onPress} accessibilityRole="button" accessibilityLabel="切换歌词优先布局" onPress={onPress} disabled={!onPress} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View style={[{ width: discSize, height: discSize, transform: [{ rotate: record ? angle.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) : '0deg' }] }, frame && { position: 'absolute', left: size * 0.064, top: size * 0.144 }]}>
      {metal ? <RNImage source={require('@/resources/themes/metal-disc.png')} resizeMode="contain" style={{ width: discSize, height: discSize }} /> : record ? <><RecordArtwork size={discSize} />{pic && <Image url={pic} style={{ position: 'absolute', width: discSize * 0.39, height: discSize * 0.39, left: discSize * 0.305, top: discSize * 0.305, borderRadius: discSize }} />}</> : pic ? <Image url={pic} style={{ width: discSize, height: discSize, borderRadius: Math.min(18, c.radius), backgroundColor: c.surface }} /> : <RecordArtwork size={discSize} square />}
      {metal && pic && <Image url={pic} style={{ position: 'absolute', width: discSize * 0.24, height: discSize * 0.24, left: discSize * 0.38, top: discSize * 0.38, borderRadius: discSize }} />}
    </Animated.View>
    {frame && <RNImage source={require('@/resources/themes/ceramic-plinth.png')} resizeMode="contain" style={{ position: 'absolute', width: size, height: size }} />}
  </Pressable>
}
