package com.lxnetease.music.mobile.ui

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import com.lxnetease.music.mobile.NativePlayerView
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Clips the player's real layout to a growing card and carries the cover into that layout. */
internal class PlayerCardTransition private constructor(
    private val sourceCard: RectF,
    private val sourceScene: Frame,
    private val sourceCover: Frame?,
) {
    private class Frame(val bitmap: Bitmap, val bounds: RectF)

    companion object {
        private val main = Handler(Looper.getMainLooper())
        private var pending: PlayerCardTransition? = null
        private var previewing: PlayerCardTransition? = null

        fun remember(card: View, cover: View) {
            if (previewing != null) return
            pending = captureTransition(card, cover)
            pending?.let(::expire)
        }

        private fun captureTransition(card: View, cover: View): PlayerCardTransition? {
            if (!NativeMotion.allowed() || !card.isShown || card.width <= 0 || card.height <= 0) return null
            val scene = capture(card.rootView, 520000f) ?: return null
            return PlayerCardTransition(screenBounds(card), scene, capture(cover, 65536f))
        }

        fun drag(card: View, cover: View, preview: NativePlayerView): Drag? {
            if (previewing != null) return null
            val root = card.rootView as? ViewGroup ?: return null
            val transition = captureTransition(card, cover) ?: return null
            return Drag(root, preview, transition).also { previewing = transition }
        }

        fun previewInProgress() = previewing != null

        private fun expire(transition: PlayerCardTransition) {
            main.postDelayed({
                if (pending === transition) {
                    pending = null
                    transition.removePreview()
                }
            }, 2400L)
        }

        fun take(): PlayerCardTransition? {
            val transition = pending
            pending = null
            transition?.removePreview()
            return transition
        }

        private fun capture(view: View, limit: Float): Frame? {
            if (!view.isShown || view.width <= 0 || view.height <= 0) return null
            val scale = min(1f, sqrt(limit / (view.width.toFloat() * view.height)))
            val bitmap = Bitmap.createBitmap(max(1, (view.width * scale).toInt()), max(1, (view.height * scale).toInt()), Bitmap.Config.ARGB_8888)
            try {
                Canvas(bitmap).apply {
                    scale(bitmap.width / view.width.toFloat(), bitmap.height / view.height.toFloat())
                    view.draw(this)
                }
            } catch (_: RuntimeException) {
                bitmap.recycle()
                return null
            }
            return Frame(bitmap, screenBounds(view))
        }

        private fun screenBounds(view: View): RectF {
            val position = IntArray(2)
            view.getLocationOnScreen(position)
            return RectF(position[0].toFloat(), position[1].toFloat(),
                (position[0] + view.width).toFloat(), (position[1] + view.height).toFloat())
        }
    }

    /** The overlay has no input targets. The original mini player owns the whole touch sequence. */
    class Drag internal constructor(
        root: ViewGroup,
        preview: NativePlayerView,
        private val transition: PlayerCardTransition,
    ) {
        private val density = root.resources.displayMetrics.density
        private val travel = max(140f * density, root.height * .72f)
        private val panel = object : FrameLayout(root.context) {
            override fun dispatchDraw(canvas: Canvas) {
                transition.draw(this, canvas) { super.dispatchDraw(canvas) }
            }
        }

        init {
            panel.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            panel.addView(preview, FrameLayout.LayoutParams(-1, -1))
            root.overlay.add(panel)
            panel.measure(View.MeasureSpec.makeMeasureSpec(root.width, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(root.height, View.MeasureSpec.EXACTLY))
            panel.layout(0, 0, root.width, root.height)
            transition.overlay = { root.overlay.remove(panel) }
            transition.bindCover(preview.transitionCover())
            transition.drawing = true
        }

        fun move(distance: Float) = transition.setProgress(panel, distance / travel)
        fun abort() = transition.removePreview()

        fun finish(velocity: Float, cancelled: Boolean, open: () -> Unit) {
            val projected = transition.progress + (velocity / travel).coerceIn(-5f, 5f) * .13f
            val commit = !cancelled && transition.progress >= .07f && projected >= .38f
            if (commit) {
                pending = transition
                expire(transition)
            }
            transition.settle(panel, commit, velocity / travel, holdFrame = commit) {
                if (!commit) transition.removePreview()
            }
            if (commit) open()
        }
    }

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val clip = Path()
    private val panel = RectF()
    private val coverRect = RectF()
    private val screenRect = RectF()
    private val position = IntArray(2)
    private var animator: ValueAnimator? = null
    private var cover: View? = null
    private var coverAlpha = 1f
    private var coverTarget: RectF? = null
    private var progress = 0f
    private var drawing = false
    private var resumeAt: Float? = null
    private var overlay: (() -> Unit)? = null

    fun play(owner: View, coverView: View?, closing: Boolean, done: () -> Unit = {}): Boolean {
        val scene = owner.rootView
        if (!NativeMotion.allowed() || owner.width <= 0 || owner.height <= 0 ||
            abs(sourceScene.bounds.width() - scene.width) > 2 || abs(sourceScene.bounds.height() - scene.height) > 2) return false
        stopAnimation()
        if (!drawing) {
            progress = resumeAt ?: if (closing) 1f else 0f
            resumeAt = null
            bindCover(coverView)
        }
        drawing = true
        settle(owner, !closing, holdFrame = closing, done = done)
        return true
    }

    fun canScrub() = animator == null && !drawing && NativeMotion.allowed()

    fun scrub(owner: View, coverView: View?, value: Float) {
        if (!drawing) {
            bindCover(coverView)
            drawing = true
        }
        setProgress(owner, value)
    }

    private fun bindCover(coverView: View?) {
        if (sourceCover != null && coverView != null && coverView.visibility == View.VISIBLE && coverView.width > 0 && coverView.height > 0) {
            cover = coverView
            coverAlpha = coverView.alpha
            coverTarget = screenBounds(coverView)
            coverView.alpha = 0f
        }
    }

    private fun setProgress(owner: View, value: Float) {
        progress = value.coerceIn(0f, 1f)
        owner.invalidate()
    }

    private fun settle(owner: View, opened: Boolean, velocity: Float = 0f, holdFrame: Boolean, done: () -> Unit) {
        val target = if (opened) 1f else 0f
        stopAnimation()
        val distance = abs(target - progress)
        val scaledSpeed = abs(velocity).coerceIn(1.8f, 7f)
        val time = if (velocity == 0f) ((if (opened) 340 else 245) * distance).toLong().coerceAtLeast(100L)
            else (distance / scaledSpeed * 1000f).toLong().coerceIn(90L, 300L)
        val next = ValueAnimator.ofFloat(progress, target).apply {
            duration = time
            interpolator = NativeMotion.curve
            addUpdateListener { setProgress(owner, it.animatedValue as Float) }
            addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) {
                    animator = null
                    if (!holdFrame) {
                        drawing = false
                        restoreCover()
                        owner.invalidate()
                    }
                    done()
                }
            })
        }
        animator = next
        next.start()
    }

    fun draw(owner: View, canvas: Canvas, drawPlayer: () -> Unit) {
        if (!drawing) {
            drawPlayer()
            return
        }
        owner.getLocationOnScreen(position)
        val x = position[0].toFloat()
        val y = position[1].toFloat()
        screenRect.set(sourceScene.bounds)
        screenRect.offset(-x, -y)
        canvas.drawBitmap(sourceScene.bitmap, null, screenRect, paint)
        canvas.drawColor(Color.argb((28f * progress).toInt(), 0, 0, 0))
        panel.set(mix(sourceCard.left - x, 0f), mix(sourceCard.top - y, 0f),
            mix(sourceCard.right - x, owner.width.toFloat()), mix(sourceCard.bottom - y, owner.height.toFloat()))
        val corner = 26f * owner.resources.displayMetrics.density * (1f - progress)
        clip.reset()
        clip.addRoundRect(panel, corner, corner, Path.Direction.CW)
        val save = canvas.save()
        canvas.clipPath(clip)
        drawPlayer()
        val artwork = sourceCover
        val target = coverTarget
        if (artwork != null && target != null) {
            coverRect.set(mix(artwork.bounds.left, target.left) - x, mix(artwork.bounds.top, target.top) - y,
                mix(artwork.bounds.right, target.right) - x, mix(artwork.bounds.bottom, target.bottom) - y)
            val coverRadius = min(coverRect.width(), coverRect.height()) * mix(.26f, .14f)
            clip.reset()
            clip.addRoundRect(coverRect, coverRadius, coverRadius, Path.Direction.CW)
            canvas.clipPath(clip)
            canvas.drawBitmap(artwork.bitmap, null, coverRect, paint)
        }
        canvas.restoreToCount(save)
    }

    private fun mix(from: Float, to: Float) = from + (to - from) * progress

    private fun restoreCover() {
        cover?.alpha = coverAlpha
        cover = null
        coverTarget = null
    }

    private fun stopAnimation() {
        animator?.removeAllListeners()
        animator?.cancel()
        animator = null
    }

    private fun removePreview() {
        val detach = overlay ?: return
        overlay = null
        if (previewing === this) previewing = null
        resumeAt = progress
        dispose()
        detach()
    }

    fun dispose() {
        stopAnimation()
        drawing = false
        restoreCover()
    }
}
