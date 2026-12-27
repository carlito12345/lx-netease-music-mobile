package com.lxnetease.music.mobile.ui

import android.content.Context
import android.graphics.*
import android.view.*
import android.view.animation.PathInterpolator
import android.widget.TextView
import androidx.core.graphics.PathParser

/** 复用项目 PlayerGlyph 的 SVG 路径；统一 RN 与 Android 的图标笔画。 */
class NativeGlyphButton(context: Context) : TextView(context) {
    private data class Shape(val line: String, val fill: String)
    private val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private var last = ""
    private var outline: Path? = null
    private var solid: Path? = null
    companion object {
        val curve = PathInterpolator(.22f, 1f, .36f, 1f)
        private val shapes = mapOf(
        "play-arrow" to Shape("", "M8.6 5.1a1.2 1.2 0 0 0-1.8 1v11.8a1.2 1.2 0 0 0 1.8 1l10.2-5.9a1.2 1.2 0 0 0 0-2Z"),
        "pause" to Shape("", "M8.5 5a1.8 1.8 0 0 1 1.8 1.8v10.4a1.8 1.8 0 1 1-3.6 0V6.8A1.8 1.8 0 0 1 8.5 5Zm7 0a1.8 1.8 0 0 1 1.8 1.8v10.4a1.8 1.8 0 1 1-3.6 0V6.8A1.8 1.8 0 0 1 15.5 5Z"),
        "skip-previous" to Shape("M5.5 6.3v11.4", "M16.2 6.5a1 1 0 0 1 1.5.9v9.2a1 1 0 0 1-1.5.9l-7.5-4.6a1 1 0 0 1 0-1.8Z"),
        "skip-next" to Shape("M18.5 6.3v11.4", "M7.8 6.5a1 1 0 0 0-1.5.9v9.2a1 1 0 0 0 1.5.9l7.5-4.6a1 1 0 0 0 0-1.8Z"),
        "favorite-border" to Shape("M12 20.2 4.6 13a4.9 4.9 0 0 1 6.9-6.9l.5.5.5-.5a4.9 4.9 0 0 1 6.9 6.9Z", ""),
        "favorite" to Shape("", "M12 20.2 4.6 13a4.9 4.9 0 0 1 6.9-6.9l.5.5.5-.5a4.9 4.9 0 0 1 6.9 6.9Z"),
        "repeat" to Shape("m17.5 3.5 3 3-3 3M20.5 6.5H7a3.5 3.5 0 0 0-3.5 3.5v1m3 9.5-3-3 3-3m-3 3H17a3.5 3.5 0 0 0 3.5-3.5v-1", ""),
        "repeat-one" to Shape("m17.5 3.5 3 3-3 3M20.5 6.5H7a3.5 3.5 0 0 0-3.5 3.5v1m3 9.5-3-3 3-3m-3 3H17a3.5 3.5 0 0 0 3.5-3.5v-1M11 10.5l1.4-1v5", ""),
        "shuffle" to Shape("M3.5 7h2.8c4.6 0 6.6 10 11.2 10h3m-3-3 3 3-3 3M3.5 17h2.8c1.2 0 2.2-.7 3.1-1.8m4.9-6.4c.9-1.1 1.9-1.8 3.2-1.8h3m-3-3 3 3-3 3", ""),
        "format-list-numbered" to Shape("M9.5 6h11M9.5 12h11m-11 6h11M4.3 4.8l1.1-.8v4m-1.7 6.9a1.6 1.6 0 1 1 2.5 1.3L3.8 19h3", ""),
        "queue-music" to Shape("M3.5 6h13m-13 5h10m-10 5h7M18 17.3v-6.1l3-1v2.7", "M18.9 17.4a2.5 2.1 0 1 1-5 0 2.5 2.1 0 0 1 5 0Z"),
        "playlist-add" to Shape("M3.5 6.5h15m-15 5h10m-10 5h8M17.5 13v7m-3.5-3.5h7", ""),
        "my-location" to Shape("M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z", ""),
        "arrow-back" to Shape("M20 12H4m6-6-6 6 6 6", ""),
        "expand-more" to Shape("m5.5 9 6.5 6 6.5-6", ""),
        "fullscreen" to Shape("M4.5 9V4.5H9m6 0h4.5V9m0 6v4.5H15m-6 0H4.5V15", ""),
        "fullscreen-exit" to Shape("M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4", ""),
        "auto-awesome" to Shape("M10 3.5 12 9l5.5 2-5.5 2-2 5.5L8 13l-5.5-2L8 9ZM19 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1Z", ""),
        "album" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Zm-5.7 0a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0ZM7 10a5.5 5.5 0 0 1 3-3", ""),
        "more-horiz" to Shape("M5.5 12h.1m6.35 0h.1m6.35 0h.1", ""),
        "lyrics" to Shape("M6.5 4h7.8l4.2 4.2V18a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7.5 0v4.5h4.5M8 12h7m-7 4h5", ""),
        "graphic-eq" to Shape("M4 10v4m4-7v10m4-13v16m4-13v10m4-7v4", ""),
        "waves" to Shape("M3.5 8.5c2.8-4.5 5.7-4.5 8.5 0s5.7 4.5 8.5 0M3.5 15.5c2.8-4.5 5.7-4.5 8.5 0s5.7 4.5 8.5 0", ""),
        "equalizer" to Shape("M4 19.5h16m-13-3.8v-5.4m5 5.4v-11m5 11v-8.4", ""),
        "blur-on" to Shape("M5 5h.1M12 5h.1M19 5h.1M5 12h.1M12 12h.1M19 12h.1M5 19h.1M12 19h.1M19 19h.1", ""),
        "visibility-off" to Shape("m4 4 16 16M10 5.6c.7-.2 1.3-.3 2-.3 4.2 0 7.2 2.9 9 6.7-.6 1.4-1.5 2.6-2.5 3.6M6.6 6.6C4.9 7.8 3.7 9.6 3 12c1.8 3.8 4.8 6.7 9 6.7 1.8 0 3.3-.5 4.7-1.4", ""),
        "palette" to Shape("M20.7 12a8.7 8.7 0 1 0-8.7 8.7h1.1a1.9 1.9 0 0 0 1.4-3.2 1.9 1.9 0 0 1 1.4-3.2h2.4a2.4 2.4 0 0 0 2.4-2.3ZM7.4 11h.1M10 7.4h.1m4.4 0h.1m3 3.6h.1", ""),
        "tune" to Shape("M4 6h5m4 0h7m-9-2v4m-7 4h9m4 0h3m-5-2v4M4 18h3m4 0h9m-11-2v4", ""),
        "layers" to Shape("m12 4 8.5 4.5L12 13 3.5 8.5Zm-8.5 9L12 17.5l8.5-4.5m-17 4L12 21.5l8.5-4.5", ""),
        "link" to Shape("m10 14 4-4m-6.5 6.5-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m3 7a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1", ""),
        "format-size" to Shape("m3.5 17 4-10 4 10m-6.5-3.5h5m3.5-1.5h7m-3.5 0v5", ""),
        "translate" to Shape("M4 6h10m-5-2v2m3 0c-.4 4-3 7.1-7 8.8m1.5-6.5a10 10 0 0 0 5.5 5.2m1 6 3.8-9 3.7 9m-6.2-2.8h5", ""),
        "swap-vert" to Shape("M8.5 19V5m-3.5 3.5L8.5 5 12 8.5M15.5 5v14m-3.5-3.5 3.5 3.5 3.5-3.5", ""),
        "check" to Shape("m5 12.5 4.5 4.5L19 7.5", ""),
        "check-circle" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Zm-12 .2 2.4 2.4 4.6-5", ""),
        "refresh" to Shape("M19.5 9.5a7.7 7.7 0 1 0 .1 4.8M20 5v5h-5", ""),
        "music-note" to Shape("M13 16.5V5.5l5.5-1.4V8", "M13.9 16.5a3.5 2.7 0 1 1-7 0 3.5 2.7 0 0 1 7 0Z"),
        "close" to Shape("m6 6 12 12M18 6 6 18", ""),
        "chevron-right" to Shape("m9 5 7 7-7 7", ""),
        "chevron-left" to Shape("m15 5-7 7 7 7", ""),
        "expand-less" to Shape("m5.5 15 6.5-6 6.5 6", ""),
        "home" to Shape("m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10", ""),
        "search" to Shape("M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-1.8 4.7L21 21", ""),
        "settings" to Shape("M4 6h5m4 0h7m-9-2v4m-7 4h9m4 0h3m-5-2v4M4 18h3m4 0h9m-11-2v4", ""),
        "person-outline" to Shape("M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM4 21v-2.5a8 8 0 0 1 16 0V21", ""),
        "person" to Shape("M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM4 21v-2.5a8 8 0 0 1 16 0V21", ""),
        "folder-open" to Shape("M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v2M3 19l3-9h16l-3 9Z", ""),
        "folder" to Shape("M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11Z", ""),
        "history" to Shape("M4 8a8.5 8.5 0 1 1-.3 7M3 4v5h5m4-2v5l3 2", ""),
        "download" to Shape("M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4", ""),
        "file-download" to Shape("M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4", ""),
        "cloud-download" to Shape("M7 17H5a4 4 0 0 1-1-7.9A6.5 6.5 0 0 1 16.6 7a5 5 0 0 1 2.4 9.8M12 12v9m-3-3 3 3 3-3", ""),
        "cloud-queue" to Shape("M7 18H5a4 4 0 0 1-1-7.9A6.5 6.5 0 0 1 16.6 7a5.5 5.5 0 0 1 1.9 11Z", ""),
        "add" to Shape("M12 4v16M4 12h16", ""),
        "add-circle-outline" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7v10m-5-5h10", ""),
        "radio" to Shape("m4 5 15-3M4 7h16v14H4ZM8 12h9M10 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 0h3", ""),
        "usb" to Shape("M12 4v13m-2-11 2-3 2 3M12 14l5-4V7h3v3h-3M12 12 7 8V6m0 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM14 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z", ""),
        "bluetooth-audio" to Shape("m7 7 10 10-5 4V3l5 4-10 10m13-8 2 3-2 3M4 10l-1 2 1 2", ""),
        "power-settings-new" to Shape("M12 3v9m-5-7a8.5 8.5 0 1 0 10 0", ""),
        "more-vert" to Shape("M12 5h.1m-.1 7h.1m-.1 7h.1", ""),
        "explore" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM16 8l-2 6-6 2 2-6Z", ""),
        "view-carousel" to Shape("M7 5h10v14H7ZM3 7v10m18-10v10", ""),
        "queue-play-next" to Shape("M3 6h13m-13 5h10m-10 5h7m8-4v8m-4-4h8", ""),
        "library-music" to Shape("M3 5v16h15M6 2h15v16H6ZM14 12V6l4-1v3", "M14.8 12a2.4 1.9 0 1 1-4.8 0 2.4 1.9 0 0 1 4.8 0Z"),
        "star-border" to Shape("m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.6l-5.7 3 1.1-6.4L2.8 9.7l6.4-.9Z", ""),
        "play-circle-outline" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z", "m10 8 6 4-6 4Z"),
        "play-circle-filled" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z", "m10 8 6 4-6 4Z"),
        "directions-car" to Shape("m4 9 2-5h12l2 5v10h-3v-3H7v3H4Zm0 0h16M7 12h2m6 0h2", ""),
        "public" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM3.5 12h17M12 3.5c5 5 5 12 0 17-5-5-5-12 0-17Z", ""),
        "language" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM3.5 12h17M12 3.5c5 5 5 12 0 17-5-5-5-12 0-17Z", ""),
        "headset" to Shape("M4 14V11a8 8 0 0 1 16 0v3M4 12h3v8H4Zm13 0h3v8h-3Z", ""),
        "spa" to Shape("M12 21C5 21 3 15 3 10c5 0 8 3 9 7 1-4 4-7 9-7 0 5-2 11-9 11Zm0-7C8 10 9 6 12 3c3 3 4 7 0 11Z", ""),
        "movie" to Shape("M3 8h18v13H3ZM3 3h18v5H3Zm4 0 3 5m3-5 3 5", ""),
        "piano" to Shape("M3 4h18v16H3Zm6 9v7m6-7v7M7 4v9h4V4m2 0v9h4V4", ""),
        "block" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM6 6l12 12", ""),
        "qr-code" to Shape("M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0h3v3h3v3h-6Zm-3-3h.1M3 12h6m3-9v6m0 6v6m3-9h6", ""),
        "content-copy" to Shape("M7 3H3v14h4m0-10h14v14H7Z", ""),
        "info-outline" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 10v7m0-10h.1", ""),
        "help-outline" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.1", ""),
        "usb" to Shape("M12 20V4m-3 3 3-4 3 4m-3 9c-6 0-6-3-6-6m6 3c6 0 6-2 6-4M5 8h2v2H5Zm12-1h2v2h-2Z", ""),
        "bluetooth" to Shape("M12 2v20l7-6-14-12m0 16L19 8Z", ""),
        "timer" to Shape("M8 2h8M12 2v4m5 2 3-3M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5v5l3 2", ""),
        "volume-up" to Shape("M3 9h4l5-5v16l-5-5H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14", ""),
        "volume-off" to Shape("M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6", ""),
        "airplay" to Shape("M8 19H3V4h18v15h-5m-9 3 5-7 5 7Z", ""),
        "playlist-play" to Shape("M3 5h15m-15 5h15m-15 5h9m4-1 6 4-6 4Z", ""),
        "delete-outline" to Shape("M4 6h16M9 3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7", ""),
        "share" to Shape("M12 16V3m-4 4 4-4 4 4M6 10H3v11h18V10h-3", ""),
        "cloud-upload" to Shape("M7 18H5a4 4 0 0 1-1-7.9A6.5 6.5 0 0 1 16.6 7a5 5 0 0 1 2.4 9.8M12 21v-9m-3 3 3-3 3 3", ""),
        "sync" to Shape("M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5m-4 8a8 8 0 0 0 14 3l3-3m0 5v-5h-5", ""),
        "error-outline" to Shape("M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7v6m0 4h.1", ""),
        "arrow-forward" to Shape("M4 12h16m-6-6 6 6-6 6", ""),
        "bookmark-border" to Shape("M6 3h12v18l-6-4-6 4Z", ""),
        "show-chart" to Shape("m3 18 5-7 5 3 8-11", ""),
        "close" to Shape("m6 6 12 12M18 6 6 18", ""),
        "chevron-right" to Shape("m9 5 7 7-7 7", ""),
        "expand-less" to Shape("m5.5 15 6.5-6 6.5 6", ""),
        "download" to Shape("M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4", ""),
        "settings" to Shape("M4 6h5m4 0h7m-9-2v4m-7 4h9m4 0h3m-5-2v4M4 18h3m4 0h9m-11-2v4", ""),
        "home" to Shape("m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10", ""),
        "search" to Shape("M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-1.8 4.7L21 21", ""))
        private val aliases = mapOf("\ue5c4" to "arrow-back", "\ue5cf" to "expand-more", "\ue5ce" to "expand-less", "\ue5d3" to "more-horiz", "\ue037" to "play-arrow", "\ue034" to "pause", "\ue045" to "skip-previous", "\ue044" to "skip-next", "\ue040" to "repeat", "\ue041" to "repeat-one", "\ue043" to "shuffle", "\ue05f" to "format-list-numbered", "\ue03d" to "queue-music", "\ue01d" to "graphic-eq", "\ue87d" to "favorite", "\ue87e" to "favorite-border", "\uea65" to "lyrics", "\ue405" to "album", "\ue5d5" to "refresh", "\ue5cd" to "close", "\ue3b7" to "auto-awesome", "\ue40a" to "palette", "\ue8b8" to "settings", "\ue3b8" to "layers")
    }
    init {
        gravity = Gravity.CENTER; minWidth = (48 * resources.displayMetrics.density).toInt(); minHeight = minWidth
        isFocusable = true; importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES; setPadding(0,0,0,0)
        setOnTouchListener { view,event -> NativeMotion.press(view,event) }
        setOnHoverListener { view,event -> NativeMotion.hover(view,event) }
    }
    override fun onDraw(canvas: Canvas) {
        val name = aliases[text.toString()] ?: text.toString()
        if (last != name) { last = name; val shape = shapes[name] ?: shapes["more-horiz"]!!; outline = if (shape.line.isNotEmpty()) PathParser.createPathFromPathData(shape.line) else null; solid = if (shape.fill.isNotEmpty()) PathParser.createPathFromPathData(shape.fill) else null }
        val size = textSize.coerceAtMost(minOf(width,height)*.72f); val save = canvas.save()
        canvas.translate((width-size)*.5f, (height-size)*.5f); canvas.scale(size/24, size/24)
        ink.color = currentTextColor; ink.strokeWidth = 1.85f; ink.style = Paint.Style.STROKE
        outline?.let { canvas.drawPath(it,ink) }; ink.style = Paint.Style.FILL; solid?.let { canvas.drawPath(it,ink) }; canvas.restoreToCount(save)
    }
    override fun getAccessibilityClassName(): CharSequence = "android.widget.Button"
}
