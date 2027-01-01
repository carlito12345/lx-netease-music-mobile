package com.lxnetease.music.mobile

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.widget.FrameLayout
import com.carlito.lx.immersive.render.ImmersiveSceneLook
import com.carlito.lx.immersive.hud.HudLyricPresentation
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import com.lxnetease.music.mobile.plugins.PluginStore
import org.json.JSONArray
import org.json.JSONObject

internal fun nativeImmersiveLyricOptions(
    config: JSONObject, look: ImmersiveSceneLook, widthDp: Int, fontScale: Float,
    effectsReady: Boolean, reduced: Boolean, emptyMessage: String,
): JSONObject {
    val options = look.applyLyricLayout(JSONObject(config.optJSONObject("lyric")?.toString() ?: "{}"), widthDp, fontScale)
    options.put("fontRevision", config.optInt("fontRevision"))
    options.put("fps", look.fps)
    options.put("blur", effectsReady && look.style == "depth" && config.optBoolean("blur"))
    for (name in listOf("glow", "alternate", "dance")) options.put(name, effectsReady && options.optBoolean(name))
    options.put("reduced", reduced)
    options.put("spring", config.optBoolean("spring", true))
    options.put("drag", config.optBoolean("drag", true))
    options.put("translation", config.optBoolean("translation", true))
    options.put("empty", emptyMessage)
    return options
}

/** A target for the native lyric renderer, without the immersive page or any of its background layers. */
internal class NativeHudLyricRenderView(context: Context) : FrameLayout(context) {
    private val lyrics = ImmersiveLyricCanvas(context)
    private val observer: () -> Unit = ::updateFromSession
    private var track: JSONObject? = null
    private var appearance: JSONObject? = null
    private var nativeStyleActive = false
    private var plugin: NativeOriginalEffectView? = null
    var onPresented: (() -> Unit)? = null
    private var nativeFrameQueued = false

    override fun dispatchDraw(canvas: Canvas) {
        super.dispatchDraw(canvas)
        if (!nativeStyleActive || !canvas.isHardwareAccelerated || nativeFrameQueued || width == 0 || height == 0) return
        nativeFrameQueued = true
        val source = appearance
        viewTreeObserver.registerFrameCommitCallback {
            if (isAttachedToWindow && source === appearance && nativeStyleActive) onPresented?.invoke()
            else nativeFrameQueued = false
        }
        postInvalidateOnAnimation()
    }
    private var presentation = HudLyricPresentation(1, 1f, 1f)
    private var renderedRows = 1
    private val motionFrame = Runnable { applyPresentation() }
    var onRendererAvailability: ((Boolean) -> Unit)? = null

    init {
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        descendantFocusability = FOCUS_BLOCK_DESCENDANTS
        lyrics.isClickable = false
        lyrics.isFocusable = false
        lyrics.setProjectionRows(1)
        addView(lyrics, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    fun setRowCount(rows: Int) {
        require(rows == 1 || rows == 3)
        updatePresentation(presentation.copy(rows = rows))
    }

    fun updatePresentation(next: HudLyricPresentation) {
        if (presentation == next) return
        presentation = next
        applyPresentation()
    }

    private fun applyPresentation() {
        removeCallbacks(motionFrame)
        val state = presentation.sample(SystemClock.elapsedRealtime())
        if (renderedRows != state.rows) {
            renderedRows = state.rows
            lyrics.setProjectionRows(state.rows)
            plugin?.setHudLyrics(state.rows)
        }
        lyrics.alpha = state.alpha
        lyrics.scaleX = presentation.scale
        lyrics.scaleY = presentation.scale
        plugin?.apply {
            alpha = state.alpha
            scaleX = presentation.scale
            scaleY = presentation.scale
        }
        if (state.animating && isAttachedToWindow && windowVisibility == View.VISIBLE) postOnAnimation(motionFrame)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        NativeImmersiveSession.attachHudLyrics(observer)
        applyPresentation()
    }

    override fun onDetachedFromWindow() {
        NativeImmersiveSession.detachHudLyrics(observer)
        removeCallbacks(motionFrame)
        lyrics.setForeground(false)
        releasePlugin()
        appearance = null
        super.onDetachedFromWindow()
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility == View.VISIBLE && isAttachedToWindow) {
            updateFromSession()
            applyPresentation()
        } else {
            removeCallbacks(motionFrame)
            lyrics.setForeground(false)
        }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        appearance?.let(::configureLyrics)
    }

    private fun updateFromSession() {
        val session = NativeImmersiveSession
        val nextAppearance = session.appearance
        if (appearance !== nextAppearance) {
            appearance = nextAppearance
            val selected = hudLyricEngine(context, nextAppearance)
            nativeStyleActive = selected == "native"
            nativeFrameQueued = false
            lyrics.visibility = if (nativeStyleActive) View.VISIBLE else View.INVISIBLE
            if (selected == null || nativeStyleActive) {
                releasePlugin()
                if (nativeStyleActive) {
                    configureLyrics(nextAppearance)
                } else onRendererAvailability?.invoke(false)
            } else if (nextAppearance.optBoolean("effectsAllowed", true)) {
                val renderer = plugin ?: NativeOriginalEffectView(context).also { effect ->
                    plugin = effect
                    effect.setHudLyrics(renderedRows)
                    effect.onHudAvailability = { ready ->
                        if (ready) onPresented?.invoke() else onRendererAvailability?.invoke(false)
                    }
                    addView(effect, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
                }
                renderer.configure(nextAppearance)
                renderer.updateTrack(session.track)
                applyPresentation()
            } else {
                releasePlugin()
            }
        }
        val nextTrack = session.track
        if (track !== nextTrack) {
            track = nextTrack
            lyrics.setLines(nextTrack.optJSONArray("lines") ?: JSONArray())
            plugin?.updateTrack(nextTrack)
        }
        val running = nativeStyleActive && windowVisibility == View.VISIBLE
        lyrics.setForeground(running)
        lyrics.setClock(session.currentPosition + nextAppearance.optDouble("offset"), session.rate, running && session.playing)
        plugin?.setActive(windowVisibility == View.VISIBLE)
    }

    private fun releasePlugin() {
        val previous = plugin ?: return
        plugin = null
        previous.onHudAvailability = null
        previous.close()
        removeView(previous)
    }

    private fun configureLyrics(config: JSONObject) {
        if (!nativeStyleActive) return
        val widthDp = (width / resources.displayMetrics.density).toInt()
        val reduced = !ValueAnimator.areAnimatorsEnabled() ||
            Settings.Global.getFloat(context.contentResolver, Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) == 0f ||
            config.optBoolean("reduced")
        val options = nativeImmersiveLyricOptions(config, config.immersiveNativeLook(), widthDp,
            resources.configuration.fontScale, effectsReady = true, reduced = reduced, emptyMessage = "")
        lyrics.configure(options.put("drag", false))
    }
}

internal fun hudLyricEngine(context: Context, appearance: JSONObject): String? {
    if (appearance.length() == 0) return null
    val effect = appearance.optString("effect", "native")
    if (effect == "native") return "native"
    val engine = effect.substringBefore(':')
    val mode = effect.substringAfter(':', "")
    if (engine !in setOf("folia", "mineradio") || mode.isEmpty() ||
        !appearance.optBoolean("selectedInstalled", true) || appearance.optBoolean("effectsBlocked")) return null
    val pluginId = appearance.optString("effectPlugin")
    return engine.takeIf { PluginStore.get(context).installedVersion(pluginId) > 0 }
}
