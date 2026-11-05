import { Platform, StyleSheet, Text, View, requireNativeComponent, useWindowDimensions, type ViewProps } from 'react-native'

interface DepthProps extends ViewProps { text: string, fontSize: number, lineHeight: number, blurRadius: number, textColor: string }
const NativeDepthText = Platform.OS === 'android' ? requireNativeComponent<DepthProps>('LyricDepthText') : null

export default function DepthText({ text, font, lineHeight, color, radius }: { text: string, font: number, lineHeight: number, color: string, radius: number }) {
  const { fontScale } = useWindowDimensions()
  return <View accessible={false} pointerEvents="none">
    <Text style={{ fontSize: font, lineHeight, includeFontPadding: false, color, opacity: NativeDepthText ? 0 : 0.45 }}>{text}</Text>
    {NativeDepthText && <NativeDepthText style={StyleSheet.absoluteFill} text={text} fontSize={font * fontScale} lineHeight={lineHeight * fontScale} textColor={color} blurRadius={radius} />}
  </View>
}
