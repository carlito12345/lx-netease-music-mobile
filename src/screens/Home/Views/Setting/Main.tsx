import { forwardRef, useContext, useImperativeHandle, useMemo, useState } from 'react'
import { ScrollView } from 'react-native'
import { PlayerClearance } from '@/theme/auralis'

import Basic from './settings/Basic'
import Player from './settings/Player'
import LyricDesktop from './settings/LyricDesktop'
import Search from './settings/Search'
import List from './settings/List'
import Download from './settings/Download'
import Sync from './settings/Sync'
import Backup from './settings/Backup'
import Other from './settings/Other'
import Version from './settings/Version'
import About from './settings/About'
import { SettingSectionTitles } from './components/Section'

export const SETTING_SCREENS = [
  'basic',
  'player',
  'lyric_desktop',
  // 'search',
  'list',
  'download',
  'sync',
  'backup',
  'other',
  'version',
  'about',
] as const

export type SettingScreenIds = (typeof SETTING_SCREENS)[number]

// interface MainProps {
//   onUpdateActiveId: (id: string) => void
// }
export interface MainType {
  setActiveId: (id: SettingScreenIds) => void
}

const Main = forwardRef<MainType, { auralis?: boolean }>(({ auralis }, ref) => {
  const [id, setId] = useState(global.lx.settingActiveId)

  useImperativeHandle(ref, () => ({
    setActiveId(id) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setId(id)
        })
      })
    },
  }))

  const component = useMemo(() => {
    switch (id) {
      case 'player':
        return <Player />
      case 'lyric_desktop':
        return <LyricDesktop />
      case 'search':
        return <Search />
      case 'list':
        return <List />
      case 'download':
        return <Download />
      case 'sync':
        return <Sync />
      case 'backup':
        return <Backup />
      case 'other':
        return <Other />
      case 'version':
        return <Version />
      case 'about':
        return <About />
      case 'basic':
      default:
        return <Basic auralis={auralis} />
    }
  }, [id, auralis])

  return auralis
    ? <SettingSectionTitles.Provider value={id === 'basic' || id === 'player'}>{component}</SettingSectionTitles.Provider>
    : component
})

export default Main

export function AdvancedSettingsPage({ auralis }: { auralis?: boolean }) {
  const playerClearance = useContext(PlayerClearance)
  return (
    <ScrollView
      style={{ flex: 1, marginBottom: playerClearance }}
      contentContainerStyle={{ width: '100%', maxWidth: 1000, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <Main auralis={auralis} />
    </ScrollView>
  )
}
