package com.lxnetease.music.mobile;

import com.facebook.react.PackageList;
import com.reactnativenavigation.NavigationApplication;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.ReactPackage;
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint;
import com.reactnativenavigation.react.NavigationReactNativeHost;
import java.util.List;

import com.lxnetease.music.mobile.cache.CachePackage;
import com.lxnetease.music.mobile.ambient.AmbientLightPackage;
import com.lxnetease.music.mobile.spectrum.AudioSpectrumPackage;
import com.lxnetease.music.mobile.glshader.GLShaderPackage;
import com.lxnetease.music.mobile.crypto.CryptoPackage;
import com.lxnetease.music.mobile.lyric.LyricPackage;
import com.lxnetease.music.mobile.userApi.UserApiPackage;
import com.lxnetease.music.mobile.utils.UtilsPackage;
import com.lxnetease.music.mobile.widget.WidgetPackage;
import com.lxnetease.music.mobile.logger.NativeLoggerPackage;
import com.lxnetease.music.mobile.miniplayer.MiniPlayerPackage;
import com.lxnetease.music.mobile.oneos.OneOsMediaPackage;
import com.lxnetease.music.mobile.oneos.ClusterMediaPublisher;
import com.lxnetease.music.mobile.usb.USBPackage;
import com.lxnetease.music.mobile.permission.PermissionPackage;

public class MainApplication extends NavigationApplication {

  @Override
  protected void attachBaseContext(android.content.Context base) {
    super.attachBaseContext(ComfortDisplay.wrap(base));
  }

  private final ReactNativeHost mReactNativeHost =
      new NavigationReactNativeHost(this) {
        @Override
        public boolean getUseDeveloperSupport() {
          return BuildConfig.DEBUG && !ProtectedAssets.enabled();
        }

        @Override
        protected String getJSBundleFile() {
          return ProtectedAssets.enabled() ? ProtectedAssets.bundleFile(MainApplication.this) : super.getJSBundleFile();
        }

        @Override
        protected List<ReactPackage> getPackages() {
          @SuppressWarnings("UnnecessaryLocalVariable")
          List<ReactPackage> packages = new PackageList(this).getPackages();
          for (int index = 0; index < packages.size(); index++) {
            if (packages.get(index) instanceof com.facebook.react.shell.MainReactPackage) {
              packages.set(index, new com.facebook.react.shell.MainReactPackage() {
                @Override public com.facebook.react.bridge.NativeModule getModule(String name, com.facebook.react.bridge.ReactApplicationContext context) {
                  if (com.facebook.react.modules.fresco.FrescoModule.NAME.equals(name)) {
                    return new com.facebook.react.modules.fresco.FrescoModule(context, false, ComfortImageDecoder.configuration(context));
                  }
                  return super.getModule(name, context);
                }
              });
              break;
            }
          }
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // packages.add(new MyReactNativePackage());
          packages.add(new CachePackage());
          packages.add(new AmbientLightPackage());
          packages.add(new AudioSpectrumPackage());
          packages.add(new GLShaderPackage());
          packages.add(new LyricPackage());
          packages.add(new UtilsPackage());
          packages.add(new CryptoPackage());
          packages.add(new UserApiPackage());
          packages.add(new WidgetPackage());
          packages.add(new NativeLoggerPackage());
          packages.add(new PermissionPackage());
          packages.add(new MiniPlayerPackage());
          packages.add(new USBPackage());
          packages.add(new OneOsMediaPackage());
          packages.add(new com.lxnetease.music.mobile.plugins.PluginPackage());
          return packages;
        }

        @Override
        protected String getJSMainModuleName() {
          return "index";
        }

        @Override
        protected boolean isNewArchEnabled() {
          return BuildConfig.IS_NEW_ARCHITECTURE_ENABLED;
        }

        @Override
        protected Boolean isHermesEnabled() {
          return BuildConfig.IS_HERMES_ENABLED;
        }
      };

  @Override
  public ReactNativeHost getReactNativeHost() {
    return mReactNativeHost;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    com.lxnetease.music.mobile.logger.NativeLoggerModule.initialize(this);
    ClusterMediaPublisher.install(this);

    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      // If you opted-in for the New Architecture, we load the native entry point for this app.
      DefaultNewArchitectureEntryPoint.load();
    }
  }
}
