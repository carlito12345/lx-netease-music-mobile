package com.lxnetease.music.mobile.ui

import android.app.Activity
import android.app.Dialog
import android.content.Context
import android.content.ContextWrapper
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.react.views.text.ReactFontManager
import com.facebook.react.bridge.ReactContext
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.plugins.PluginStore
import com.lxnetease.music.mobile.plugins.PluginDownloadBoard
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import com.lxnetease.music.mobile.visual.NativeSceneView
import android.text.Editable
import android.text.TextWatcher
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.*

/** Android 列表承载歌曲与选项，设置按功能分组，外观预览沿用 PluginStore。 */
class NativeFeatureGallery(
    context: Context,
    private val theme: JSONObject,
    private val onSelect: (JSONObject) -> Unit,
    private val onDismiss: () -> Unit,
    private val livePreview: ((JSONObject) -> View?)? = null,
) {
    private val owner: Context = run {
        var value = context
        while (value is ContextWrapper && value !is Activity && value.baseContext !== value) value = value.baseContext
        (value as? Activity)?.takeUnless { it.isFinishing || it.isDestroyed }
            ?: NativeImmersiveSession.activity?.takeUnless { it.isFinishing || it.isDestroyed }
            ?: (context as? ReactContext)?.currentActivity?.takeUnless { it.isFinishing || it.isDestroyed } ?: context
    }
    private val dialog = NativeMotion.Panel(owner, android.R.style.Theme_Material_NoActionBar,anchored=false)
    private val root = LinearLayout(owner).apply { orientation = LinearLayout.VERTICAL }
    private val bar = LinearLayout(owner).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(12), dp(8), dp(16), dp(8)) }
    private val title = label(30f, true)
    private val search = EditText(owner)
    private val status = label(14f)
    private val body = FrameLayout(owner)
    private val grid = GridView(owner).apply { horizontalSpacing = dp(20); verticalSpacing = dp(24); stretchMode = GridView.STRETCH_COLUMN_WIDTH; clipToPadding = false; setPadding(dp(24), dp(12), dp(24), dp(32)) }
    private val list = object : ListView(owner) {
        private var startY = 0f
        private var canSlide = false
        private var dragging = false
        private var highlighted: View? = null

        override fun dispatchTouchEvent(event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    startY = event.y
                    canSlide = animateChoices() && !canScrollVertically(-1) && !canScrollVertically(1) && optionAt(event) != null
                }
                MotionEvent.ACTION_MOVE -> if (canSlide) {
                    if (!dragging && abs(event.y - startY) > ViewConfiguration.get(context).scaledTouchSlop) {
                        val cancel = MotionEvent.obtain(event).apply { action = MotionEvent.ACTION_CANCEL }
                        super.dispatchTouchEvent(cancel)
                        cancel.recycle()
                        dragging = true
                    }
                    if (dragging) {
                        highlight(optionAt(event))
                        return true
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
                    val selected = if (dragging && event.actionMasked == MotionEvent.ACTION_UP) optionAt(event) else null
                    val wasDragging = dragging
                    canSlide = false
                    dragging = false
                    highlight(null)
                    if (wasDragging) {
                        selected?.performClick()
                        return true
                    }
                }
            }
            return super.dispatchTouchEvent(event)
        }

        private fun optionAt(event: MotionEvent): View? = getChildAt(pointToPosition(event.x.toInt(), event.y.toInt()) - firstVisiblePosition)

        private fun highlight(view: View?) {
            if (highlighted === view) return
            highlighted?.foreground = null
            highlighted = view
            view?.foreground = GradientDrawable().apply {
                setColor((color("gold", Color.WHITE) and 0xffffff) or 0x26000000)
                cornerRadius = dp(16).toFloat()
            }
        }
    }.apply { divider = null; dividerHeight = 0; clipToPadding = false; setPadding(dp(24), dp(4), dp(24), dp(24)) }
    private val empty = label(16f).apply { gravity = Gravity.CENTER; setPadding(dp(24), dp(24), dp(24), dp(24)); visibility = View.GONE }
    private val worker = Executors.newSingleThreadExecutor { task -> Thread(task, "lx-feature-preview").apply { isDaemon = true } }
    private data class Page(val heading: String, val items: List<JSONObject>, val presentation: String, val position: Int, val query: String)
    private val stack = ArrayList<Page>()
    private var heading = ""
    private var presentation = "gallery"
    private var sourceRows = JSONArray()
    private var items = emptyList<JSONObject>()
    private var filtered = items
    private var detail = false
    private var detailFrom:Rect?=null
    private var detailItem: JSONObject? = null
    private var closed = false
    private var releasePreview: (() -> Unit)? = null
    private var firstVisible = 0
    private var settingsScroll: ScrollView? = null
    private val adapter = object : BaseAdapter() {
        override fun getCount() = filtered.size
        override fun getItem(position: Int) = filtered[position]
        override fun getItemId(position: Int) = position.toLong()
        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
            val item = filtered[position]
            if (presentation == "queue" || presentation == "choices") return listRow(item, convertView)
            val card = (convertView as? NativeMotion.Card) ?: NativeMotion.Card(owner).apply { orientation = LinearLayout.VERTICAL;tint=color("gold",Color.WHITE);corner=20f }
            card.removeAllViews(); card.orientation = LinearLayout.VERTICAL; card.background = surface(); card.setPadding(dp(14), dp(14), dp(14), dp(14))
            if (item.has("choices") || item.has("action") && !hasPreview(item)) {
                card.addView(settingRow(item), LinearLayout.LayoutParams(-1, -2)); return card
            }
            val preview = Preview(item)
            preview.contentDescription = "放大预览，${item.optString("label")}"
            pressed(preview) { showDetail(item) }
            card.addView(preview, LinearLayout.LayoutParams(-1, dp(if (item.optString("plugin").startsWith("font.")) 150 else 190)))
            card.addView(label(19f, true).apply { text = item.optString("label"); setPadding(0, dp(14), 0, dp(4)); maxLines = 3 }, LinearLayout.LayoutParams(-1, -2))
            val description = item.optString("detail")
            if (description.isNotEmpty()) card.addView(label(14f).apply { text = description; setTextColor(color("muted", 0xffa9b5c5.toInt())); setPadding(0, 0, 0, dp(8)); maxLines = 4 })
            card.addView(action(actionLabel(item), item.optBoolean("selected")) { choose(item) }, LinearLayout.LayoutParams(-1, dp(48)))
            return card
        }
    }
    init {
        root.setBackgroundColor(color("background", 0xff080d13.toInt()))
        val back = icon("返回", "\ue5c4") { back() }
        bar.addView(back, LinearLayout.LayoutParams(dp(48), dp(48))); bar.addView(View(owner), LinearLayout.LayoutParams(0, 1, 1f))
        bar.addView(action("完成") { dismiss() }.apply { background = null; setTextColor(color("gold", Color.WHITE)); minimumWidth = dp(64); maxLines = 1 }, LinearLayout.LayoutParams(-2, dp(48)))
        root.addView(bar); root.addView(title.apply { setPadding(dp(24), dp(8), dp(24), dp(16)); maxLines = 2 })
        search.apply { hint = "搜索名称"; textSize = 17f; isSingleLine = true; setPadding(dp(16), 0, dp(16), 0); setTextColor(color("text", Color.WHITE)); setHintTextColor(color("muted", Color.LTGRAY)); background = surface(); typeface = title.typeface
            addTextChangedListener(object : TextWatcher { override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}; override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) { filter() }; override fun afterTextChanged(s: Editable?) {} }) }
        root.addView(search, LinearLayout.LayoutParams(-1, dp(48)).apply { marginStart = dp(24); marginEnd = dp(24); bottomMargin = dp(12) })
        root.addView(status.apply { setPadding(dp(24), dp(4), dp(24), dp(8)); visibility = View.GONE; accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }); root.addView(body, LinearLayout.LayoutParams(-1, 0, 1f))
        grid.adapter = adapter; list.adapter = adapter
        root.addOnLayoutChangeListener { _, l, _, r, _, _, _, _, _ ->
            val width = (r - l) / owner.resources.displayMetrics.density
            val columns = ((width - 48) / (if (owner.resources.configuration.fontScale >= 1.3f) 320 else 270)).toInt().coerceIn(1, 3)
            if (grid.numColumns != columns) grid.numColumns = columns
        }
        val container = FrameLayout(owner); container.addView(root, FrameLayout.LayoutParams(-1, -1))
        container.addView(PluginDownloadBoard(owner).apply { configure(theme) }, FrameLayout.LayoutParams(-1, -1)); dialog.setContentView(container)
        dialog.setOnKeyListener { _, key, event -> if (key == android.view.KeyEvent.KEYCODE_BACK && event.action == android.view.KeyEvent.ACTION_UP && (detail || stack.isNotEmpty())) { back(); true } else false }
    }
    private val galleryWindow = GalleryWindow(dialog, owner as? Activity) {
        closed = true
        try { releasePreview?.invoke() } finally {
            releasePreview = null
            worker.shutdownNow()
            onDismiss()
        }
    }
    private fun dp(value: Int) = (value * owner.resources.displayMetrics.density).roundToInt()
    private fun animateChoices() = presentation == "choices" && theme.optBoolean("motion", true) &&
        NativeMotion.allowed() && NativeMotion.richVisuals(owner, theme.optBoolean("enhancedVisuals", true))
    private fun color(key: String, fallback: Int) = theme.optInt(key, fallback)
    private fun label(size: Float, bold: Boolean = false) = TextView(owner).apply {
        textSize = size; includeFontPadding = false; setTextColor(color("text", Color.WHITE)); minHeight = dp(24)
        typeface = ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily", "sans-serif"), if (bold) Typeface.BOLD else Typeface.NORMAL, owner.assets)
    }
    private fun surface() = NativeSurface.drawable(theme,color("surface",0xff141e2b.toInt()),dp(20).toFloat())
    private fun hasPreview(item: JSONObject) = item.optBoolean("preview") || item.has("theme") || item.has("style") || item.has("effect") || item.has("lyricColors") || item.optString("previewType").isNotEmpty() || item.optString("previewUri").isNotEmpty()
    private fun copyRows(rows: JSONArray) = (0 until rows.length()).map { JSONObject(rows.getJSONObject(it).toString()) }
    private fun choiceRows(item: JSONObject): List<JSONObject> = copyRows(item.getJSONArray("choices")).onEach { row ->
        if (item.optString("key").isNotEmpty()) row.put("key", item.optString("key"))
        if (item.has("value") && row.has("value")) row.put("selected", row.opt("value") == item.opt("value"))
    }
    private fun pressed(view: View, run: () -> Unit) {
        view.isClickable = true; view.isFocusable = true; view.setOnClickListener { NativeMotion.remember(view);run() }
        view.setOnTouchListener { v, event -> NativeMotion.press(v,event) };view.setOnHoverListener { v,event -> NativeMotion.hover(v,event) }
    }
    private fun rowText(item: JSONObject, size: Float = 17f) = LinearLayout(owner).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_VERTICAL
        addView(label(size, item.optBoolean("selected")).apply { text = item.optString("label"); maxLines = 3 })
        val description = item.optString("detail")
        if (description.isNotEmpty()) addView(label(14f).apply { text = description; setTextColor(color("muted", Color.LTGRAY)); setPadding(0, dp(4), 0, 0); maxLines = 3 })
    }
    private fun listRow(item: JSONObject, convertView: View?): View {
        val row = (convertView as? LinearLayout) ?: LinearLayout(owner)
        val queue = presentation == "queue"
        row.removeAllViews(); row.orientation = LinearLayout.HORIZONTAL; row.gravity = Gravity.CENTER_VERTICAL; row.minimumHeight = dp(if (queue) 80 else 64)
        row.setPadding(dp(12), dp(10), dp(12), dp(10)); row.background = if (item.optBoolean("selected")) surface() else null
        if (queue) {
            val artwork = FrameLayout(owner).apply { background = surface(); clipToOutline = true }
            artwork.addView(NativeGlyphButton(owner).apply { text = "album"; setTextColor(color("muted", Color.LTGRAY)); isFocusable = false; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, FrameLayout.LayoutParams(-1, -1))
            artwork.addView(SimpleDraweeView(owner).apply { hierarchy.actualImageScaleType = ScalingUtils.ScaleType.CENTER_CROP; setImageURI(Uri.parse(item.optString("previewUri"))); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, FrameLayout.LayoutParams(-1, -1))
            row.addView(artwork, LinearLayout.LayoutParams(dp(56), dp(56)).apply { marginEnd = dp(14) })
        }
        row.addView(rowText(item), LinearLayout.LayoutParams(0, -2, 1f))
        row.addView(NativeGlyphButton(owner).apply { text = if (item.optBoolean("selected")) if (queue) "graphic-eq" else "check" else if (queue) "play-arrow" else ""; setTextColor(color("gold", Color.WHITE)); isFocusable = false; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(dp(32), dp(48)))
        row.isSelected = item.optBoolean("selected"); row.contentDescription = item.optString("label") + "，" + item.optString("detail") + if (queue) if (item.optBoolean("selected")) "，当前曲目，点按播放" else "，点按播放" else if (item.optBoolean("selected")) "，已选中" else ""
        pressed(row) { choose(item) }; return row
    }
    private fun currentChoice(item: JSONObject): JSONObject? {
        val choices = item.optJSONArray("choices") ?: return null
        return (0 until choices.length()).map { choices.getJSONObject(it) }.firstOrNull { item.has("value") && it.has("value") && it.opt("value") == item.opt("value") || it.optBoolean("selected") }
    }
    private fun settingRow(item: JSONObject): View {
        val column = LinearLayout(owner).apply { orientation = LinearLayout.VERTICAL }
        if (item.optBoolean("previewSetting")) currentChoice(item)?.let { selected ->
            val option = JSONObject(selected.toString()).put("key", item.optString("key"))
            val preview = Preview(option)
            preview.contentDescription = "放大预览，${selected.optString("label")}"; preview.setOnClickListener { showDetail(option) }
            column.addView(preview, LinearLayout.LayoutParams(-1, dp(136)).apply { bottomMargin = dp(8) })
        }
        val row = LinearLayout(owner).apply { gravity = Gravity.CENTER_VERTICAL; minimumHeight = dp(64); setPadding(0, dp(10), 0, dp(10)) }
        val glyph = item.optString("icon")
        if (glyph.isNotEmpty()) row.addView(NativeGlyphButton(owner).apply { text = glyph; setTextColor(color("gold", Color.WHITE)); isFocusable = false; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(dp(36), dp(48)).apply { marginEnd = dp(12) })
        row.addView(rowText(item), LinearLayout.LayoutParams(0, -2, 1f))
        when (item.optString("type")) {
            "toggle" -> {
                val toggle = Switch(owner).apply { contentDescription = item.optString("label"); minWidth = dp(48); minHeight = dp(48); isChecked = item.optBoolean("value"); thumbTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)) }
                toggle.setOnCheckedChangeListener { _, checked -> item.put("value", checked); onSelect(item) }
                row.addView(toggle, LinearLayout.LayoutParams(-2, dp(48)).apply { marginStart = dp(12) }); pressed(row) { toggle.isChecked = !toggle.isChecked }
            }
            "range" -> row.addView(label(16f, true).apply { text = rangeLabel(item); setTextColor(color("gold", Color.WHITE)); gravity = Gravity.END or Gravity.CENTER_VERTICAL; setPadding(dp(12), 0, 0, 0) })
            else -> {
                val value = currentChoice(item)?.optString("label").orEmpty()
                if (value.isNotEmpty()) row.addView(label(14f).apply { text = value; maxWidth = dp(148); maxLines = 3; gravity = Gravity.END or Gravity.CENTER_VERTICAL; setTextColor(color("muted", Color.LTGRAY)); setPadding(dp(12), 0, 0, 0) })
                row.addView(NativeGlyphButton(owner).apply { text = "chevron-right"; setTextColor(color("muted", Color.LTGRAY)); isFocusable = false; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(dp(28), dp(48)))
                pressed(row) { choose(item) }
            }
        }
        column.addView(row, LinearLayout.LayoutParams(-1, -2))
        if (item.optString("type") == "range") {
            val value = row.getChildAt(row.childCount - 1) as TextView
            column.addView(rangeControl(item) { value.text = rangeLabel(item) }, LinearLayout.LayoutParams(-1, dp(48)))
        }
        return column
    }
    private fun rangeLabel(item: JSONObject): String {
        val value = item.optDouble("value") / item.optDouble("displayScale", 1.0)
        return (if (item.optDouble("step", 1.0) >= 1) value.roundToInt().toString() else String.format(java.util.Locale.ROOT, "%.2f", value)) + item.optString("unit")
    }
    private fun rangeControl(item: JSONObject, changed: () -> Unit): SeekBar {
        val from = item.optDouble("min"); val step = item.optDouble("step", 1.0)
        return SeekBar(owner).apply {
            contentDescription = item.optString("label"); max = ((item.optDouble("max") - from) / step).roundToInt(); progress = ((item.optDouble("value") - from) / step).roundToInt(); progressTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)); thumbTintList = progressTintList
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                var tracking = false
                override fun onStartTrackingTouch(v: SeekBar) { tracking = true }
                override fun onStopTrackingTouch(v: SeekBar) { tracking = false; onSelect(item) }
                override fun onProgressChanged(v: SeekBar, p: Int, user: Boolean) { if (user) { item.put("value", from + p * step); changed(); if (!tracking) onSelect(item) } }
            })
        }
    }
    private fun showSettings() {
        val position = settingsScroll?.scrollY ?: firstVisible
        val page = LinearLayout(owner).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(4), dp(24), dp(28)) }
        val groups = filtered.groupBy { it.optString("group", heading) }
        for ((name, rows) in groups) {
            val card = NativeMotion.Card(owner).apply { orientation = LinearLayout.VERTICAL;tint=color("gold",Color.WHITE);corner=20f; background = surface(); setPadding(dp(18), dp(16), dp(18), dp(12)) }
            card.addView(label(20f, true).apply { text = name; setPadding(0, 0, 0, dp(8)) })
            rows.forEachIndexed { index, item ->
                if (index > 0) card.addView(View(owner).apply { setBackgroundColor(color("border", 0xff273242.toInt())) }, LinearLayout.LayoutParams(-1, dp(1)))
                card.addView(settingRow(item), LinearLayout.LayoutParams(-1, -2))
            }
            page.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(16) })
        }
        if (groups.isEmpty()) page.addView(label(16f).apply { text = "没有找到这个设置，换个名称试试。"; setPadding(0, dp(24), 0, dp(24)) })
        val scroll = ScrollView(owner).apply { clipToPadding = false; addView(page, FrameLayout.LayoutParams(-1, -2)); isFillViewport = true }
        settingsScroll = scroll; body.removeAllViews(); body.addView(scroll, FrameLayout.LayoutParams(-1, -1)); scroll.post { scroll.scrollTo(0, position) }
    }
    private fun lyricPreview(item: JSONObject) = item.has("style") || item.has("lyricColors") || item.optString("key").let { it.startsWith("player.lyrics.") || it.contains("lrcFontSize") || it == "ui.immersiveLyricDrag" }
    private fun action(text: String, selected: Boolean = false, run: () -> Unit) = label(16f, selected).apply {
        this.text = text; gravity = Gravity.CENTER; minHeight = dp(48); isClickable = true; isFocusable = true
        setPadding(dp(14), dp(6), dp(14), dp(6))
        background = GradientDrawable().apply { setColor(if (selected) color("gold", Color.YELLOW) else color("raised", 0xff213147.toInt())); cornerRadius = dp(24).toFloat() }
        setTextColor(if (selected) color("onGold", Color.BLACK) else color("gold", Color.WHITE))
        pressed(this,run)
    }
    private fun icon(description: String, glyph: String, run: () -> Unit) = NativeGlyphButton(owner).apply {
        contentDescription = description; text = glyph; textSize = 26f; setTextColor(color("gold", Color.WHITE)); setOnClickListener { run() }
    }
    private fun actionLabel(item: JSONObject): String = when {
        item.has("choices") -> "选择${item.optString("label") }"
        item.optString("type") in listOf("range", "toggle") -> "调整${item.optString("label") }"
        item.optBoolean("selected") && item.optBoolean("installed", true) -> "已选中"
        item.optBoolean("installed", true) -> item.optString("actionLabel", "使用")
        else -> "下载并使用" + item.optString("size").let { if (it.isEmpty()) "" else " · $it" }
    }
    fun show(name: String, rows: JSONArray, layout: String = "gallery") {
        heading = name; sourceRows = rows; presentation = layout; items = copyRows(rows); showGrid()
        dialog.window?.setWindowAnimations(0)
        if (!galleryWindow.show()) return
        dialog.window?.apply {
            setLayout(-1, -1); setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE); statusBarColor = color("background", Color.BLACK); navigationBarColor = statusBarColor
            decorView.systemUiVisibility = if (theme.optBoolean("isDark", true)) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
    }
    fun message(value: String) { status.text = value; status.visibility = if (value.isEmpty()) View.GONE else View.VISIBLE; if (value.isNotEmpty()) update(sourceRows) }
    fun dismiss() = galleryWindow.dismiss()
    private fun filter() {
        val term = search.text.toString().trim(); filtered = items.filter { term.isEmpty() || (it.optString("label") + it.optString("detail") + it.optString("group")).contains(term, true) }
        adapter.notifyDataSetChanged()
        if (!detail && presentation == "settings") showSettings()
        empty.text = if (presentation == "queue" && items.isEmpty()) "队列里还没有歌曲，选一首音乐开始播放。" else "没有找到内容，换个名称试试。"
    }
    fun update(rows: JSONArray) {
        sourceRows = rows
        val fresh = HashMap<String,JSONObject>()
        fun key(item:JSONObject) = item.optString("key") + "/" + (if (item.has("choices") || item.optString("type") in listOf("range", "toggle")) "setting" else item.optString("value")) + "/" + item.optString("plugin") + "/" + item.optString("label")
        fun gather(data:JSONArray, parentKey: String = "", parentValue: Any? = null) { for(i in 0 until data.length()) {
            val row=JSONObject(data.getJSONObject(i).toString()); if (parentKey.isNotEmpty() && row.optString("key").isEmpty()) row.put("key", parentKey)
            if (parentValue != null && row.has("value")) row.put("selected", row.opt("value") == parentValue)
            fresh[key(row)]=row; row.optJSONArray("choices")?.let { gather(it, row.optString("key"), row.opt("value")) }
        } }
        gather(rows)
        fun merge(item:JSONObject) { fresh[key(item)]?.let { value -> val keys=value.keys(); while(keys.hasNext()) { val name=keys.next(); item.put(name,value.get(name)) } } }
        if (stack.isEmpty() && !detail) items = copyRows(rows)
        else {
            items.forEach { merge(it) }; stack.forEach { page -> page.items.forEach { merge(it) } }
            stack.lastOrNull()?.items?.firstOrNull { it.optString("label") == heading && it.has("choices") }?.let { items = choiceRows(it) }
        }
        detailItem?.let { merge(it) }; filter()
        if(detail) detailItem?.let { showDetail(it) }
    }
    private fun showGrid() {
        releasePreview?.invoke(); releasePreview = null; detail = false; detailItem = null; title.text = heading
        search.visibility = if (items.size > 8) View.VISIBLE else View.GONE
        search.hint = if (presentation == "queue") "搜索歌曲或歌手" else if (presentation == "settings") "搜索设置" else "搜索名称"
        body.removeAllViews(); settingsScroll = null
        if (presentation == "settings") { filter(); return }
        val content = if (presentation == "queue" || presentation == "choices") list else grid
        body.addView(content, FrameLayout.LayoutParams(-1, -1)); body.addView(empty, FrameLayout.LayoutParams(-1, -1)); content.emptyView = empty; filter(); content.setSelection(firstVisible)
        content.animate().cancel()
        content.translationY = if (animateChoices()) dp(18).toFloat() else 0f
        if (content.translationY != 0f) content.animate().translationY(0f).setDuration(260L)
            .setInterpolator(android.view.animation.OvershootInterpolator(.8f)).start()
    }
    private fun back() {
        if (detail) { NativeMotion.expand(body,true,detailFrom) { body.alpha=1f;body.translationX=0f;body.translationY=0f;body.scaleX=1f;body.scaleY=1f;showGrid() }; return }
        if (stack.isNotEmpty()) { val previous = stack.removeAt(stack.lastIndex); heading = previous.heading; items = previous.items; presentation = previous.presentation; firstVisible = previous.position; search.setText(previous.query); showGrid() } else dismiss()
    }
    private fun choose(item: JSONObject) {
        val choices = item.optJSONArray("choices")
        if (choices != null) {
            stack.add(Page(heading, items, presentation, if (presentation == "settings") settingsScroll?.scrollY ?: 0 else if (presentation == "queue" || presentation == "choices") list.firstVisiblePosition else grid.firstVisiblePosition, search.text.toString())); heading = item.optString("label"); firstVisible = 0
            items = choiceRows(item)
            presentation = item.optString("presentation").ifEmpty { if (items.any { it.has("choices") || it.optString("type") in listOf("range", "toggle") }) "settings" else if (items.any { hasPreview(it) }) "gallery" else "choices" }
            search.setText("")
            showGrid(); return
        }
        if (item.optString("type") in listOf("range", "toggle")) { showDetail(item); return }
        onSelect(item); adapter.notifyDataSetChanged()
    }
    private fun showDetail(item: JSONObject) {
        if(!detail) detailFrom=NativeMotion.source()
        releasePreview?.invoke(); releasePreview = null
        firstVisible = grid.firstVisiblePosition; detail = true; detailItem = item; title.text = item.optString("label"); search.visibility = View.GONE; body.removeAllViews()
        val scroll = ScrollView(owner); val page = LinearLayout(owner).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(12), dp(24), dp(28)) }
        val height = min(owner.resources.displayMetrics.heightPixels * .6f, owner.resources.displayMetrics.widthPixels * .75f).toInt().coerceAtLeast(dp(240))
        val live = if (item.optBoolean("installed", true)) livePreview?.invoke(item) else null
        val setting = item.optString("type") in listOf("range", "toggle") || item.has("lyricColors")
        val preview = live ?: if (item.has("theme")) NativeThemePreview(owner,item.getJSONObject("theme"),item.optJSONArray("previewCovers") ?: JSONArray(),theme.optString("interfaceFamily","sans-serif")) else if (setting) SettingPreview(item) else Preview(item)
        if (live is AutoCloseable) releasePreview = { live.close() }
        page.addView(preview, LinearLayout.LayoutParams(-1, height))
        page.addView(label(18f).apply { text = item.optString("detail", item.optString("label")); setPadding(0, dp(20), 0, dp(20)) })
        if (item.optString("type") == "toggle") page.addView(Switch(owner).apply {
            text = item.optString("label"); textSize = 17f; minHeight = dp(64); setTextColor(color("text", Color.WHITE)); typeface = label(17f).typeface
            thumbTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)); isChecked = item.optBoolean("value")
            setOnCheckedChangeListener { _, checked -> item.put("value", checked); onSelect(item); if (preview is SettingPreview) preview.refresh() }
        }, LinearLayout.LayoutParams(-1, -2))
        else if (item.optString("type") == "range") {
            val value = label(17f, true).apply { setPadding(0, dp(20), 0, dp(8)) }; page.addView(value)
            val from = item.optDouble("min"); val step = item.optDouble("step", 1.0)
            val slider = SeekBar(owner).apply { max = ((item.optDouble("max") - from) / step).roundToInt(); progress = ((item.optDouble("value") - from) / step).roundToInt(); contentDescription = item.optString("label"); progressTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)); thumbTintList = progressTintList }
            fun update(p: Int) { val n = from + p * step; item.put("value", n); value.text = if (step >= 1) n.roundToInt().toString() else String.format(java.util.Locale.ROOT, "%.2f", n); if (preview is SettingPreview) preview.refresh() }
            update(slider.progress)
            slider.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener { var tracking = false; override fun onStartTrackingTouch(v: SeekBar) { tracking = true }; override fun onStopTrackingTouch(v: SeekBar) { tracking = false; onSelect(item) }; override fun onProgressChanged(v: SeekBar, p: Int, user: Boolean) { if (user) { update(p); if (!tracking) onSelect(item) } } })
            page.addView(slider, LinearLayout.LayoutParams(-1, dp(52)))
        } else page.addView(action(actionLabel(item), item.optBoolean("selected")) { choose(item) }, LinearLayout.LayoutParams(-1, dp(52)))
        item.optJSONArray("secondary")?.let { actions -> for (i in 0 until actions.length()) { val entry = actions.getJSONObject(i); page.addView(action(entry.getString("label")) { onSelect(JSONObject(item.toString()).put("action", entry.getString("action"))) }, LinearLayout.LayoutParams(-1,dp(48)).apply { topMargin = dp(8) }) } }
        scroll.addView(page); body.addView(scroll, FrameLayout.LayoutParams(-1, -1))
        if(detailFrom!=null) androidx.core.view.OneShotPreDrawListener.add(body) { NativeMotion.expand(body,source=detailFrom) }
    }
    private inner class Preview(private val item: JSONObject) : FrameLayout(owner) {
        private val image = SimpleDraweeView(owner).apply { hierarchy.actualImageScaleType = ScalingUtils.ScaleType.FIT_CENTER; visibility = View.GONE }
        private val scene = if (!item.optBoolean("preview")) NativeSceneView.preview(owner, item, theme)?.apply { setActive(false) } else null
        private var task: java.util.concurrent.Future<*>? = null
        init {
            descendantFocusability = FOCUS_BLOCK_DESCENDANTS
            clipToOutline = true; background = surface(); addView(if (item.has("theme")) NativeThemePreview(owner,item.getJSONObject("theme"),item.optJSONArray("previewCovers") ?: JSONArray(),theme.optString("interfaceFamily","sans-serif")) else scene ?: if (lyricPreview(item)) SettingPreview(item) else OptionDrawing(owner, item, theme), LayoutParams(-1, -1)); addView(image, LayoutParams(-1, -1))
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
            val uri = item.optString("previewUri")
            if (uri.isNotEmpty()) { image.visibility = View.VISIBLE; image.setImageURI(Uri.parse(uri)) }
            else if (!closed && item.optBoolean("preview") && item.optString("plugin").isNotEmpty()) task = worker.submit {
                try { val path = PluginStore.get(owner).preview(item.getString("plugin")); post { if (!closed && isAttachedToWindow) { image.visibility = View.VISIBLE; image.setImageURI(Uri.fromFile(java.io.File(path))) } } }
                catch (_: Exception) { post { if (!closed) contentDescription = "${item.optString("label")}，预览暂未载入，点按可重试" } }
            }
        }
        override fun onDetachedFromWindow() { task?.cancel(false); scene?.close(); super.onDetachedFromWindow() }
        override fun onInterceptTouchEvent(event: MotionEvent) = true
    }
    private inner class SettingPreview(private val item: JSONObject) : FrameLayout(owner), AutoCloseable {
        private val lyric = ImmersiveLyricCanvas(owner)
        init { background = surface(); clipToOutline = true; addView(lyric, LayoutParams(-1,-1)); refresh() }
        fun refresh() {
            val key = item.optString("key"); val config = JSONObject(theme.optJSONObject("lyric")?.toString() ?: "{}")
            config.put("font", if (key.contains("lrcFontSize")) item.optDouble("value", 240.0) / 10 else 24).put("alignment", if (key.contains("alignment")) item.optString("value") else "left").put("anchor", .5).put("single", false).put("reduced", true).put("drag", false)
            if (key.contains("lineSpacing")) config.put("spacing", item.optDouble("value", 1.5))
            if (key.contains("weight")) config.put("weight", item.optInt("value", 600))
            for (name in listOf("glow", "alternate", "focus")) if (key.endsWith(name)) config.put(name, item.optBoolean("value"))
            item.optJSONArray("lyricColors")?.let { config.put("colors", it) }
            config.put("text", String.format("#%06x", color("text", Color.WHITE) and 0xffffff)).put("muted", String.format("#%06x", color("muted", Color.LTGRAY) and 0xffffff))
            lyric.configure(config); lyric.setLines(JSONArray().put(JSONObject().put("text", "让旋律慢慢靠近").put("time", 0)).put(JSONObject().put("text", "这一刻，听见自己").put("time", 4000)).put(JSONObject().put("text", "好音乐，陪你继续").put("time", 8000))); lyric.setClock(5000.0, 1.0, false)
        }
        override fun close() { lyric.setForeground(false) }
    }
    private class OptionDrawing(context: Context, private val item: JSONObject, private val theme: JSONObject) : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: Canvas) {
            val w = width.toFloat(); val h = height.toFloat(); val accent = theme.optInt("gold", 0xffe8c675.toInt())
            canvas.drawColor(theme.optInt("background", 0xff080d13.toInt()))
            val kind = item.optString("previewType", if (item.has("value")) "setting" else "function")
            paint.typeface = ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily", "sans-serif"), Typeface.NORMAL, context.assets)
            paint.color = accent
            val choices = item.optJSONArray("choices")
            if (item.optString("type") == "toggle") {
                val enabled = item.optBoolean("value"); val radius = h * .14f; val cy = h * .44f
                paint.color = if (enabled) accent else theme.optInt("raised", 0xff213147.toInt())
                canvas.drawRoundRect(w / 2 - radius * 1.75f, cy - radius, w / 2 + radius * 1.75f, cy + radius, radius, radius, paint)
                paint.color = if (enabled) theme.optInt("onGold", Color.BLACK) else theme.optInt("text", Color.WHITE)
                canvas.drawCircle(w / 2 + (if (enabled) 1 else -1) * radius * .75f, cy, radius * .78f, paint)
                paint.color = theme.optInt("text", Color.WHITE); paint.textSize = min(w * .065f, h * .12f); paint.textAlign = Paint.Align.CENTER
                canvas.drawText(if (enabled) "已开启" else "已关闭", w / 2, h * .8f, paint)
            } else if (choices != null && choices.length() > 0) {
                val selected = (0 until choices.length()).firstOrNull { choices.getJSONObject(it).opt("value") == item.opt("value") } ?: 0
                val start = (selected - 1).coerceIn(0, max(0, choices.length() - 3)); val count = min(3, choices.length())
                val rowHeight = h * .22f; val top = (h - count * rowHeight) / 2
                for (i in 0 until count) {
                    val index = start + i; val row = choices.getJSONObject(index); val y = top + i * rowHeight; val active = index == selected
                    paint.color = if (active) accent else theme.optInt("raised", 0xff213147.toInt())
                    canvas.drawRoundRect(w * .12f, y + h * .015f, w * .88f, y + rowHeight - h * .015f, h * .045f, h * .045f, paint)
                    paint.color = if (active) theme.optInt("onGold", Color.BLACK) else theme.optInt("text", Color.WHITE); paint.textSize = min(w * .055f, rowHeight * .36f); paint.textAlign = Paint.Align.CENTER
                    canvas.drawText(row.optString("label"), w / 2, y + rowHeight * .63f, paint)
                }
            } else if (kind == "spectrum" || kind == "equalizer") {
                val gap = w / 16
                for (i in 0 until 12) { val level = (.22 + .62 * abs(sin(i * 1.9))).toFloat(); val x = w * .125f + i * gap; canvas.drawRoundRect(x, h * .75f - h * level * .6f, x + gap * .45f, h * .75f, gap * .2f, gap * .2f, paint) }
            } else if (kind == "function") {
                val glyph = NativeGlyphButton(context).apply { text = item.optString("icon", when { item.optString("label").contains("字体") -> "format-size"; item.optString("label").contains("主题") -> "palette"; item.optString("label").contains("下载") -> "download"; item.optString("label").contains("歌词") -> "lyrics"; item.optString("label").contains("音效") -> "graphic-eq"; else -> "layers" }); textSize = 48f; setTextColor(accent) }
                val size = min(w,h)*.4f; glyph.layout(0,0,size.toInt(),size.toInt()); canvas.save(); canvas.translate((w-size)/2,(h-size)/2); glyph.draw(canvas); canvas.restore()
            } else {
                paint.typeface = ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily", "sans-serif"), Typeface.BOLD, context.assets)
                paint.textSize = min(w * .07f, h * .14f); paint.textAlign = Paint.Align.CENTER
                canvas.drawText(if (kind == "lyrics") "这一刻，听见自己" else item.optString("label"), w / 2, h * .46f, paint)
                paint.color = theme.optInt("text", Color.WHITE); paint.alpha = 185; paint.textSize *= .7f
                val value = if (kind == "lyrics") "让旋律慢慢靠近" else item.optString("valueLabel").ifEmpty { if (item.opt("value") is Number) item.opt("value").toString() else "点按查看" }
                canvas.drawText(value.take(22), w / 2, h * .65f, paint); paint.alpha = 255
            }
        }
    }
}
