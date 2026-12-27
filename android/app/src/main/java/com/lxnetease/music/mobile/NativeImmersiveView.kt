package com.lxnetease.music.mobile

import android.animation.ValueAnimator
import android.app.AlertDialog
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.SystemClock
import android.provider.Settings
import android.view.*
import android.view.animation.PathInterpolator
import android.widget.*
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.drawee.generic.GenericDraweeHierarchyBuilder
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.imagepipeline.postprocessors.IterativeBoxBlurPostProcessor
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.glshader.GLShaderView
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import com.lxnetease.music.mobile.visual.NativeSceneView
import com.lxnetease.music.mobile.ui.NativeFeatureGallery
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import com.lxnetease.music.mobile.spectrum.AudioSpectrumModule
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.*

/** 沉浸页的布局、手势、菜单、进度与视效生命周期均在原生窗口运行。 */
class NativeImmersiveView(private val react: ThemedReactContext, private val screensaver: Boolean, private val preview: Boolean = false) : FrameLayout(react) {
    private val backgroundLayer = FrameLayout(context)
    private val atmosphere = Atmosphere(context)
    private val lyrics = ImmersiveLyricCanvas(context)
    private val cover = artwork()
    private val identity = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val title = label(22f)
    private val artist = label(15f)
    private val clock = label(42f)
    private val top = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL }
    private val bottom = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(d(12), d(4), d(12), d(10)) }
    private val seek = SeekBar(context)
    private val timeStart = label(12f)
    private val timeEnd = label(12f)
    private val transport = LinearLayout(context).apply { gravity = Gravity.CENTER }
    private val notice = label(15f)
    private val download = label(17f)
    private val returnCurrent = label(15f)
    private var config = JSONObject()
    private var track = JSONObject()
    @Volatile private var currentStyle = "depth"
    private var currentEffect = "native"
    private var appearanceText = ""
    private var backgroundKey = ""
    private var effect: NativeSceneView? = null
    private var shader: GLShaderView? = null
    private var blurredCover: SimpleDraweeView? = null
    private var playButton: TextView? = null
    @Volatile private var foregroundActive = true
    @Volatile private var effectsReady = false
    private var controls = false
    private var dragging = false
    @Volatile private var released = false
    @Volatile private var intensity = 1.35f
    private var topInset = 0
    private var bottomInset = 0
    private var dialog: AlertDialog? = null
    private var gallery: NativeFeatureGallery? = null
    private var gallerySource = ""
    private var pointerX = 0f
    private var pointerY = 0f
    private var pointerMoved = false
    private var lastSpectrum = 0L
    private val snapshots = Executors.newSingleThreadExecutor { task -> Thread(task, "lx-immersive-data").apply { isDaemon = true } }
    private var snapshotPending = false
    private var lowFast = 0f
    private var lowSlow = 0f
    private var peak = .06f
    private var previousLow = 0f
    private var kickPulse = 0f
    private var volumePulse = 0f
    private var lastStrike = 0L
    private var upperStrike = false
    private val resetSpectrum = Runnable { shader?.renderer?.setVolume(0f) }
    private val glyphs by lazy { Typeface.createFromAsset(context.assets, "fonts/MaterialIcons.ttf") }
    var onExit: (() -> Unit)? = null
    val isForegroundActive get() = foregroundActive && isAttachedToWindow && !released && NativeImmersiveSession.coverWorld==null
    private val hide = Runnable { if (!dragging && dialog == null && gallery == null) showControls(false) }
    private val pulse = object : Runnable {
        override fun run() {
            if (!isAttachedToWindow || !foregroundActive) return
            val displayed = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
            if (clock.text.toString() != displayed) { clock.text = displayed; clock.contentDescription = "当前时间 $displayed，显示播放器和菜单" }
            val position = NativeImmersiveSession.currentPosition
            if (!dragging) { seek.progress = position.toInt(); timeStart.text = time(position) }
            sendSnapshot()
            postDelayed(this, 500)
        }
    }
    private val spectrum = AudioSpectrumModule.NativeSink { bins, silent, kick, waveform ->
        if (!foregroundActive || !effectsReady || !NativeImmersiveSession.playing || currentEffect != "native" || gallery != null || dialog != null || NativeImmersiveSession.decorationForeground && !preview) return@NativeSink
        val now = SystemClock.uptimeMillis()
        if (now - lastSpectrum < 45) return@NativeSink
        if (now - lastSpectrum > 1200) { lowFast = 0f; lowSlow = 0f; previousLow = 0f; kickPulse = 0f; volumePulse = 0f; peak = .06f }
        val elapsed = if (lastSpectrum == 0L) .05f else (now - lastSpectrum) / 1000f
        lastSpectrum = now
        val levels = FloatArray(24) { i ->
            val from = i * bins.size / 24; val end = max(from + 1, (i + 1) * bins.size / 24)
            if (silent) 0f else (from until min(end, bins.size)).map { bins[it] }.average().toFloat()
        }
        val bands = FloatArray(16) { i ->
            val from = (Math.pow(i / 16.0, 1.9) * (bins.size - 1)).toInt() + 1
            val end = max(from + 1, (Math.pow((i + 1) / 16.0, 1.9) * bins.size).toInt())
            if (silent) 0f else (from until min(end, bins.size)).maxOfOrNull { bins[it] } ?: 0f
        }
        val low = if (silent) 0f else kick
        val rms = if (silent || waveform.isEmpty()) 0f else sqrt(waveform.sumOf { (it * it).toDouble() } / waveform.size).toFloat()
        val energy = min(1f, rms * 1.8f + bins.drop(1).take(3).average().toFloat() * .34f)
        lowFast += (low - lowFast) * (1 - exp(-elapsed / if (low > lowFast) .016f else .07f))
        lowSlow += (low - lowSlow) * (1 - exp(-elapsed / if (low > lowSlow) .30f else .54f))
        peak = max(.06f, max(low, peak * .989f.pow(elapsed * 60)))
        val flux = max(0f, low - previousLow)
        val onset = min(1f, (max(0f, lowFast - lowSlow) * 1.62f + flux * 1.34f) / peak)
        previousLow = low; kickPulse = max(kickPulse * exp(-elapsed * 5.5f), onset * min(1f, low / .06f))
        val target = min(1.5f, (energy * .32f + kickPulse * .83f) * intensity)
        volumePulse += (target - volumePulse) * if (target > volumePulse) .72f else .24f
        val strike = flux > .008f && low > .018f && onset > .24f && now - lastStrike > 200
        if (strike) { lastStrike = now; upperStrike = !upperStrike }
        val strikeAtTop = upperStrike
        val strength = min(2f, kickPulse * intensity)
        val volume = if (currentStyle == "ripple") volumePulse else low
        post {
            if (!foregroundActive || released) return@post

            shader?.renderer?.setBands(bands)
            shader?.renderer?.setVolume(if (silent) 0f else volume)
            if (strike && currentStyle == "ripple") shader?.renderer?.addRipple(if (strikeAtTop) .43f else .57f, if (strikeAtTop) .97f else .03f, strength)
            removeCallbacks(resetSpectrum); postDelayed(resetSpectrum, 1200)
        }
    }

    init {
        setBackgroundColor(Color.BLACK)
        addView(backgroundLayer, LayoutParams(-1, -1)); backgroundLayer.addView(atmosphere, LayoutParams(-1, -1))
        addView(lyrics); addView(cover); addView(identity); identity.addView(title); identity.addView(artist)
        addView(clock); addView(top); addView(bottom); addView(notice); addView(download); addView(returnCurrent)
        returnCurrent.text = "回到当前歌词"; returnCurrent.gravity = Gravity.CENTER; returnCurrent.visibility = GONE
        returnCurrent.setOnClickListener { lyrics.resumeFollowing() }
        lyrics.onBrowsingChanged = { browsing -> returnCurrent.visibility = if (browsing) VISIBLE else GONE; requestLayout() }
        download.text = "下载当前沉浸效果"; download.contentDescription = "下载当前沉浸效果"; download.gravity = Gravity.CENTER; download.minHeight = d(48)
        download.setOnClickListener { message("正在下载沉浸效果…"); NativeImmersiveSession.emit("installCurrent", config.optString("selectedPlugin")) }
        clock.setOnClickListener { showControls(true) }; identity.setOnClickListener { showControls(true) }; cover.setOnClickListener { showControls(true) }
        lyrics.onBlank = { showControls(true) }
        lyrics.onBackgroundDrag = { phase, x, y -> backgroundGesture(phase, x, y) }
        lyrics.onLine = onLine@{ index ->
            val line = lyrics.lyricLines.getOrNull(index) ?: return@onLine
            val id = track.optString("id")
            dialog = themedDialog().setTitle("从这句播放").setMessage(line.text).setPositiveButton("从这句播放") { _, _ ->
                if (track.optString("id") == id) NativeImmersiveSession.emit("seekLine", JSONObject().put("id", id).put("position", max(0.0, line.time - config.optDouble("offset"))).toString())
                showControls(true)
            }.setNegativeButton("取消", null).create().also { present(it) }
        }
        seek.contentDescription = "沉浸歌词进度"
        seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onStartTrackingTouch(bar: SeekBar) { dragging = true; removeCallbacks(hide) }
            override fun onStopTrackingTouch(bar: SeekBar) { dragging = false; NativeImmersiveSession.emit("seek", bar.progress); showControls(true) }
            override fun onProgressChanged(bar: SeekBar, progress: Int, fromUser: Boolean) {
                if (fromUser) { timeStart.text = time(progress.toDouble()); if (!dragging) NativeImmersiveSession.emit("seek", progress) }
            }
        })
        bottom.addView(seek, LinearLayout.LayoutParams(-1, d(48)))
        val times = LinearLayout(context); times.addView(timeStart, LinearLayout.LayoutParams(0, -2, 1f)); times.addView(timeEnd)
        bottom.addView(times); bottom.addView(transport, LinearLayout.LayoutParams(-1, d(64)))
        top.visibility = INVISIBLE; bottom.visibility = INVISIBLE; notice.visibility = GONE
        clock.maxLines = 1; clock.fontFeatureSettings = "tnum"
        setOnApplyWindowInsetsListener { _, insets -> topInset = insets.systemWindowInsetTop; bottomInset = insets.systemWindowInsetBottom; requestLayout(); insets }
    }

    private fun d(value: Int) = (value * resources.displayMetrics.density).roundToInt()
    private fun label(size: Float) = TextView(context).apply { textSize = size; includeFontPadding = false; setTextColor(Color.WHITE); maxLines = 2 }
    private fun artwork() = SimpleDraweeView(context).apply {
        hierarchy = GenericDraweeHierarchyBuilder(resources).setActualImageScaleType(ScalingUtils.ScaleType.CENTER_CROP).build()
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    private fun tint(name: String, fallback: Int) = config.optInt(name, fallback)
    private fun surface() = com.lxnetease.music.mobile.ui.NativeSurface.drawable(config,tint("surface",0xe61b2430.toInt()),d(24).toFloat(),glass=true)
    private fun time(value: Double): String { val seconds = max(0, value.toInt() / 1000); return "%02d:%02d".format(seconds / 60, seconds % 60) }
    private fun button(label: String, glyph: String, primary: Boolean = false, action: () -> Unit) = NativeGlyphButton(context).apply {
        text = glyph; textSize = if (primary) 34f else 25f; gravity = Gravity.CENTER; contentDescription = label
        setTextColor(if (primary) tint("onGold", Color.BLACK) else tint("text", Color.WHITE))
        minWidth = d(48); minHeight = d(48); isFocusable = true; isClickable = true
        if (primary) background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(tint("gold", Color.YELLOW)) }
        setOnClickListener { showControls(true); action() }
    }

    fun configure(value: JSONObject) {
        val serialized = value.toString()
        if (appearanceText == serialized) return
        appearanceText = serialized; config = value
        intensity = value.optDouble("intensity", 1.35).toFloat()
        currentStyle = value.optString("style", "depth"); currentEffect = value.optString("effect", "native")
        setBackgroundColor(tint("background", Color.BLACK)); atmosphere.configure(value)
        (if(preview) null else NativeImmersiveSession.activity?.window?.decorView)?.let { decor ->
            val flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            decor.systemUiVisibility = if (value.optBoolean("isDark", true)) decor.systemUiVisibility and flags.inv() else decor.systemUiVisibility or flags
        }
        listOf(title, clock).forEach { it.setTextColor(tint("text", Color.WHITE)) }; artist.setTextColor(tint("muted", Color.LTGRAY))
        val family = value.optString("interfaceFamily", "sans-serif")
        listOf(title, artist, clock, timeStart, timeEnd, notice, download, returnCurrent).forEach { it.typeface = ReactFontManager.getInstance().getTypeface(family, Typeface.NORMAL, context.assets) }
        returnCurrent.setTextColor(tint("gold", Color.YELLOW)); returnCurrent.background = surface()
        timeStart.setTextColor(tint("muted", Color.LTGRAY)); timeEnd.setTextColor(tint("muted", Color.LTGRAY))
        seek.progressTintList = ColorStateList.valueOf(tint("gold", Color.YELLOW)); seek.thumbTintList = seek.progressTintList
        seek.progressBackgroundTintList = ColorStateList.valueOf(tint("muted", Color.LTGRAY))
        top.background = surface(); bottom.background = surface()
        download.setTextColor(tint("gold", Color.YELLOW)); download.background = surface(); download.visibility = if (config.optBoolean("selectedInstalled", true)) GONE else VISIBLE
        top.removeAllViews()
        top.addView(button("返回播放器", "\ue5c4") { onExit?.invoke() }, LinearLayout.LayoutParams(d(48), d(48)))
        val spacer = View(context); top.addView(spacer, LinearLayout.LayoutParams(0, 1, 1f))
        top.addView(button("装饰中心", "\ue3b7") { NativeImmersiveSession.emit("decorations", "lyrics") }, LinearLayout.LayoutParams(d(48), d(48)))
        transport.removeAllViews()
        transport.addView(button("上一首", "\ue045") { NativeImmersiveSession.emit("previous") }, LinearLayout.LayoutParams(0, d(56), 1f))
        playButton = button("播放", "\ue037", true) { NativeImmersiveSession.emit(if (NativeImmersiveSession.playing) "pause" else "play") }
        transport.addView(playButton, LinearLayout.LayoutParams(d(60), d(60)))
        transport.addView(button("下一首", "\ue044") { NativeImmersiveSession.emit("next") }, LinearLayout.LayoutParams(0, d(56), 1f))
        transport.addView(button("播放队列", "\ue03d") { NativeImmersiveSession.emit("queue") }, LinearLayout.LayoutParams(d(48), d(56)))
        if (gallerySource.isNotEmpty() && gallerySource != "queue") gallery?.update(if (gallerySource == "looks") lookRows() else config.optJSONArray(gallerySource) ?: JSONArray())
        updatePlayback(); updateLyricConfig(); requestLayout(); if (effectsReady) loadEffects()
    }

    fun updateTrack(value: JSONObject) {
        track = value; title.text = value.optString("title"); artist.text = value.optString("artist")
        identity.contentDescription = "${title.text}，${artist.text}，显示播放控制"
        cover.setImageURI(Uri.parse(value.optString("artwork")))
        lyrics.setLines(value.optJSONArray("lines") ?: JSONArray())
        effect?.updateTrack(value); shader?.setArtwork(value.optString("artwork"))
        if (effectsReady) loadEffects(); updatePlayback()
    }

    private fun updateLyricConfig() {
        val compact = width / resources.displayMetrics.density < 600
        clock.textSize = if (compact) 30f else 42f
        title.textSize = if (compact) 19f else 22f
        val size = when (currentStyle) { "rhythm" -> if (compact) 32 else 46; "ripple" -> if (compact) 26 else 34; "depth" -> if (compact) 28 else 38; "focus", "cosmos" -> if (compact) 27 else 36; else -> if (compact) 20 else 28 }
        val options = JSONObject(config.optJSONObject("lyric")?.toString() ?: "{}")
        options.put("font", size * config.optDouble("fontRatio", 1.0))
        options.put("alignment", config.optString("alignment", "auto").let { if (it == "auto") if (currentStyle in listOf("flow", "depth")) "left" else "center" else it })
        options.put("anchor", when(currentStyle) { "flow" -> .30; "depth" -> .32; "sleeve", "pet" -> .38; else -> .46 })
        options.put("single", currentStyle in listOf("rhythm", "ripple"))
        if (currentStyle in listOf("rhythm", "ripple")) options.put("spacing", 1.5)
        options.put("focusScale", if (resources.configuration.fontScale > 1.2f) 1.06 else 1.13)
        options.put("fontRevision", config.optInt("fontRevision"))
        options.put("fps", config.optInt("fps", 20))
        options.put("blur", effectsReady && currentStyle == "depth" && config.optBoolean("blur"))
        for (name in listOf("glow", "alternate", "dance")) options.put(name, effectsReady && options.optBoolean(name))
        options.put("reduced", reduced()); options.put("spring", config.optBoolean("spring", true))
        options.put("drag", config.optBoolean("drag", true)); options.put("translation", config.optBoolean("translation", true))
        options.put("empty", if (track.optString("title").isEmpty()) "选择一首歌" else "这首歌暂无歌词")
        lyrics.configure(options)
    }

    fun updatePlayback() {
        val playing = NativeImmersiveSession.playing
        lyrics.setClock(NativeImmersiveSession.currentPosition + config.optDouble("offset"), NativeImmersiveSession.rate, playing)
        seek.max = max(1, NativeImmersiveSession.duration.toInt()); seek.isEnabled = NativeImmersiveSession.duration > 0
        if (!dragging) seek.progress = NativeImmersiveSession.currentPosition.toInt()
        timeEnd.text = time(NativeImmersiveSession.duration)
        playButton?.text = if (playing) "\ue034" else "\ue037"; playButton?.contentDescription = if (playing) "暂停" else "播放"
        updateMotion(); sendSnapshot()
    }

    private fun updateMotion() {
        val available = foregroundActive && (preview || !NativeImmersiveSession.decorationForeground)
        val active = (NativeImmersiveSession.playing || preview) && available && effectsReady && !released && dialog == null && gallery == null
        atmosphere.running = active && !config.optBoolean("low") && config.optBoolean("motion", true) && !reduced()
        shader?.setAnimating(active && !reduced() && config.optBoolean("motion", true))
        effect?.setActive(active)
        lyrics.setForeground(available && !released && dialog == null && gallery == null && effect == null)
    }

    fun motionState() = JSONObject().put("playing", NativeImmersiveSession.playing).put("foregroundActive", foregroundActive)
        .put("effectsReady", effectsReady).put("released", released).put("dialogRefPresent", dialog != null).put("dialogShowing", dialog?.isShowing == true)
        .put("low", config.optBoolean("low")).put("motion", config.optBoolean("motion", true)).put("reduced", reduced()).put("attached", isAttachedToWindow)
        .put("style", currentStyle).put("effect", currentEffect).put("backgroundMode", config.optString("backgroundMode")).put("shaderPresent", shader != null)
        .put("atmosphereLayer", backgroundLayer.indexOfChild(atmosphere)).put("atmosphere", atmosphere.motionState())

    private fun reduced() = !ValueAnimator.areAnimatorsEnabled() || Settings.Global.getFloat(context.contentResolver, Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) == 0f || config.optBoolean("reduced")
    private fun showControls(value: Boolean) {
        if (screensaver) return
        controls = value; removeCallbacks(hide)
        for (view in listOf(top, bottom)) {
            view.animate().cancel()
            if (value) { view.visibility = VISIBLE; view.alpha = .9f }
            view.animate().alpha(if (value) 1f else 0f).setDuration(if (reduced()) 0 else 120)
                .setInterpolator(PathInterpolator(.23f, 1f, .32f, 1f)).withEndAction { if (!controls) view.visibility = INVISIBLE }.start()
        }
        if (value) postDelayed(hide, 4500)
        requestLayout()
    }

    private fun themedDialog() = AlertDialog.Builder(context).setNegativeButton("关闭", null)
    private fun dialogItems(labels: Array<String>) = object : ArrayAdapter<String>(context, android.R.layout.simple_list_item_1, labels) {
        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View =
            (super.getView(position, convertView, parent) as TextView).apply {
                setTextColor(tint("text", Color.WHITE))
                typeface = ReactFontManager.getInstance().getTypeface(config.optString("interfaceFamily", "sans-serif"), Typeface.NORMAL, context.assets)
                minHeight = d(56)
            }
    }
    private fun present(value: AlertDialog) {
        removeCallbacks(hide); dialog = value
        value.setOnDismissListener { if (dialog === value) { dialog = null; if (!released) { updateMotion(); showControls(true) } } }; value.show(); updateMotion()
        value.window?.setBackgroundDrawable(surface())
        value.window?.decorView?.let { decor ->
            fun tintChildren(view: View) {
                if (view is TextView) { view.setTextColor(tint("text", Color.WHITE)); view.typeface = ReactFontManager.getInstance().getTypeface(config.optString("interfaceFamily", "sans-serif"), view.typeface?.style ?: Typeface.NORMAL, context.assets) }
                if (view is android.view.ViewGroup) for (i in 0 until view.childCount) tintChildren(view.getChildAt(i))
            }
            tintChildren(decor)
        }
    }
    private fun emitSetting(key: String, value: Any?, plugin: String = "") {
        NativeImmersiveSession.emit("setting", JSONObject().put("key", key).put("value", value).put("plugin", plugin).toString())
    }
    private fun showGallery(heading: String, rows: JSONArray, presentation: String = "gallery", source: String = "", select: (JSONObject) -> Unit) {
        gallery?.dismiss(); removeCallbacks(hide)
        gallerySource = source
        gallery = NativeFeatureGallery(context, config, select, { gallery = null; gallerySource = ""; if (!released) { updateMotion(); showControls(true) } }, { NativeSceneView.preview(context, it, config) }).also { it.show(heading, rows, presentation) }
        updateMotion()
    }
    private fun showMenu(name: String, heading: String) {
        showGallery(heading, config.optJSONArray(name) ?: JSONArray(), if (name == "settings") "settings" else "gallery", name) { item ->
            if (item.has("action")) { gallery?.dismiss(); NativeImmersiveSession.emit(item.getString("action")) }
            else emitSetting(item.optString("key"), item.opt("value"), if (item.optString("type") == "toggle" && !item.optBoolean("value")) "" else item.optString("plugin"))
        }
    }
    private fun lookRows(): JSONArray {
        val choices = config.optJSONArray("looks") ?: JSONArray()
        for (i in 0 until choices.length()) { val row = choices.getJSONObject(i); row.put("selected", if (row.optString("effect") == "native") currentEffect == "native" && row.optString("style") == currentStyle else row.optString("effect") == currentEffect) }
        return choices
    }
    private fun showLooks() { showGallery("沉浸效果", lookRows(), source = "looks") { NativeImmersiveSession.emit("look", it.toString()) } }
    fun showQueue(rows: JSONArray) { showGallery("播放队列", rows, "queue", "queue") { NativeImmersiveSession.emit("queuePlay", it.toString()) } }
    fun updateQueue(rows: JSONArray) { if (gallerySource == "queue") gallery?.update(rows) }
    fun message(text: String) { gallery?.message(text); notice.text = text; notice.setTextColor(tint("text", Color.WHITE)); notice.visibility = if (text.isEmpty()) GONE else VISIBLE; requestLayout() }

    private fun loadEffects() {
        if (!effectsReady || released || !foregroundActive) return
        if (!config.optBoolean("selectedInstalled", true) || !config.optBoolean("effectsAllowed", true)) {
            effect?.close(); effect = null; shader?.setAnimating(false); shader = null
            backgroundKey = ""; backgroundLayer.removeAllViews(); backgroundLayer.addView(atmosphere, LayoutParams(-1, -1)); lyrics.visibility = VISIBLE
            if (config.optBoolean("effectsBlocked")) message("视效已暂停，歌词和播放控制仍可使用。可在设置中重试。")
            return
        }
        val key = listOf(currentEffect, currentStyle, config.optString("material"), config.optString("backgroundMode"), config.optString("shader"), track.optString("artwork"),
            config.optInt("background"), config.optString("externalPalette"), config.optString("shaderPalette"), config.optDouble("shaderAmplitude"), config.optDouble("scrim"),
            config.optBoolean("low"), config.optBoolean("motion"), config.optInt("fps"), reduced()).toString()
        if (backgroundKey == key) { effect?.configure(JSONObject(config.toString()).put("showLyrics",true)); return }
        backgroundKey = key
        effect?.close(); effect = null
        shader?.setAnimating(false); shader = null
        backgroundLayer.removeAllViews(); backgroundLayer.addView(atmosphere, LayoutParams(-1, -1))
        blurredCover = null
        val backgroundMode = config.optString("backgroundMode", "theme")
        val code = config.optString("shader")
        if (currentEffect.startsWith("mineradio:") || currentEffect.startsWith("folia:")) {
            val scene = NativeSceneView(context); effect = scene
            scene.configure(JSONObject(config.toString()).put("showLyrics", true).put("previewContainer",preview)); scene.updateTrack(track); scene.onBlank = { showControls(true) }
            backgroundLayer.addView(scene, LayoutParams(-1,-1)); lyrics.visibility = GONE; message("")
        } else if (code.isNotEmpty() && !config.optBoolean("low")) {
            val gl = GLShaderView(react.baseContext); shader = gl
            gl.setMaxRenderWidth(if (config.optBoolean("low")) 384 else 720); gl.setMaxFps(config.optInt("fps", 20))
            gl.renderer.setShaderSource(code)
            val base = tint("background", Color.BLACK)
            gl.renderer.setBaseColor(Color.red(base) / 255f, Color.green(base) / 255f, Color.blue(base) / 255f)
            gl.renderer.setParams(config.optDouble("shaderAmplitude", .06).toFloat(), 2f, 1.5f)
            gl.renderer.setBg(Color.red(base) / 255f, Color.green(base) / 255f, Color.blue(base) / 255f)
            config.optJSONArray("shaderPalette")?.let { colors ->
                val rgb = (0..2).flatMap { i -> val color = colors.getInt(i); listOf(Color.red(color) / 255f, Color.green(color) / 255f, Color.blue(color) / 255f) }
                gl.renderer.setColors(rgb[0], rgb[1], rgb[2], rgb[3], rgb[4], rgb[5], rgb[6], rgb[7], rgb[8])
            }
            gl.setArtwork(track.optString("artwork")); backgroundLayer.addView(gl, LayoutParams(-1, -1)); updatePlayback()
            if (backgroundMode != "theme") backgroundLayer.addView(View(context).apply { setBackgroundColor(tint("background", Color.BLACK)); alpha = config.optDouble("scrim", .8).toFloat() }, LayoutParams(-1, -1))
        } else if (track.optString("artwork").isNotEmpty() && (backgroundMode != "theme" || currentStyle in listOf("depth", "sleeve"))) {
            val image = artwork(); blurredCover = image
            val request = ImageRequestBuilder.newBuilderWithSource(Uri.parse(track.optString("artwork"))).setResizeOptions(ResizeOptions(384, 384)).setPostprocessor(IterativeBoxBlurPostProcessor(18)).build()
            image.controller = Fresco.newDraweeControllerBuilder().setImageRequest(request).build()
            image.alpha = if (backgroundMode == "theme") if (currentStyle == "depth") .10f else .17f else .25f
            backgroundLayer.addView(image, 0, LayoutParams(-1, -1))
        }
        lyrics.visibility = if (effect != null) GONE else VISIBLE
        if (currentStyle == "pet") cover.setImageURI(Uri.parse(config.optString("petArtwork"))) else cover.setImageURI(Uri.parse(track.optString("artwork")))
        updateMotion()
    }

    private fun sendSnapshot() { effect?.updatePlayback() }

    fun setForeground(value: Boolean) {
        if (value) updateLyricConfig()
        foregroundActive = value; lyrics.setForeground(value)
        if (!preview) NativeImmersiveSession.visibilityChanged()
        removeCallbacks(pulse); if (value && isAttachedToWindow) post(pulse)
        updatePlayback()
        if (value && effectsReady) loadEffects()
    }
    override fun onAttachedToWindow() {
        super.onAttachedToWindow(); released = false; if (!preview) NativeImmersiveSession.attach(this); AudioSpectrumModule.addNativeSink(spectrum)
        alpha = if (reduced()) 1f else .9f
        post { animate().alpha(1f).setDuration(if (reduced()) 0 else 120).setInterpolator(PathInterpolator(.23f, 1f, .32f, 1f)).withEndAction { if (isAttachedToWindow && !released) { effectsReady = true; updateLyricConfig(); loadEffects(); updateMotion() } }.start() }
        post(pulse)
    }
    override fun onDetachedFromWindow() { dispose(); super.onDetachedFromWindow() }
    override fun dispatchTouchEvent(event: MotionEvent): Boolean = if (preview) true else super.dispatchTouchEvent(event)
    fun dispose() {
        if (released) return
        released = true; effectsReady = false; animate().cancel(); removeCallbacks(hide); removeCallbacks(pulse); removeCallbacks(resetSpectrum)
        snapshots.shutdownNow()
        AudioSpectrumModule.removeNativeSink(spectrum); NativeImmersiveSession.detach(this)
        gallery?.dismiss(); gallery = null; dialog?.dismiss(); dialog = null; effect?.close(); effect = null; shader?.setAnimating(false); atmosphere.running = false
        lyrics.setForeground(false)
    }
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) { super.onSizeChanged(w, h, oldw, oldh); updateLyricConfig() }
    override fun onConfigurationChanged(value: android.content.res.Configuration) { super.onConfigurationChanged(value); updateLyricConfig(); requestLayout() }
    private fun backgroundGesture(phase: String, x: Float, y: Float) {
        if (reduced()) return
        val nx = (x / max(1, width)).coerceIn(0f, 1f); val ny = (y / max(1, height)).coerceIn(0f, 1f)
        effect?.pointer(phase, nx, ny)
        if (phase == "move") shader?.renderer?.setMouse(nx, ny)
        if (phase == "end" && currentStyle == "ripple") shader?.renderer?.addRipple(nx, 1f - ny, config.optDouble("intensity", 1.35).toFloat() * .8f)
    }
    override fun onTouchEvent(event: MotionEvent): Boolean {
        when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> { pointerX = event.x; pointerY = event.y; pointerMoved = false; backgroundGesture("start", event.x, event.y) }
            MotionEvent.ACTION_MOVE -> { if (hypot(event.x - pointerX, event.y - pointerY) > d(10)) pointerMoved = true; if (pointerMoved) backgroundGesture("move", event.x, event.y) }
            MotionEvent.ACTION_UP -> { backgroundGesture("end", event.x, event.y); if (!pointerMoved) showControls(true); performClick() }
            MotionEvent.ACTION_CANCEL -> backgroundGesture("cancel", event.x, event.y)
        }
        return true
    }
    override fun performClick(): Boolean { super.performClick(); return true }
    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val w = MeasureSpec.getSize(widthSpec); val h = MeasureSpec.getSize(heightSpec)
        setMeasuredDimension(w, h)
        backgroundLayer.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
        clock.measure(MeasureSpec.makeMeasureSpec((w * .35f).toInt(), MeasureSpec.AT_MOST), MeasureSpec.makeMeasureSpec(d(100), MeasureSpec.AT_MOST))
        val coverSize = if (currentStyle in listOf("sleeve", "pet")) min(w * .34f, h * .25f).toInt() else d(72)
        cover.measure(MeasureSpec.makeMeasureSpec(coverSize, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(coverSize, MeasureSpec.EXACTLY))
        val thumb = if (currentStyle in listOf("flow", "depth") && track.optString("artwork").isNotEmpty()) coverSize + d(16) else 0
        val identityWidth = if (currentStyle == "flow") w - d(48) - thumb - clock.measuredWidth - d(24) else w - d(48) - thumb
        identity.measure(MeasureSpec.makeMeasureSpec(max(d(64), identityWidth), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(160), MeasureSpec.AT_MOST))
        val margin = d(16); val controlsWidth = min(w - margin * 2, d(760))
        top.measure(MeasureSpec.makeMeasureSpec(w - d(24), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(56), MeasureSpec.EXACTLY))
        bottom.measure(MeasureSpec.makeMeasureSpec(controlsWidth, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(220), MeasureSpec.AT_MOST))
        notice.measure(MeasureSpec.makeMeasureSpec(w - d(48), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(72), MeasureSpec.AT_MOST))
        download.measure(MeasureSpec.makeMeasureSpec(min(w - d(48), d(360)), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(52), MeasureSpec.EXACTLY))
        returnCurrent.measure(MeasureSpec.makeMeasureSpec(min(w - d(48), d(200)), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(d(48), MeasureSpec.EXACTLY))
        val lyricTop = when(currentStyle) { "flow" -> topInset + max(identity.measuredHeight, coverSize) + d(112); "sleeve", "pet" -> topInset + coverSize + d(112); else -> topInset + d(56) }
        val lyricBottom = if (currentStyle == "depth") h - bottomInset - max(identity.measuredHeight, coverSize) - d(64) else h - bottomInset - d(24)
        lyrics.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(max(d(96), lyricBottom - lyricTop), MeasureSpec.EXACTLY))
    }
    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val w = r - l; val h = b - t; val margin = d(24)
        backgroundLayer.layout(0, 0, w, h)
        val center = currentStyle in listOf("sleeve", "pet")
        val thumb = currentEffect == "native" && currentStyle in listOf("flow", "depth") && track.optString("artwork").isNotEmpty()
        cover.visibility = if ((center || thumb) && currentEffect == "native") VISIBLE else GONE
        val identityTop = when(currentStyle) { "depth" -> h - bottomInset - max(identity.measuredHeight, cover.measuredHeight) - d(64); "flow" -> topInset + d(80); else -> h - bottomInset - identity.measuredHeight - d(24) }
        val coverTop = if (center) topInset + d(80) else identityTop
        val coverLeft = if (center) (w - cover.measuredWidth) / 2 else margin
        cover.layout(coverLeft, coverTop, coverLeft + cover.measuredWidth, coverTop + cover.measuredHeight)
        val identityLeft = margin + if (thumb) cover.measuredWidth + d(16) else 0
        identity.layout(identityLeft, identityTop, identityLeft + identity.measuredWidth, identityTop + identity.measuredHeight)
        identity.visibility = if (currentStyle in listOf("rhythm", "ripple") || currentEffect != "native") GONE else VISIBLE
        val clockTop = topInset + d(if (center || currentStyle == "flow") 80 else 48)
        clock.layout(w - clock.measuredWidth - margin, clockTop, w - margin, clockTop + clock.measuredHeight)
        val lyricTop = when(currentStyle) { "flow" -> topInset + max(identity.measuredHeight, cover.measuredHeight) + d(112); "sleeve", "pet" -> topInset + cover.measuredHeight + d(112); else -> topInset + d(56) }
        lyrics.layout(0, lyricTop, w, lyricTop + lyrics.measuredHeight)
        top.layout(d(12), topInset + d(8), w - d(12), topInset + d(8) + top.measuredHeight)
        val bottomTop = h - bottomInset - d(12) - bottom.measuredHeight
        bottom.layout((w - bottom.measuredWidth) / 2, bottomTop, (w + bottom.measuredWidth) / 2, bottomTop + bottom.measuredHeight)
        notice.layout(margin, max(topInset + d(80), bottomTop - notice.measuredHeight - d(12)), w - margin, bottomTop - d(12))
        download.layout((w - download.measuredWidth) / 2, h - bottomInset - d(100), (w + download.measuredWidth) / 2, h - bottomInset - d(48))
        val returnTop = min(lyrics.bottom - d(56), if (controls) bottomTop - d(56) else h - bottomInset - d(80))
        returnCurrent.layout((w - returnCurrent.measuredWidth) / 2, returnTop, (w + returnCurrent.measuredWidth) / 2, returnTop + returnCurrent.measuredHeight)
    }

    private class Atmosphere(context: android.content.Context) : View(context), android.view.Choreographer.FrameCallback {
        var running = false
            set(value) { if (field == value) return; val now = SystemClock.uptimeMillis(); if (value) startedAt = now else elapsed += now - startedAt; field = value; android.view.Choreographer.getInstance().removeFrameCallback(this); if (value && isAttachedToWindow) android.view.Choreographer.getInstance().postFrameCallback(this); invalidate() }
        private var elapsed = 0L
        private var startedAt = 0L
        private var callbacks = 0L
        private var draws = 0L
        private var config = JSONObject()
        private var lastFrame = 0L
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private var glow: Shader? = null
        private var secondary: Shader? = null
        fun configure(value: JSONObject) { config = value; rebuild(); invalidate() }
        private fun rebuild() {
            if (width > 0) {
                val gold = config.optInt("gold", Color.YELLOW); val raised = config.optInt("raised", Color.DKGRAY)
                fun gradient(color: Int, alpha: FloatArray, stops: FloatArray, x: Float, y: Float, rx: Float, ry: Float): Shader {
                    val shader = RadialGradient(0f, 0f, 1f, IntArray(alpha.size) { (color and 0xffffff) or ((alpha[it] * 255).toInt() shl 24) }, stops, Shader.TileMode.CLAMP)
                    val matrix = Matrix(); matrix.setScale(width * 1.3f * rx, height * 1.22f * ry); matrix.postTranslate(width * (-.15f + 1.3f * x), height * 1.22f * y); shader.setLocalMatrix(matrix); return shader
                }
                val focus = config.optString("style") == "focus"
                glow = gradient(gold, if (config.optBoolean("isDark", true)) floatArrayOf(.32f, .15f, 0f) else floatArrayOf(.40f, .22f, 0f), floatArrayOf(0f, .52f, 1f), .27f, if (focus) .73f else .94f, .57f, .68f)
                secondary = gradient(raised, floatArrayOf(.9f, .45f, 0f), floatArrayOf(0f, .65f, 1f), .68f, if (focus) .68f else .88f, .65f, .65f)
            }
        }
        override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) { rebuild() }
        override fun doFrame(time: Long) { callbacks++; if (running && isAttachedToWindow) { if (time - lastFrame >= 1_000_000_000L / config.optInt("fps", 20).coerceAtLeast(10)) { lastFrame = time; invalidate() }; android.view.Choreographer.getInstance().postFrameCallback(this) } }
        override fun onAttachedToWindow() { super.onAttachedToWindow(); if (running) android.view.Choreographer.getInstance().postFrameCallback(this) }
        override fun onDetachedFromWindow() { android.view.Choreographer.getInstance().removeFrameCallback(this); super.onDetachedFromWindow() }
        override fun onDraw(canvas: Canvas) {
            draws++
            val phase = (sin((elapsed + if (running) SystemClock.uptimeMillis() - startedAt else 0L) / 14000.0 * Math.PI) + 1) / 2
            val density = resources.displayMetrics.density
            canvas.save(); canvas.translate((-18 + 36 * phase).toFloat() * density, (10 - 20 * phase).toFloat() * density)
            canvas.scale((1.04 + phase * .04).toFloat(), (1.04 + phase * .04).toFloat(), width / 2f, height / 2f)
            paint.alpha = 255; paint.shader = secondary; canvas.drawRect(-30f, -30f, width + 30f, height + 30f, paint)
            paint.shader = glow; canvas.drawRect(-30f, -30f, width + 30f, height + 30f, paint); paint.shader = null; canvas.restore()
            if (config.optString("style") == "cosmos") for (i in 0 until 64) { paint.color = config.optInt("text", Color.WHITE); paint.alpha = ((.16 + i % 5 * .12) * (.6 + .35 * phase) * 255).toInt(); canvas.drawCircle(((i * 193 + 29) % 1000) / 1000f * width, ((i * 317 + 67) % 1000) / 1000f * height, if (i % 7 == 0) 1.8f else .8f, paint) }
        }
        fun motionState(): JSONObject {
            val now = SystemClock.uptimeMillis(); val time = elapsed + if (running) now - startedAt else 0L
            return JSONObject().put("running", running).put("attached", isAttachedToWindow).put("width", width).put("height", height)
                .put("visibility", visibility).put("alpha", alpha).put("elapsedMs", time).put("phase", (sin(time / 14000.0 * Math.PI) + 1) / 2)
                .put("callbacks", callbacks).put("draws", draws).put("lastFrameNanos", lastFrame).put("observedUptimeMs", now)
        }
    }
}
