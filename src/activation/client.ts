import { AppState, NativeEventEmitter, NativeModules } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { ACTIVATION_SCREEN } from '@/navigation/screenNames'

export type License = {
  state: 'unbound' | 'trial' | 'paid' | 'expired' | 'conflict' | 'vin_unavailable' | 'network_error' | 'unavailable'
  vinLastFour?: string
  trialEnds?: number
  priceFen?: number
  shopAvailable?: boolean
  checkoutUrl?: string
}

const nativeActivation = NativeModules.VinActivation as undefined | {
  enabled: boolean
  request: (operation: 'bind' | 'status' | 'checkout') => Promise<License>
  isAllowed: () => Promise<boolean>
  addListener: (name: string) => void
  removeListeners: (count: number) => void
}

export const activationEnabled = nativeActivation?.enabled === true
export const requestLicense = async (operation: 'bind' | 'status' | 'checkout'): Promise<License> => {
  try {
    if (nativeActivation?.enabled) return await nativeActivation.request(operation)
  } catch {}
  return { state: 'unavailable' }
}

let launchApp: (() => Promise<void>) | undefined
let entering = false
export async function enterLicensedApp() {
  if (entering || !launchApp || !nativeActivation || !await nativeActivation.isAllowed()) return false
  if (entering) return false
  entering = true
  let checking = false
  let closing = false
  const enforce = async () => {
    if (closing || await nativeActivation.isAllowed()) return
    if (closing) return
    closing = true
    const { exitApp } = await import('@/core/common')
    exitApp('VIN authorization expired')
  }
  const refresh = async () => {
    if (checking || closing || AppState.currentState !== 'active') return
    checking = true
    try {
      await requestLicense('status')
      await enforce()
    } finally {
      checking = false
    }
  }
  new NativeEventEmitter(nativeActivation).addListener('lxVinLeaseExpired', () => {
    if (AppState.currentState === 'active') void refresh()
    else void enforce()
  })
  AppState.addEventListener('change', value => {
    if (value === 'active') void refresh()
  })
  setInterval(() => { void refresh() }, 60000)
  await launchApp()
  return true
}

export async function gateLaunch(launch: () => Promise<void>) {
  if (!activationEnabled) return launch()
  if (launchApp) return
  launchApp = launch
  if (await enterLicensedApp()) return
  await Navigation.setRoot({
    root: {
      component: {
        name: ACTIVATION_SCREEN,
        options: {
          topBar: { visible: false },
          statusBar: { drawBehind: false, style: 'light', backgroundColor: '#080d13' },
          navigationBar: { backgroundColor: '#080d13' },
          layout: { componentBackgroundColor: '#080d13' },
        },
      },
    },
  })
}
