package com.carlito.lx.immersive.hud

import kotlin.math.roundToInt

const val HUD_PRESENTATION_EXIT_MS = 70L
const val HUD_PRESENTATION_ARRIVE_MS = 335L
const val HUD_PRESENTATION_DURATION_MS = 450L

enum class HudLyricTiming(val textExitMs: Long, val textArriveMs: Long, val endMs: Long) {
    LEGACY(HUD_PRESENTATION_EXIT_MS, HUD_PRESENTATION_ARRIVE_MS, HUD_PRESENTATION_DURATION_MS),
    READABLE(80L, 760L, 860L);
}

data class HudLyricPresentation(
    val rows: Int,
    val opacity: Float,
    val scale: Float,
    val startedAtMs: Long = -1L,
    val departingRows: Int = rows,
    val timing: HudLyricTiming = HudLyricTiming.LEGACY,
) {
    fun isValid(): Boolean =
        (rows == 1 || rows == 3) && (departingRows == 1 || departingRows == 3) &&
            opacity in 0f..1f && scale in .5f..2f && startedAtMs >= -1L

    fun sample(nowMs: Long): HudLyricLayerState {
        if (startedAtMs < 0) return HudLyricLayerState(rows, opacity, false)
        val age = nowMs - startedAtMs
        if (age !in 0 until timing.endMs) return HudLyricLayerState(rows, opacity, false)
        val liveRows = if (age < timing.textExitMs) minOf(departingRows, rows) else rows
        return HudLyricLayerState(liveRows, opacity * hudLyricTextAlpha(age, timing) / 255f, true)
    }
}

data class HudLyricLayerState(val rows: Int, val alpha: Float, val animating: Boolean)

fun hudLyricTextAlpha(ageMs: Long, timing: HudLyricTiming = HudLyricTiming.LEGACY): Int {
    val opacity = if (ageMs < timing.textExitMs) {
        1f - ageMs.toFloat() / timing.textExitMs
    } else {
        (ageMs - timing.textArriveMs).toFloat() / (timing.endMs - timing.textArriveMs)
    }
    return (opacity.coerceIn(0f, 1f) * 255).roundToInt()
}
