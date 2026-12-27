package com.lxnetease.music.mobile.lyric;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.Arrays;
import java.util.List;

public class LyricPackage implements ReactPackage {
  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
    return Arrays.<ViewManager>asList(
        new LyricDepthViewManager(),
        new com.lxnetease.music.mobile.NativePlayerViewManager(),
        new com.lxnetease.music.mobile.visual.NativeCoverCarouselManager(),
        new com.lxnetease.music.mobile.visual.NativeSceneManager(),
        new com.lxnetease.music.mobile.ui.NativeSettingsViewManager(),
        new com.lxnetease.music.mobile.ui.NativeHomeNavigationManager(),
        new com.lxnetease.music.mobile.ui.NativeSongListViewManager(),
        new com.lxnetease.music.mobile.ui.NativeBrowseViewManager(),
        new com.lxnetease.music.mobile.ui.NativeSurfaceViewManager(),
        new com.lxnetease.music.mobile.ui.NativeAtmosphereManager(),
        new com.lxnetease.music.mobile.ui.NativeHomeChromeManager());
  }

  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
    return Arrays.<NativeModule>asList(new LyricModule(reactContext), new com.lxnetease.music.mobile.NativeImmersiveModule(reactContext));
  }
}
