import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { enterLicensedApp, requestLicense, type License } from './client'

const details: Record<License['state'], [string, string]> = {
  unbound: ['激活这台车机', '允许 LX-N 读取车辆 VIN 并提交加密校验。首次绑定成功后，全部功能免费开放 72 小时。'],
  trial: ['全功能体验已开启', '体验结束后可购买永久授权，继续使用这台车机上的全部功能。'],
  paid: ['永久授权已生效', '此车机已解锁 LX-N Music 的全部功能。'],
  expired: ['72 小时体验已结束', '请在商城生成订单并使用微信付款。管理员登记到账后，车机会同步永久授权。'],
  conflict: ['车机无法绑定', '此 VIN 已绑定另一台设备，或当前设备已绑定其他车辆。请联系授权管理员。'],
  vin_unavailable: ['暂未读取到车辆 VIN', '请在支持 VIN 读取的车机上启动应用，等车辆服务就绪后重试。'],
  network_error: ['暂时连不上授权服务', '请检查车机网络，再刷新授权。'],
  unavailable: ['授权服务暂不可用', '请稍后重试。'],
}

export function ActivationContent({ locked = false }: { locked?: boolean }) {
  const [license, setLicense] = useState<License>()
  const [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState('')
  const pending = useRef(false)
  const refresh = useCallback(async (operation: 'bind' | 'status' | 'checkout', launch = false) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setNotice('')
    try {
      const next = await requestLicense(operation)
      setLicense(next)
      if (operation === 'checkout') {
        if (next.checkoutUrl) {
          try { await Linking.openURL(next.checkoutUrl) }
          catch { setNotice('车机无法打开浏览器，请安装浏览器后重试。') }
        } else if (next.state === 'trial' || next.state === 'expired') {
          setNotice('商城暂时无法打开，请稍后重试。')
        }
      }
      if (locked && (next.state === 'paid' || launch && next.state === 'trial')) await enterLicensedApp()
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [locked])

  useEffect(() => {
    void refresh('status', true)
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh('status')
    })
    return () => { resume.remove() }
  }, [refresh])

  useEffect(() => {
    if (license?.state !== 'expired') return
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh('status')
    }, 15000)
    return () => { clearInterval(timer) }
  }, [license?.state, refresh])

  const state = license?.state
  const [title, subtitle] = state ? details[state] : ['正在检查车机授权', '正在读取已绑定设备的授权状态。']
  const price = license?.priceFen == null ? '' : ' · ¥' + (license.priceFen / 100).toFixed(2)
  const isTrial = state === 'trial'
  const canBuy = license?.shopAvailable && (isTrial || state === 'expired')
  return <View style={s.panel}>
    <View style={s.badge}><MaterialIcons name="directions-car" color="#e8b94f" size={30} accessible={false} /></View>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.detail}>{subtitle}</Text>
    {license?.vinLastFour != null && <View style={s.metadata}>
      <Text style={s.detail}>VIN 尾号</Text>
      <Text style={s.value}>{license.vinLastFour}</Text>
    </View>}
    {isTrial && license?.trialEnds != null && <View style={s.metadata}>
      <Text style={s.detail}>体验截止</Text>
      <Text style={s.value}>{new Date(license.trialEnds * 1000).toLocaleString()}</Text>
    </View>}
    {state === 'unbound' && <Button label="同意并开始体验" primary busy={busy} onPress={() => { void refresh('bind') }} />}
    {locked && isTrial && <Button label="进入 LX-N Music" primary busy={busy} onPress={() => { void enterLicensedApp() }} />}
    {canBuy && <Button label={'打开商城' + price} primary={!isTrial || !locked} busy={busy} onPress={() => { void refresh('checkout') }} />}
    {state && state !== 'unbound' && state !== 'paid' && <Button label="刷新授权" busy={busy} onPress={() => {
      void refresh(state === 'vin_unavailable' || state === 'network_error' ? 'bind' : 'status')
    }} />}
    {notice !== '' && <Text accessibilityLiveRegion="polite" style={s.detail}>{notice}</Text>}
  </View>
}

function Button({ label, onPress, busy, primary }: { label: string, onPress: () => void, busy: boolean, primary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onPress}
    style={({ pressed }) => [s.button, primary && s.primary, { opacity: busy ? 0.55 : pressed ? 0.75 : 1 }]}>
    <Text style={[s.buttonText, primary && s.primaryText]}>{label}</Text>
  </Pressable>
}

export default function ActivationScreen() {
  return <ScrollView style={s.screen} contentContainerStyle={s.layout}>
    <View style={s.wrap}>
      <Text style={s.brand}>LX-N Music  ·  车机授权</Text>
      <ActivationContent locked />
    </View>
  </ScrollView>
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#080d13' },
  layout: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 30 },
  wrap: { width: '100%', maxWidth: 550 },
  brand: { color: '#e8b94f', fontSize: 17, fontWeight: '700', marginBottom: 18 },
  panel: { backgroundColor: '#101925', borderRadius: 24, borderWidth: 1, borderColor: '#273242', padding: 22, gap: 14 },
  badge: { height: 58, width: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#162130' },
  title: { color: '#f3f5f8', fontSize: 32, fontWeight: '700' },
  detail: { color: '#a0adbf', fontSize: 17, lineHeight: 25 },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, borderColor: '#273242', paddingVertical: 10 },
  value: { color: '#f3f5f8', fontSize: 17, fontWeight: '600' },
  button: { minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: '#162130', padding: 12, borderRadius: 14 },
  primary: { backgroundColor: '#e8b94f' },
  buttonText: { color: '#f3f5f8', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  primaryText: { color: '#17130a' },
})
