# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

-keep class com.reactnativenavigation.views.element.animators.** { *; }
# The protected APK bootstrap delegates component creation to this factory.
-keep class androidx.core.app.CoreComponentFactory { *; }
# These methods in the patched TrackPlayer library are called by reflection.
-keepclassmembers class com.guichaguri.trackplayer.service.LxLoudnessAudioProcessor {
    public static void setEnabled(boolean);
}
-keepclassmembers class com.guichaguri.trackplayer.service.MusicManager {
    public static int getOrCreateAudioSessionId();
}
-keepclassmembers class com.guichaguri.trackplayer.module.MusicModule {
    @com.facebook.react.bridge.ReactMethod void setLxEqualizer(...);
    @com.facebook.react.bridge.ReactMethod void getLxAudioMeter(...);
    @com.facebook.react.bridge.ReactMethod void setLxEqualizerBypass(...);
    @com.facebook.react.bridge.ReactMethod void isLxAudioFullyCached(...);
    @com.facebook.react.bridge.ReactMethod void isLxNetworkConnected(...);
}
# Skia's fbjni bindings look up these members by their original names.
-keepclassmembers class com.shopify.reactnative.skia.** {
    @com.facebook.jni.annotations.DoNotStrip <fields>;
    @com.facebook.jni.annotations.DoNotStrip <methods>;
}
# -keepclassmembers class com.reactnativenavigation.views.element.animators.** { *; }


-keep class org.jaudiotagger.tag.** { *; }


-keep public class com.dylanvann.fastimage.* {*;}
-keep public class com.dylanvann.fastimage.** {*;}
-keep public class * implements com.bumptech.glide.module.GlideModule
-keep public class * extends com.bumptech.glide.module.AppGlideModule
-keep public enum com.bumptech.glide.load.ImageHeaderParser$** {
  **[] $VALUES;
  public *;
}

-keepattributes Signature,InnerClasses,EnclosingMethod,*Annotation*
# JSON 解析
-keep class org.json.** { *; }
# JNI 回调类
-keepclasseswithmembernames class * {
    native <methods>;
}
# React Native 回调 (包名级别保护)
-keep class com.apple.android.sdk.authentication.** { *; }
-keepclassmembers class com.lxnetease.** {
    @com.facebook.react.bridge.ReactMethod *;
}
# NewPipe Extractor's JavaScript signature interpreter uses reflection.
-keep class org.mozilla.javascript.** { *; }
-keep class org.mozilla.classfile.ClassFileWriter
-dontwarn org.mozilla.javascript.tools.**
-dontwarn org.mozilla.javascript.JavaToJSONConverters
-keep class javax.script.** { *; }
-dontwarn javax.script.**
-dontwarn jdk.dynalink.**
