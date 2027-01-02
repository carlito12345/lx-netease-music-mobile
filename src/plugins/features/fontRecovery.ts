import { useEffect, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { ensurePlugin, installedPlugin, pluginSnapshot, subscribePlugins } from './index'
import { versionCode } from '../../../package.json'

const RETRY_DELAYS = [0, 5_000, 20_000]
const NEW_VISIT_COOLDOWN = 60_000

type RestoreRun = {
  users: number
  failures: number
  retryAt: number
  timer?: ReturnType<typeof setTimeout>
  pending?: Promise<void>
}

const runs = new Map<string, RestoreRun>()

function eligible(id: string) {
  return Platform.OS === 'android' && !!id && !installedPlugin(id) &&
    pluginSnapshot().catalog.some(row => row.id === id && row.kind === 'font' &&
      row.directFont && !row.localOnly && row.minHost <= versionCode)
}

function schedule(id: string, run: RestoreRun) {
  if (run.users === 0 || run.timer !== undefined || run.pending || run.failures >= RETRY_DELAYS.length || !eligible(id)) return
  run.timer = setTimeout(() => {
    run.timer = undefined
    if (run.users === 0 || !eligible(id)) return
    run.pending = ensurePlugin(id)
    void run.pending.then(() => {
      if (runs.get(id) === run) runs.delete(id)
    }, () => {
      run.failures++
      run.retryAt = performance.now() + (RETRY_DELAYS[run.failures] ?? NEW_VISIT_COOLDOWN)
    }).finally(() => {
      run.pending = undefined
      if (runs.get(id) === run) schedule(id, run)
    })
  }, Math.max(0, run.retryAt - performance.now()))
}

/** Automatic recovery installs only the saved resource. Selection remains with the settings owner. */
export function observeMissingLyricFont(id: string) {
  if (!eligible(id)) return () => {}
  const run = runs.get(id) ?? { users: 0, failures: 0, retryAt: 0 }
  if (run.users === 0 && run.failures >= RETRY_DELAYS.length && performance.now() >= run.retryAt) run.failures = 0
  runs.set(id, run)
  run.users++
  schedule(id, run)
  return () => {
    run.users--
    if (!run.users && run.timer !== undefined) {
      clearTimeout(run.timer)
      run.timer = undefined
    }
    if (!run.users && !run.pending && run.failures === 0 && runs.get(id) === run) runs.delete(id)
  }
}

export function useMissingLyricFontRecovery(id: string) {
  const canRecover = useSyncExternalStore(subscribePlugins, () => eligible(id), () => false)
  useEffect(() => {
    if (canRecover) return observeMissingLyricFont(id)
  }, [id, canRecover])
}
