import { View } from 'react-native'
import { useState, useEffect, useRef, useImperativeHandle, forwardRef, useMemo } from 'react'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import CheckBox from '@/components/common/CheckBox'
import { getLastSelectQuality, saveLastSelectQuality } from '@/utils/data'
import { addTask as addDownloadTask } from '@/core/download';
import {fetchAndApplyDetailedQuality} from "@/utils/musicSdk/wy/musicDetail.js";
import DownloadTargetSelector from '@/components/DownloadTargetSelector'

interface PositionInputType {
  getText: () => string
  setText: (text: string) => void
  focus: () => void
}

export interface SelectInfo {
  musicInfo: LX.Music.MusicInfo
  selectedList: LX.Music.MusicInfo[]
  index: number
  listId: string
  single: boolean
}
const initSelectInfo = {}

interface MusicDownloadModalProps {
  onDownloadInfo: (info: LX.Music.MusicInfo) => void
}

export interface MusicDownloadModalType {
  show: (info: LX.Music.MusicInfo) => void
}


export default forwardRef<MusicDownloadModalType, MusicDownloadModalProps>(
  ({ onDownloadInfo }, ref) => {
    const alertRef = useRef<ConfirmAlertType>(null)
    const selectedInfo = useRef<LX.Music.MusicInfo>(initSelectInfo as LX.Music.MusicInfo)
    const [selectedQuality, setSelectedQuality] = useState<LX.Quality>('128k')
    const [selectedTarget, setSelectedTarget] = useState<NonNullable<LX.Download.DownloadTask['target']>>('local')
    const [playQualityList, setPlayQualityList] = useState<MusicOption[]>([])
    const [visible, setVisible] = useState(false)

    interface QualityMap {
      [key: string]: MusicOption
    }

    useEffect(() => {
      if (!visible || !playQualityList.length) return
      let current = true
      const applyLastQuality = async() => {
        const lastQuality = await getLastSelectQuality()
        if (!current) return
        const qualityExists = playQualityList.some(q => q.id === lastQuality)
        if (qualityExists) {
          setSelectedQuality(lastQuality)
        } else {
          setSelectedQuality(playQualityList[0].id) // 降级到第一个可用音质
        }
      }

      void applyLastQuality()
      return () => { current = false }
    }, [visible, playQualityList])

    const calcQualitys = (musicInfo: LX.Music.MusicInfo) => {
      const map = new Map()

      map.set('128k', global.i18n.t('128k'))
      map.set('320k', global.i18n.t('320k'))
      map.set('flac', global.i18n.t('flac'))
      map.set('hires', global.i18n.t('hires'))
      map.set('atmos', global.i18n.t('atmos'))
      map.set('atmos_plus', global.i18n.t('atmos_plus'))
      map.set('master', global.i18n.t('master'))

      const qualitys = musicInfo.source === 'local' ? [] : musicInfo.meta.qualitys ?? []

      const qualityMap: QualityMap = {}
      for (const element of qualitys.length ? qualitys : [{ type: '128k' as const, size: null }]) {
        const temp: MusicOption = {
          id: element.type,
          name: map.has(element.type) ? map.get(element.type) : '未知',
          size: element.size,
          key: element.type,
        }
        qualityMap[element.type] = temp
      }
      setPlayQualityList(Object.values(qualityMap))
    }

    useImperativeHandle(ref, () => ({
      async show(info) {
        selectedInfo.current = info
        setSelectedQuality('128k')
        setSelectedTarget('local')
        // 先计算并触发音质列表状态更新
        calcQualitys(info)

        // 然后显示弹窗
        if (visible) {
          alertRef.current?.setVisible(true)
        } else {
          setVisible(true)
        }

        if (info.source === 'wy' && !info.meta._full) {
          try {
            const detailedInfo = await fetchAndApplyDetailedQuality(info as LX.Music.MusicInfoOnline)
            if (selectedInfo.current.id === info.id && detailedInfo.meta._full) {
              selectedInfo.current = detailedInfo
              calcQualitys(detailedInfo)
            }
          } catch {}
        }
      },
    }))

    // 当弹窗组件首次挂载或重新变为可见时，显示内部Dialog
    useEffect(() => {
      if (visible) {
        alertRef.current?.setVisible(true)
      }
    }, [visible])

    const handleDownloadMusic = async() => {
      const target = selectedTarget
      void saveLastSelectQuality(selectedQuality)
      alertRef.current?.setVisible(false)
      addDownloadTask(
        selectedInfo.current,
        selectedQuality,
        false,
        target
      );
    }

    interface MusicOption {
      id: LX.Quality
      name: string
      size?: string | null
      key?: string
    }

    const useActive = (id: LX.Quality) => {
      return useMemo(() => selectedQuality === id, [selectedQuality, id])
    }

    const Item = ({ id, name }: { id: LX.Quality; name: string }) => {
      const isActive = useActive(id)
      return (
        <CheckBox
          marginRight={8}
          check={isActive}
          label={name}
          onChange={() => {
            setSelectedQuality(id)
          }}
          need
        />
      )
    }

    return visible ? (
      <ConfirmAlert
        ref={alertRef}
        onConfirm={handleDownloadMusic}
        onHide={() => setVisible(false) } // 隐藏时卸载组件
      >
        <View style={styles.content}>
          <Text style={{ marginBottom: 5 }}>{global.i18n.t('download_music_title', { name: selectedInfo.current.name, artist: selectedInfo.current.singer })}</Text>
          <DownloadTargetSelector value={selectedTarget} onChange={setSelectedTarget} />
          <View style={styles.list}>
            {playQualityList.map((item) => (
              <Item name={item.name + (item.size ? ` (${item.size})` : '')} id={item.id} key={item.key} />
            ))}
          </View>
        </View>
      </ConfirmAlert>
    ) : null
  }
)

const styles = createStyle({
  content: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'column',
  },
  input: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 260,
    borderRadius: 4,
  },
  list: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  targetList: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    marginBottom: 8,
  },
})
