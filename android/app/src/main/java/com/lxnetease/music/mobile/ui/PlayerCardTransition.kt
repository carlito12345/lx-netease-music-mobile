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

        fun remember(card: View, cover: View) {
            pending = null
            if (!NativeMotion.allowed() || !card.isShown || card.width <= 0 || card.height <= 0) return
            val scene = capture(card.rootView, 520000f) ?: return
            val transition = PlayerCardTransition(screenBounds(card), scene, capture(cover, 65536f))
            pending = transition
            main.postDelayed({ if (pending === transition) pending = null }, 1800)
        }

        fun take(): PlayerCardTransition? {
            val transition = pending
            pending = null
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

    fun play(owner: View, coverView: View?, closing: Boolean, done: () -> Unit = {}): Boolean {
        val scene = owner.rootView
        if (!NativeMotion.allowed() || owner.width <= 0 || owner.height <= 0 ||
            abs(sourceScene.bounds.width() - scene.width) > 2 || abs(sourceScene.bounds.height() - scene.height) > 2) return false
        animator?.removeAllListeners()
        animator?.cancel()
        if (!drawing) {
            progress = if (closing) 1f else 0f
            if (sourceCover != null && coverView != null && coverView.visibility == View.VISIBLE && coverView.width > 0 && coverView.height > 0) {
                cover = coverView
                coverAlpha = coverView.alpha
                coverTarget = screenBounds(coverView)
                coverView.alpha = 0f
            }
        }
        drawing = true
        animator = ValueAnimator.ofFloat(progress, if (closing) 0f else 1f).apply {
            duration = if (closing) 245 else 340
            interpolator = NativeMotion.curve
            addUpdateListener {
                progress = it.animatedValue as Float
                owner.invalidate()
            }
            addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) {
                    animator = null
                    if (!closing) {
                        drawing = false
                        restoreCover()
                        owner.invalidate()
                    }
                    done()
                }
            })
            start()
        }
        return true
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

    fun dispose() {
        animator?.removeAllListeners()
        animator?.cancel()
        animator = null
        drawing = false
        restoreCover()
    }
}
