import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, FlatList, Pressable, ScrollView, Text, View, useWindowDimensions, type TextStyle } from 'react-native'
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated'
import { getLyricLineAtTime, getLyricOffset, useLrcPlay, useLrcSet, type Line } from '@/plugins/lyric'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useSettingValue } from '@/store/setting/hook'
import { play } from '@/core/player/player'
import { useAuralis } from '@/theme/auralis'
import { Glyph, Sheet } from '../Home/Auralis/Primitives'
import { lyricTokens, parseTimedLyrics, type LyricToken, type LyricStyle, type LyricPalette } from './lyricStyles'
import DepthText from './DepthText'
import SceneTransition from '@/components/common/SceneTransition'

const ease = Easing.bezier(0.23, 1, 0.32, 1)

function rippleShadowText(text: string) {
  const phrases = text.split(/[\s，。！？、；：,.!?;:]+/).filter(Boolean)
  const middle = phrases[Math.floor(phrases.length / 2)] ?? ''
  const characters = Array.from(middle)
  const length = /[\u2e80-\u9fff\uac00-\ud7af]/.test(middle) ? 2 : 9
  const start = Math.max(0, Math.floor((characters.length - length) / 2))
  return characters.slice(start, start + length).join('')
}

const Word = memo(({ token, clock, textStyle, color }: { token: LyricToken, clock: SharedValue<number>, textStyle: TextStyle, color: string }) => {
  const [width, setWidth] = useState(0)
  const measuredWidth = useSharedValue(0)
  const wipe = useAnimatedStyle(() => ({ width: measuredWidth.get() * Math.max(0, Math.min(1, (clock.get() - token.start) / Math.max(1, token.end - token.start))) }), [token.start, token.end])
  // Completed tokens own their color independently of the clipped wipe. Android
  // may reuse an unchanged full-width clip when a virtualized row changes text.
  const sung = useAnimatedStyle(() => ({ color: clock.get() >= token.end ? color : textStyle.color }), [token.end, color, textStyle.color])
  return <View accessible={false} style={{ position: 'relative' }}>
    <Animated.Text onLayout={event => { const nextWidth = event.nativeEvent.layout.width; setWidth(nextWidth); measuredWidth.set(nextWidth) }} style={[textStyle, sung]}>{token.text}</Animated.Text>
    {/* Keep one mounted animated width owner across pause/resume. Replacing it
        with a static width resets elapsed tokens without a new animated diff. */}
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' }, wipe]}>
      <Text style={[textStyle, { color, width: width + 1 }]} numberOfLines={1}>{token.text}</Text>
    </Animated.View>
  </View>
})

const Row = memo(({ item, index, active, browsing, tokens, clock, palette: c, style, font, anchorRows, onSelect }: {
  item: Line, index: number, active: number, browsing: boolean, tokens: LyricToken[], clock: SharedValue<number>, palette: LyricPalette,
  style: LyricStyle, font: number, anchorRows: number, onSelect: (line: Line) => void,
}) => {
  const selected = active === index
  const distance = index - active
  const opacity = useSharedValue(1)
  useEffect(() => {
    const value = browsing || selected ? 1 : distance < 0 ? Math.max(0.04, 0.68 - Math.abs(distance) * 0.16) : Math.max(0.04, 0.78 * (1 - Math.max(0, distance - 1) / Math.max(2, anchorRows - 1)))
    opacity.set(() => withTiming(value, { duration: 180, easing: ease }))
  }, [browsing, selected, distance, anchorRows, opacity])
  const fading = useAnimatedStyle(() => ({ opacity: opacity.get() }))
  const centered = style !== 'flow' && style !== 'depth'
  const blurred = style === 'depth' && !browsing && Math.abs(distance) > 1
  const textStyle: TextStyle = { color: c.text, fontSize: font, lineHeight: font * 1.5, fontWeight: selected ? style === 'depth' ? '500' : '700' : '400' }
  return <Animated.View style={fading}>
    <Pressable accessibilityRole="button" accessibilityLabel={item.text} accessibilityHint="选中这句歌词，确认后播放" accessibilityState={{ selected }}
      onPress={() => { onSelect(item) }}
      style={{ minHeight: 48, paddingVertical: style === 'focus' || style === 'cosmos' || style === 'depth' ? 14 : 7, justifyContent: 'center' }}>
      {selected ? <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: centered ? 'center' : 'flex-start' }}>
        {tokens.map((token, tokenIndex) => <Word key={tokenIndex} token={token} clock={clock} color={c.gold} textStyle={textStyle} />)}
      </View> : blurred ? <DepthText text={item.text} font={font} lineHeight={font * 1.5} color={c.text} radius={Math.min(6, Math.abs(distance) * 1.3)} /> : <Text style={[textStyle, { textAlign: centered ? 'center' : 'left' }]}>{item.text}</Text>}
      {item.extendedLyrics?.map((text, extIndex) => <View key={extIndex} style={{ marginTop: 3 }}>{blurred ? <DepthText text={text} font={font * 0.70} lineHeight={font} color={c.muted} radius={Math.min(6, Math.abs(distance) * 1.3)} /> : <Text style={{ color: selected && style === 'depth' ? c.gold : c.muted, textAlign: centered ? 'center' : 'left', fontSize: font * (style === 'depth' ? 0.70 : 0.62), lineHeight: font }}>{text}</Text>}</View>)}
    </Pressable>
  </Animated.View>
})

export default function StageLyrics({ palette, style, reduced, foreground, compact, dragEnabled, onReveal }: {
  palette: LyricPalette, style: LyricStyle, reduced: boolean, foreground: boolean, compact: boolean, dragEnabled: boolean, onReveal: () => void,
}) {
  const theme = useAuralis()
  const lines = useLrcSet()
  const playing = useIsPlay()
  const music = usePlayerMusicInfo()
  const progress = useProgress()
  const playback = useLrcPlay()
  const { width, fontScale } = useWindowDimensions()
  const rate = useSettingValue('player.playbackRate')
  const configuredFont = useSettingValue('playDetail.vertical.style.lrcFontSize') / 10
  const activeLine = playing ? playback.line : getLyricLineAtTime(progress.nowPlayTime * 1000)
  const active = Math.max(0, Math.min(lines.length - 1, activeLine))
  const baseFont = style === 'ripple' ? compact ? 26 : 34 : style === 'depth' ? compact ? 28 : 38 : style === 'focus' || style === 'cosmos' ? compact ? 27 : 36 : compact ? 20 : 28
  const font = baseFont * configuredFont / 20
  const [height, setHeight] = useState(300)
  const [browsing, setBrowsing] = useState(false)
  const [selection, setSelection] = useState<{ musicId: typeof music.id, lines: Line[], line: Line } | null>(null)
  const list = useRef<FlatList<Line>>(null)
  const resume = useRef<ReturnType<typeof setTimeout>>()
  const retry = useRef<ReturnType<typeof setTimeout>>()
  const retries = useRef(0)
  const clock = useSharedValue(progress.nowPlayTime * 1000 + getLyricOffset())
  const timed = useMemo(() => parseTimedLyrics(music.lxlrc), [music.lxlrc])
  const tokens = useMemo(() => lines.map((line, index) => lyricTokens(line.text, line.time, lines[index + 1]?.time ?? Math.max(line.time + 5000, progress.maxPlayTime * 1000), timed)), [lines, timed, progress.maxPlayTime])
  const anchor = style === 'flow' ? 0.30 : style === 'depth' ? 0.32 : style === 'sleeve' || style === 'pet' ? 0.38 : 0.46
  const follow = useCallback((animated = !reduced) => {
    if (lines.length) list.current?.scrollToIndex({ index: active, viewPosition: anchor, animated })
  }, [active, lines.length, anchor, reduced])
  useEffect(() => {
    cancelAnimation(clock)
    const now = progress.nowPlayTime * 1000 + getLyricOffset()
    clock.set(now)
    if (playing && foreground) clock.set(() => withTiming(now + 1250 * rate, { duration: 1250, easing: Easing.linear, reduceMotion: ReduceMotion.Never }))
    return () => { cancelAnimation(clock) }
  }, [clock, progress.nowPlayTime, playing, rate, foreground, lines])
  useEffect(() => {
    retries.current = 0
    if (!browsing) follow()
  }, [follow, browsing, height])
  useEffect(() => () => { clearTimeout(resume.current); clearTimeout(retry.current) }, [])
  useEffect(() => { setBrowsing(false); clearTimeout(resume.current) }, [music.id, dragEnabled])
  useEffect(() => { setSelection(null) }, [music.id, lines, style, foreground])
  const select = useCallback((line: Line) => {
    if (music.id && foreground) setSelection({ musicId: music.id, lines, line })
  }, [music.id, foreground, lines])
  const pending = foreground && selection?.musicId === music.id && selection?.lines === lines ? selection.line : null
  const confirm = <Sheet visible={!!pending} title="从这句播放" onClose={() => { setSelection(null) }}>
    <Text numberOfLines={3} style={{ color: theme.text, fontSize: 19, lineHeight: 28, marginBottom: 16 }}>{pending?.text}</Text>
    <Pressable accessibilityRole="button" onPress={() => {
      setSelection(null)
      if (!pending || AppState.currentState !== 'active' || playerState.musicInfo.id !== selection?.musicId) return
      global.app_event.setProgress(Math.max(0, (pending.time - getLyricOffset()) / 1000))
      if (!playerState.isPlay) play()
      clearTimeout(resume.current)
      setBrowsing(false)
      onReveal()
    }} style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: theme.gold, opacity: pressed ? 0.75 : 1 })}>
      <Glyph name="play-arrow" color={theme.onGold} />
      <Text style={{ color: theme.onGold, fontSize: 17, fontWeight: '700' }}>从这句播放</Text>
    </Pressable>
  </Sheet>
  const restartFollowing = () => {
    clearTimeout(resume.current)
    if (dragEnabled) resume.current = setTimeout(() => { setBrowsing(false) }, 4000)
  }
  if (style === 'ripple') {
    const line = lines[active]
    const shadow = rippleShadowText(line?.text ?? '')
    const shadowLength = Math.max(1, Array.from(shadow).length)
    const shadowFont = Math.min(font * 2.45, font * 13 / shadowLength, width * 0.82 / (fontScale * shadowLength))
    const shadowLineHeight = shadowFont * 1.5
    const shadowHeight = shadowLineHeight * fontScale + 4
    const textStyle: TextStyle = { color: palette.text, fontFamily: 'serif', fontSize: font, lineHeight: font * 1.55, fontWeight: '600' }
    return <View style={{ flex: 1, justifyContent: 'center' }}>
      <SceneTransition sceneKey={`${music.id}-${active}`} duration={180}>
        <ScrollView scrollEnabled={dragEnabled} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 20 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={line?.text ?? (music.id ? '这首歌暂无歌词' : '选择一首歌')} accessibilityHint={line ? '选中这句歌词，确认后播放' : '显示播放控制'} onPress={() => { if (line) select(line); else onReveal() }} style={{ minHeight: 64, justifyContent: 'center' }}>
            <View accessible={false} importantForAccessibility="no-hide-descendants">
              {!!shadow && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: shadowHeight, justifyContent: 'center', transform: [{ translateY: -shadowHeight / 2 + font * fontScale * 0.1 }] }}>
                <DepthText text={shadow} font={shadowFont} lineHeight={shadowLineHeight} color="rgba(0, 0, 0, 0.76)" radius={font * 0.17} align="center" family="serif" />
              </View>}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>{line ? tokens[active].map((token, index) => <Word key={index} token={token} clock={clock} color={palette.gold} textStyle={textStyle} />) : <Text style={[textStyle, { textAlign: 'center' }]}>{music.id ? '此刻，静静听' : '选择一首歌'}</Text>}</View>
            </View>
            {line?.extendedLyrics?.map((text, index) => <Text key={index} style={{ color: palette.muted, fontSize: font * 0.6, lineHeight: font, textAlign: 'center', marginTop: 8 }}>{text}</Text>)}
          </Pressable>
        </ScrollView>
      </SceneTransition>
      {confirm}
    </View>
  }
  return <View style={{ flex: 1, minHeight: 0 }} onLayout={event => { setHeight(event.nativeEvent.layout.height) }}>
    <FlatList ref={list} data={lines} keyExtractor={(_, index) => String(index)} scrollEnabled={dragEnabled} showsVerticalScrollIndicator={false}
      initialNumToRender={18} windowSize={7} removeClippedSubviews={false}
      contentContainerStyle={{ paddingTop: Math.max(0, height * anchor - font), paddingBottom: Math.max(0, height * (1 - anchor) - font) }}
      onScrollBeginDrag={() => { if (dragEnabled) { clearTimeout(resume.current); setSelection(null); setBrowsing(true) } }} onScrollEndDrag={restartFollowing}
      onMomentumScrollBegin={() => { clearTimeout(resume.current) }} onMomentumScrollEnd={restartFollowing}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: Math.max(0, index * averageItemLength), animated: false })
        if (retries.current++ < 2) { clearTimeout(retry.current); retry.current = setTimeout(() => { follow(false) }, 100) }
      }}
      ListEmptyComponent={<View style={{ alignItems: style === 'flow' ? 'flex-start' : 'center', paddingVertical: 20 }}><Text style={{ color: palette.text, fontSize: font, fontWeight: '600' }}>{music.id ? '此刻，静静听' : '选择一首歌'}</Text><Text style={{ color: palette.muted, fontSize: 16, marginTop: 12 }}>{music.id ? '这首歌暂无歌词' : '开始你的音乐时光'}</Text></View>}
      renderItem={({ item, index }) => <Row item={item} index={index} active={active} browsing={browsing} tokens={tokens[index]} clock={clock} palette={palette} style={style} font={font} anchorRows={height * (1 - anchor) / (font * 1.5 + 14)} onSelect={select} />} />
    {confirm}
    {browsing && <Pressable accessibilityRole="button" onPress={() => { clearTimeout(resume.current); setBrowsing(false) }} style={{ position: 'absolute', bottom: 8, alignSelf: 'center', minHeight: 48, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 24, backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1 }}><Text style={{ color: palette.text, fontSize: 15 }}>回到当前歌词</Text></Pressable>}
  </View>
}
