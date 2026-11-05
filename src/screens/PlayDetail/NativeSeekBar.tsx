import type { HostComponent } from 'react-native'
import type { NativeProps } from '@react-native-community/slider/src/RNCSliderNativeComponent'

// Use the package's single runtime registration; the public wrapper sizes its
// container rather than Android's actual SeekBar. Both players give this 48 dp.
export default require('@react-native-community/slider/dist/RNCSliderNativeComponent').default as HostComponent<NativeProps>
