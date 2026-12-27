import { useSyncExternalStore } from 'react'

export type DecorationPage = 'themes' | 'lyrics' | 'fonts' | 'visuals' | 'functions'
let state = { visible: false, page: 'themes' as DecorationPage, plugin: '', serial: 0 }
const listeners = new Set<() => void>()
const publish = () => listeners.forEach(listener => { listener() })
export function openDecorationCenter(page: DecorationPage = 'themes', plugin = '') { state = { visible: true, page, plugin, serial: state.serial + 1 }; publish() }
export function closeDecorationCenter() { state = { ...state, visible: false }; publish() }
export const useDecorationNavigation = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => state, () => state)
