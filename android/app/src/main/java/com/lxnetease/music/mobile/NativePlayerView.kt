package com.lxnetease.music.mobile

import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.drawee.generic.RoundingParams
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.postprocessors.IterativeBoxBlurPostProcessor
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.glshader.GLShaderView
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import com.lxnetease.music.mobile.ui.NativeFeatureGallery
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import com.lxnetease.music.mobile.ui.PlayerCardTransition
import com.lxnetease.music.mobile.visual.NativeSceneView
import com.lxnetease.music.mobile.visual.NativeCoverCarousel
import com.lxnetease.music.mobile.visual.NativeLyricParticles
import com.lxnetease.music.mobile.visual.NativeCoverReflection
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** 原生页面持有布局与播放时钟，业务动作回到现有 RN 播放器。 */
class NativePlayerView(private val react: ThemedReactContext, private val preview: Boolean = false) : FrameLayout(react) {
    private var openFrom:Rect?=null
    private var miniTransition: PlayerCardTransition? = null
    internal var expandFromMiniPlayer = false
    private var closingPlayer = false
    private var returnStart: PointF? = null
    private var returning = false
    private val content=FrameLayout(context)
    private var overviewSnapshot:Bitmap?=null
    private var overviewHandoffPending=false
    private val overviewPaint=Paint(Paint.FILTER_BITMAP_FLAG)
    private val backgroundLayer = FrameLayout(context)
    private var visual: NativeSceneView? = null
    private val root = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val header = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL }
    private val heading = label(16f)
    private val pages = com.lxnetease.music.mobile.ui.NativeMotion.Menu(context).apply { orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER;setPadding(dp(2),dp(2),dp(2),dp(2)) }
    private val coverTab = label(16f).apply { text="封面";gravity=Gravity.CENTER;maxLines=1;contentDescription="切换到封面";setOnClickListener { selectPage(false) } }
    private val lyricTab = label(16f).apply { text="歌词";gravity=Gravity.CENTER;maxLines=1;contentDescription="切换到歌词";setOnClickListener { selectPage(true) } }
    private val body = FrameLayout(context)
    private val scroll = ScrollView(context).apply { isFillViewport = true; clipToPadding = false }
    private val stage = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER }
    private val art = FrameLayout(context)
    private val cover = SimpleDraweeView(context)
    private val reflection = NativeCoverReflection(context, cover)
    private val ring = NativeCoverCarousel(context)
    private val particles = NativeLyricParticles(context)
    private val emptyCover = key("封面", "\ue405") {}
    private val identity = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val identityCard=FrameLayout(context)
    private val identityGlass=com.lxnetease.music.mobile.ui.NativeGlassBackdrop(context).apply { source=backgroundLayer; visibility=GONE }
    private val footerCard=FrameLayout(context)
    private val footerGlass=com.lxnetease.music.mobile.ui.NativeGlassBackdrop(context).apply { source=backgroundLayer; visibility=GONE }
    private val title = label(28f, true)
    private val artist = label(17f)
    private val caption = label(14f)
    private val line = ImmersiveLyricCanvas(context)
    private val lyrics = ImmersiveLyricCanvas(context)
    private val returnCurrent = label(15f)
    private val footer = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val seek = SeekBar(context)
    private val elapsed = label(12f)
    private val duration = label(12f)
    private val transport = com.lxnetease.music.mobile.ui.NativeMotion.Dock(context).apply { gravity = Gravity.CENTER }
    private val retry = LinearLayout(context).apply { gravity = Gravity.CENTER; visibility = GONE }
    private val buttons = LinkedHashMap<String, TextView>()
    private var look = JSONObject()
    private var details = JSONObject()
    private var track = JSONObject()
    private var gallery: NativeFeatureGallery? = null
    private var gallerySource = ""
    private var shader: GLShaderView? = null
    private var spin: android.animation.ObjectAnimator? = null
    private var backgroundKey = ""
    private var artworkKey = ""
    private var lyricKey = ""
    private var active = true
    private var attached = false
    private var ready = false
    private var seeking = false
    private var showingLyrics = false
    private var wide = false
    private var geometry = ""
    private var touchX = 0f
    private var touchY = 0f
    private var swiping = false
    private var dragTrack = ""
    private var flightFrom = ""
    private var flightDirection = 0
    private var ringKey = ""
    private var waitingMask = false
    private val load = Runnable { if (isForegroundActive) { ready = true; loadBackground() } }
    private val pulse = object : Runnable {
        override fun run() {
            if (!isForegroundActive) return
            updatePlayback(); postDelayed(this, 250)
        }
    }
    val isForegroundActive get() = attached && active && isShown && windowVisibility == VISIBLE && (preview || !NativeImmersiveSession.immersiveForeground && !NativeImmersiveSession.decorationForeground && NativeImmersiveSession.coverWorld==null)
    internal fun transitionCover() = cover.takeIf { it.visibility == VISIBLE }
    private val oem get() = details.optBoolean("oem")
    private fun emit(action: String, value: Any? = null) { if (!preview) { NativeImmersiveSession.emit("player:$action", value);if(action=="close") com.lxnetease.music.mobile.ui.NativeMotion.finishOverview(this) } }
    internal fun collapsePlayer() {
        if (preview || closingPlayer) return
        closingPlayer = true
        val close = { emit("close") }
        val coverView = cover.takeIf { it.visibility == VISIBLE }
        val motion = look.optBoolean("motion", true)
        val transition = miniTransition
        if (transition != null) {
            if (!motion || !transition.play(this, coverView, closing = true, done = close)) close()
            return
        }
        val from = com.lxnetease.music.mobile.ui.NativeMotion.bindOverviewPlayer(this, true)
            ?: openFrom?.takeIf { look.optBoolean("continuousMotion", true) }
        if (motion && from != null) com.lxnetease.music.mobile.ui.NativeMotion.expand(
            if (overviewSnapshot != null) content else this, true, from, close,
        ) else close()
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()
    private fun tint(key: String, fallback: Int) = look.optInt(key, fallback)
    private fun label(size: Float, bold: Boolean = false) = TextView(context).apply {
        textSize = size; includeFontPadding = false; setTextColor(Color.WHITE); maxLines = 2
        if (bold) setTypeface(null, Typeface.BOLD)
    }
    private fun key(name: String, glyph: String, run: () -> Unit) = NativeGlyphButton(context).apply {
        contentDescription = name; text = glyph; gravity = Gravity.CENTER; textSize = 28f; minWidth = dp(48); minHeight = dp(48)
        setTextColor(Color.WHITE); isFocusable = true
        setOnClickListener { run() }
    }
    private fun button(name: String, glyph: String, run: () -> Unit) = key(name, glyph, run).also { buttons[name] = it }
    private fun surface(color: Int, radius: Int = 20) = com.lxnetease.music.mobile.ui.NativeSurface.drawable(look,color,dp(radius).toFloat())
    init {
        setWillNotDraw(false);addView(content,LayoutParams(-1,-1));content.addView(backgroundLayer, LayoutParams(-1, -1));content.addView(root, LayoutParams(-1, -1))
        header.setPadding(dp(12), 0, dp(12), 0)
        header.addView(button("收起播放器", "\ue5cf", ::collapsePlayer), LinearLayout.LayoutParams(dp(48), dp(52)))
        heading.gravity = Gravity.CENTER; heading.text = "正在播放"
        pages.addView(coverTab,LinearLayout.LayoutParams(0,-1,1f));pages.addView(lyricTab,LinearLayout.LayoutParams(0,-1,1f))
        header.addView(FrameLayout(context).apply { addView(heading,LayoutParams(-1,-1));addView(pages,LayoutParams(dp(168),dp(52),Gravity.CENTER)) },LinearLayout.LayoutParams(0,-1,1f))
        header.addView(button("播放设置", "\ue5d3") { showOptions() }, LinearLayout.LayoutParams(dp(48), dp(52)))
        root.addView(header, LinearLayout.LayoutParams(-1, dp(60))); root.addView(body, LinearLayout.LayoutParams(-1, 0, 1f)); root.addView(footerCard)
        footerCard.addView(footerGlass,LayoutParams(-1,-1)); footerCard.addView(footer,LayoutParams(-1,-2))
        scroll.addView(stage, LayoutParams(-1, -2)); body.addView(scroll, LayoutParams(-1, -1)); body.addView(lyrics, LayoutParams(-1, -1)); body.addView(particles,LayoutParams(-1,-1))
        art.clipChildren = false; stage.clipChildren = false; scroll.clipChildren = false
        art.addView(reflection,LayoutParams(-1,-1)); art.addView(emptyCover, LayoutParams(-1, -1)); art.addView(cover, LayoutParams(-1, -1)); art.addView(ring, LayoutParams(-1,-1)); stage.addView(art)
        ring.onAction = { action,index -> if(action == "play") NativeImmersiveSession.queue.optJSONObject(index)?.let { NativeImmersiveSession.emit("queuePlay",it.toString()) } }
        identity.setPadding(dp(24), dp(12), dp(24), dp(12)); identity.addView(title); identity.addView(artist.apply { setPadding(0, dp(7), 0, dp(8)) }); identity.addView(caption)
        identity.addView(line, LinearLayout.LayoutParams(-1, dp(106))); identity.addView(retry, LinearLayout.LayoutParams(-1, dp(52)))
        identityCard.addView(identityGlass,LayoutParams(-1,-1)); identityCard.addView(identity,LayoutParams(-1,-2)); stage.addView(identityCard)
        cover.contentDescription="点击封面查看歌词";emptyCover.contentDescription="点击封面查看歌词"
        cover.setOnTouchListener { _, event -> coverGesture(event) }
        cover.setOnClickListener { togglePage() }
        cover.setOnLongClickListener { showOptions(); true }
        emptyCover.setOnClickListener { togglePage() }
        title.setOnClickListener { showOptions() }
        line.onBlank = { emit("immersive") }; line.onLine = { emit("immersive") }
        lyrics.onBlank = { selectPage(false) }; lyrics.onLine = { index -> NativeImmersiveSession.track.optJSONArray("lines")?.optJSONObject(index)?.let { row -> emit("seekLine", JSONObject().put("id", track.optString("id")).put("position", max(0.0, row.optDouble("time") - NativeImmersiveSession.appearance.optDouble("offset"))).toString()) } }
        returnCurrent.text = "回到当前歌词"; returnCurrent.gravity = Gravity.CENTER; returnCurrent.visibility = GONE
        returnCurrent.setOnClickListener { lyrics.resumeFollowing() }; body.addView(returnCurrent, LayoutParams(dp(200), dp(48), Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(12) })
        lyrics.onBrowsingChanged = { value -> returnCurrent.visibility = if (value && showingLyrics) VISIBLE else GONE }
        footer.setPadding(dp(20), 0, dp(20), dp(8)); seek.contentDescription = "播放进度"
        footer.addView(seek, LinearLayout.LayoutParams(-1, dp(48)))
        val times = LinearLayout(context); times.addView(elapsed, LinearLayout.LayoutParams(0, -2, 1f)); times.addView(duration); footer.addView(times)
        transport.addView(button("加入我喜欢", "\ue87e") { emit("favorite") }, LinearLayout.LayoutParams(0, dp(60), 1f))
        transport.addView(button("上一首", "\ue045") { emit("previous") }, LinearLayout.LayoutParams(0, dp(60), 1f))
        transport.addView(button("播放", "\ue037") { emit("toggle") }, LinearLayout.LayoutParams(dp(72), dp(72)))
        transport.addView(button("下一首", "\ue044") { emit("next") }, LinearLayout.LayoutParams(0, dp(60), 1f))
        transport.addView(button("播放队列", "\ue03d") { emit("queue") }, LinearLayout.LayoutParams(0, dp(60), 1f))
        footer.addView(transport, LinearLayout.LayoutParams(-1, dp(80)))
        for ((name, action) in listOf("重试原曲" to "retry", "播放离线可用歌曲" to "offline")) retry.addView(label(15f).apply {
            text = name; gravity = Gravity.CENTER; minHeight = dp(48); setOnClickListener { emit(action) }
        }, LinearLayout.LayoutParams(0, -1, 1f))
        seek.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onStartTrackingTouch(bar: SeekBar) { seeking = true }
            override fun onStopTrackingTouch(bar: SeekBar) { seeking = false; emit("seek", bar.progress) }
            override fun onProgressChanged(bar: SeekBar, value: Int, user: Boolean) { if (user) { elapsed.text = time(value.toDouble()); if (!seeking) emit("seek", value) } }
        })
        setPage(false)
    }
    fun configure(value: JSONObject) {
        look = value
        val material = value.optString("uiMaterial", value.optString("material"))
        val liquid=com.lxnetease.music.mobile.ui.NativeSurface.usesGlass(material)
        val frosted = material == "frosted-glass"
        root.setPadding(0, dp(value.optInt("systemTop")), 0, 0); content.setBackgroundColor(tint("background", Color.BLACK))
        val family = value.optString("interfaceFamily", "sans-serif")
        for (view in listOf(title, artist, caption, heading, coverTab, lyricTab, elapsed, duration, returnCurrent)) {
            view.typeface = ReactFontManager.getInstance().getTypeface(family, if (view === title) Typeface.BOLD else Typeface.NORMAL, context.assets)
            view.setTextColor(tint(if (view===heading || !liquid && view in listOf(artist, caption, elapsed, duration)) "muted" else "text", Color.WHITE))
        }
        for ((name, button) in buttons) { button.setTextColor(tint("text", Color.WHITE)); button.background = null; button.alpha = if (button.isEnabled) 1f else .35f
            if (name == "播放") {
                val simple = value.optBoolean("simple") && !liquid
                if (!frosted) button.background = surface(tint(if (simple) "text" else "gold", Color.YELLOW), 36)
                button.setTextColor(tint(if (frosted) "gold" else if (simple) "background" else "onGold", Color.BLACK))
                button.textSize = 38f
            }
        }
        emptyCover.setTextColor(tint("muted", Color.LTGRAY)); emptyCover.background = surface(tint("raised", Color.DKGRAY), 16)
        pages.background=surface(tint("surface",Color.DKGRAY),999);pages.enabledMotion=value.optBoolean("motion",true)
        seek.progressTintList = ColorStateList.valueOf(tint("gold", Color.YELLOW)); seek.thumbTintList = seek.progressTintList; seek.progressBackgroundTintList = ColorStateList.valueOf(tint("border", Color.DKGRAY))
        returnCurrent.background = surface(tint("surface", Color.DKGRAY)); returnCurrent.setTextColor(tint("gold", Color.YELLOW))
        for (i in 0 until retry.childCount) (retry.getChildAt(i) as TextView).apply { setTextColor(tint("text", Color.WHITE)); typeface = title.typeface; background = surface(tint("raised", Color.DKGRAY), 12) }
        val composition = value.optString("composition")
        val mode = value.optJSONObject("visual")?.optString("mode")
        ring.visibility = if (mode == "cover-ring" && !oem) VISIBLE else GONE
        cover.visibility = if (ring.visibility == VISIBLE || artworkKey.isEmpty()) GONE else VISIBLE
        emptyCover.visibility = if (ring.visibility == VISIBLE || artworkKey.isNotEmpty()) GONE else VISIBLE
        ring.configure(JSONObject(value.toString()).put("labels", false).put("maxSize", 220)); updateQueue()
        reflection.visibility = if (mode == "particle-lyrics" && !oem) VISIBLE else GONE
        cover.hierarchy.roundingParams = if (value.optString("coverStyle") == "vinyl" || composition == "disc") RoundingParams.asCircle() else RoundingParams.fromCornersRadius(dp(value.optInt("radius", 16).coerceIn(0, 32)).toFloat())
        identityGlass.visibility=if(liquid) VISIBLE else GONE; footerGlass.visibility=if(liquid) VISIBLE else GONE
        val glass=JSONObject(value.toString()).put("live",true)
        identityGlass.appearance(glass,dp(26).toFloat()); footerGlass.appearance(glass,dp(30).toFloat())
        footerCard.layoutParams=LinearLayout.LayoutParams(-1,-2).apply { if(liquid) { marginStart=dp(20); marginEnd=dp(20); bottomMargin=dp(16) } }
        identity.background = if (!liquid && composition in listOf("panel", "deck") && mode != "particle-lyrics") surface(tint("surface", Color.DKGRAY), 22) else null
        transport.background = if (composition == "deck" && mode != "particle-lyrics") surface(tint("raised", Color.DKGRAY), 22) else null
        if (gallerySource == "options") gallery?.update(value.optJSONArray("options") ?: JSONArray())
        setPage(value.optBoolean("lyricsPage") && !oem); configureLyrics(); geometry = ""; requestLayout(); if (ready) loadBackground(); updatePlayback()
    }
    fun details(value: JSONObject) {
        details = value
        val source = if (oem) value.optJSONObject("oemTrack") ?: JSONObject() else if(preview && track.length()>0) track else NativeImmersiveSession.track
        updateTrack(source)
        caption.text = listOf(value.optString("source"), value.optString("status")).filter { it.isNotEmpty() }.joinToString(" · ")
        retry.visibility = if (value.optBoolean("failed")) VISIBLE else GONE
        buttons["加入我喜欢"]?.apply { text = if (value.optBoolean("liked")) "\ue87d" else "\ue87e"; contentDescription = if (value.optBoolean("liked")) "从我喜欢移除" else "加入我喜欢"; isEnabled = !oem && value.optBoolean("canFavorite") && !value.optBoolean("saving"); alpha = if (isEnabled) 1f else .35f }
        for (name in listOf("上一首", "下一首", "播放")) buttons[name]?.apply { isEnabled = value.optBoolean("controls", true) && source.optString("id").isNotEmpty(); alpha = if (isEnabled) 1f else .35f }
        line.visibility = if (oem) GONE else VISIBLE
        setPage(showingLyrics && !oem)
        updatePlayback()
    }
    fun updateTrack(value: JSONObject) {
        if (oem && value === NativeImmersiveSession.track) return
        track = value
        val name = value.optString("title").ifEmpty { "选择一首喜欢的歌" }; if (title.text.toString() != name) title.text = name
        val singer = value.optString("artist"); if (artist.text.toString() != singer) artist.text = singer
        val image = value.optString("artwork")
        if (image != artworkKey) { artworkKey = image; cover.controller = Fresco.newDraweeControllerBuilder().setUri(Uri.parse(image)).setControllerListener(object:com.facebook.drawee.controller.BaseControllerListener<com.facebook.imagepipeline.image.ImageInfo>() { override fun onFinalImageSet(id:String?, info:com.facebook.imagepipeline.image.ImageInfo?, drawable:android.graphics.drawable.Animatable?) { reflection.invalidate() } }).build(); backgroundKey = ""; if (ready) loadBackground() }
        visual?.updateTrack(value)
        cover.visibility = if (image.isEmpty() || ring.visibility == VISIBLE) GONE else VISIBLE; emptyCover.visibility = if (image.isEmpty() && ring.visibility != VISIBLE) VISIBLE else GONE
        if (value.optString("id") != dragTrack) { art.animate().cancel(); art.translationX = 0f; art.alpha = 1f; dragTrack = value.optString("id") }
        val data = value.optJSONArray("lines") ?: JSONArray(); val dataKey = value.optString("id") + data.toString()
        if (lyricKey != dataKey) { lyricKey = dataKey; line.setLines(data); lyrics.setLines(data) }
        updateQueue(); startParticles()
    }
    fun updateQueue() { val rows = NativeImmersiveSession.queue; val key = rows.toString(); if (ringKey != key) { ringKey = key; ring.items(rows) }; val selected = (0 until rows.length()).firstOrNull { rows.getJSONObject(it).optString("id") == track.optString("id") } ?: 0; ring.selected(selected); if (gallerySource == "queue") gallery?.update(rows) }
    private fun startParticles() {
        if (flightDirection == 0 || track.optString("id") == flightFrom || line.lyricLines.isEmpty() || line.width <= 0 || waitingMask) return
        waitingMask = true
        postOnAnimation {
            waitingMask = false
            if (!isForegroundActive || line.width <= 0 || flightDirection == 0) return@postOnAnimation
            val direction = flightDirection; flightDirection = 0
            val mask = Bitmap.createBitmap(line.width,line.height.coerceAtLeast(1),Bitmap.Config.ARGB_8888); line.draw(Canvas(mask))
            val from = Rect(0,0,cover.width,cover.height); body.offsetDescendantRectToMyCoords(cover,from)
            val target = Rect(0,0,line.width,line.height); body.offsetDescendantRectToMyCoords(line,target)
            particles.cancel(); line.alpha = 0f; particles.start(mask,RectF(from),target.left.toFloat(),target.top.toFloat(),direction) { line.alpha = 1f }
        }
    }
    fun configureLyrics() {
        val appearance = if (preview) look.optJSONObject("immersive") ?: NativeImmersiveSession.appearance else NativeImmersiveSession.appearance
        val base = JSONObject(appearance.optJSONObject("lyric")?.toString() ?: "{}")
        base.put("fontRevision", appearance.optInt("fontRevision")).put("fps", look.optInt("fps", 20))
        base.put("text", String.format("#%06x", tint("text", Color.WHITE) and 0xffffff)).put("muted", String.format("#%06x", tint("muted", Color.LTGRAY) and 0xffffff))
        base.put("reduced", !android.animation.ValueAnimator.areAnimatorsEnabled() || !look.optBoolean("motion", true)).put("anchor", .35).put("alignment", look.optString("alignment", "center")).put("single", false)
        base.put("font", look.optDouble("lyricFont", 25.0)); lyrics.configure(base)
        val single = JSONObject(base.toString()).put("single", true).put("alignment", "center").put("font", if (resources.configuration.fontScale > 1.3f) 19 else 23).put("drag", false).put("blur", false)
        line.configure(single)
        if (gallerySource == "lyrics") gallery?.update(lyricMenu())
    }
    fun updatePlayback() {
        val playing = if (oem) details.optBoolean("oemPlaying") else NativeImmersiveSession.playing
        val position = if (oem) details.optDouble("oemPosition") else NativeImmersiveSession.currentPosition
        val length = if (oem) details.optDouble("oemDuration") else NativeImmersiveSession.duration
        val offset = NativeImmersiveSession.appearance.optDouble("offset")
        if (!oem) { line.setClock(position + offset, NativeImmersiveSession.rate, playing); lyrics.setClock(position + offset, NativeImmersiveSession.rate, playing) }
        seek.max = max(1, length.toInt()); seek.isEnabled = length > 0 && details.optBoolean("seekEnabled", true)
        if (!seeking) { seek.progress = position.toInt(); val text = time(position); if (elapsed.text.toString() != text) elapsed.text = text }
        val total = time(length); if (duration.text.toString() != total) duration.text = total
        buttons["播放"]?.apply { val glyph = if (playing) "\ue034" else "\ue037"; if (text.toString() != glyph) { text = glyph; contentDescription = if (playing) "暂停" else "播放" } }
        shader?.setAnimating(playing && isForegroundActive && gallery == null && ready && look.optBoolean("motion", true) && android.animation.ValueAnimator.areAnimatorsEnabled())
        visual?.setActive(!oem && (playing || preview) && isForegroundActive && gallery == null && ready)
        val rotate = !oem && playing && isForegroundActive && gallery == null && !showingLyrics && look.optBoolean("spin") && look.optString("coverStyle") == "vinyl" && android.animation.ValueAnimator.areAnimatorsEnabled()
        if (rotate && spin == null) spin = android.animation.ObjectAnimator.ofFloat(cover, View.ROTATION, cover.rotation, cover.rotation + 360f).apply { duration = 24000; repeatCount = android.animation.ValueAnimator.INFINITE; interpolator = android.view.animation.LinearInterpolator(); addUpdateListener { if (reflection.visibility == VISIBLE) reflection.invalidate() }; start() }
        else if (!rotate && spin != null) { spin?.cancel(); spin = null; if (look.optString("coverStyle") != "vinyl") cover.rotation = 0f }
        line.setForeground(isForegroundActive && !showingLyrics && gallery == null); lyrics.setForeground(isForegroundActive && showingLyrics && gallery == null)
        if (!isForegroundActive || gallery != null || !playing) { particles.cancel(); line.alpha = 1f } else startParticles()
    }
    private fun time(ms: Double): String { val seconds = max(0, ms.toInt() / 1000); return String.format(java.util.Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60) }
    private fun setPage(value: Boolean) {
        showingLyrics = value; scroll.visibility = if (value) GONE else VISIBLE; lyrics.visibility = if (value) VISIBLE else GONE
        pages.visibility=if(oem) GONE else VISIBLE;heading.visibility=if(oem) VISIBLE else GONE
        coverTab.isSelected=!value;lyricTab.isSelected=value
        coverTab.setTextColor(tint(if(!value) "onGold" else "text",Color.WHITE));lyricTab.setTextColor(tint(if(value) "onGold" else "text",Color.WHITE))
        pages.highlight(if(value) 1 else 0,tint("gold",Color.YELLOW),tint("accentEnd",tint("gold",Color.YELLOW)))
        line.setForeground(isForegroundActive && !value); lyrics.setForeground(isForegroundActive && value)
        if (!value) returnCurrent.visibility = GONE
    }
    private fun selectPage(value:Boolean) { if (!oem && showingLyrics!=value) { setPage(value); emit("page", showingLyrics) } }
    private fun togglePage() = selectPage(!showingLyrics)
    private fun loadBackground() {
        val source = look.optString("shader"); val configuredMode=look.optString("backgroundMode", "theme")
        val material=look.optString("uiMaterial",look.optString("material"))
        val mode=if(configuredMode=="theme" && com.lxnetease.music.mobile.ui.NativeSurface.usesGlass(material)) "cover" else configuredMode
        val key = "$mode/${look.optInt("background")}/$artworkKey/$source/${look.optBoolean("low") }/${look.optJSONObject("visual")}/$oem"
        if (key == backgroundKey) return
        backgroundKey = key; shader?.setAnimating(false); shader = null; visual?.close(); visual = null; backgroundLayer.removeAllViews()
        if (source.isNotEmpty() && !look.optBoolean("low")) {
            val gl = GLShaderView(react.baseContext); shader = gl; gl.setMaxRenderWidth(720); gl.setMaxFps(look.optInt("fps", 20)); gl.renderer.setShaderSource(source); gl.setArtwork(artworkKey)
            val color = tint("background", Color.BLACK); gl.renderer.setBg(Color.red(color)/255f, Color.green(color)/255f, Color.blue(color)/255f); backgroundLayer.addView(gl, LayoutParams(-1, -1))
        } else if (mode == "cover" && artworkKey.isNotEmpty()) {
            val image = SimpleDraweeView(context)
            image.alpha = when(material) { "liquid-glass" -> .62f; "frosted-glass" -> .38f; else -> .22f }
            image.hierarchy.actualImageScaleType = com.facebook.drawee.drawable.ScalingUtils.ScaleType.CENTER_CROP
            val request = ImageRequestBuilder.newBuilderWithSource(Uri.parse(artworkKey)).setResizeOptions(ResizeOptions(384,384)).setPostprocessor(IterativeBoxBlurPostProcessor(18)).build()
            image.controller = Fresco.newDraweeControllerBuilder().setImageRequest(request).setControllerListener(object:com.facebook.drawee.controller.BaseControllerListener<com.facebook.imagepipeline.image.ImageInfo>() {
                override fun onFinalImageSet(id:String?,info:com.facebook.imagepipeline.image.ImageInfo?,drawable:android.graphics.drawable.Animatable?) { identityGlass.refresh(); footerGlass.refresh() }
            }).build(); backgroundLayer.addView(image, LayoutParams(-1,-1))
        }
        backgroundLayer.addView(com.lxnetease.music.mobile.ui.NativeMotion.Atmosphere(context),LayoutParams(-1,-1))
        val options = look.optJSONObject("visual") ?: JSONObject()
        if (!oem && options.optString("mode", "off") !in listOf("off", "cover-ring", "particle-lyrics") && !look.optBoolean("low")) {
            visual = NativeSceneView(context).also { scene -> scene.configure(JSONObject(look.toString()).put("effect", options.optString("mode")).put("visual", options).put("preview",preview && !NativeImmersiveSession.playing).put("showLyrics", false)); scene.updateTrack(track); backgroundLayer.addView(scene, LayoutParams(-1,-1)) }
        }
        identityGlass.refresh();footerGlass.refresh()
        updatePlayback()
    }
    private fun showOptions() {
        if (preview) return
        val rows = look.optJSONArray("options") ?: JSONArray(); showGallery("播放设置", rows, source = "options") {
            if (it.has("action")) { gallery?.dismiss(); gallery = null }; emit("option", it.toString())
        }
    }
    private fun lyricMenu(): JSONArray {
        val appearance = NativeImmersiveSession.appearance
        val looks = JSONArray(appearance.optJSONArray("looks")?.toString() ?: "[]")
        for (i in 0 until looks.length()) { val item = looks.getJSONObject(i); item.put("selected", if (item.optString("effect") == "native") appearance.optString("effect") == "native" && appearance.optString("style") == item.optString("style") else appearance.optString("effect") == item.optString("effect")) }
        return JSONArray().put(JSONObject().put("label", "沉浸效果").put("detail", "预览并选择歌词与视效").put("presentation", "gallery").put("choices", looks)).put(JSONObject().put("label", "歌词设置").put("detail", "字体、排版与高亮").put("presentation", "settings").put("choices", appearance.optJSONArray("settings")))
    }
    fun showQueue(rows: JSONArray) { showGallery("播放队列", rows, "queue", "queue") { NativeImmersiveSession.emit("queuePlay", it.toString()) } }
    private fun showGallery(name: String, rows: JSONArray, presentation: String = "settings", source: String = "", select: (JSONObject) -> Unit) {
        gallery?.dismiss(); gallerySource = source; gallery = NativeFeatureGallery(context, look, select, { gallery = null; gallerySource = ""; updatePlayback() }, { NativeSceneView.preview(context, it, look) }).also { it.show(name, rows, presentation) }; updatePlayback()
    }
    fun message(text: String) { gallery?.message(text); if (gallery == null && text.isNotEmpty()) caption.text = text }
    private fun coverGesture(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) { art.animate().cancel(); touchX = event.rawX - art.translationX; touchY = event.rawY; swiping = false; return true }
        val dx = event.rawX - touchX; val dy = event.rawY - touchY
        when (event.actionMasked) {
            MotionEvent.ACTION_MOVE -> if (abs(dx) > dp(12) && abs(dx) > abs(dy)*1.3f || swiping) { swiping = true; parent.requestDisallowInterceptTouchEvent(true); art.animate().cancel(); art.translationX = dx }
            MotionEvent.ACTION_UP -> { if (swiping && abs(dx) > max(dp(40).toFloat(), art.width*.18f)) { if (look.optJSONObject("visual")?.optString("mode") == "particle-lyrics" && look.optBoolean("motion",true) && android.animation.ValueAnimator.areAnimatorsEnabled()) { flightFrom = track.optString("id"); flightDirection = if (dx < 0) 1 else -1 }; emit(if (dx < 0) "next" else "previous") } else if (!swiping) cover.performClick(); art.animate().translationX(0f).setDuration(if (look.optBoolean("motion",true)) 180 else 0).setInterpolator(NativeGlyphButton.curve).start(); parent.requestDisallowInterceptTouchEvent(false) }
            MotionEvent.ACTION_CANCEL -> { art.animate().translationX(0f).setDuration(120).setInterpolator(NativeGlyphButton.curve).start(); parent.requestDisallowInterceptTouchEvent(false) }
        }
        return true
    }
    fun refreshVisibility() = setActive(active)
    fun setActive(value: Boolean) { active = value;if(value && !preview && attached && isShown) com.lxnetease.music.mobile.ui.NativeMotion.bindOverviewPlayer(this)?.let { openFrom=it;requestLayout() }; line.setForeground(isForegroundActive && !showingLyrics); lyrics.setForeground(isForegroundActive && showingLyrics); removeCallbacks(pulse); removeCallbacks(load); if (isForegroundActive) { post(pulse); if (!ready) postDelayed(load, 120) }; updatePlayback() }
    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        attached = true
        ready = false
        closingPlayer = false
        if (!preview) {
            NativeImmersiveSession.attachPlayer(this)
            val held = com.lxnetease.music.mobile.ui.NativeMotion.bindOverviewPlayer(this)
            openFrom = held ?: com.lxnetease.music.mobile.ui.NativeMotion.source()
            androidx.core.view.OneShotPreDrawListener.add(this) {
                if (held == null && look.optBoolean("motion", true) && look.optBoolean("continuousMotion", true)) {
                    if (expandFromMiniPlayer) miniTransition = PlayerCardTransition.take()
                    val coverView = cover.takeIf { it.visibility == VISIBLE }
                    val opened = miniTransition?.play(this, coverView, closing = false) == true
                    if (!opened && openFrom != null) com.lxnetease.music.mobile.ui.NativeMotion.expand(this, source = openFrom)
                }
            }
        }
        setActive(active)
    }
    override fun onDetachedFromWindow() { miniTransition?.dispose();miniTransition=null;overviewHandoffPending=false;overviewSnapshot=null;content.animate().cancel();attached = false; ready = false; spin?.cancel(); spin = null; removeCallbacks(pulse); removeCallbacks(load); gallery?.dismiss(); gallery = null; shader?.setAnimating(false); visual?.close(); visual = null; backgroundKey = ""; line.setForeground(false); lyrics.setForeground(false); NativeImmersiveSession.detachPlayer(this); super.onDetachedFromWindow() }
    override fun onWindowVisibilityChanged(value: Int) { super.onWindowVisibilityChanged(value); if (attached) setActive(active) }
    override fun onVisibilityAggregated(visible: Boolean) { super.onVisibilityAggregated(visible); if (attached) setActive(active) }
    override fun dispatchTouchEvent(event: MotionEvent): Boolean { if (preview) return true; if (event.actionMasked == MotionEvent.ACTION_DOWN) emit("interaction"); return super.dispatchTouchEvent(event) }
    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                val headerTop = content.top + root.top + header.top
                returnStart = if (!closingPlayer && gallery == null && look.optBoolean("returnPreview", true) &&
                    look.optBoolean("motion", true) && miniTransition?.canScrub() == true &&
                    event.y >= headerTop && event.y < headerTop + header.height)
                    PointF(event.rawX, event.rawY) else null
            }
            MotionEvent.ACTION_MOVE -> returnStart?.let { start ->
                val drop = event.rawY - start.y
                if (drop > dp(14) && drop > abs(event.rawX - start.x) * 1.4f) {
                    returning = true
                    parent?.requestDisallowInterceptTouchEvent(true)
                    miniTransition?.scrub(this, transitionCover(), returnProgress(drop))
                    return true
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> returnStart = null
        }
        return super.onInterceptTouchEvent(event)
    }

    private fun returnProgress(drop: Float) = 1f - (drop / max(dp(108).toFloat(), height * .60f)).coerceIn(0f, 1f)

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val start = returnStart
        if (!returning || start == null) return super.onTouchEvent(event)
        val progress = returnProgress(event.rawY - start.y)
        when (event.actionMasked) {
            MotionEvent.ACTION_MOVE -> miniTransition?.scrub(this, transitionCover(), progress)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
                returning = false
                returnStart = null
                parent?.requestDisallowInterceptTouchEvent(false)
                if (event.actionMasked == MotionEvent.ACTION_UP && progress <= .7f) collapsePlayer()
                else if (miniTransition?.play(this, transitionCover(), closing = false) != true) miniTransition?.dispose()
            }
        }
        return true
    }
    private val relayout = Runnable { if (isAttachedToWindow && width > 0 && height > 0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if (isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDraw(canvas:Canvas) { super.onDraw(canvas);overviewSnapshot?.let { canvas.drawBitmap(it,null,Rect(0,0,width,height),overviewPaint) } }
    override fun dispatchDraw(canvas: Canvas) {
        val transition = miniTransition
        if (transition == null) super.dispatchDraw(canvas)
        else transition.draw(this, canvas) { super.dispatchDraw(canvas) }
    }
    override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) {
        super.onLayout(changed,l,t,r,b)
        if(preview || !active || !attached || !isShown || look.length()==0 || overviewHandoffPending) return
        val from=com.lxnetease.music.mobile.ui.NativeMotion.bindOverviewPlayer(this,true) ?: return
        val snapshot=com.lxnetease.music.mobile.ui.NativeMotion.overviewFrame(this) ?: return
        overviewHandoffPending=true;overviewSnapshot=snapshot;openFrom=from;invalidate()
        com.lxnetease.music.mobile.ui.NativeMotion.expand(content,source=from)
        val reveal=Runnable { if(overviewSnapshot===snapshot) { overviewHandoffPending=false;if(isAttachedToWindow) com.lxnetease.music.mobile.ui.NativeMotion.revealOverviewPlayer(this) } }
        if(android.os.Build.VERSION.SDK_INT>=29 && isHardwareAccelerated) viewTreeObserver.registerFrameCommitCallback { post(reveal) }
        else postOnAnimation { postOnAnimation(reveal) }
    }
    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val width = MeasureSpec.getSize(widthSpec); val height = MeasureSpec.getSize(heightSpec); val key = "$width/$height/${resources.configuration.fontScale}/${look.optBoolean("simple") }"
        if (key != geometry) {
            geometry = key; val density = resources.displayMetrics.density; wide = width > height && width/density >= 680
            stage.orientation = if (wide) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
            val short = wide && height/density < 500
            val available = max(dp(80), height - root.paddingTop - dp(60) - dp(148))
            val coverSize = min(if (wide) width*.4f else width*.78f, min(available*(if(wide) .82f else .54f), dp(430).toFloat())).toInt().coerceAtLeast(dp(80))
            art.layoutParams = LinearLayout.LayoutParams(if (ring.visibility == VISIBLE) if (wide) (width*.45f).toInt() else width-dp(32) else coverSize, coverSize).apply { gravity = Gravity.CENTER; topMargin = dp(12); bottomMargin = dp(12) }
            reflection.translationY = coverSize + dp(4).toFloat()
            identityCard.layoutParams = if (wide) LinearLayout.LayoutParams(0, -2, 1f) else LinearLayout.LayoutParams(-1, -2).apply {
                if(com.lxnetease.music.mobile.ui.NativeSurface.usesGlass(look.optString("uiMaterial",look.optString("material")))) { marginStart=dp(20); marginEnd=dp(20) }
            }
            line.layoutParams = LinearLayout.LayoutParams(-1, dp(if (short) 64 else 106))
            caption.visibility = if (short || caption.text.isEmpty()) GONE else VISIBLE
            title.maxLines = if(short) 1 else 2
            if(short) heading.text = details.optString("source","正在播放")
            stage.setPadding(dp(if (wide) 24 else 0), 0, dp(if (wide) 24 else 0), dp(12))
            title.textSize = if (width/density<500 || resources.configuration.fontScale>1.3f) 23f else 29f
        }
        super.onMeasure(widthSpec, heightSpec)
    }
}

class NativePlayerViewManager : SimpleViewManager<NativePlayerView>() {
    override fun getName() = "LXNativePlayer"
    override fun createViewInstance(context: ThemedReactContext) = NativePlayerView(context)
    override fun onDropViewInstance(view:NativePlayerView) { com.lxnetease.music.mobile.ui.NativeMotion.finishOverview(view);super.onDropViewInstance(view) }
    @ReactProp(name = "configuration") fun configuration(view: NativePlayerView, value: String?) { if (value != null) view.configure(JSONObject(value)) }
    @ReactProp(name = "details") fun details(view: NativePlayerView, value: String?) { if (value != null) view.details(JSONObject(value)) }
    @ReactProp(name = "active", defaultBoolean = true) fun active(view: NativePlayerView, value: Boolean) = view.setActive(value)
    @ReactProp(name = "expandFromMiniPlayer") fun expandFromMiniPlayer(view: NativePlayerView, value: Boolean) { view.expandFromMiniPlayer = value }
}
