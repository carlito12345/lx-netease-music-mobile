import { hideDesktopLyric } from './desktopLyric'
import { exitApp as utilExitApp, setStartOnBoot } from '@/utils/nativeModules/utils'
import { updateWidget } from '@/utils/nativeModules/musicWidget'
import { destroy as destroyPlayer } from '@/plugins/player/utils'
import { initSetting as initAppSetting } from '@/config/setting'
import { setLanguage as applyLanguage } from '@/lang/i18n'

import settingActions from '@/store/setting/action'
import settingState from '@/store/setting/state'
import commonActions from '@/store/common/action'
import commonState, { type InitState as CommonStateType } from '@/store/common/state'

import { storageDataPrefix } from '@/config/constant'
import { saveData } from '@/plugins/storage'
import { throttle } from '@/utils/common'
import { saveFontSize, saveViewPrevState } from '@/utils/data'
import { showPactModal as handleShowPactModal } from '@/navigation'
import { hideDesktopLyricView } from '@/utils/nativeModules/lyricDesktop'
import { checkStoragePermissions, requestStoragePermission } from '@/utils/tools'
const throttleSaveSetting = throttle(() => {
  void saveData(storageDataPrefix.setting, settingState.setting)
})

/**
 * 初始化设置
 */
export const initSetting = async () => {
  const setting = (await initAppSetting()).setting
  // The retired classic layouts migrate to the unified visual-effects player.
  setting['ui.playerLayout'] = 'auralis'
  settingActions.updateSetting(setting)
  setStartOnBoot(setting['common.startOnBoot'])
  return setting
}

/**
 * 更新设置
 * @param setting 新设置
 */
export const updateSetting = (setting: Partial<LX.AppSetting>) => {
  settingActions.updateSetting(setting);
  if (setting['common.startOnBoot'] != null) setStartOnBoot(setting['common.startOnBoot']);
  throttleSaveSetting();
};

export const setLanguage = (locale: Parameters<typeof applyLanguage>[0]) => {
  updateSetting({ 'common.langId': locale })
  global.state_event.languageChanged(locale)
  requestAnimationFrame(() => {
    applyLanguage(locale)
  })
}

let isDestroying = false
export const exitApp = (reason: string) => {
  console.log('Handle Exit App, Reason: ' + reason)
  if (isDestroying) return
  isDestroying = true
  void Promise.all([
    hideDesktopLyric(),
    destroyPlayer(),
    hideDesktopLyricView(),
    updateWidget('', '', false).catch(() => { }),
  ]).finally(() => {
    isDestroying = false
    utilExitApp()
  })
}

export const setFontSize = (size: number) => {
  commonActions.setFontSize(size)
  void saveFontSize(size)
}

export const setStatusbarHeight = (size: number) => {
  commonActions.setStatusbarHeight(size)
}

export const setComponentId = (name: `${CommonStateType['componentIds'][number]['name']}`, id: string) => {
  commonActions.setComponentId(name as any, id)
}
export const removeComponentId = (name: string) => {
  commonActions.removeComponentId(name)
}

export const setNavActiveId = (id: Parameters<typeof commonActions.setNavActiveId>['0']) => {
  if (id == commonState.navActiveId) return
  commonActions.setNavActiveId(id)
  if (id != 'nav_setting' && id != 'nav_play_history') {
    commonActions.setLastNavActiveId(id)
    saveViewPrevState({ id })
  }
}

export const showPactModal = () => {
  handleShowPactModal()
}

// 统一走 MANAGE_EXTERNAL_STORAGE(所有文件访问)流程, 见 @/utils/tools
export { checkStoragePermissions, requestStoragePermission }

export const setBgPic = (pic: string | null) => {
  commonActions.setBgPic(pic)
}
