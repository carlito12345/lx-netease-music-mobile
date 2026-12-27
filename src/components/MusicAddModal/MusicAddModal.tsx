import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import { toast } from '@/utils/tools'
import Title from './Title'
import List from './List'
import wyApi from '@/utils/musicSdk/wy/user'
import { useI18n } from '@/lang'
import { addListMusics, moveListMusics } from '@/core/list'
import settingState from '@/store/setting/state'
import { useAuralis } from '@/theme/auralis'
import {getPlaylistType, savePlaylistType} from "@/utils/data"
import { Pressable, Text, View } from 'react-native'
import {addWyLikedSong, removeWyLikedSong, updateWySubscribedPlaylistTrackCount} from "@/store/user/action.ts";
import {clearListDetailCache} from "@/core/songlist.ts";
import {useWySubscribedPlaylists} from "@/store/user/hook.ts";
import { type SubscribedPlaylistInfo } from '@/store/user/state'

export interface SelectInfo {
  musicInfo: LX.Music.MusicInfo | null
  listId: string
  isMove: boolean
}

const initSelectInfo = {}
const isWyLikesList = (list?: SubscribedPlaylistInfo & { creator?: { nickname: string } }) =>
  !!list?.creator && list.name === list.creator.nickname + '喜欢的音乐'

export interface MusicAddModalProps {
  onAdded?: () => void
}

export interface MusicAddModalType {
  show: (info: SelectInfo) => void
}

export default forwardRef<MusicAddModalType, MusicAddModalProps>(({ onAdded }, ref) => {
  const t = useI18n()
  const dialogRef = useRef<DialogType>(null)
  const [selectInfo, setSelectInfo] = useState<SelectInfo>(initSelectInfo as SelectInfo)
  const [playlistType, setPlaylistType] = useState<'local' | 'online'>('local')
  const c = useAuralis()
  const subscribedPlaylists = useWySubscribedPlaylists()

  useEffect(() => {
    void getPlaylistType().then(type => setPlaylistType(type === 'online' ? 'online' : 'local'))
  }, [])

  const handlePlaylistTypeChange = (type: 'local' | 'online') => {
    setPlaylistType(type)
    void savePlaylistType(type)
  }


  useImperativeHandle(ref, () => ({
    show(selectInfo) {
      setSelectInfo(selectInfo)
      requestAnimationFrame(() => {
        dialogRef.current?.setVisible(true)
      })
    },
  }))

  const handleHide = () => {
    requestAnimationFrame(() => {
      setSelectInfo({ ...selectInfo, musicInfo: null })
    })
  }

  const handleSelect = (listInfo: LX.List.MyListInfo | SubscribedPlaylistInfo) => {
    dialogRef.current?.setVisible(false)
    const { musicInfo, listId: fromListId, isMove } = selectInfo
    if ('userId' in listInfo) {
      if (!musicInfo) return;
      const toListId = String(listInfo.id);
      const songId = musicInfo.meta.songId;
      const sourcePlaylist = subscribedPlaylists.find(p => `wy__${p.id}` === fromListId);

      if (isMove) {
        wyApi.manipulatePlaylistTracks('add', toListId, [songId]).then(() => {
          if (isWyLikesList(listInfo)) {
            addWyLikedSong(songId)
          }
          const sourcePlaylistId = fromListId.replace('wy__', '');
          clearListDetailCache('wy', toListId)
          global.app_event.playlist_updated({ source: 'wy', listId: toListId })
          return wyApi.manipulatePlaylistTracks('del', sourcePlaylistId, [songId]);
        }).then(() => {
          if (isWyLikesList(sourcePlaylist)) {
            removeWyLikedSong(songId)
          }
          onAdded?.()
          toast(t('list_edit_action_tip_move_success'));
          updateWySubscribedPlaylistTrackCount(toListId, 1);
          const sourcePlaylistId = fromListId.replace('wy__', '')
          updateWySubscribedPlaylistTrackCount(sourcePlaylistId, -1);
          clearListDetailCache('wy', sourcePlaylistId)
          global.app_event.playlist_updated({ source: 'wy', listId: sourcePlaylistId })
        }).catch((err: Error) => {
          toast(err.message || t('list_edit_action_tip_move_failed'));
        });
      } else {
        wyApi.manipulatePlaylistTracks('add', toListId, [songId]).then(() => {
          if (isWyLikesList(listInfo)) {
            addWyLikedSong(songId)
          }
          onAdded?.()
          toast(t('list_edit_action_tip_add_success'))
          updateWySubscribedPlaylistTrackCount(toListId, 1)
          clearListDetailCache('wy', toListId)
          global.app_event.playlist_updated({ source: 'wy', listId: toListId })
        }).catch((err: Error) => {
          toast(err.message || t('list_edit_action_tip_add_failed'));
        });
      }
      return;
    }

    if (selectInfo.isMove) {
      void moveListMusics(
        selectInfo.listId,
        listInfo.id,
        [selectInfo.musicInfo!],
        settingState.setting['list.addMusicLocationType']
      )
        .then(() => {
          onAdded?.()
          toast(t('list_edit_action_tip_move_success'))
        })
        .catch(() => {
          toast(t('list_edit_action_tip_move_failed'))
        })
    } else {
      void addListMusics(
        listInfo.id,
        [selectInfo.musicInfo!],
        settingState.setting['list.addMusicLocationType']
      )
        .then(() => {
          onAdded?.()
          toast(t('list_edit_action_tip_add_success'))
        })
        .catch(() => {
          toast(t('list_edit_action_tip_add_failed'))
        })
    }
  }


  return (
    <Dialog ref={dialogRef} onHide={handleHide} title={t(selectInfo.isMove ? 'list_add_title_first_move' : 'list_add_title_first_add')}>
      {selectInfo.musicInfo ? (
        <>
          <Title musicInfo={selectInfo.musicInfo} isMove={selectInfo.isMove} />
          <View style={{ flexDirection: 'row', gap: 5, marginHorizontal: 18, marginBottom: 12, padding: 4, borderWidth: 1, borderColor: c.border, borderRadius: c.radius, backgroundColor: c.raised }}>
            {(['local', 'online'] as const).map(type => {
              const selected = type === playlistType
              return <Pressable key={type} accessibilityRole="tab" accessibilityState={{ selected }}
                onPress={() => handlePlaylistTypeChange(type)}
                style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: Math.max(8, c.radius - 4), backgroundColor: selected ? c.gold : 'transparent' }}>
                <Text style={{ color: selected ? c.onGold : c.text, fontWeight: selected ? '700' : '500' }}>{type === 'local' ? '本地歌单' : '在线歌单'}</Text>
              </Pressable>
            })}
          </View>
          <List musicInfo={selectInfo.musicInfo} onPress={handleSelect} playlistType={playlistType} />
        </>
      ) : null}
    </Dialog>
  )
})
