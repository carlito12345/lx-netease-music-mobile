import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { View } from 'react-native'

import Modal, { type ModalType } from './Modal'
import { useKeyboard } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { BackgroundColorProvider } from '@/store/backgroundColor'
import { useStatusbarHeight } from '@/store/common/hook'
import { useAuralis } from '@/theme/auralis'
import OverlayHeader, { overlayScrim } from './OverlayHeader'

const styles = createStyle({
  centeredView: {
    flex: 1,
    // justifyContent: 'flex-end',
    // alignItems: 'center',
  },
  modalView: {
    elevation: 6,
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: 0,
  },
})

export interface PopupProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  position?: 'top' | 'left' | 'right' | 'bottom'
  title?: string
  /** 覆盖面板背景样式(磨砂玻璃等), 不传则用主题背景 */
  panelStyle?: object
  /** 隐藏标题文字(保留关闭按钮) */
  hideTitle?: boolean
  children: React.ReactNode
}

export interface PopupType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<PopupType, PopupProps>(
  (
    {
      onHide = () => {},
      keyHide = true,
      bgHide = true,
      closeBtn = true,
      position = 'bottom',
      title = '',
      panelStyle,
      hideTitle = false,
      children,
    }: PopupProps,
    ref
  ) => {
    const c = useAuralis()
    const { keyboardShown, keyboardHeight } = useKeyboard()
    const statusBarHeight = useStatusbarHeight()

    const modalRef = useRef<ModalType>(null)

    useImperativeHandle(ref, () => ({
      setVisible(visible: boolean) {
        modalRef.current?.setVisible(visible)
      },
    }))

    const [centeredViewStyle, modalViewStyle] = useMemo(() => {
      switch (position) {
        case 'top':
          return [
            {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              top: 0,
              justifyContent: 'flex-start',
            },
            {
              width: '100%',
              maxHeight: '78%',
              minHeight: '20%',
              // backgroundColor: 'white',
            },
          ] as const
        case 'left':
          return [
            {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              top: 0,
              flexDirection: 'row',
              justifyContent: 'flex-start',
            },
            {
              minWidth: '45%',
              maxWidth: '78%',
              height: '100%',
              paddingTop: statusBarHeight,
              // backgroundColor: 'white',
            },
          ] as const
        case 'right':
          return [
            {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              top: 0,
              flexDirection: 'row',
              justifyContent: 'flex-end',
            },
            {
              minWidth: '45%',
              maxWidth: '78%',
              height: '100%',
              paddingTop: statusBarHeight,
              // backgroundColor: 'white',
            },
          ] as const
        case 'bottom':
        default:
          return [
            {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              top: 0,
              justifyContent: 'flex-end',
              alignItems: 'center',
            },
            {
              width: panelStyle ? '100%' : '94%',
              maxWidth: panelStyle ? undefined : 760,
              maxHeight: '78%',
              minHeight: '20%',
            },
          ] as const
      }
    }, [position, statusBarHeight, panelStyle])

    return (
      <Modal
        onHide={onHide}
        motionOrigin={position}
        keyHide={keyHide}
        bgHide={bgHide}
        bgColor={panelStyle ? 'rgba(50,50,50,.2)' : overlayScrim}
        ref={modalRef}
      >
        <View
          pointerEvents="box-none"
          style={{
            ...styles.centeredView,
            ...centeredViewStyle,
            paddingBottom: keyboardShown ? keyboardHeight : 0,
          }}
        >
          <BackgroundColorProvider>
          <View
            style={{
              ...styles.modalView,
              ...modalViewStyle,
              backgroundColor: c.surface,
              borderColor: c.border,
              borderWidth: panelStyle ? 0 : 1,
              borderRadius: panelStyle ? 0 : c.radius,
              marginBottom: position === 'bottom' && !panelStyle ? 12 : 0,
              ...panelStyle,
            }}
            onStartShouldSetResponder={() => true}
          >
            <OverlayHeader title={hideTitle ? '' : title} inset={18}
              onClose={closeBtn ? () => modalRef.current?.setVisible(false) : undefined} />
            {children}
          </View>
          </BackgroundColorProvider>
        </View>
      </Modal>
    )
  }
)
