package com.lxnetease.music.mobile.ui

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Paint
import android.graphics.LinearGradient
import android.graphics.Shader
import android.graphics.Canvas
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.MotionEvent
import android.provider.Settings
import android.widget.*
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.NativeImmersiveSession
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt
import kotlin.math.*

/** Android ListView 持有滚动和复用，设置业务仍由现有回调处理。 */
class NativeSettingsView(context: ThemedReactContext) : FrameLayout(context) {
    private val appeared=HashSet<String>()
    private var theme = JSONObject()
    private var rows = JSONArray()
    private var request = ""
    private var previous = ""
    private val list = ListView(context).apply {
        divider = null; clipToPadding = false; isVerticalScrollBarEnabled = true
        overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS
        contentDescription = "设置列表"
    }
    private fun dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()
    private fun color(key: String) = theme.optInt(key, if (key == "text") Color.WHITE else Color.DKGRAY)
    private fun label(size: Float, bold: Boolean = false) = TextView(context).apply {
        textSize = size; includeFontPadding = false
        typeface = ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily", "sans-serif"), if (bold) Typeface.BOLD else Typeface.NORMAL, context.assets)
    }
    private fun surface(edge: String): android.graphics.drawable.Drawable {
        val radius = dp(theme.optInt("radius", 16).coerceAtMost(20)).toFloat()
        val top = if (edge == "first" || edge == "only") radius else 0f
        val bottom = if (edge == "last" || edge == "only") radius else 0f
        return NativeSurface.drawable(theme,color("surface"),radius,floatArrayOf(top,top,top,top,bottom,bottom,bottom,bottom))
    }
    private fun action(row: JSONObject, checked: Boolean? = null) {
        val value = JSONObject().put("request", request).put("id", row.getString("id"))
        if (checked != null) { row.put("checked", checked); value.put("checked", checked) }
        NativeImmersiveSession.emit("settingsAction", value.toString())
    }
    private inner class Holder(kind: Int) {
        val root = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        val title = label(if (kind == 0) 28f else if (kind == 3) 17f else 14f, kind == 0)
        val detail = label(if (kind == 0) 16f else 14f)
        val toggle = Switch(context)
        val arrow = NativeGlyphButton(context).apply { text = "chevron-right"; textSize = 21f; gravity = Gravity.CENTER; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        val divider = View(context)
        init {
            root.tag = this
            if (kind == 3) {
                val content = LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL; minimumHeight = dp(64); setPadding(dp(16),dp(14),dp(16),dp(14)) }
                val text = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
                text.addView(title); text.addView(detail, LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(4) })
                content.addView(text, LinearLayout.LayoutParams(0,-2,1f))
                content.addView(toggle, LinearLayout.LayoutParams(-2,-2).apply { marginStart=dp(16) })
                content.addView(arrow, LinearLayout.LayoutParams(dp(32),dp(48)).apply { marginStart=dp(8) })
                root.addView(content); root.addView(divider, LinearLayout.LayoutParams(-1,dp(1)).apply { marginStart=dp(16); marginEnd=dp(16) })
            } else {
                root.addView(title, LinearLayout.LayoutParams(-1,-2))
                root.addView(detail, LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(10) })
            }
        }
        fun bind(row: JSONObject, kind: Int) {
            title.text = row.getString("label"); title.setTextColor(color(if (kind == 1 || kind == 2) "muted" else if (kind == 0) "gold" else "text"))
            detail.text = row.optString("detail"); detail.setTextColor(color("muted")); detail.visibility = if (detail.text.isEmpty()) View.GONE else View.VISIBLE
            if (kind != 3) {
                root.isClickable=false; root.isFocusable=false
                root.setPadding(dp(if (kind == 0) 20 else 16),dp(if (kind == 1) 26 else if (kind == 0) 24 else 8),dp(16),dp(if (kind == 0) 24 else 10))
                root.background=if(kind==0) surface("only") else null
                if(Build.VERSION.SDK_INT>=28) title.isAccessibilityHeading=kind==1
                return
            }
            root.setPadding(0,0,0,0)
            val edge=row.optString("edge","only")
            root.background=RippleDrawable(ColorStateList.valueOf(color("border")),surface(edge),surface(edge))
            divider.setBackgroundColor(color("border")); divider.visibility=if(edge=="last" || edge=="only") View.GONE else View.VISIBLE
            val isToggle=row.has("checked")
            val enabled = !row.optBoolean("disabled")
            toggle.setOnCheckedChangeListener(null)
            toggle.isEnabled = enabled
            toggle.visibility=if(isToggle) View.VISIBLE else View.GONE
            arrow.visibility=if(isToggle) View.GONE else View.VISIBLE; arrow.setTextColor(color("muted"))
            root.isEnabled = enabled
            root.alpha = if (enabled) 1f else .5f
            root.isFocusable=!isToggle; root.contentDescription=if(isToggle) null else row.getString("label")+if(detail.text.isEmpty()) "" else "，"+detail.text
            if(isToggle) {
                toggle.contentDescription=row.getString("label")+if(detail.text.isEmpty()) "" else "，"+detail.text
                toggle.isChecked=row.optBoolean("checked")
                toggle.thumbTintList=ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),intArrayOf(color("onGold"),color("muted")))
                toggle.trackTintList=ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),intArrayOf(color("gold"),color("border")))
                if (enabled) toggle.setOnCheckedChangeListener { _, checked -> action(row,checked) }
            }
            root.setOnClickListener(if (enabled) View.OnClickListener {
                NativeMotion.remember(root)
                if (isToggle) toggle.toggle() else action(row)
            } else null)
            root.isClickable = enabled
            root.setOnTouchListener(if (enabled) View.OnTouchListener { v, e -> NativeMotion.press(v, e) } else null)
        }
    }
    private val adapter=object:BaseAdapter() {
        override fun getCount()=rows.length()
        override fun getItem(position:Int)=rows.getJSONObject(position)
        override fun getItemId(position:Int)=position.toLong()
        override fun getViewTypeCount()=4
        override fun getItemViewType(position:Int)=when(getItem(position).optString("kind")) { "identity"->0; "section"->1; "note"->2; else->3 }
        override fun isEnabled(position:Int)=getItemViewType(position)==3 && !getItem(position).optBoolean("disabled")
        override fun areAllItemsEnabled()=false
        override fun getView(position:Int, recycled:View?, parent:ViewGroup):View {
            val kind=getItemViewType(position)
            val holder=(recycled?.tag as? Holder) ?: Holder(kind)
            holder.bind(getItem(position),kind)
            val key=getItem(position).optString("label")+"/$position"
            NativeMotion.reveal(holder.root,key,if(kind==1 || kind==0) 0 else (position%4*24).toLong(),appeared.add(key) && theme.optBoolean("motion",true))
            return holder.root
        }
    }
    init { list.adapter=adapter; addView(list,LayoutParams(-1,-1)) }
    fun configure(value:String) {
        if(value==previous) return
        previous=value
        val data=JSONObject(value); val next=data.getJSONObject("theme"); val fontChanged=theme.optString("interfaceFamily")!=next.optString("interfaceFamily")
        theme=next; rows=data.getJSONArray("rows"); request=data.getString("request")
        if(fontChanged) { list.adapter=null; list.adapter=adapter }
        list.setPadding(dp(22),dp(12),dp(22),dp(data.optInt("bottom",132)))
        adapter.notifyDataSetChanged()
    }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() { removeCallbacks(relayout); super.onDetachedFromWindow() }
}

/** 五项主题导航由原生触摸与文本控件处理。 */
class NativeHomeNavigation(context: ThemedReactContext) : FrameLayout(context) {
    private val bar = NativeMotion.Menu(context)
    private val glass = NativeGlassBackdrop(context).apply { exclude = this@NativeHomeNavigation; visibility = GONE }
    private val items = ArrayList<FrameLayout>()
    private val optics = GlassOptics()
    private val drop = RectF()
    private val rimBounds = RectF()
    private val tintPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private var data = JSONObject()
    private var last = ""
    private var liquid = false
    private var rail = false
    private var holding = false
    private var highContrast = false
    private var enhancedVisuals = true
    private var dark = true
    private var accent = Color.WHITE

    init {
        clipChildren = false
        clipToPadding = false
        bar.clipChildren = false
        bar.clipToPadding = false
        addView(glass, LayoutParams(-1, -1))
        addView(bar, LayoutParams(-1, -1))
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()

    fun configure(value: String) {
        if (value == last) return
        last = value
        data = JSONObject(value)
        render()
    }

    private fun render() {
        val theme = data.getJSONObject("theme")
        val spread = data.optBoolean("spread")
        val material = theme.optString("material")
        val color = { key: String -> theme.getInt(key) }
        rail = data.optBoolean("rail")
        liquid = material == "liquid-glass" && !rail && !spread
        val frosted = material == "frosted-glass" && !rail && !spread
        val translucent = liquid || frosted
        dark = theme.optBoolean("isDark", true)
        accent = color("gold")
        highContrast = Settings.Secure.getInt(context.contentResolver, "high_text_contrast_enabled", 0) != 0
        enhancedVisuals = theme.optBoolean("enhancedVisuals", true)
        val radius = dp(theme.optInt("radius", 22)).toFloat()
        glass.visibility = if (translucent) VISIBLE else GONE
        if (translucent) glass.appearance(theme, if (frosted) radius else dp(999).toFloat())
        (bar.layoutParams as LayoutParams).apply {
            topMargin = dp(if (liquid) 12 else if (frosted) 6 else 0)
            bottomMargin = topMargin
            bar.layoutParams = this
        }
        bar.removeAllViews()
        items.clear()
        bar.orientation = if (rail) LinearLayout.VERTICAL else LinearLayout.HORIZONTAL
        val padding = if (spread) 0 else dp(4)
        bar.setPadding(padding, padding, padding, padding)
        bar.background = if (rail || spread || translucent) null else NativeSurface.drawable(theme, color("surface"), radius)
        val tabs = data.getJSONArray("tabs")
        val family = theme.optString("interfaceFamily", "sans-serif")
        val font = ReactFontManager.getInstance().getTypeface(family, Typeface.NORMAL, context.assets)
        var active = -1
        for (i in 0 until tabs.length()) {
            if (spread && i > 0) bar.addView(Space(context), LinearLayout.LayoutParams(0, -1, 1f))
            val tab = tabs.getJSONObject(i)
            val title = tab.getString("title")
            val icon = tab.optString("icon")
            val selected = data.optString("active") == tab.getString("id")
            if (selected) active = i
            val ink = if (selected && highContrast) color("onGold") else if (selected && dark) accent else color("text")
            val item = FrameLayout(context).apply {
                isSelected = selected
                isFocusable = true
                contentDescription = title
            }
            val mask = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(28).toFloat() }
            item.background = RippleDrawable(ColorStateList.valueOf(color("border")), null, mask)
            val label = TextView(context).apply {
                text = title
                textSize = if (icon.isNotEmpty()) 12f else if (rail) 15f else 16f
                gravity = Gravity.CENTER
                maxLines = 2
                includeFontPadding = false
                typeface = font
                isSelected = selected
                setTextColor(ink)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            if (icon.isEmpty()) {
                item.addView(label, LayoutParams(-1, -1))
            } else {
                val glyph = NativeGlyphButton(context).apply {
                    text = icon
                    textSize = 25f
                    gravity = Gravity.CENTER
                    setTextColor(ink)
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }
                if (spread) item.addView(glyph, LayoutParams(-1, -1))
                else {
                    val column = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER }
                    column.addView(glyph, LinearLayout.LayoutParams(-1, dp(33)))
                    column.addView(label, LinearLayout.LayoutParams(-1, -2))
                    item.addView(column, LayoutParams(-1, -1))
                }
            }
            item.setOnClickListener { select(i) }
            items.add(item)
            bar.addView(item, when {
                spread -> LinearLayout.LayoutParams(dp(52), -1)
                rail -> LinearLayout.LayoutParams(-1, dp(if (icon.isNotEmpty()) 80 else if (data.optBoolean("short")) 48 else 56))
                else -> LinearLayout.LayoutParams(0, -1, title.length + 1.8f)
            })
        }
        bar.enabledMotion = !highContrast && theme.optBoolean("motion", true) && NativeMotion.richVisuals(context, enhancedVisuals)
        bar.drawWaterDrop = if (highContrast) null else ::drawWaterDrop
        val marker = items.getOrNull(active) ?: items.firstOrNull()
        bar.highlight(marker?.let(bar::indexOfChild) ?: -1, accent)
    }

    private fun drawWaterDrop(canvas: Canvas, bounds: RectF, tracking: Boolean) {
        drop.set(bounds)
        drop.inset(dp(if (rail) 7 else 3).toFloat(), dp(4).toFloat())
        if (drop.isEmpty) return
        val corner = min(drop.width(), drop.height()) * .5f
        if (!NativeMotion.richVisuals(context, enhancedVisuals)) {
            tintPaint.shader = null
            tintPaint.color = (accent and 0xffffff) or 0x55000000
            canvas.drawRoundRect(drop, corner, corner, tintPaint)
            return
        }
        val alpha = if (tracking) 1f else .75f
        val image = if (liquid) glass.image else null
        if (image != null && !image.isRecycled && width > 0) {
            val scale = image.width / width.toFloat()
            val rect = RectF((drop.left + bar.left) * scale, (drop.top + bar.top) * scale,
                (drop.right + bar.left) * scale, (drop.bottom + bar.top) * scale)
            val save = canvas.save()
            canvas.translate(-bar.left.toFloat(), -bar.top.toFloat())
            canvas.scale(1f / scale, 1f / scale)
            optics.draw(canvas, image, rect, corner * scale, dark, resources.displayMetrics.density * scale,
                if (tracking) 1.16f else 1.06f, accent = accent, accentEnd = glass.accentEnd)
            canvas.restoreToCount(save)
        }
        fun light(rgb: Int, strength: Int) = (rgb and 0x00ffffff) or ((strength * alpha).roundToInt() shl 24)
        tintPaint.shader = LinearGradient(drop.left, drop.top, drop.right, drop.bottom,
            intArrayOf(light(Color.WHITE, if (dark) 64 else 184), light(accent, if (dark) 37 else 26),
                light(accent, if (dark) 58 else 44)), floatArrayOf(0f, .56f, 1f), Shader.TileMode.CLAMP)
        canvas.drawRoundRect(drop, corner, corner, tintPaint)
        rimPaint.strokeWidth = max(1f, resources.displayMetrics.density)
        rimPaint.shader = LinearGradient(drop.left, drop.top, drop.right, drop.bottom,
            intArrayOf(light(Color.WHITE, if (dark) 151 else 246), light(accent, 67), light(Color.BLACK, if (dark) 77 else 43)),
            floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP)
        rimBounds.set(drop)
        rimBounds.inset(rimPaint.strokeWidth / 2f, rimPaint.strokeWidth / 2f)
        canvas.drawRoundRect(rimBounds, corner, corner, rimPaint)
    }

    private fun select(index: Int) {
        val tab = data.getJSONArray("tabs").getJSONObject(index)
        val id = tab.getString("id")
        if (data.optString("active") == id) return
        data.put("active", id)
        render()
        NativeImmersiveSession.emit("homeNavigate", JSONObject().put("request", data.getString("request")).put("id", id).toString())
    }

    private fun centerOf(item: View): Float =
        if (rail) (item.top + item.bottom) / 2f else (item.left + item.right) / 2f

    private fun track(event: MotionEvent): Int? {
        val axis = if (rail) event.y - bar.top else event.x - bar.left
        val first = items.firstOrNull() ?: return null
        val last = items.last()
        val position = axis.coerceIn(min(centerOf(first), centerOf(last)), max(centerOf(first), centerOf(last)))
        val nearest = items.indices.minByOrNull { abs(centerOf(items[it]) - position) } ?: return null
        bar.dragHighlight(bar.indexOfChild(items[nearest]), position)
        return nearest
    }

    private fun touchesTab(event: MotionEvent): Boolean {
        val x = event.x - bar.left
        val y = event.y - bar.top
        return items.any { x >= it.left && x < it.right && y >= it.top && y < it.bottom }
    }

    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        if (!bar.enabledMotion) return super.onInterceptTouchEvent(event)
        return if (event.actionMasked == MotionEvent.ACTION_DOWN) touchesTab(event) else holding
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (!bar.enabledMotion) return super.onTouchEvent(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                if (!touchesTab(event)) return super.onTouchEvent(event)
                holding = track(event) != null
                if (holding) parent.requestDisallowInterceptTouchEvent(true)
            }
            MotionEvent.ACTION_MOVE -> if (holding) track(event)
            MotionEvent.ACTION_UP -> if (holding) {
                val selected = track(event)
                endDrag()
                selected?.let(::select)
                performClick()
            }
            MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> if (holding) endDrag()
        }
        return true
    }

    private fun endDrag() {
        holding = false
        bar.releaseHighlight()
        parent?.requestDisallowInterceptTouchEvent(false)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        glass.frame = RectF(0f, dp(12).toFloat(), w.toFloat(), (h - dp(12)).toFloat())
    }
    override fun performClick(): Boolean { super.performClick(); return true }
    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility != VISIBLE && holding) endDrag()
    }

    private val relayout = Runnable {
        if (isAttachedToWindow && width > 0 && height > 0) {
            forceLayout()
            measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
            layout(left, top, right, bottom)
        }
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); requestLayout() }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() {
        removeCallbacks(relayout)
        if (holding) endDrag()
        super.onDetachedFromWindow()
    }
}

class NativeSettingsViewManager:SimpleViewManager<NativeSettingsView>() {
    override fun getName()="LXNativeSettings"
    override fun createViewInstance(context:ThemedReactContext)=NativeSettingsView(context)
    @ReactProp(name="configuration") fun configure(view:NativeSettingsView,value:String?) { if(value!=null) view.configure(value) }
}
class NativeHomeNavigationManager:SimpleViewManager<NativeHomeNavigation>() {
    override fun getName()="LXNativeHomeNavigation"
    override fun createViewInstance(context:ThemedReactContext)=NativeHomeNavigation(context)
    @ReactProp(name="configuration") fun configure(view:NativeHomeNavigation,value:String?) { if(value!=null) view.configure(value) }
}
