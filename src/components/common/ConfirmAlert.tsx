import { forwardRef, useImperativeHandle, useRef } from 'react'
import { View, ScrollView, Text as Label } from 'react-native'
import Dialog, { type DialogType } from './Dialog'
import Button from './Button'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang/index'
import { useAuralis } from '@/theme/auralis'
import Text from './Text'
import { DESIGN } from '@/theme/design'

const styles = createStyle({
  main: {
    // flexGrow: 0,
    flexShrink: 1,
    marginTop: 15,
    marginLeft: 5,
    marginRight: 5,
    marginBottom: 25,
  },
  content: {
    flexGrow: 0,
    paddingLeft: 10,
    paddingRight: 10,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 15,
    // paddingRight: 15,
  },
  btnsDirection: {
    paddingLeft: 15,
  },
  btnsReversedDirection: {
    paddingLeft: 15,
    flexDirection: 'row-reverse',
  },
  btn: {
    minHeight: 48,
    justifyContent: 'center',
    flex: 1,
    paddingTop: 9,
    paddingBottom: 9,
    paddingLeft: 10,
    paddingRight: 10,
    alignItems: 'center',
    borderRadius: DESIGN.radius.md,
  },
  btnDirection: {
    marginRight: 15,
  },
  btnReversedDirection: {
    marginLeft: 15,
  },
})

export interface ConfirmAlertProps {
  onCancel?: () => void
  onHide?: () => void
  onConfirm?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  text?: string
  cancelText?: string
  confirmText?: string
  showConfirm?: boolean
  disabledConfirm?: boolean
  reverseBtn?: boolean
  children?: React.ReactNode | React.ReactNode[]
}

export interface ConfirmAlertType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<ConfirmAlertType, ConfirmAlertProps>(
  (
    {
      onHide,
      onCancel,
      onConfirm = () => {},
      keyHide,
      bgHide,
      closeBtn,
      title = '',
      text = '',
      cancelText = '',
      confirmText = '',
      showConfirm = true,
      disabledConfirm = false,
      children,
      reverseBtn = false,
    }: ConfirmAlertProps,
    ref
  ) => {
    const c = useAuralis()
    const t = useI18n()

    const dialogRef = useRef<DialogType>(null)

    useImperativeHandle(ref, () => ({
      setVisible(visible: boolean) {
        dialogRef.current?.setVisible(visible)
      },
    }))

    const handleCancel = () => {
      onCancel?.()
      dialogRef.current?.setVisible(false)
    }

    return (
      <Dialog
        onHide={onHide}
        keyHide={keyHide}
        bgHide={bgHide}
        closeBtn={closeBtn}
        title={title}
        ref={dialogRef}
      >
        <View style={styles.main}>
          <ScrollView style={styles.content} keyboardShouldPersistTaps={'always'}>
            {children ?? <Text>{text}</Text>}
          </ScrollView>
        </View>
        <View
          style={{
            ...styles.btns,
            ...(reverseBtn ? styles.btnsReversedDirection : styles.btnsDirection),
          }}
        >
          <Button
            style={{
              ...styles.btn,
              ...(reverseBtn ? styles.btnReversedDirection : styles.btnDirection),
              backgroundColor: c.raised,
              borderColor: c.border,
              borderWidth: 1,
            }}
            onPress={handleCancel}
          >
            <Label style={{ color: c.text, fontSize: 16 }}>{cancelText || t('cancel')}</Label>
          </Button>
          {showConfirm ? (
            <Button
              style={{
                ...styles.btn,
                ...(reverseBtn ? styles.btnReversedDirection : styles.btnDirection),
                backgroundColor: disabledConfirm ? c.raised : c.gold,
              }}
              onPress={onConfirm}
              disabled={disabledConfirm}
            >
              <Label style={{ color: disabledConfirm ? c.muted : c.onGold, fontSize: 16 }}>{confirmText || t('confirm')}</Label>
            </Button>
          ) : null}
        </View>
      </Dialog>
    )
  }
)
