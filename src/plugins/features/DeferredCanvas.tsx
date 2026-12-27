import { forwardRef, type ComponentProps, type ComponentRef } from 'react'
import { View } from 'react-native'
import { Canvas } from '@shopify/react-native-skia'
import { useSceneEffectsReady } from '@/components/common/SceneEffects'

export default forwardRef<ComponentRef<typeof Canvas>, ComponentProps<typeof Canvas>>(function DeferredCanvas(props, ref) {
  return useSceneEffectsReady() ? <Canvas {...props} ref={ref} /> : <View style={props.style} onLayout={props.onLayout} pointerEvents="none" />
})
