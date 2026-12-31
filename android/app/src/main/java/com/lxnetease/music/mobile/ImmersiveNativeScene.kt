package com.lxnetease.music.mobile

import android.graphics.Color
import android.os.Bundle
import com.carlito.lx.immersive.render.ImmersiveSceneLook
import org.json.JSONObject

private val wallpaperStyles = setOf("flow", "depth", "rhythm", "ripple", "focus", "cosmos", "sleeve", "pet")
private val lyricAlignments = setOf("auto", "left", "center", "right")

internal data class ImmersiveEffectLayers(val available: Boolean, val external: Boolean, val shader: String)

internal fun JSONObject.immersiveEffectLayers(): ImmersiveEffectLayers {
    val effect = optString("effect", "native")
    val external = effect.startsWith("mineradio:") || effect.startsWith("folia:")
    val installed = optBoolean("selectedInstalled", true)
    val available = optBoolean("effectsAllowed", true) && (!external || installed)
    val shader = if (optString("backgroundMode", "theme") != "theme" || installed) optString("shader") else ""
    return ImmersiveEffectLayers(available, external, shader)
}

internal fun JSONObject.immersiveNativeLook(): ImmersiveSceneLook {
    val lyric = optJSONObject("lyric")
    return ImmersiveSceneLook(
        style = optString("style", "depth"),
        background = optInt("background", Color.BLACK),
        raised = optInt("raised", Color.DKGRAY),
        gold = optInt("gold", Color.YELLOW),
        text = optInt("text", Color.WHITE),
        dark = optBoolean("isDark", true),
        backgroundMode = optString("backgroundMode", "theme"),
        alignment = optString("alignment", "auto"),
        fontRatio = optDouble("fontRatio", 1.0),
        spacing = lyric?.optDouble("spacing", 1.5) ?: 1.5,
        muted = if (has("muted")) optInt("muted", Color.DKGRAY) else null,
        weight = lyric?.optInt("weight", 700) ?: 700,
        focus = lyric?.optBoolean("focus") == true,
        spring = optBoolean("spring", true),
        motion = !optBoolean("low") && optBoolean("motion", true),
        fps = optInt("fps", 20),
    )
}

internal data class ImmersiveWallpaperAppearance(
    val look: ImmersiveSceneLook,
    val fallbacks: List<String>,
) {
    fun toBundle() = Bundle().apply {
        putInt("version", 1)
        putString("style", look.style)
        putString("backgroundMode", look.backgroundMode)
        putInt("background", look.background)
        putInt("raised", look.raised)
        putInt("gold", look.gold)
        putInt("text", look.text)
        look.muted?.let { putInt("muted", it) }
        putBoolean("dark", look.dark)
        putString("alignment", look.alignment)
        putDouble("fontRatio", look.fontRatio)
        putDouble("spacing", look.spacing)
        putInt("weight", look.weight)
        putBoolean("focus", look.focus)
        putBoolean("spring", look.spring)
        putBoolean("motion", look.motion)
        putInt("fps", look.fps)
    }
}

internal fun JSONObject.immersiveWallpaperAppearance(): ImmersiveWallpaperAppearance? {
    if (optString("style") !in wallpaperStyles) return null
    val native = immersiveNativeLook()
    val layers = immersiveEffectLayers()
    val externalScene = layers.available && layers.external
    val shader = layers.available && !externalScene && !optBoolean("low") && layers.shader.isNotEmpty()
    // The receiver can draw the common theme or use its own matching cached cover with that theme.
    val cover = layers.available && !externalScene && !shader && native.backgroundMode != "theme"
    val look = native.copy(
        background = native.background or Color.BLACK,
        backgroundMode = if (cover) "cover" else "theme",
        alignment = native.alignment.takeIf { it in lyricAlignments } ?: "auto",
        fontRatio = native.fontRatio.takeIf { it in .7..1.7 } ?: 1.0,
        spacing = native.spacing.takeIf { it in 1.1..2.0 } ?: 1.5,
        weight = native.weight.coerceIn(400, 800),
        motion = native.motion && !optBoolean("reduced"),
        fps = native.fps.coerceIn(10, 30),
    )
    val lyric = optJSONObject("lyric")
    val fallbacks = buildList {
        if (externalScene) add("external-scene")
        if (shader) add("shader")
        if (look.coverOpacity() > 0f) add("local-cover")
        if (look.style == "pet" && optString("petArtwork").isNotEmpty()) add("pet-artwork")
        if (lyric?.optString("family", "sans-serif")?.let { it != "sans-serif" } == true) add("font")
        if (listOf("glow", "alternate", "dance", "tilt", "shadow").any { lyric?.optBoolean(it) == true } ||
            (look.style == "depth" && optBoolean("blur"))
        ) {
            add("lyric-effects")
        }
    }
    return ImmersiveWallpaperAppearance(look, fallbacks)
}
