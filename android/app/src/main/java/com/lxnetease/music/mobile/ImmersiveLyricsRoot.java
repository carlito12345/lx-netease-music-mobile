package com.lxnetease.music.mobile;

import android.content.Context;

/** 应用外屏保复用 Kotlin 沉浸页面。 */
final class ImmersiveLyricsRoot {
    static NativeImmersiveView create(Context context) {
        return NativeImmersiveSession.create(context, true);
    }

    private ImmersiveLyricsRoot() {}
}
