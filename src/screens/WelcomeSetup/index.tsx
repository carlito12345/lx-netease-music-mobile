import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, AppState, BackHandler, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme, useWindowDimensions } from 'react-native'
import { Navigation } from 'react-native-navigation'
import PagerView, { type PagerViewOnPageScrollEvent } from 'react-native-pager-view'
import LiquidSurface from '@/components/common/LiquidSurface'
import PlayerGlyph from '@/components/common/PlayerGlyph'
import useInterfaceMotion from '@/components/common/useInterfaceMotion'
import { storageDataPrefix } from '@/config/constant'
import { updateSetting as mergeSetting } from '@/config/setting'
import { updateSetting } from '@/core/common'
import { setTheme } from '@/core/theme'
import { saveDataMultiple } from '@/plugins/storage'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { collectionAppearanceSettings, type AppearanceMode } from '@/theme/appearance'
import { useAuralis } from '@/theme/auralis'
import frostedGlass from '@/theme/frostedGlass.json'
import GlassLights from './GlassLights'
import LayoutPicker from './LayoutPicker'
import PlayerPreview from './PlayerPreview'
import { AppearancePicker, PreferenceToggle, QualityPicker } from './PreferenceControls'
import { requestSetupPermission, setupPermissions, type SetupPermission } from './permissions'

const steps = [
  { id: 'welcome', label: '欢迎', title: '欢迎使用\nLX Music', description: '选择界面风格，再设置权限和播放偏好。' },
  { id: 'layout', label: '风格', title: '选择界面风格', description: '点按卡片，查看首页布局与播放控件。' },
  { id: 'permissions', label: '权限', title: '按需授权', description: '可以直接继续，之后在权限管理里补开。' },
  { id: 'preferences', label: '偏好', title: '播放偏好', description: '选择亮暗色、默认音质和续播方式。' },
] as const
type Step = typeof steps[number]['id']

export default function WelcomeSetup({ componentId, onFinish }: { componentId: string, onFinish: () => Promise<void> }) {
  const current = useAuralis()
  const collection = frostedGlass
  const automatic = useSettingValue('common.isAutoTheme')
  const defaultQuality = useSettingValue('player.playQuality')
  const defaultResume = useSettingValue('player.startupAutoPlay')
  const defaultSimple = useSettingValue('ui.simpleMode')
  const [appearance, setAppearance] = useState<AppearanceMode>(automatic ? 'system' : current.isDark ? 'dark' : 'light')
  const [quality, setQuality] = useState(defaultQuality)
  const [autoResume, setAutoResume] = useState(defaultResume)
  const [simpleMode, setSimpleMode] = useState(defaultSimple)
  const [step, setStep] = useState<Step>('welcome')
  const [status, setStatus] = useState<Record<string, boolean | undefined>>({})
  const [settingsOnly, setSettingsOnly] = useState<Record<string, boolean>>({})
  const [requesting, setRequesting] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [paging, setPaging] = useState(false)
  const [error, setError] = useState('')
  const working = useRef(false)
  const permissionCheck = useRef(0)
  const motion = useInterfaceMotion()
  const pager = useRef<PagerView>(null)
  const pagePosition = useRef(new Animated.Value(0)).current
  const drift = useRef(new Animated.Value(0)).current
  const light = useMemo(() => ({ page: pagePosition, drift, lastPage: steps.length - 1 }), [pagePosition, drift])
  const onPageScroll = useCallback(({ nativeEvent: { position, offset } }: PagerViewOnPageScrollEvent) => {
    pagePosition.setValue(position + offset)
  }, [pagePosition])
  const colorScheme = useColorScheme()
  const { width, height, fontScale } = useWindowDimensions()
  const wide = width >= 680 && width > height && fontScale <= 1.35
  const compact = height < 520
  const compactPreferences = wide && compact
  const stepIndex = steps.findIndex(item => item.id === step)
  const dark = appearance === 'system' ? colorScheme === 'dark' : appearance === 'dark'
  const palette = collection[dark ? 'dark' : 'light']
  const actionFill = dark ? palette.gold : palette.glow
  const actionInk = dark ? palette.onGold : palette.text
  const panelTint = palette.surface + 'ad'
  const panelRim = dark ? palette.gold + '9a' : palette.surface
  const maxWidth = wide ? 964 : 532

  const refreshPermissions = useCallback(async () => {
    const revision = ++permissionCheck.current
    const entries = await Promise.all(setupPermissions.map(async item => [
      item.id, await item.check().catch(() => undefined),
    ] as const))
    if (revision === permissionCheck.current) setStatus(Object.fromEntries(entries))
  }, [])

  useEffect(() => {
    void refreshPermissions()
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshPermissions()
    })
    return () => {
      permissionCheck.current++
      subscription.remove()
    }
  }, [refreshPermissions])

  useEffect(() => {
    Navigation.mergeOptions(componentId, {
      statusBar: { style: dark ? 'light' : 'dark', backgroundColor: palette.background },
      navigationBar: { backgroundColor: palette.background },
    })
  }, [componentId, dark, palette.background])

  const moveTo = useCallback((next: Step) => {
    if (working.current || next === step) return
    const index = steps.findIndex(item => item.id === next)
    setError('')
    if (motion) pager.current?.setPage(index)
    else pager.current?.setPageWithoutAnimation(index)
  }, [motion, step])

  useEffect(() => {
    if (!motion) return
    const ambience = Animated.loop(Animated.timing(drift, {
      toValue: 1, duration: 15000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }))
    ambience.start()
    return () => ambience.stop()
  }, [drift, motion])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (working.current || paging) return true
      if (stepIndex === 0) return false
      moveTo(steps[stepIndex - 1].id)
      return true
    })
    return () => subscription.remove()
  }, [moveTo, paging, stepIndex])

  const openPermission = async (item: SetupPermission) => {
    if (working.current) return
    working.current = true
    setRequesting(item.id)
    setError('')
    try {
      if (await requestSetupPermission(item, settingsOnly[item.id] ?? false)) {
        setSettingsOnly(previous => ({ ...previous, [item.id]: true }))
      }
      await refreshPermissions()
    } catch {
      setError('暂时无法打开权限设置，可稍后在系统设置中调整。')
    } finally {
      working.current = false
      setRequesting(null)
    }
  }

  const finish = async (usePreferences: boolean) => {
    if (working.current) return
    working.current = true
    setSaving(true)
    setError('')
    try {
      const preferences = {
        ...collectionAppearanceSettings(collection, appearance),
        'player.playQuality': quality,
        'player.startupAutoPlay': autoResume,
        'ui.simpleMode': simpleMode,
      }
      // Permission choices in this flow replace the old first-play reminders.
      await saveDataMultiple([
        [storageDataPrefix.setting, usePreferences ? mergeSetting(preferences).setting : settingState.setting],
        [storageDataPrefix.welcomeSetupPending, false],
        [storageDataPrefix.notificationTipEnable, '1'],
        [storageDataPrefix.ignoringBatteryOptimizationTipEnable, '1'],
      ])
      if (usePreferences) {
        updateSetting(preferences)
        setTheme(preferences['theme.id'])
      }
      await onFinish()
    } catch {
      working.current = false
      setSaving(false)
      setError('暂时无法完成设置，请重试。')
    }
  }

  const busy = saving || requesting != null || paging
  const primaryLabel = step === 'welcome' ? '开始设置' : step === 'preferences' ? '完成设置' : '继续'
  const showcaseHeight = wide
    ? Math.min(348, Math.max(212, height - 168))
    : compact ? 228 : Math.min(346, Math.max(253, width - 48))

  return <View style={[styles.root, { backgroundColor: palette.background }]}>
    <GlassLights palette={palette} motion={light} dark={dark} />
    <View style={[styles.header, { maxWidth }]}>
      <View importantForAccessibility="no-hide-descendants" style={[styles.appMark, { backgroundColor: actionFill }]}>
        <Text style={[styles.appMarkText, { color: actionInk }]}>LX</Text>
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="设置步骤" style={styles.steps}>
        {steps.map((item, index) => <Pressable key={item.id} accessibilityRole="tab" disabled={busy}
          accessibilityState={{ selected: stepIndex === index, disabled: busy }}
          onPress={() => { moveTo(item.id) }} android_ripple={{ color: palette.raised, borderless: false }}
          style={styles.step}>
          <Text style={[styles.stepLabel, { color: stepIndex === index ? palette.gold : palette.muted }]}>{item.label}</Text>
          <Animated.View style={[styles.stepBar, { backgroundColor: palette.gold, opacity: motion
            ? light.page.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: [0.24, 1, 0.24], extrapolate: 'clamp' })
            : stepIndex === index ? 1 : 0.24 }]} />
        </Pressable>)}
      </View>
    </View>

    <PagerView ref={pager} style={styles.pager} initialPage={0} overScrollMode="never"
      scrollEnabled={motion && !saving && requesting == null}
      onPageScroll={motion ? onPageScroll : undefined}
      onPageScrollStateChanged={event => { setPaging(event.nativeEvent.pageScrollState !== 'idle') }}
      onPageSelected={event => {
        const selected = steps[event.nativeEvent.position]
        if (!selected) return
        setError('')
        setStep(selected.id)
      }}>
      {steps.map((page, index) => <View key={page.id} collapsable={false} style={styles.pagerFrame}
        importantForAccessibility={stepIndex === index ? 'auto' : 'no-hide-descendants'}>
      <ScrollView contentContainerStyle={[styles.scroll, (wide || page.id === 'permissions') && styles.centeredScroll, compact && styles.compactScroll]}>
      <View style={[styles.page, { maxWidth }, wide && styles.widePage]}>
        <View style={[styles.leading, wide && styles.wideLeading]}>
          <Text accessibilityRole="header" style={[
            page.id === 'welcome' ? styles.welcomeTitle : styles.title,
            { color: palette.text },
          ]}>{page.title}</Text>
          <Text style={[styles.intro, { color: palette.muted }]}>{page.description}</Text>
          {(page.id === 'preferences' || page.id === 'layout' && wide) && <View style={styles.preview}>
            <PlayerPreview palette={palette} dark={dark} height={wide ? 200 : undefined} simple={simpleMode} active={index === stepIndex} light={light} />
          </View>}
        </View>

        <View style={[styles.body, wide && styles.wideBody]}>
          {page.id === 'welcome' && <PlayerPreview palette={palette} dark={dark} height={showcaseHeight} active={index === stepIndex} light={light} />}
          {page.id === 'layout' && <>
            <LayoutPicker simple={simpleMode} onChange={setSimpleMode} palette={palette} disabled={busy} />
            {!wide && <View style={styles.preview}>
              <PlayerPreview palette={palette} dark={dark} simple={simpleMode} active={index === stepIndex} light={light} />
            </View>}
          </>}
          {page.id === 'permissions' && <View style={styles.permissions}>
            {setupPermissions.map(item => {
              const enabled = status[item.id] === true
              return <View key={item.id} style={[styles.permissionRow, {
                backgroundColor: panelTint, borderColor: palette.border, borderTopColor: panelRim,
              }]}>
                <View style={[styles.permissionIcon, { backgroundColor: palette.raised }]} importantForAccessibility="no-hide-descendants">
                  <PlayerGlyph name={item.icon} size={23} color={palette.gold} />
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, { color: palette.text }]}>{item.title}</Text>
                  <Text style={[styles.detail, { color: palette.muted }]}>{item.description}</Text>
                </View>
                {enabled
                  ? <View style={styles.permissionStatus}>
                    <View importantForAccessibility="no-hide-descendants"><PlayerGlyph name="check" size={15} color={palette.gold} /></View>
                    <Text style={[styles.actionText, { color: palette.gold }]}>{item.id === 'battery' ? '已放宽' : '已开启'}</Text>
                  </View>
                  : <Pressable accessibilityRole="button" accessibilityLabel={'设置' + item.title} disabled={busy}
                    accessibilityState={{ disabled: busy }} onPress={() => { void openPermission(item) }}
                    style={({ pressed }) => [styles.permissionAction, { backgroundColor: palette.raised, opacity: pressed || busy ? 0.65 : 1 }]}>
                    <Text style={[styles.actionText, { color: palette.gold }]}>
                      {requesting === item.id ? '等待中' : item.runtime && !settingsOnly[item.id] ? '授权' : '设置'}
                    </Text>
                  </Pressable>}
              </View>
            })}
          </View>}
          {page.id === 'preferences' && <View pointerEvents={saving ? 'none' : 'auto'} importantForAccessibility={saving ? 'no-hide-descendants' : 'auto'}
            style={[styles.preferences, { backgroundColor: panelTint, borderColor: palette.border, borderTopColor: panelRim }]}>
            <AppearancePicker value={appearance} onChange={setAppearance} palette={palette} compact={compactPreferences} />
            <QualityPicker value={quality} onChange={setQuality} palette={palette} compact={compactPreferences} />
            <PreferenceToggle title="启动后自动续播" description="从上次停下的位置继续播放。" value={autoResume}
              onChange={setAutoResume} palette={palette} compact={compactPreferences} disabled={saving} />
          </View>}
        </View>
      </View>
      </ScrollView>
      </View>)}
    </PagerView>

    <View style={[styles.footer, { backgroundColor: Platform.OS === 'android' ? 'transparent' : panelTint, borderColor: palette.border }]}>
      <LiquidSurface palette={{ ...palette, material: collection.material, isDark: dark }} radius={0} />
      <View style={[styles.footerContent, { maxWidth }]}>
        {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: palette.text }]}>{error}</Text> : null}
        <View style={[styles.footerActions, wide && styles.wideFooterActions]}>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
            onPress={() => { if (stepIndex === 0) void finish(false); else moveTo(steps[stepIndex - 1].id) }}
            style={({ pressed }) => [styles.secondary, stepIndex > 0 && { borderColor: palette.border, borderWidth: 1 },
              { opacity: pressed || busy ? 0.6 : 1 }]}>
            <Text style={[styles.actionText, { color: palette.muted }]}>{stepIndex === 0 ? '稍后设置' : '返回'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
            onPress={() => { if (stepIndex < steps.length - 1) moveTo(steps[stepIndex + 1].id); else void finish(true) }}
            style={({ pressed }) => [styles.primary, wide && styles.widePrimary, {
              backgroundColor: actionFill, opacity: pressed || busy ? 0.68 : 1,
            }]}>
            <Text style={[styles.primaryText, { color: actionInk }]}>{saving ? '正在保存…' : primaryLabel}</Text>
            {!saving && <View importantForAccessibility="no-hide-descendants">
              <PlayerGlyph name={step === 'preferences' ? 'check' : 'arrow-forward'} color={actionInk} size={19} />
            </View>}
          </Pressable>
        </View>
      </View>
    </View>
  </View>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', alignSelf: 'center', paddingHorizontal: 22, paddingVertical: 10, gap: 15 },
  appMark: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  appMarkText: { fontSize: 16, fontWeight: '900', letterSpacing: -0.8 },
  steps: { flexDirection: 'row', flexShrink: 1, gap: 9 },
  step: { gap: 5, alignItems: 'center', justifyContent: 'center', minWidth: 44, minHeight: 44, flexShrink: 1, borderRadius: 10 },
  stepLabel: { fontSize: 12, fontWeight: '600' },
  stepBar: { height: 3, width: '100%', borderRadius: 2 },
  pager: { flex: 1 },
  pagerFrame: { width: '100%', height: '100%' },
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 18 },
  centeredScroll: { justifyContent: 'center' },
  compactScroll: { paddingTop: 8, paddingBottom: 10 },
  page: { width: '100%', gap: 17 },
  widePage: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  leading: { gap: 8 },
  wideLeading: { width: '41%' },
  welcomeTitle: { fontSize: 40, lineHeight: 45, fontWeight: '800', letterSpacing: -0.6 },
  title: { fontSize: 33, lineHeight: 40, fontWeight: '700' },
  intro: { fontSize: 14, lineHeight: 21 },
  body: { minWidth: 0 },
  wideBody: { flex: 1 },
  preview: { marginTop: 7 },
  permissions: { gap: 10 },
  permissionRow: {
    minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 19,
    borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11,
  },
  permissionIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  permissionAction: { minWidth: 54, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  permissionStatus: { flexDirection: 'row', flexShrink: 1, alignItems: 'center', gap: 2 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 19 },
  preferences: { paddingHorizontal: 12, borderWidth: 1, borderRadius: 21 },
  footer: { paddingHorizontal: 22, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  footerContent: { width: '100%', gap: 5 },
  footerActions: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  wideFooterActions: { justifyContent: 'flex-end' },
  secondary: { minHeight: 50, paddingHorizontal: 14, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  primary: { flex: 1, minHeight: 51, flexDirection: 'row', gap: 7, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  widePrimary: { flexGrow: 0, minWidth: 168 },
  actionText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  primaryText: { fontSize: 15, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  error: { fontSize: 13, lineHeight: 18 },
})
