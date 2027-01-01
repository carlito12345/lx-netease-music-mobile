package com.carlito.lx.immersive.hud

import kotlin.math.roundToInt

const val HUD_PRESENTATION_EXIT_MS = 70L
const val HUD_PRESENTATION_ARRIVE_MS = 335L
const val HUD_PRESENTATION_DURATION_MS = 450L

data class HudLyricPresentation(
    val rows: Int,
    val opacity: Float,
    val scale: Float,
    val startedAtMs: Long = -1L,
    val departingRows: Int = rows,
) {
    fun isValid(): Boolean =
        (rows == 1 || rows == 3) && (departingRows == 1 || departingRows == 3) &&
            opacity in 0f..1f && scale in .5f..2f && startedAtMs >= -1L

    fun sample(nowMs: Long): HudLyricLayerState {
        if (startedAtMs < 0) return HudLyricLayerState(rows, opacity, false)
        val age = nowMs - startedAtMs
        if (age !in 0 until HUD_PRESENTATION_DURATION_MS) return HudLyricLayerState(rows, opacity, false)
        val liveRows = if (age < HUD_PRESENTATION_EXIT_MS) minOf(departingRows, rows) else rows
        return HudLyricLayerState(liveRows, opacity * hudLyricTextAlpha(age) / 255f, true)
    }
}

data class HudLyricLayerState(val rows: Int, val alpha: Float, val animating: Boolean)

fun hudLyricTextAlpha(ageMs: Long): Int {
    val opacity = if (ageMs < HUD_PRESENTATION_EXIT_MS) {
        1f - ageMs.toFloat() / HUD_PRESENTATION_EXIT_MS
    } else {
        (ageMs - HUD_PRESENTATION_ARRIVE_MS).toFloat() /
            (HUD_PRESENTATION_DURATION_MS - HUD_PRESENTATION_ARRIVE_MS)
    }
    return (opacity.coerceIn(0f, 1f) * 255).roundToInt()
}
