package com.lxnetease.music.mobile.lyric

import android.content.Context
import android.graphics.Typeface
import com.carlito.lx.immersive.render.ImmersiveLyricCanvas as SharedImmersiveLyricCanvas
import com.facebook.react.views.text.ReactFontManager

class ImmersiveLyricCanvas(context: Context) : SharedImmersiveLyricCanvas(context, { family, weight ->
    ReactFontManager.getInstance().getTypeface(family, Typeface.NORMAL, weight, context.assets)
})
