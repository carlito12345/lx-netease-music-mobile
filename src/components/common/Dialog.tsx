import { useImperativeHandle, forwardRef, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Modal, { type ModalType } from './Modal'
import { BackgroundColorProvider } from '@/store/backgroundColor'
import { useKeyboard } from '@/utils/hooks'
import { useAuralis } from '@/theme/auralis'
import OverlayHeader, { overlayScrim } from './OverlayHeader'

export interface DialogProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  children: React.ReactNode | React.ReactNode[]
  height?: number | `${number}%`
}

export interface DialogType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<DialogType, DialogProps>(
  ({ onHide, keyHide = true, bgHide = true, closeBtn = true, title = '', children, height }, ref) => {
    const c = useAuralis()
    const { keyboardShown, keyboardHeight } = useKeyboard()
    const modalRef = useRef<ModalType>(null)

    useImperativeHandle(ref, () => ({
      setVisible(visible) {
        modalRef.current?.setVisible(visible)
      },
    }))

    return <Modal onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor={overlayScrim} ref={modalRef}>
      <BackgroundColorProvider initialMode="theme">
        <View pointerEvents="box-none" style={[s.center, { paddingBottom: keyboardShown ? keyboardHeight : 0 }]}>
          <View accessibilityViewIsModal
            style={[s.panel, { height, backgroundColor: c.surface, borderRadius: 28 }]}
            onStartShouldSetResponder={() => true}>
            <OverlayHeader title={title} inset={18} onClose={closeBtn ? () => modalRef.current?.setVisible(false) : undefined} />
            {children}
          </View>
        </View>
      </BackgroundColorProvider>
    </Modal>
  }
)

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  panel: { width: '90%', maxWidth: 640, maxHeight: '88%', paddingBottom: 16, overflow: 'hidden' },
})
