import initPlayer from './player'
import initPlayInfo from './playInfo'
import initPlayStatus from './playStatus'
import initPlayerEvent from './playerEvent'
import initWatchList from './watchList'
import initPlayProgress from './playProgress'
import initPlayHistory from './playHistory'
import initPreloadNextMusic from './preloadNextMusic'
import initLyric from './lyric'
import initMediaVolume from './mediaVolume'
import initImmersiveSession from './immersive'
import { initPlaybackIsland } from '@/plugins/miniplayer'
import { initAmbientLight } from '@/plugins/ambientLight'

export default async (setting: LX.AppSetting) => {
  await initPlayer(setting)
  await initLyric(setting)
  const resume = await initPlayInfo(setting)
  initPlayStatus()
  initPlayerEvent()
  initWatchList()
  initPlayProgress()
  initImmersiveSession()
  initPlayHistory()
  initPreloadNextMusic()
  initMediaVolume()
  initPlaybackIsland()
  initAmbientLight()
  resume?.()
}
