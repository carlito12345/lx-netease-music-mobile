// @flow

import { Navigation } from 'react-native-navigation'
import { AppRegistry } from 'react-native'
import { ImmersiveLyricStage } from '@/plugins/features/views'

import {
  Home,
  PlayDetail,
  SonglistDetail,
  Comment,
  ArtistDetail, AlbumDetail,
  SimilarSongs,
  PlayQueue,
  // Setting,
} from '@/screens'
import { Provider } from '@/store/Provider'
import ScreenMotion from '@/components/common/ScreenMotion'
import { BackgroundColorProvider } from '@/store/backgroundColor'
import WelcomeSetup from '@/screens/WelcomeSetup'

import {
  HOME_SCREEN,
  WELCOME_SETUP_SCREEN,
  PLAY_DETAIL_SCREEN,
  SONGLIST_DETAIL_SCREEN,
  COMMENT_SCREEN,
  VERSION_MODAL,
  PACT_MODAL,
  ARTIST_DETAIL_SCREEN,
  SYNC_MODE_MODAL,
  ALBUM_DETAIL_SCREEN, DOWNLOAD_MANAGER_SCREEN,
  SIMILAR_SONGS_SCREEN,
  PLAY_QUEUE_SCREEN,
  // SETTING_SCREEN,
} from './screenNames'
import VersionModal from './components/VersionModal'
import PactModal from './components/PactModal'
import SyncModeModal from './components/SyncModeModal'
import DownloadManager from "@/screens/DownloadManager";
import FontLibrary from '@/screens/PlayDetail/FontLibrary'
import { FONT_LIBRARY_SCREEN } from './screenNames'
function WrappedComponent(Component: any) {
  return function inject(props: Record<string, any>) {
    const EnhancedComponent = () => (
      <Provider>
        <BackgroundColorProvider>
          <ScreenMotion componentId={props.componentId}><Component {...props} /></ScreenMotion>
        </BackgroundColorProvider>
      </Provider>
    )

    return <EnhancedComponent />
  }
}

export default () => {
  AppRegistry.registerComponent('LXImmersiveLyricsWindow', () => WrappedComponent(() => <ImmersiveLyricStage componentId="LXImmersiveLyricsWindow" systemWindow outsideWindow />))
  Navigation.registerComponent(HOME_SCREEN, () => WrappedComponent(Home))
  Navigation.registerComponent(WELCOME_SETUP_SCREEN, () => WrappedComponent(WelcomeSetup))
  Navigation.registerComponent(FONT_LIBRARY_SCREEN, () => WrappedComponent(FontLibrary))
  Navigation.registerComponent(PLAY_DETAIL_SCREEN, () => WrappedComponent(PlayDetail))
  Navigation.registerComponent(SONGLIST_DETAIL_SCREEN, () => WrappedComponent(SonglistDetail))
  Navigation.registerComponent(COMMENT_SCREEN, () => WrappedComponent(Comment))
  Navigation.registerComponent(VERSION_MODAL, () => WrappedComponent(VersionModal))
  Navigation.registerComponent(PACT_MODAL, () => WrappedComponent(PactModal))
  Navigation.registerComponent(ARTIST_DETAIL_SCREEN, () => WrappedComponent(ArtistDetail))
  Navigation.registerComponent(ALBUM_DETAIL_SCREEN, () => WrappedComponent(AlbumDetail))
  Navigation.registerComponent(SYNC_MODE_MODAL, () => WrappedComponent(SyncModeModal))
  Navigation.registerComponent(DOWNLOAD_MANAGER_SCREEN, () => WrappedComponent(DownloadManager))
  Navigation.registerComponent(SIMILAR_SONGS_SCREEN, () => WrappedComponent(SimilarSongs))
  Navigation.registerComponent(PLAY_QUEUE_SCREEN, () => WrappedComponent(PlayQueue))
  // Navigation.registerComponent(SETTING_SCREEN, () => WrappedComponent(Setting))

  console.info('All screens have been registered...')
}
