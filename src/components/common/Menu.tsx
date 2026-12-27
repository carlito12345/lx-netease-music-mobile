import { useImperativeHandle, forwardRef, useMemo, useRef, useState, type Ref } from 'react'
import { View, Animated, TouchableHighlight, useWindowDimensions } from 'react-native'

import Modal, { type ModalType } from './Modal'

import { createStyle } from '@/utils/tools'
import { useAuralis } from '@/theme/auralis'
import Text from './Text'
import { BackgroundColorProvider } from '@/store/backgroundColor'
import { scaleSizeH, scaleSizeW } from '@/utils/pixelRatio'

const menuItemHeight = scaleSizeH(48)
const menuItemWidth = scaleSizeW(200)

export interface Position {
  w: number
  h: number
  x: number
  y: number
  menuWidth?: number
  menuHeight?: number
}
export interface MenuSize {
  width?: number
  height?: number
}
export type Menus = Readonly<Array<{ action: string; label: string; disabled?: boolean }>>

const styles = createStyle({
  mask: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    opacity: 0,
    backgroundColor: 'black',
  },
  menu: {
    position: 'absolute',
    borderWidth: 0,
    overflow: 'hidden',
    elevation: 6,
  },
  menuItem: {
    paddingHorizontal: 14,
    // height: menuItemHeight,
    // width: menuItemWidth,
    // alignItems: 'center',
    justifyContent: 'center',
    // backgroundColor: '#ccc',
  },
  // menuText: {
  //   // textAlign: 'center',
  //   fontSize: 14,
  // },
})

interface Props<M extends Menus = Menus> {
  menus: Readonly<M>
  onPress?: (menu: M[number]) => void
  buttonPosition: Position
  menuSize: MenuSize
  onHide: () => void
  width?: number
  height?: number
  fontSize?: number
  center?: boolean
  activeId?: M[number]['action'] | null
}

const Menu = ({
  buttonPosition,
  menuSize,
  menus,
  width,
  height,
  onPress = () => {},
  onHide,
  activeId,
  fontSize = 17,
  center = false,
}: Props) => {
  const c = useAuralis()
  const windowSize = useWindowDimensions()
  // const fadeAnim = useRef(new Animated.Value(0)).current
  // console.log(buttonPosition)

  const menuItemStyle = useMemo(() => {
    return {
      width: Math.min(windowSize.width - 16, width ?? menuSize.width ?? menuItemWidth),
      height: Math.max(48, height ?? menuSize.height ?? menuItemHeight),
    }
  }, [menuSize, width, height, windowSize.width])

  const menuStyle = useMemo(() => {
    let menuHeight = menus.length * menuItemStyle.height
    const topHeight = buttonPosition.y - 20
    const bottomHeight = windowSize.height - buttonPosition.y - buttonPosition.h - 20
    if (menuHeight > topHeight && menuHeight > bottomHeight)
      menuHeight = Math.max(topHeight, bottomHeight)

    const menuWidth = menuItemStyle.width
    const bottomSpace = windowSize.height - buttonPosition.y - buttonPosition.h - 20
    const showInBottom = bottomSpace >= menuHeight
    const left = buttonPosition.x + menuWidth <= windowSize.width - 8
      ? buttonPosition.x
      : buttonPosition.x + buttonPosition.w - menuWidth
    return {
      height: Math.max(0, menuHeight),
      top: Math.max(8, showInBottom ? buttonPosition.y + buttonPosition.h : buttonPosition.y - menuHeight),
      left: Math.min(windowSize.width - menuWidth - 8, Math.max(8, left)),
      width: menuWidth,
    }
  }, [menus.length, menuItemStyle, buttonPosition, windowSize])

  const menuPress = (menu: Menus[number]) => {
    // if (menu.disabled) return
    onPress(menu)
    onHide()
  }

  // console.log('render menu')
  // console.log(activeId)
  // console.log(menuStyle)
  // console.log(menuItemStyle)
  return (
    <BackgroundColorProvider initialMode="theme">
      <View
        style={{ ...styles.menu, ...menuStyle, backgroundColor: c.surface, borderColor: c.border, borderRadius: Math.min(18, c.radius) }}
        onStartShouldSetResponder={() => true}
      >
      <Animated.ScrollView keyboardShouldPersistTaps={'always'}>
        {menus.map(menu =>
          menu.disabled ? (
            <View
              key={menu.action}
              style={{
                ...styles.menuItem,
                height: menuItemStyle.height,
                opacity: 0.4,
              }}
            >
              <Text
                style={{ textAlign: center ? 'center' : 'left' }}
                size={fontSize}
                color={c.muted}
                numberOfLines={1}
              >
                {menu.label}
              </Text>
            </View>
          ) : menu.action == activeId ? (
            <View
              key={menu.action}
              style={{
                ...styles.menuItem,
                height: menuItemStyle.height,
              }}
            >
              <Text
                style={{ textAlign: center ? 'center' : 'left' }}
                color={c.gold}
                size={fontSize}
                numberOfLines={1}
              >
                {menu.label}
              </Text>
            </View>
          ) : (
            <TouchableHighlight
              key={menu.action}
              accessibilityRole="button"
              style={{
                ...styles.menuItem,
                height: menuItemStyle.height,
              }}
              underlayColor={c.raised}
              onPress={() => {
                menuPress(menu)
              }}
            >
              <Text
                style={{ textAlign: center ? 'center' : 'left' }}
                size={fontSize}
                color={c.text}
                numberOfLines={1}
              >
                {menu.label}
              </Text>
            </TouchableHighlight>
          )
        )}
      </Animated.ScrollView>
      </View>
    </BackgroundColorProvider>
  )
}

export interface MenuProps<M extends Menus = Menus> {
  menus: M
  onPress: (menu: M[number]) => void
  onHide?: () => void
  width?: number
  height?: number
  fontSize?: number
  center?: boolean
  activeId?: M[number]['action'] | null
}

export interface MenuType {
  show: (position: Position, menuSize?: MenuSize) => void
  hide: () => void
}

const Component = <M extends Menus>(
  { menus, width, height, activeId, onHide, onPress, fontSize, center }: MenuProps<M>,
  ref: Ref<MenuType>
) => {
  // console.log(visible)
  const modalRef = useRef<ModalType>(null)
  const [position, setPosition] = useState<Position>({ w: 0, h: 0, x: 0, y: 0 })
  const [menuSize, setMenuSize] = useState<MenuSize>({})
  const hide = () => {
    modalRef.current?.setVisible(false)
  }
  useImperativeHandle(ref, () => ({
    show(newPosition, menuSize) {
      setPosition(newPosition)
      if (menuSize) setMenuSize(menuSize)
      modalRef.current?.setVisible(true)
    },
    hide() {
      hide()
    },
  }))

  return (
    <Modal onHide={onHide} ref={modalRef}>
      <Menu
        menus={menus}
        width={width}
        height={height}
        activeId={activeId}
        buttonPosition={position}
        menuSize={menuSize}
        onPress={onPress}
        onHide={hide}
        fontSize={fontSize}
        center={center}
      />
    </Modal>
  )
}

// export default forwardRef(Component) as ForwardRefFn<MenuType>
export default forwardRef(Component) as <M extends Menus>(
  p: MenuProps<M> & { ref?: Ref<MenuType> }
) => JSX.Element | null
