import settingState from '@/store/setting/state'

export const managedMusicSources = ['wy', 'qishui', 'tx', 'kg', 'kw', 'mg', 'git', 'bodian'] as const
type ManagedMusicSource = typeof managedMusicSources[number]

export function isMusicSourceEnabled(source: string, disabled = settingState.setting['common.disabledMusicSources']) {
  return !disabled.split(',').includes(source)
}

export function withMusicSourceEnabled(source: ManagedMusicSource, enabled: boolean) {
  return managedMusicSources.filter(id => id === source ? !enabled : !isMusicSourceEnabled(id)).join(',')
}
