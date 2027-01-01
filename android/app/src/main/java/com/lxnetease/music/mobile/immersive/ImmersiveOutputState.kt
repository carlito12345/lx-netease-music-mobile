package com.lxnetease.music.mobile.immersive

import android.graphics.Color
import android.os.Bundle
import android.os.Parcel
import android.os.SystemClock
import com.lxnetease.music.mobile.ImmersiveWallpaperAppearance
import com.lxnetease.music.mobile.immersiveWallpaperAppearance
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.abs
import kotlin.math.roundToLong

private const val MAX_TEXT = 512
private const val MAX_LINES = 2048
private const val MAX_WORDS = 128
private const val MAX_PAGE_ROWS = 16
private const val MAX_PAGE_BYTES = 48 * 1024
private const val MAX_SPECTRUM_BANDS = 32
internal const val OUTPUT_INTERVAL_MS = 67L

internal data class OutputWord(val from: Int, val to: Int, val startMs: Long, val endMs: Long)

internal data class OutputLine(
    val startMs: Long,
    val endMs: Long,
    val text: String,
    val translation: String,
    val words: List<OutputWord>,
) {
    fun toBundle() = Bundle().apply {
        putLong("startMs", startMs)
        putLong("endMs", endMs)
        putString("text", text)
        putString("translation", translation)
        if (words.isNotEmpty()) {
            putIntArray("wordStartOffsets", IntArray(words.size) { words[it].from })
            putIntArray("wordEndOffsets", IntArray(words.size) { words[it].to })
            putLongArray("wordStartMs", LongArray(words.size) { words[it].startMs })
            putLongArray("wordEndMs", LongArray(words.size) { words[it].endMs })
        }
    }
}

internal data class OutputTrack(
    val sourceId: String,
    val title: String,
    val artist: String,
    val album: String,
    val lines: List<OutputLine>?,
) {
    companion object {
        val empty = OutputTrack("", "", "", "", null)

        fun fromNativeTrack(track: JSONObject): OutputTrack {
            val sourceId = track.optString("id")
            if (sourceId.isEmpty()) return empty
            val external = track.optJSONObject("external")
            val timing = track.optJSONObject("outputLyricTiming")
            return OutputTrack(sourceId, track.optString("title").bounded(), track.optString("artist").bounded(),
                external?.optString("album").orEmpty().bounded(), readLines(external?.optJSONArray("lyricLines"), timing))
        }

        private fun readLines(input: JSONArray?, timing: JSONObject?): List<OutputLine>? {
            if (input == null || input.length() == 0 || input.length() > MAX_LINES) return null
            val rows = ArrayList<OutputLine>(input.length())
            val offset = timing?.optDouble("offsetMs", 0.0)?.takeIf { it.isFinite() } ?: 0.0
            val wordRows = timing?.optJSONArray("words")
            var previousStart = 0L
            for (index in 0 until input.length()) {
                val row = input.optJSONObject(index) ?: return null
                val text = row.optString("text")
                val translation = row.optString("translation")
                if (text.length > MAX_TEXT || translation.length > MAX_TEXT) return null
                val start = row.optDouble("t")
                val duration = row.optDouble("duration")
                if (!start.isFinite() || !duration.isFinite() || duration < 0.0) return null
                val startMs = (start * 1000 - offset).mediaMs()
                val endMs = ((start + duration) * 1000 - offset).mediaMs()
                if (startMs < previousStart) return null
                val sourceWords = wordRows?.optJSONArray(index)
                if ((sourceWords?.length() ?: 0) > MAX_WORDS) return null
                val words = readWords(sourceWords, text, offset) ?: return null
                rows += OutputLine(startMs, endMs.coerceAtLeast(startMs), text, translation, words)
                previousStart = startMs
            }
            return rows
        }

        private fun readWords(input: JSONArray?, text: String, offset: Double): List<OutputWord>? {
            if (input == null) return emptyList()
            val words = ArrayList<OutputWord>(input.length())
            var previousOffset = 0
            for (index in 0 until input.length()) {
                val word = input.optJSONObject(index) ?: return null
                val from = word.optInt("c0", -1)
                val to = word.optInt("c1", -1)
                if (from < previousOffset || to <= from || to > text.length || !text.isBoundary(from) || !text.isBoundary(to)) return null
                val time = word.optDouble("t")
                val length = word.optDouble("d")
                if (!time.isFinite() || !length.isFinite() || length < 0.0) return null
                val start = (time * 1000 - offset).mediaMs()
                words += OutputWord(from, to, start, ((time + length) * 1000 - offset).mediaMs().coerceAtLeast(start))
                previousOffset = to
            }
            return words
        }
    }
}

private fun Double.mediaMs(): Long = if (isFinite()) coerceAtLeast(0.0).roundToLong() else 0L
private fun String.isBoundary(index: Int) = index == 0 || index == length || !this[index].isLowSurrogate()
private fun String.bounded(): String = if (length <= MAX_TEXT) this else take(if (isBoundary(MAX_TEXT)) MAX_TEXT else MAX_TEXT - 1)

private data class OutputAppearance(
    val color: Int? = null,
    val highlight: Int? = null,
    val colors: List<Int> = emptyList(),
    val translation: Boolean? = null,
    val effect: String = "",
    val effectId: String = "",
    val wallpaper: ImmersiveWallpaperAppearance? = null,
) {
    fun toBundle() = Bundle().apply {
        color?.let { putInt("color", it) }
        highlight?.let { putInt("highlightColor", it) }
        translation?.let { putBoolean("showTranslation", it) }
        if (colors.isNotEmpty()) putIntArray("colors", colors.toIntArray())
        if (effect.isNotEmpty()) putString("effect", effect)
    }
}

/** Main-thread playback publishers own this state. Binder threads read immutable revisions. */
internal object ImmersiveOutputState {
    const val VERSION = 1
    private val identitySalt = SecureRandom().nextLong()
    private val generations = AtomicLong((identitySalt and (Long.MAX_VALUE ushr 1)).coerceAtLeast(1L))
    private val observers = CopyOnWriteArraySet<() -> Unit>()
    private val hudObservers = CopyOnWriteArraySet<() -> Unit>()
    private var lyricCounter = 0L
    private var lastSpectrumAt = -OUTPUT_INTERVAL_MS

    private data class Frame(
        val sequence: Long = 1L,
        val trackRevision: Long = 0L,
        val seekRevision: Long = 0L,
        val appearanceRevision: Long = 0L,
        val hudSequence: Long = 1L,
        val hudAppearanceRevision: Long = 0L,
        val lyricsRevision: Long = 0L,
        val track: OutputTrack = OutputTrack.empty,
        val opaqueId: String = "",
        val position: Long = 0L,
        val duration: Long = 0L,
        val anchor: Long = SystemClock.elapsedRealtime(),
        val rate: Float = 1f,
        val playing: Boolean = false,
        val appearance: OutputAppearance = OutputAppearance(),
        val hudStyle: HudLyricStyle? = null,
        val spectrum: FloatArray? = null,
    )

    @Volatile private var latest = Frame()

    fun nextGeneration(): Long = generations.incrementAndGet()

    fun addObserver(observer: () -> Unit) { observers.add(observer) }
    fun removeObserver(observer: () -> Unit) { observers.remove(observer) }
    fun addHudObserver(observer: () -> Unit) { hudObservers.add(observer) }
    fun removeHudObserver(observer: () -> Unit) { hudObservers.remove(observer) }

    private fun publish(value: Frame, notifyHud: Boolean = true) {
        val before = latest
        latest = value.copy(sequence = before.sequence + 1, hudSequence = before.hudSequence + if (notifyHud) 1 else 0)
        observers.forEach { it() }
        if (notifyHud) hudObservers.forEach { it() }
    }

    fun updateTrack(track: OutputTrack) {
        val before = latest
        if (before.track == track) return
        val switched = before.track.sourceId != track.sourceId
        val lyricsChanged = switched || before.track.lines != track.lines
        val lyricsRevision = when {
            track.lines == null -> 0L
            lyricsChanged -> ++lyricCounter
            else -> before.lyricsRevision
        }
        publish(before.copy(
            track = track,
            trackRevision = before.trackRevision + if (switched) 1 else 0,
            lyricsRevision = lyricsRevision,
            opaqueId = if (switched) opaqueTrackId(track.sourceId) else before.opaqueId,
            position = if (switched) 0 else before.position,
            duration = if (switched) 0 else before.duration,
            anchor = if (switched) SystemClock.elapsedRealtime() else before.anchor,
            playing = !switched && before.playing,
            spectrum = if (switched) null else before.spectrum,
        ), notifyHud = switched || lyricsChanged)
    }

    private fun opaqueTrackId(sourceId: String): String = if (sourceId.isEmpty()) "" else
        MessageDigest.getInstance("SHA-256").digest("$identitySalt\u0000$sourceId".toByteArray(Charsets.UTF_8))
            .take(16).joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }

    fun updatePlayback(positionMs: Double, durationMs: Double, rate: Double, playing: Boolean, seek: Boolean = false) {
        val before = latest
        if (before.track.sourceId.isEmpty()) return
        val anchor = SystemClock.elapsedRealtime()
        val duration = durationMs.mediaMs()
        val position = positionMs.mediaMs().let { if (duration > 0) it.coerceAtMost(duration) else it }
        val finiteRate = if (rate.isFinite()) rate.coerceIn(0.0, 8.0).toFloat() else before.rate
        val predicted = before.position + if (before.playing) (anchor - before.anchor) * before.rate.toDouble() else 0.0
        val discontinuity = seek || (before.playing == playing && abs(position - predicted) > 1000.0)
        val changed = before.playing != playing || before.duration != duration || before.rate != finiteRate || discontinuity
        if (!changed && (!playing && before.position == position || playing && anchor - before.anchor < 250L)) return
        publish(before.copy(position = position, duration = duration, anchor = anchor, rate = finiteRate,
            playing = playing, seekRevision = before.seekRevision + if (discontinuity) 1 else 0,
            spectrum = if (playing && !discontinuity) before.spectrum else null))
    }

    fun seekTo(positionMs: Double) {
        val before = latest
        updatePlayback(positionMs, before.duration.toDouble(), before.rate.toDouble(), before.playing, seek = true)
    }

    fun updateSpectrum(bins: FloatArray): Boolean {
        val before = latest
        val now = SystemClock.elapsedRealtime()
        if (!before.playing || now - lastSpectrumAt < OUTPUT_INTERVAL_MS || bins.isEmpty() ||
            bins.any { !it.isFinite() }) return false
        val count = bins.size.coerceAtMost(MAX_SPECTRUM_BANDS)
        val bands = FloatArray(count) { band ->
            val from = band * bins.size / count
            val to = (band + 1) * bins.size / count
            var peak = 0f
            for (index in from until to) peak = maxOf(peak, bins[index])
            peak.coerceAtMost(1f)
        }
        lastSpectrumAt = now
        publish(before.copy(spectrum = bands), notifyHud = false)
        return true
    }

    fun clearSpectrum() {
        val before = latest
        if (before.spectrum != null) publish(before.copy(spectrum = null), notifyHud = false)
    }

    fun configure(config: JSONObject) {
        val before = latest
        val lyric = config.optJSONObject("lyric")
        val colors = lyric?.optJSONArray("colors")
        val stops = (0 until (colors?.length() ?: 0).coerceAtMost(8)).mapNotNull { parseColor(colors?.optString(it)) }
        val appearance = OutputAppearance(
            color = parseColor(lyric?.optString("text")) ?: parseColor(config.optString("text")),
            highlight = stops.firstOrNull() ?: parseColor(config.optString("gold")),
            colors = stops,
            translation = if (config.has("translation")) config.optBoolean("translation") else null,
            effect = config.optString("projectionEffect").takeIf { it in setOf("solid", "per-line", "per-word") }.orEmpty(),
            effectId = config.optString("effect").take(64),
            wallpaper = config.immersiveWallpaperAppearance(),
        )
        val hudStyle = config.hudLyricStyle()
        val changed = before.appearance != appearance
        val hudChanged = before.hudStyle != hudStyle
        if (changed || hudChanged) {
            publish(before.copy(
                appearance = appearance,
                appearanceRevision = before.appearanceRevision + if (changed) 1 else 0,
                hudStyle = hudStyle,
                hudAppearanceRevision = before.hudAppearanceRevision + if (hudChanged) 1 else 0,
            ), notifyHud = hudChanged)
        }
    }

    private fun parseColor(value: String?): Int? = try {
        value?.takeIf { it.isNotEmpty() }?.let { Color.parseColor(it) }
    } catch (_: IllegalArgumentException) { null }

    fun capabilities(hud: Boolean = false) = Bundle().apply {
        putBoolean("lyrics", true)
        putBoolean("artwork", false)
        putBoolean("spectrum", !hud && latest.spectrum != null)
        putBoolean("wallpaperAppearance", !hud)
        if (hud) putBoolean("hudLyricsStyle", true)
    }

    fun snapshot(generation: Long, hud: Boolean = false): Bundle {
        val frame = latest
        return Bundle().apply {
            putInt("protocolVersion", VERSION)
            putLong("sessionGeneration", generation)
            putLong("sequence", if (hud) frame.hudSequence else frame.sequence)
            putLong("trackRevision", frame.trackRevision)
            putLong("seekRevision", frame.seekRevision)
            putLong("appearanceRevision", if (hud) frame.hudAppearanceRevision else frame.appearanceRevision)
            putLong("lyricsRevision", frame.lyricsRevision)
            putString("trackId", frame.opaqueId)
            putBoolean("mediaAvailable", frame.track.sourceId.isNotEmpty())
            putBoolean("playing", frame.playing)
            putLong("positionMs", frame.position)
            putLong("durationMs", frame.duration)
            putLong("anchorElapsedRealtimeMs", frame.anchor)
            putFloat("rate", frame.rate)
            if (hud) {
                frame.hudStyle?.let { putBundle("hudLyricsStyle", it.toBundle()) }
                return@apply
            }
            putLong("artworkRevision", 0)
            putString("title", frame.track.title)
            putString("artist", frame.track.artist)
            putString("album", frame.track.album)
            putString("effectId", frame.appearance.effectId)
            if (frame.appearanceRevision > 0) putBundle("appearance", frame.appearance.toBundle())
            frame.appearance.wallpaper?.let { wallpaper ->
                putBundle("wallpaperAppearance", wallpaper.toBundle())
                if (wallpaper.fallbacks.isNotEmpty()) {
                    putStringArray("wallpaperFallbacks", wallpaper.fallbacks.toTypedArray())
                }
            }
            frame.spectrum?.let { putFloatArray("spectrum", it.copyOf()) }
        }
    }

    fun lyricsPage(generation: Long, session: Long, track: Long, lyrics: Long, start: Int, maxRows: Int): Bundle {
        val frame = latest
        val lines = frame.track.lines
        fun result(status: String, next: Int, complete: Boolean) = Bundle().apply {
            putString("status", status)
            putLong("sessionGeneration", generation)
            putLong("trackRevision", frame.trackRevision)
            putLong("lyricsRevision", frame.lyricsRevision)
            putInt("start", start)
            putInt("nextOffset", next)
            putBoolean("complete", complete)
        }
        if (session != generation || track != frame.trackRevision || lyrics != frame.lyricsRevision) return result("stale", start, true)
        if (lines == null || start < 0 || start > lines.size || maxRows < 1) return result("unavailable", start, true)
        var count = minOf(maxRows, MAX_PAGE_ROWS, lines.size - start)
        while (true) {
            val next = start + count
            val page = result("ok", next, next == lines.size)
            page.putParcelableArrayList("rows", ArrayList(lines.subList(start, next).map { it.toBundle() }))
            val parcel = Parcel.obtain()
            val withinBudget = try { parcel.writeBundle(page); parcel.dataSize() <= MAX_PAGE_BYTES } finally { parcel.recycle() }
            if (withinBudget) return page
            if (count <= 1) return result("unavailable", start, true)
            count /= 2
        }
    }
}
