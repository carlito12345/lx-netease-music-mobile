import { Platform, StyleSheet, View, type HostComponent } from 'react-native'
import type { NativeProps } from '@react-native-community/slider/src/RNCSliderNativeComponent'

// Use the package's single runtime registration; the public wrapper sizes its
// container rather than Android's actual SeekBar. Both players give this 48 dp.
const Slider = require('@react-native-community/slider/dist/RNCSliderNativeComponent').default as HostComponent<NativeProps>

export default function NativeSeekBar({ style, maximumTrackTintColor, ...props }: NativeProps) {
  if (Platform.OS !== 'android' || !maximumTrackTintColor) {
    return <Slider {...props} style={style} maximumTrackTintColor={maximumTrackTintColor} />
  }
  return <View style={style}>
    {/* Android's tinted inactive drawable keeps its original, very low alpha. */}
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants"
      style={[styles.track, { backgroundColor: maximumTrackTintColor, opacity: props.disabled ? 0.35 : 0.8 }]} />
    <Slider {...props} style={StyleSheet.absoluteFill} maximumTrackTintColor="transparent" />
  </View>
}

const styles = StyleSheet.create({
  track: { position: 'absolute', left: 16, right: 16, top: '50%', height: 2, marginTop: -1, borderRadius: 1 },
})
