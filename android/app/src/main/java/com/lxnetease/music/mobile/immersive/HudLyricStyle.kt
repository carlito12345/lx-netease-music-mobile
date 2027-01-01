package com.lxnetease.music.mobile.immersive

import android.graphics.Color
import android.os.Bundle
import com.lxnetease.music.mobile.immersiveNativeLook
import org.json.JSONObject

internal data class HudLyricStyle(
    val engine: String,
    val styleId: String,
    val fontFamily: String,
    val fontId: String?,
    val fontWeight: Int,
    val fontScale: Float,
    val textColor: Int,
    val mutedColor: Int,
    val highlightColor: Int,
    val gradient: List<Int>,
    val highlightMode: String,
    val alignment: String,
    val lineSpacing: Float?,
    val sourceLineMode: String,
    val showTranslation: Boolean,
) {
    fun toBundle() = Bundle().apply {
        putInt("version", 1)
        putString("engine", engine)
        putString("styleId", styleId)
        putString("fontFamily", fontFamily)
        fontId?.let { putString("fontId", it) }
        putInt("fontWeight", fontWeight)
        putFloat("fontScale", fontScale)
        putInt("textColor", textColor)
        putInt("mutedColor", mutedColor)
        putInt("highlightColor", highlightColor)
        if (gradient.isNotEmpty()) putIntArray("gradient", gradient.toIntArray())
        putString("highlightMode", highlightMode)
        putString("alignment", alignment)
        lineSpacing?.let { putFloat("lineSpacing", it) }
        putString("sourceLineMode", sourceLineMode)
        putBoolean("showTranslation", showTranslation)
    }
}

private val externalStyle = Regex("(folia|mineradio):([a-z][a-z0-9_]{0,47})")
private val styleId = Regex("[a-z][a-z0-9_-]{0,63}")
private val familyName = Regex("[\\p{L}\\p{M}\\p{N} _.-]{1,64}")
private val fontId = Regex("font\\.[a-zA-Z0-9._-]{1,59}")

internal fun JSONObject.hudLyricStyle(): HudLyricStyle {
    val effect = externalStyle.matchEntire(optString("effect")).takeIf { optBoolean("selectedInstalled", true) }
    val engine = effect?.groupValues?.get(1) ?: "native"
    val lyric = optJSONObject("lyric")
    val look = immersiveNativeLook()
    val selected = effect?.groupValues?.get(2) ?: look.style.takeIf(styleId::matches) ?: "flow"
    // Alignment, line mode and spacing here are independent of viewport width.
    val layout = if (engine == "native") look.applyLyricLayout(JSONObject(), 600, 1f) else null
    val single = layout?.optBoolean("single") == true || engine == "mineradio"
    val colors = lyric?.optJSONArray("colors")
    val gradient = if (engine == "native") {
        (0 until (colors?.length() ?: 0).coerceAtMost(8)).mapNotNull { hudColor(colors?.opt(it)) }
    } else emptyList()
    val theme = optJSONArray("externalPalette")
    val primary = when (engine) {
        "folia" -> if (selected == "lumiere") 0xfff4f5f7.toInt() else hudColor(theme?.opt(3)) ?: 0xfff4f5f7.toInt()
        "mineradio" -> 0xffd6f8ff.toInt()
        else -> hudColor(lyric?.opt("text")) ?: hudColor(opt("text")) ?: Color.WHITE
    }
    val muted = when (engine) {
        "folia" -> hudColor(theme?.opt(2)) ?: 0xffbc9cf4.toInt()
        "mineradio" -> 0xff9cffdf.toInt()
        else -> hudColor(lyric?.opt("muted")) ?: hudColor(opt("muted")) ?: 0xffb2bdcc.toInt()
    }
    val highlight = when (engine) {
        "folia" -> hudColor(theme?.opt(0)) ?: 0xff66e0e5.toInt()
        "mineradio" -> 0xffeef7ff.toInt()
        else -> gradient.firstOrNull() ?: hudColor(opt("gold")) ?: 0xfff5ca62.toInt()
    }
    val defaultWeight = if (engine == "native") 700 else 600
    val weight = if (engine == "native" && lyric?.optBoolean("art") == true) 400
        else lyric?.optInt("weight", defaultWeight) ?: defaultWeight
    val scale = if (engine == "mineradio" || !look.fontRatio.isFinite()) 1f else look.fontRatio.coerceIn(.5, 2.0).toFloat()
    val nativeAlignment = layout?.optString("alignment")?.takeIf { it in listOf("left", "center", "right") }
    val spacing = if (single) 1.5 else look.spacing
    return HudLyricStyle(
        engine = engine,
        styleId = selected,
        fontFamily = lyric?.optString("family")?.trim()?.takeIf(familyName::matches) ?: "sans-serif",
        fontId = lyric?.optString("fontPlugin")?.takeIf(fontId::matches),
        fontWeight = weight.coerceIn(100, 900),
        fontScale = scale,
        textColor = primary,
        mutedColor = muted,
        highlightColor = highlight,
        gradient = gradient,
        highlightMode = optString("projectionEffect").takeIf { it in listOf("solid", "per-line", "per-word") } ?: "per-line",
        alignment = nativeAlignment ?: if (engine == "mineradio") "center" else "auto",
        lineSpacing = if (layout != null && spacing.isFinite()) spacing.coerceIn(1.1, 2.0).toFloat() else null,
        sourceLineMode = if (single) "single" else if (engine == "native") "stack" else "scene",
        showTranslation = optBoolean("translation", true),
    )
}

private fun hudColor(value: Any?): Int? = when (value) {
    is Number -> value.toLong().takeIf { it in Int.MIN_VALUE.toLong()..0xffffffffL }?.toInt()
    is String -> try { Color.parseColor(value) } catch (_: IllegalArgumentException) { null }
    else -> null
}
