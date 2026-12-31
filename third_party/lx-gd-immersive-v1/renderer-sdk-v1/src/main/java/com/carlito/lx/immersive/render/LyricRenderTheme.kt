package com.carlito.lx.immersive.render

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

data class LyricRenderTheme(
    val color: Int = -1,
    val highlightColor: Int = 0xfff5ca62.toInt(),
    val gradient: List<Int> = emptyList(),
    val showTranslation: Boolean = true,
    val effect: String = "per-word",
    val fontSp: Double = 28.0,
    val fps: Int = 20,
) {
    internal fun canvasConfiguration(): JSONObject {
        val stops = gradient.take(8).ifEmpty { listOf(highlightColor) }
        return JSONObject()
            .put("text", color.hex())
            .put("highlight", highlightColor.hex())
            .put("colors", JSONArray(stops.map { it.hex() }))
            .put("translation", showTranslation)
            .put("effect", effect.takeIf { it == "solid" || it == "per-line" } ?: "per-word")
            .put("font", fontSp.coerceIn(16.0, 72.0))
            .put("fps", fps.coerceIn(10, 60))
            .put("drag", false)
    }

    private fun Int.hex(): String = String.format(Locale.ROOT, "#%08X", this)
}
