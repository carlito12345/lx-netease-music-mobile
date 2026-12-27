import { Platform, StyleSheet, Text, View, requireNativeComponent, useWindowDimensions, type ViewProps } from 'react-native'

interface DepthProps extends ViewProps {
  text: string, fontSize: number, lineHeight: number, blurRadius: number, textColor: string, textAlign?: string, fontFamily?: string,
  fontWeight?: number, ink?: boolean, inkProgress?: number, inkColors?: number[], inkBaseColor?: string, inkGlow?: boolean,
}
export const NativeDepthText = Platform.OS === 'android' ? requireNativeComponent<DepthProps>('LyricDepthText') : null

export default function DepthText({ text, font, lineHeight, color, radius, align = 'left', family = 'sans-serif' }: { text: string, font: number, lineHeight: number, color: string, radius: number, align?: 'left' | 'center', family?: string }) {
  const { fontScale } = useWindowDimensions()
  return <View accessible={false} pointerEvents="none">
    <Text style={{ fontSize: font, lineHeight, includeFontPadding: false, color, textAlign: align, fontFamily: family, opacity: NativeDepthText ? 0 : 0.15 }}>{text}</Text>
    {NativeDepthText && <NativeDepthText style={StyleSheet.absoluteFill} text={text} fontSize={font * fontScale} lineHeight={lineHeight * fontScale} textColor={color} blurRadius={radius} textAlign={align} fontFamily={family} />}
  </View>
}
