import {createStyle, toast} from '@/utils/tools'
import { View, TouchableOpacity } from 'react-native'
import PlayModeBtn from './PlayModeBtn'
import PlaylistBtn from './PlaylistBtn'
import MusicAddBtn from './MusicAddBtn'
import DesktopLyricBtn from './DesktopLyricBtn'
import CommentBtn from './CommentBtn'
import {forwardRef, memo, useRef, useCallback, useImperativeHandle} from 'react'
import Btn from './Btn'
import { type Position } from '@/screens/Home/Views/Mylist/MusicList/ListMenu'
import PlayDetailMenu, { type PlayDetailMenuType, type SelectInfo } from '@/screens/PlayDetail/components/PlayDetailMenu'
import playerState from '@/store/player/state'
import { handleDislikeMusic, handleShare, handleShowMusicSourceDetail } from '@/screens/Home/Views/Mylist/MusicList/listAction'
import {handleLikeMusic, handleShowAlbumDetail, handleShowArtistDetail} from '@/components/OnlineList/listAction'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import MusicDownloadModal, { type MusicDownloadModalType } from '@/screens/Home/Views/Mylist/MusicList/MusicDownloadModal'
import settingState from '@/store/setting/state'
import {getMvUrl} from "@/utils/musicSdk/wy/mv.js";
import SimilarSongsModal, { type SimilarSongsModalType } from '@/components/SimilarSongsModal'
import { isOneDriveMusicInfo } from '@/core/oneDrive/utils'
import { usePlayMusicInfo } from '@/store/player/hook'


export interface MoreActionsType {
  show: () => void
}

export default memo(forwardRef<MoreActionsType, { componentId: string, presentation?: 'sheet' }>(({ componentId, presentation }, ref) => {
  const menuRef = useRef<PlayDetailMenuType>(null);
  const moreBtnRef = useRef<TouchableOpacity>(null);
  const musicAddModalRef = useRef<MusicAddModalType>(null);
  const musicDownloadModalRef = useRef<MusicDownloadModalType>(null);
  const similarSongsModalRef = useRef<SimilarSongsModalType>(null);
  const playMusicInfo = usePlayMusicInfo();
  const isOneDrive = isOneDriveMusicInfo(playMusicInfo.musicInfo);
  // 本地文件不显示评论和歌曲更多菜单，OneDrive 保持原有操作。
  const musicInfo = playMusicInfo.musicInfo;
  const isLocal = !!musicInfo && !('progress' in musicInfo) && musicInfo.source === 'local' && !isOneDrive;

  const handleShowMenu = useCallback(() => {
    const musicInfo = playerState.playMusicInfo.musicInfo;
    if (!musicInfo || (!('progress' in musicInfo) && musicInfo.source === 'local' && !isOneDriveMusicInfo(musicInfo))) return;

    const selection = { musicInfo: 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo }
    if (presentation === 'sheet') {
      menuRef.current?.show(selection)
      return
    }
    moreBtnRef.current?.measure((fx, fy, width, height, px, py) => {
      const position: Position = {
        x: Math.ceil(px),
        y: Math.ceil(py),
        w: Math.ceil(width),
        h: Math.ceil(height),
      };
      menuRef.current?.show(selection, position);
    });
  }, [presentation]);
  useImperativeHandle(ref, () => ({ show: handleShowMenu }), [handleShowMenu])

  const onAdd = (info: SelectInfo) => {
    musicAddModalRef.current?.show({
      musicInfo: info.musicInfo,
      isMove: false,
      listId: playerState.playMusicInfo.listId!,
    });
  };

  const onDownload = (info: SelectInfo) => {
    if (settingState.setting['download.enable']) {
      musicDownloadModalRef.current?.show(info.musicInfo);
    }
  };

  const onCopyName = (info: SelectInfo) => {
    handleShare(info.musicInfo);
  };

  const onArtistDetail = (info: SelectInfo) => {
    if (info.musicInfo.source !== 'local') {
      handleShowArtistDetail(componentId, info.musicInfo);
    }
  };

  const onAlbumDetail = (info: SelectInfo) => {
    if (info.musicInfo.source !== 'local') {
      handleShowAlbumDetail(componentId, info.musicInfo);
    }
  };

  const onSimilarSongs = (info: SelectInfo) => {
    similarSongsModalRef.current?.show(info.musicInfo);
  };

  const onMusicSourceDetail = (info: SelectInfo) => {
    void handleShowMusicSourceDetail(info.musicInfo);
  };

  const onDislikeMusic = (info: SelectInfo) => {
    void handleDislikeMusic(info.musicInfo);
  };

  const onPlayMv = useCallback((info: SelectInfo) => {
    if (info.musicInfo.source !== 'wy') return
    const mvId = info.musicInfo.meta.mv;
    if (!mvId) return;
    getMvUrl(mvId).then(data => {
      global.app_event.showVideoPlayer(data.url);
    }).catch(err => {
      toast(err.message || '获取MV失败');
    });
  }, []);

  const onLike = (info: SelectInfo) => {
    if (info.musicInfo.source === 'wy') {
      handleLikeMusic(info.musicInfo as LX.Music.MusicInfoOnline);
    }
  };

  return (
    <>
      {presentation !== 'sheet' && <View style={styles.container}>
        <PlaylistBtn />
        <DesktopLyricBtn />
        <MusicAddBtn />
        <PlayModeBtn />
        {isOneDrive || isLocal ? null : <CommentBtn />}
        {isLocal ? null : <Btn icon="dots-vertical" onPress={handleShowMenu} ref={moreBtnRef} />}
      </View>}

      {!isLocal && <PlayDetailMenu
        ref={menuRef}
        presentation={presentation}
        onAdd={onAdd}
        onLike={onLike}
        onDownload={onDownload}
        onCopyName={onCopyName}
        onArtistDetail={onArtistDetail}
        onAlbumDetail={onAlbumDetail}
        onSimilarSongs={onSimilarSongs}
        onMusicSourceDetail={onMusicSourceDetail}
        onDislikeMusic={onDislikeMusic}
        onPlayMv={onPlayMv}
      />}
      <MusicAddModal ref={musicAddModalRef} />
      {settingState.setting['download.enable'] && <MusicDownloadModal ref={musicDownloadModalRef} onDownloadInfo={() => {}} />}
      <SimilarSongsModal ref={similarSongsModalRef} />
    </>
  )
}))

const styles = createStyle({
  container: {
    // flexShrink: 0,
    // flexGrow: 0,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
})
