import {forwardRef, useImperativeHandle, useRef, useState, useEffect, useCallback, memo, useMemo} from 'react';
import { useAuralis } from '@/theme/auralis';
import { FlatList, View } from 'react-native';
import Text from '@/components/common/Text';
import playerState from '@/store/player/state';
import { getListMusicSync } from '@/utils/listManage';
import { usePlayInfo, usePlayerMusicInfo } from '@/store/player/hook';
import { playList, playNext } from '@/core/player/player';
import { toast } from '@/utils/tools';
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal';
import MusicDownloadModal, { type MusicDownloadModalType } from '@/screens/Home/Views/Mylist/MusicList/MusicDownloadModal';
import { addTempPlayList, removeTempPlayList } from '@/core/player/tempPlayList';
import { PlayerAction, Choice, Sheet } from '@/screens/Home/Auralis/Primitives';

import { ITEM_HEIGHT } from '@/components/OnlineList/ListItem';
import SongRow from '@/screens/Home/Auralis/SongRow';
import ListMenu, { type ListMenuType, type Position, type SelectInfo } from '@/components/OnlineList/ListMenu';
import {
  handleDislikeMusic,
  handleLikeMusic,
  handleShowAlbumDetail,
  handleShowArtistDetail,
  handleShowMusicSourceDetail,
} from "@/components/OnlineList/listAction";
import { handleShare } from '@/screens/Home/Views/Mylist/MusicList/listAction';
import settingState from '@/store/setting/state';
import commonState from '@/store/common/state';
import SimilarSongsModal, { type SimilarSongsModalType } from '@/components/SimilarSongsModal'
import { getMvUrl } from '@/utils/musicSdk/wy/mv.js'

export interface PlayerPlaylistType {
  show: () => void;
}

export default forwardRef<PlayerPlaylistType, {}>((props, ref) => {
  const flatListRef = useRef<FlatList>(null);
  const colors = useAuralis();
  const playerInfo = usePlayInfo();
  const playerMusicInfo = usePlayerMusicInfo();
  const [playlist, setPlaylist] = useState<LX.Player.PlayMusic[]>([]);
  const [upcoming, setUpcoming] = useState([...playerState.tempPlayList]);
  const [isVisible, setIsVisible] = useState(false);
  const musicDownloadModalRef = useRef<MusicDownloadModalType>(null);
  const listMenuRef = useRef<ListMenuType>(null);
  const musicAddModalRef = useRef<MusicAddModalType>(null);
  const similarSongsModalRef = useRef<SimilarSongsModalType>(null);

  useImperativeHandle(ref, () => ({
    show() {
      setPlaylist(playerInfo.playerListId ? getListMusicSync(playerInfo.playerListId) : []);
      setIsVisible(true);
    },
  }));
  const { activeIndex, totalCount } = useMemo(() => {
    if (!playlist.length) return { activeIndex: -1, totalCount: 0 };

    const index = playlist.findIndex(item => ('progress' in item ? item.metadata.musicInfo.id : item.id) === playerMusicInfo.id);
    return { activeIndex: index, totalCount: playlist.length };
  }, [playlist, playerMusicInfo.id]);

  useEffect(() => {
    if (isVisible) setPlaylist(playerInfo.playerListId ? getListMusicSync(playerInfo.playerListId) : []);
  }, [isVisible, playerInfo.playerListId]);

  useEffect(() => {
    const update = () => { setUpcoming([...playerState.tempPlayList]); };
    const refreshList = () => {
      if (isVisible && playerInfo.playerListId) setPlaylist([...getListMusicSync(playerInfo.playerListId)]);
    };
    global.state_event.on('playTempPlayListChanged', update);
    global.app_event.on('myListMusicUpdate', refreshList);
    return () => {
      global.state_event.off('playTempPlayListChanged', update);
      global.app_event.off('myListMusicUpdate', refreshList);
    };
  }, [isVisible, playerInfo.playerListId]);

  useEffect(() => {
    if (isVisible && playlist.length > 0) {
      const activeIndex = playlist.findIndex(item => ('progress' in item ? item.metadata.musicInfo.id : item.id) === playerMusicInfo.id);
      if (activeIndex > -1) {
        setTimeout(() => {
          flatListRef.current?.scrollToIndex({
            index: activeIndex,
            viewPosition: 0,
            animated: true,
          });
        }, 100);
      }
    }
  }, [isVisible, playlist, playerMusicInfo.id]);

  const handlePlay = useCallback((index: number) => {
    if (playerInfo.playerListId) {
      void playList(playerInfo.playerListId, index);
    }
  }, [playerInfo.playerListId]);

  const handleShowMenu = useCallback((musicInfo: LX.Music.MusicInfo, index: number, position: Position) => {
    // 菜单需要 MusicInfoOnline 类型适配
    const adaptedMusicInfo = {
      ...musicInfo,
      source: musicInfo.source as LX.OnlineSource,
      meta: {
        ...musicInfo.meta,
        qualitys: (musicInfo as LX.Music.MusicInfoOnline).meta.qualitys || [],
        _qualitys: (musicInfo as LX.Music.MusicInfoOnline).meta._qualitys || {},
      },
    } as LX.Music.MusicInfoOnline;

    listMenuRef.current?.show({
      musicInfo: adaptedMusicInfo,
      index,
      single: true,
      selectedList: [],
    }, position);
  }, []);


  const renderItem = ({ item, index }: { item: LX.Player.PlayMusic, index: number }) => {
    const musicInfo = 'progress' in item ? item.metadata.musicInfo : item;
    return <SongRow item={musicInfo} index={index} selectedList={[]} playingId={playerMusicInfo.id}
      onPress={() => handlePlay(index)} onShowMenu={handleShowMenu} />;
  };

  const getItemLayout = useCallback((data: any, index: number) => ({
    length: ITEM_HEIGHT,
    offset: ITEM_HEIGHT * index,
    index,
  }), []);

  const onAdd = (info: SelectInfo) => {
    musicAddModalRef.current?.show({
      musicInfo: info.musicInfo,
      isMove: false,
      listId: playerState.playMusicInfo.listId!,
    });
  };

  const onPlayLater = (info: SelectInfo) => {
    addTempPlayList([{
      listId: playerState.playMusicInfo.listId!,
      musicInfo: info.musicInfo,
      isTop: true,
    }]);
    toast('已添加到下一首播放');
  };

  const onDownload = (info: SelectInfo) => {
    musicDownloadModalRef.current?.show(info.musicInfo);
  };

  const onArtistDetail = (info: SelectInfo) => {
    requestAnimationFrame(() => {
      handleShowArtistDetail(commonState.componentIds[commonState.componentIds.length - 1]?.id!, info.musicInfo);
      setIsVisible(false);
    });
  };

  const onAlbumDetail = (info: SelectInfo) => {
    requestAnimationFrame(() => {
      handleShowAlbumDetail(commonState.componentIds[commonState.componentIds.length - 1]?.id!, info.musicInfo);
      setIsVisible(false);
    });
  };

  const onSimilarSongs = (info: SelectInfo) => {
    setIsVisible(false);
    similarSongsModalRef.current?.show(info.musicInfo);
  };

  const onLike = (info: SelectInfo) => {
    if (info.musicInfo.source === 'wy') {
      handleLikeMusic(info.musicInfo as LX.Music.MusicInfoOnline);
    }
  };

  const onMusicSourceDetail = (info: SelectInfo) => {
    setIsVisible(false);
    requestAnimationFrame(() => {
      handleShowMusicSourceDetail(info.musicInfo);
    });
  };

  const onPlayMv = (info: SelectInfo) => {
    const mvId = (info.musicInfo as LX.Music.MusicInfoOnline).meta.mv
    if (!mvId) return

    setIsVisible(false)
    getMvUrl(mvId).then(data => {
      global.app_event.showVideoPlayer(data.url)
    }).catch(err => {
      toast(err.message || '获取MV失败')
    })
  }

  const handlePanelHide = () => {
    setIsVisible(false);
  };
  const queueHeight = 118 + Math.max(114, playlist.length * ITEM_HEIGHT + (upcoming.length ? 92 + upcoming.length * 84 : 0));

  return (
    <>
      <Sheet visible={isVisible} title="播放队列" closeLabel="关闭播放队列" onClose={handlePanelHide} listHeight={queueHeight} wide>
          {activeIndex > -1 && <Text style={{ marginBottom: 8 }} color={colors.muted}>当前第 {activeIndex + 1} 首 · 共 {totalCount} 首</Text>}
          <FlatList
            ref={flatListRef}
            style={{ flex: 1 }}
            data={playlist}
            renderItem={renderItem}
            keyExtractor={(item, index) => 'progress' in item ? item.id : item.id + index}
            initialNumToRender={10}
            getItemLayout={upcoming.length ? undefined : getItemLayout}
            ListHeaderComponent={upcoming.length ? <View style={{ paddingHorizontal: 22, paddingBottom: 16 }}>
              <Text style={{ color: colors.gold, paddingVertical: 12 }}>接下来播放 · {upcoming.length}</Text>
              {upcoming.map((entry, index) => {
                const song = 'progress' in entry.musicInfo ? entry.musicInfo.metadata.musicInfo : entry.musicInfo;
                return <View key={`${song.id}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}><Choice label={song.name} detail={song.singer || '未知歌手'} onPress={() => {
                    removeTempPlayList(index);
                    addTempPlayList([{ ...entry, isTop: true }]);
                    void playNext();
                  }} /></View>
                  <PlayerAction label={`移除接下来播放的 ${song.name}`} icon="close" onPress={() => { removeTempPlayList(index); }} />
                </View>;
              })}
              <Text style={{ color: colors.muted, paddingTop: 16 }}>当前歌单</Text>
            </View> : null}
            onScrollToIndexFailed={({ index, averageItemLength }) => { flatListRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false }); }}
            ListEmptyComponent={<Text style={{ padding: 24 }}>播放一首歌曲后，这里会显示当前歌单</Text>}
          />
      </Sheet>

      <ListMenu
        ref={listMenuRef}
        onPlay={() => {}}
        onPlayLater={onPlayLater}
        onAdd={onAdd}
        onDownload={onDownload}
        onCopyName={info => { handleShare(info.musicInfo); }}
        onMusicSourceDetail={onMusicSourceDetail}
        onDislikeMusic={info => { void handleDislikeMusic(info.musicInfo); }}
        onArtistDetail={onArtistDetail}
        onAlbumDetail={onAlbumDetail}
        onSimilarSongs={onSimilarSongs}
        onLike={onLike}
        onPlayMv={onPlayMv}
      />
      <MusicAddModal ref={musicAddModalRef} />
      {settingState.setting['download.enable'] && <MusicDownloadModal ref={musicDownloadModalRef} onDownloadInfo={() => {}} />}
      <SimilarSongsModal ref={similarSongsModalRef} />
    </>
  );
});
