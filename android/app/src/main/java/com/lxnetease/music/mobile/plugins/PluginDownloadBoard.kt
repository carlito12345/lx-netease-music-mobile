package com.lxnetease.music.mobile.plugins

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.*
import android.widget.*
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.ReactPointerEventsView
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.views.text.ReactFontManager
import org.json.JSONObject
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import kotlin.math.*

/** 应用内的原生悬浮看板；空任务时不占用触摸区域。 */
class PluginDownloadBoard(context: Context) : FrameLayout(context), ReactPointerEventsView {
    override fun getPointerEvents() = if (tasks.isEmpty() || visibility != VISIBLE) PointerEvents.NONE else PointerEvents.BOX_NONE
    private val panel = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; elevation = dp(8).toFloat(); clipToOutline = true }
    private val header = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), dp(4), dp(4), dp(4)) }
    private val heading = text(16f, true)
    private val summary = text(13f)
    private val overall = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000; isIndeterminate = false }
    private val toggle = icon("收起任务", "\ue5ce") { expanded = !expanded; render(tasks) }
    private val scroll = ScrollView(context)
    private val list = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(14), 0, dp(14), dp(12)) }
    private val rows = LinkedHashMap<String, Row>()
    private var tasks = emptyList<PluginDownloadTasks.Task>()
    private var theme = JSONObject()
    private var expanded = false
    private var startX = 0f
    private var startY = 0f
    private var initialX = 0f
    private var initialY = 0f
    private var moved = false
    private val observer: (List<PluginDownloadTasks.Task>) -> Unit = { render(it) }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()
    private fun color(key: String, fallback: Int) = theme.optInt(key, fallback)
    private fun text(size: Float, bold: Boolean = false) = TextView(context).apply { textSize = size; includeFontPadding = false; maxLines = 2; if (bold) setTypeface(null, Typeface.BOLD) }
    private fun icon(description: String, glyph: String, run: () -> Unit) = NativeGlyphButton(context).apply {
        contentDescription = description; text = glyph; textSize = 24f; gravity = Gravity.CENTER; minHeight = dp(48); minWidth = dp(48); isFocusable = true
        setOnClickListener { run() }
    }
    init {
        isClickable = false; clipChildren = false
        val titles = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = dp(52); addView(heading); addView(summary) }
        titles.contentDescription = "下载任务，拖动可移动，点按可展开或收起"; titles.setOnClickListener { expanded = !expanded; render(tasks) }
        titles.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> { startX = event.rawX; startY = event.rawY; initialX = panel.translationX; initialY = panel.translationY; moved = false }
                MotionEvent.ACTION_MOVE -> { if (hypot(event.rawX-startX, event.rawY-startY)>dp(8)) moved = true; if (moved) { parent?.requestDisallowInterceptTouchEvent(true); panel.translationX = initialX + event.rawX-startX; panel.translationY = initialY + event.rawY-startY; constrain() } }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { parent?.requestDisallowInterceptTouchEvent(false); if (moved) return@setOnTouchListener true }
            }
            moved
        }
        header.addView(titles, LinearLayout.LayoutParams(0, -2, 1f)); header.addView(toggle, LinearLayout.LayoutParams(dp(48), dp(48)))
        panel.addView(header); panel.addView(overall, LinearLayout.LayoutParams(-1, dp(3))); scroll.addView(list); panel.addView(scroll, LinearLayout.LayoutParams(-1, -2))
        addView(panel, LayoutParams(dp(320), -2, Gravity.TOP or Gravity.END).apply { topMargin = dp(80); marginEnd = dp(14) })
        visibility = GONE
    }
    fun configure(value: JSONObject) {
        theme = value
        panel.background = GradientDrawable().apply { setColor(color("surface", 0xff141e2b.toInt())); cornerRadius = dp(22).toFloat() }
        overall.progressTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)); overall.progressBackgroundTintList = ColorStateList.valueOf(color("raised", Color.DKGRAY))
        applyText(heading, true); applyText(summary, false); toggle.setTextColor(color("text", Color.WHITE)); rows.values.forEach { it.applyTheme() }
    }
    fun dockForDecoration(wide: Boolean) {
        panel.translationX=0f; panel.translationY=0f
        panel.layoutParams=(panel.layoutParams as LayoutParams).apply { gravity=Gravity.BOTTOM or if(wide) Gravity.START else Gravity.END; topMargin=0; bottomMargin=dp(16); marginStart=dp(if(wide) 184 else 16); marginEnd=dp(16) }
    }
    private fun applyText(view: TextView, primary: Boolean) {
        view.setTextColor(color(if (primary) "text" else "muted", if (primary) Color.WHITE else 0xffb9c4d4.toInt()))
        view.typeface = ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily", "sans-serif"), if (view === heading) Typeface.BOLD else Typeface.NORMAL, context.assets)
    }
    private fun render(value: List<PluginDownloadTasks.Task>) {
        tasks = value
        if (value.isEmpty()) { visibility = GONE; rows.clear(); list.removeAllViews(); return }
        visibility = VISIBLE
        if (!isShown || windowVisibility != VISIBLE) return
        val running = value.count { it.phase !in listOf("queued", "ready", "failed") }; val failed = value.count { it.phase == "failed" }; val queued = value.count { it.phase == "queued" }
        val title = if (failed > 0 && running == 0 && queued == 0) "下载需要重试" else if (running + queued == 0) "下载已完成" else "正在下载 ${running + queued} 项"
        if (heading.text.toString() != title) heading.text = title
        val status = if (failed > 0) "$running 项进行中 · $failed 项待重试" else if (queued > 0) "$running 项进行中 · $queued 项等待" else value.firstOrNull { it.phase !in listOf("ready", "failed") }?.name ?: "已保存到本地"
        if (summary.text.toString() != status) summary.text = status
        val average = value.filter { it.phase != "failed" }.let { current -> if (current.isEmpty()) 0 else (current.sumOf { if (it.phase in listOf("verify", "ready")) 1.0 else it.fraction.toDouble() } / current.size * 1000).roundToInt() }
        if (overall.progress != average) overall.setProgress(average, android.animation.ValueAnimator.areAnimatorsEnabled())
        toggle.text = if (expanded) "\ue5ce" else "\ue5cf"; toggle.contentDescription = if (expanded) "收起下载任务" else "展开下载任务"
        scroll.visibility = if (expanded) VISIBLE else GONE
        val ids = value.map { it.id }.toSet()
        for (id in rows.keys.toList()) if (id !in ids) { list.removeView(rows.remove(id)?.root) }
        for (task in value) {
            val row = rows.getOrPut(task.id) { Row(task.id).also { list.addView(it.root, LinearLayout.LayoutParams(-1, -2)) } }
            row.bind(task)
        }
        val listHeight = min(dp((92 * resources.configuration.fontScale.coerceAtLeast(1f)).roundToInt()) * min(value.size, 4), (height * .55f).toInt().coerceAtLeast(dp(100)))
        if (scroll.layoutParams.height != listHeight) scroll.layoutParams = LinearLayout.LayoutParams(-1, listHeight)
    }
    private inner class Row(private val id: String) {
        val root = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(10), 0, dp(10)) }
        private val top = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL }
        private val texts = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        private val name = text(15f, true)
        private val status = text(13f)
        private val retry = icon("重试下载", "\ue5d5") { PluginDownloadTasks.retry?.accept(id) }
        private val close = icon("移除已结束任务", "\ue5cd") { PluginDownloadTasks.discard(id) }
        private val bar = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000; isIndeterminate = false }
        init {
            texts.addView(name); texts.addView(status.apply { setPadding(0, dp(4), 0, dp(6)) }); top.addView(texts, LinearLayout.LayoutParams(0, -2, 1f))
            top.addView(retry, LinearLayout.LayoutParams(dp(48), dp(48))); top.addView(close, LinearLayout.LayoutParams(dp(48), dp(48))); root.addView(top); root.addView(bar, LinearLayout.LayoutParams(-1, dp(5)))
            applyTheme()
        }
        fun applyTheme() { applyText(name, true); applyText(status, false); retry.setTextColor(color("gold", Color.YELLOW)); close.setTextColor(color("muted", Color.LTGRAY)); bar.progressTintList = ColorStateList.valueOf(color("gold", Color.YELLOW)); bar.progressBackgroundTintList = ColorStateList.valueOf(color("border", Color.DKGRAY)) }
        fun bind(task: PluginDownloadTasks.Task) {
            if (name.text.toString() != task.name) name.text = task.name
            val label = when(task.phase) { "queued" -> "排队等待下载"; "prepare" -> "正在准备下载"; "verify" -> "正在验证并安装"; "ready" -> "下载完成"; "failed" -> "下载失败，点按重试"; else -> "正在下载 ${(task.fraction*100).roundToInt()}%" }
            if (status.text.toString() != label) status.text = label
            status.contentDescription = if (task.phase == "failed") "${task.name}，${task.error}" else "${task.name}，$label"
            retry.visibility = if (task.phase == "failed") VISIBLE else GONE; close.visibility = if (task.phase in listOf("failed", "ready")) VISIBLE else GONE
            val progress = if (task.phase in listOf("verify", "ready")) 1000 else (task.fraction*1000).roundToInt()
            if (bar.progress != progress) bar.setProgress(progress, android.animation.ValueAnimator.areAnimatorsEnabled())
        }
    }
    private fun constrain() {
        if (width == 0 || height == 0) return
        panel.translationX = panel.translationX.coerceIn((-panel.left + dp(8)).toFloat(), max(-panel.left + dp(8), width-panel.right-dp(8)).toFloat())
        panel.translationY = panel.translationY.coerceIn((-panel.top + dp(28)).toFloat(), max(-panel.top + dp(28), height-panel.bottom-dp(16)).toFloat())
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); PluginDownloadTasks.subscribe(observer) }
    override fun onDetachedFromWindow() { PluginDownloadTasks.unsubscribe(observer); super.onDetachedFromWindow() }
    override fun onVisibilityAggregated(visible: Boolean) { super.onVisibilityAggregated(visible); if (visible) render(PluginDownloadTasks.snapshot()) }
    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val width = MeasureSpec.getSize(widthSpec); val params = panel.layoutParams
        val desired = min(dp(if (expanded) 360 else 256), max(0, width-dp(28))); if (params.width != desired) { params.width = desired; panel.layoutParams = params }
        super.onMeasure(widthSpec, heightSpec)
    }
    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) { super.onLayout(changed,l,t,r,b); constrain() }
    private val relayout = Runnable { if (isAttachedToWindow && width > 0 && height > 0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if (isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
}

class PluginDownloadBoardManager : SimpleViewManager<PluginDownloadBoard>() {
    override fun getName() = "LXPluginDownloadBoard"
    override fun createViewInstance(context: ThemedReactContext) = PluginDownloadBoard(context)
    @ReactProp(name = "configuration") fun configuration(view: PluginDownloadBoard, value: String?) { if (value != null) view.configure(JSONObject(value)) }
}
