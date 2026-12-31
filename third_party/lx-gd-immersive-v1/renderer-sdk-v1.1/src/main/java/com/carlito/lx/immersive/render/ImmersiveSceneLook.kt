package com.carlito.lx.immersive.render

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.os.SystemClock
import android.view.Choreographer
import android.view.View
import kotlin.math.PI
import kotlin.math.sin
import org.json.JSONObject

/**
 * Native layout and atmosphere from LX Music's NativeImmersiveView.
 * Both hosts render the same preset locally. The wallpaper passes no touch or transport actions.
 */
internal data class ImmersiveSceneLook(
    val style: String = "flow",
    val background: Int = Color.BLACK,
    val raised: Int = Color.DKGRAY,
    val gold: Int = 0xfff5ca62.toInt(),
    val text: Int = Color.WHITE,
    val dark: Boolean = true,
    val backgroundMode: String = "theme",
    val alignment: String = "auto",
    val fontRatio: Double = 1.0,
    val spacing: Double = 1.5,
    val muted: Int? = null,
    val weight: Int = 600,
    val focus: Boolean = false,
    val spring: Boolean = true,
    val motion: Boolean = true,
    val fps: Int = 20,
) {
    fun lyricConfiguration(theme: LyricRenderTheme, widthDp: Int, fontScale: Float, moving: Boolean): JSONObject =
        applyLyricLayout(theme.copy(fps = fps).canvasConfiguration().apply {
            put("spacing", spacing)
            put("weight", weight)
            put("focus", focus)
            put("reduced", !moving)
            put("spring", spring)
            muted?.let { put("muted", String.format(java.util.Locale.ROOT, "#%08X", it)) }
        }, widthDp, fontScale)

    /** Leaves the host's font, effects, translation and gesture choices intact. */
    fun applyLyricLayout(options: JSONObject, widthDp: Int, fontScale: Float): JSONObject {
        val compact = widthDp < 600
        val baseSize = when (style) {
            "rhythm" -> if (compact) 32 else 46
            "ripple" -> if (compact) 26 else 34
            "depth" -> if (compact) 28 else 38
            "focus", "cosmos" -> if (compact) 27 else 36
            else -> if (compact) 20 else 28
        }
        val single = style == "rhythm" || style == "ripple"
        val effectiveAlignment = if (alignment == "auto") {
            if (style == "flow" || style == "depth") "left" else "center"
        } else alignment
        val anchor = when (style) {
            "flow" -> .30
            "depth" -> .32
            "sleeve", "pet" -> .38
            else -> .46
        }
        return options.apply {
            put("font", baseSize * fontRatio)
            put("alignment", effectiveAlignment)
            put("anchor", anchor)
            put("single", single)
            if (single) put("spacing", 1.5)
            put("focusScale", if (fontScale > 1.2f) 1.06 else 1.13)
        }
    }

    fun coverOpacity(): Float = when {
        backgroundMode == "cover" -> .25f
        style == "depth" -> .10f
        style == "sleeve" -> .17f
        else -> 0f
    }
}

internal open class ImmersiveAtmosphereView(context: Context) : View(context), Choreographer.FrameCallback {
    private var look = ImmersiveSceneLook()
    private var elapsed = 0L
    private var startedAt = 0L
    private var lastFrame = 0L
    private var callbacks = 0L
    private var draws = 0L
    private var running = false
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private var glow: Shader? = null
    private var secondary: Shader? = null

    init {
        isClickable = false
        isFocusable = false
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun configure(value: ImmersiveSceneLook) {
        if (look == value) return
        look = value
        rebuild()
        invalidate()
    }

    fun setMotionEnabled(value: Boolean) {
        if (running == value) return
        val now = SystemClock.uptimeMillis()
        if (value) startedAt = now else elapsed += now - startedAt
        running = value
        val scheduler = Choreographer.getInstance()
        scheduler.removeFrameCallback(this)
        if (value && isAttachedToWindow) scheduler.postFrameCallback(this)
        invalidate()
    }

    private fun rebuild() {
        if (width <= 0 || height <= 0) return
        val focus = look.style == "focus"
        glow = gradient(
            look.gold, if (look.dark) floatArrayOf(.32f, .15f, 0f) else floatArrayOf(.40f, .22f, 0f),
            floatArrayOf(0f, .52f, 1f), .27f, if (focus) .73f else .94f, .57f, .68f,
        )
        secondary = gradient(
            look.raised, floatArrayOf(.9f, .45f, 0f), floatArrayOf(0f, .65f, 1f),
            .68f, if (focus) .68f else .88f, .65f, .65f,
        )
    }

    private fun gradient(color: Int, alpha: FloatArray, stops: FloatArray, x: Float, y: Float, rx: Float, ry: Float): Shader {
        val colors = IntArray(alpha.size) { (color and 0xffffff) or ((alpha[it] * 255).toInt() shl 24) }
        return RadialGradient(0f, 0f, 1f, colors, stops, Shader.TileMode.CLAMP).apply {
            setLocalMatrix(Matrix().apply {
                setScale(width * 1.3f * rx, height * 1.22f * ry)
                postTranslate(width * (-.15f + 1.3f * x), height * 1.22f * y)
            })
        }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        rebuild()
    }

    override fun doFrame(frameTimeNanos: Long) {
        callbacks++
        if (!running || !isAttachedToWindow) return
        val intervalNanos = 1_000_000_000L / look.fps.coerceIn(10, 30)
        lastFrame = frameTimeNanos
        invalidate()
        Choreographer.getInstance().postFrameCallbackDelayed(this, intervalNanos / 1_000_000L)
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (running) Choreographer.getInstance().postFrameCallback(this)
    }

    override fun onDetachedFromWindow() {
        Choreographer.getInstance().removeFrameCallback(this)
        super.onDetachedFromWindow()
    }

    fun motionState(): JSONObject {
        val now = SystemClock.uptimeMillis()
        val time = elapsed + if (running) now - startedAt else 0L
        return JSONObject().put("running", running).put("attached", isAttachedToWindow)
            .put("width", width).put("height", height).put("visibility", visibility).put("alpha", alpha)
            .put("elapsedMs", time).put("phase", (sin(time / 14000.0 * PI) + 1) / 2)
            .put("callbacks", callbacks).put("draws", draws).put("lastFrameNanos", lastFrame).put("observedUptimeMs", now)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        draws++
        if (glow == null || secondary == null) return
        val time = elapsed + if (running) SystemClock.uptimeMillis() - startedAt else 0L
        val phase = (sin(time / 14000.0 * PI) + 1) / 2
        val density = resources.displayMetrics.density
        val zoom = (1.04 + phase * .04).toFloat()
        val saved = canvas.save()
        canvas.translate((-18 + 36 * phase).toFloat() * density, (10 - 20 * phase).toFloat() * density)
        canvas.scale(zoom, zoom, width / 2f, height / 2f)
        paint.alpha = 255
        paint.shader = secondary
        canvas.drawRect(-30f, -30f, width + 30f, height + 30f, paint)
        paint.shader = glow
        canvas.drawRect(-30f, -30f, width + 30f, height + 30f, paint)
        paint.shader = null
        canvas.restoreToCount(saved)
        if (look.style == "cosmos") {
            paint.color = look.text
            for (index in 0 until 64) {
                paint.alpha = ((.16 + index % 5 * .12) * (.6 + .35 * phase) * 255).toInt()
                canvas.drawCircle(
                    ((index * 193 + 29) % 1000) / 1000f * width,
                    ((index * 317 + 67) % 1000) / 1000f * height,
                    if (index % 7 == 0) 1.8f else .8f, paint,
                )
            }
        }
    }
}
