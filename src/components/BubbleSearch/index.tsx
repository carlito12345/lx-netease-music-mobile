import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { useAuralis } from '@/theme/auralis'
import { Glyph } from '@/screens/Home/Auralis/Primitives'

export interface BubbleSearchProps extends TextInputProps {
  height?: number
  onClearText?: () => void
  onVoicePress?: () => void
  voiceListening?: boolean
  onSubmit?: (text: string) => void
}
export interface BubbleSearchType {
  focus: () => void
  blur: () => void
  setText: (text: string) => void
  clear: () => void
}
export default forwardRef<BubbleSearchType, BubbleSearchProps>(function SearchField({
  height = 54, value, defaultValue = '', onClearText, onVoicePress, voiceListening = false,
  onSubmit, onChangeText, onSubmitEditing, onFocus, onBlur, style, ...props
}, ref) {
  const c = useAuralis()
  const input = useRef<TextInput>(null)
  const [internal, setInternal] = useState(defaultValue)
  const [focused, setFocused] = useState(false)
  const text = value ?? internal
  const change = (next: string) => { setInternal(next); onChangeText?.(next) }
  const clear = () => { change(''); onClearText?.() }
  useImperativeHandle(ref, () => ({
    focus: () => { input.current?.focus() }, blur: () => { input.current?.blur() },
    setText: change, clear,
  }))
  return <View style={[s.container, { minHeight: Math.max(48, height), backgroundColor: c.surface, borderColor: focused ? c.gold : c.border }]}>
    <Glyph name="search" size={24} color={c.muted} />
    <TextInput {...props} ref={input} accessibilityLabel={props.accessibilityLabel ?? '搜索音乐'} value={text} onChangeText={change} returnKeyType="search" placeholderTextColor={c.muted} selectionColor={c.gold}
      onFocus={event => { setFocused(true); onFocus?.(event) }} onBlur={event => { setFocused(false); onBlur?.(event) }}
      onSubmitEditing={event => { onSubmit?.(event.nativeEvent.text); onSubmitEditing?.(event) }}
      style={[s.input, { color: c.text }, style]} />
    {!!text && <Pressable accessibilityRole="button" accessibilityLabel="清空搜索" onPress={clear} style={s.button}><Glyph name="close" size={22} color={c.muted} /></Pressable>}
    {onVoicePress && <Pressable accessibilityRole="button" accessibilityLabel={voiceListening ? '停止语音搜索' : '语音搜索'} onPress={onVoicePress} style={s.button}><Glyph name="mic" color={voiceListening ? c.gold : c.muted} /></Pressable>}
  </View>
})
const s = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, borderRadius: 16, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 10, fontSize: 18 },
  button: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
})
