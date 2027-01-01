package com.carlito.lx.immersive.render

import android.content.Context
import android.graphics.*
import android.os.Build
import android.os.SystemClock
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.LruCache
import android.view.Choreographer
import android.view.MotionEvent
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** The shared Android Canvas renderer. Its host owns playback, fonts and visibility. */
open class ImmersiveLyricCanvas(
    context: Context,
    private val resolveTypeface: (String, Int) -> Typeface = { family, weight ->
        val base = Typeface.create(family, Typeface.NORMAL)
        if (Build.VERSION.SDK_INT >= 28) Typeface.create(base, weight.coerceIn(1, 1000), false)
        else Typeface.create(base, if (weight >= 600) Typeface.BOLD else Typeface.NORMAL)
    }
) : View(context), Choreographer.FrameCallback {
    data class Word(val from: Int, val to: Int, val start: Double, val end: Double)
    data class Line(val text: String, val time: Double, val extra: List<String>, val words: List<Word>, val end: Double = time + 5000)
    private data class Shape(val main: StaticLayout, val extra: List<StaticLayout>, val height: Float)
    private val shapes = LruCache<Int, Shape>(48)
    private val blur = object : LruCache<Int, Bitmap>(8 * 1024 * 1024) {
        override fun sizeOf(key: Int, value: Bitmap) = value.allocationByteCount
    }
    private val camera = Camera()
    private val matrix = Matrix()
    private val wordShaders = LruCache<String, Shader>(192)
    private val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private var shadowImage: Pair<String, Bitmap>? = null
    private val hitRows = ArrayList<Pair<Int, RectF>>()
    private var lines = emptyList<Line>()
    private var config = JSONObject()
    private var shapeKey = ""
    private var base = 0.0
    private var rate = 1.0
    private var stamp = 0L
    private var playing = false
    private var foregroundActive = true
    private var requestedForeground = true
    private var scheduled = false
    private var active = -1
    private var previous = -1
    private var scrollStart = 0L
    private var scrollOffset = 0f
    private var touchLine = -1
    private var touchY = 0f
    private var lastTouchY = 0f
    private var browseLine = -1
    private var browseOffset = 0f
    private var followOffset = 0f
    private var touchMoved = false
    private var lastFrame = 0L
    private val resumeFollow = Runnable { resumeFollowing() }
    var onLine: ((Int) -> Unit)? = null
    var onBlank: (() -> Unit)? = null
    var onBackgroundDrag: ((String, Float, Float) -> Unit)? = null
    var onBrowsingChanged: ((Boolean) -> Unit)? = null
    val lyricLines get() = lines
    val positionMs get() = base + if (playing && foregroundActive) (SystemClock.uptimeMillis() - stamp) * rate else 0.0
    private val dp get() = resources.displayMetrics.density
    private val sp get() = resources.displayMetrics.scaledDensity
    private val font get() = config.optDouble("font", 28.0).toFloat() * sp
    private val moving get() = foregroundActive && !config.optBoolean("reduced") && config.optBoolean("spring", true)
    private var projectionRows = 0
    private val single get() = projectionRows == 1 || projectionRows == 0 && config.optBoolean("single")

    fun setProjectionRows(rows: Int) {
        require(rows == 0 || rows == 1 || rows == 3)
        if (projectionRows == rows) return
        projectionRows = rows
        scrollOffset = 0f
        shapes.evictAll(); blur.evictAll(); wordShaders.evictAll(); shadowImage = null
        invalidate()
    }

    init {
        isClickable = true
        isFocusable = true
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    }

    fun setLines(data: JSONArray) {
        setLines((0 until data.length()).map { i ->
            val row = data.getJSONObject(i)
            val words = row.optJSONArray("words") ?: JSONArray()
            var offset = 0
            val tokens = (0 until words.length()).map { j ->
                val word = words.getJSONObject(j)
                val start = offset
                offset += word.getString("text").length
                Word(start, offset, word.getDouble("start"), word.getDouble("end"))
            }
            val extra = row.optJSONArray("extra") ?: JSONArray()
            Line(row.getString("text"), row.getDouble("time"),
                (0 until extra.length()).map { extra.getString(it) }, tokens)
        })
    }

    fun setLines(value: List<Line>) {
        removeCallbacks(resumeFollow); browseLine = -1; onBrowsingChanged?.invoke(false)
        lines = value
        active = -1
        shapes.evictAll(); blur.evictAll(); wordShaders.evictAll(); shadowImage = null; invalidate(); schedule()
    }

    fun configure(value: JSONObject) {
        config = value
        val key = listOf(width, font, value.optString("family"), value.optInt("weight", 700),
            value.optDouble("spacing", 1.5), value.optString("alignment"), value.optBoolean("center"), value.optBoolean("art"), value.optBoolean("translation", true), value.optString("text"), value.optString("muted"), value.optInt("fontRevision")).toString()
        if (shapeKey != key) { shapeKey = key; shapes.evictAll(); blur.evictAll() }
        wordShaders.evictAll(); shadowImage = null
        invalidate(); schedule()
    }

    fun configureProjection(theme: LyricRenderTheme) = configure(theme.canvasConfiguration())

    fun setClock(position: Double, speed: Double, running: Boolean) {
        if (!playing && !running && base == position && rate == speed) return
        base = position; rate = speed; playing = running; stamp = SystemClock.uptimeMillis()
        invalidate(); schedule()
    }

    fun setForeground(value: Boolean) {
        requestedForeground = value; updateForeground()
    }
    private fun updateForeground() { val value = requestedForeground && isAttachedToWindow && isShown && windowVisibility == VISIBLE; if (foregroundActive == value) return; base = positionMs; stamp = SystemClock.uptimeMillis(); foregroundActive = value; if (value) { invalidate(); schedule() } else unschedule() }

    private fun schedule() {
        if (!scheduled && isAttachedToWindow && foregroundActive && (playing || SystemClock.uptimeMillis() - scrollStart < 280)) {
            scheduled = true; Choreographer.getInstance().postFrameCallback(this)
        }
    }
    private fun unschedule() { Choreographer.getInstance().removeFrameCallback(this); scheduled = false }
    override fun doFrame(frameTimeNanos: Long) { scheduled = false; if (frameTimeNanos - lastFrame >= 1_000_000_000L / config.optInt("fps", 20).coerceIn(10, 60)) { lastFrame = frameTimeNanos; invalidate() }; schedule() }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); updateForeground(); schedule() }
    override fun onDetachedFromWindow() {
        unschedule(); removeCallbacks(resumeFollow)
        shapes.evictAll(); blur.evictAll(); wordShaders.evictAll(); shadowImage = null
        super.onDetachedFromWindow()
    }
    override fun onWindowVisibilityChanged(visibility: Int) { super.onWindowVisibilityChanged(visibility); updateForeground() }
    override fun onVisibilityAggregated(visible: Boolean) { super.onVisibilityAggregated(visible); updateForeground() }
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) { shapes.evictAll(); blur.evictAll(); wordShaders.evictAll(); shadowImage = null }

    private fun color(name: String, fallback: String) = Color.parseColor(config.optString(name, fallback))
    private fun textPaint(size: Float, bold: Boolean) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size
        val family = config.optString("family", "sans-serif")
        typeface = resolveTypeface(family, if (bold && !config.optBoolean("art")) config.optInt("weight", 700) else 400)
        color = color("text", "#ffffff")
    }
    private fun layout(text: String, size: Float, bold: Boolean, area: Int): StaticLayout {
        val paint = textPaint(size, bold)
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, area.coerceAtLeast(1))
            .setAlignment(when (config.optString("alignment", if (config.optBoolean("center")) "center" else "left")) {
                "center" -> Layout.Alignment.ALIGN_CENTER
                "right" -> Layout.Alignment.ALIGN_OPPOSITE
                else -> Layout.Alignment.ALIGN_NORMAL
            })
            .setIncludePad(false).setBreakStrategy(Layout.BREAK_STRATEGY_SIMPLE)
            .apply {
                if (projectionRows != 0) setMaxLines(1).setEllipsize(android.text.TextUtils.TruncateAt.END)
            }
            .setLineSpacing(max(0f, size * config.optDouble("spacing", 1.5).toFloat() - (paint.descent() - paint.ascent())), 1f).build()
    }
    private fun shape(index: Int): Shape {
        val key = index * 2 + if (index == active) 1 else 0
        shapes[key]?.let { return it }
        val line = lines[index]
        val area = (width * .86f).toInt()
        val main = layout(line.text, font, index == active, area)
        val extra = if (projectionRows == 0 && config.optBoolean("translation", true)) line.extra.map { layout(it, font * .66f, false, area) } else emptyList()
        return Shape(main, extra, main.height + extra.sumOf { it.height + (3 * dp).toInt() } + 28 * dp).also { shapes.put(key, it) }
    }
    private fun indexAt(time: Double): Int {
        var low = 0; var high = lines.lastIndex
        while (low <= high) { val mid = (low + high) ushr 1; if (lines[mid].time <= time) low = mid + 1 else high = mid - 1 }
        return high.coerceAtLeast(0)
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        hitRows.clear()
        if (width == 0 || height == 0) return
        if (lines.isEmpty()) {
            if (projectionRows != 0) return
            val text = config.optString("empty", "此刻，静静听")
            val layout = layout(text, font, false, (width * .86f).toInt())
            canvas.save(); canvas.translate(width * .07f, (height - layout.height) / 2f); layout.draw(canvas); canvas.restore()
            contentDescription = text
            return
        }
        val now = positionMs
        val target = indexAt(now).coerceAtMost(lines.lastIndex)
        if (target != active) {
            previous = active
            scrollOffset = if (active >= 0 && abs(target - active) <= 3 && moving && !single) {
                if (target > active) (active until target).sumOf { shape(it).height.toDouble() }.toFloat()
                else -(target until active).sumOf { shape(it).height.toDouble() }.toFloat()
            } else 0f
            active = target; scrollStart = SystemClock.uptimeMillis()
            contentDescription = lines[active].text
        }
        val t = if (moving) ((SystemClock.uptimeMillis() - scrollStart) / 260f).coerceIn(0f, 1f) else 1f
        val eased = 1f - (1f - t).pow(4)
        followOffset = scrollOffset * (1f - eased)
        if (projectionRows != 0) {
            drawProjectedRows(canvas, now, eased)
            return
        }
        val anchor = if (browseLine >= 0) browseLine else active
        val center = if (single) (height - shape(anchor).height) / 2f else height * config.optDouble("anchor", .32).toFloat() - font
        val top = center + if (browseLine >= 0) browseOffset else if (single) 0f else followOffset
        drawRow(canvas, anchor, top, now, eased)
        if (!single || browseLine >= 0) {
            var y = top; var i = anchor - 1
            while (i >= 0 && y > 0) { y -= shape(i).height; drawRow(canvas, i, y, now, eased); i-- }
            y = top + shape(anchor).height; i = anchor + 1
            while (i < lines.size && y < height) { drawRow(canvas, i, y, now, eased); y += shape(i).height; i++ }
        }
    }

    private fun drawProjectedRows(canvas: Canvas, now: Double, eased: Float) {
        val first = if (projectionRows == 3) max(0, active - 1) else active
        val last = if (projectionRows == 3) min(lines.lastIndex, active + 1) else active
        val center = shape(active).height
        val previous = if (first < active) shape(first).height else 0f
        val next = if (last > active) shape(last).height else 0f
        val total = previous + center + next
        val scale = min(1f, height / total.coerceAtLeast(1f))
        val space = (height / scale - total).coerceAtLeast(0f)
        val top = (space / 2f + if (single) 0f else followOffset).coerceIn(0f, space)
        val checkpoint = canvas.save()
        canvas.scale(scale, scale, width / 2f, 0f)
        if (first < active) drawRow(canvas, first, top, now, eased)
        drawRow(canvas, active, top + previous, now, eased)
        if (last > active) drawRow(canvas, last, top + previous + center, now, eased)
        canvas.restoreToCount(checkpoint)
    }

    private fun drawRow(canvas: Canvas, index: Int, top: Float, now: Double, eased: Float) {
        val shape = shape(index); val selected = index == active
        val distance = if (browseLine >= 0) index - browseLine + browseOffset / shape(browseLine).height else if (previous >= 0 && abs(active - previous) <= 3 && moving) index - (previous + (active - previous) * eased) else (index - active).toFloat()
        val near = max(0f, 1f - abs(distance))
        val focus = if (config.optBoolean("focus")) if (moving) .93f + (config.optDouble("focusScale", 1.13).toFloat() - .93f) * near else if (selected) config.optDouble("focusScale", 1.13).toFloat() else 1f else 1f
        val opacity = if (selected) 1f else if (browseLine >= 0) .76f else if (index < active) max(.04f, .68f - abs(distance) * .16f) else max(.04f, .78f * (1f - max(0f, distance - 1f) / max(2f, height * .68f / (font * 1.5f) - 1f)))
        val left = width * .07f
        canvas.save(); canvas.translate(left, top + 14 * dp)
        canvas.scale(focus, focus, shape.main.width / 2f, shape.height / 2f)
        if (moving && config.optBoolean("alternate")) {
            camera.save(); camera.rotateX((distance * -14).coerceIn(-24f, 24f)); camera.getMatrix(matrix); camera.restore()
            matrix.preTranslate(-shape.main.width / 2f, -shape.height / 2f)
            matrix.postTranslate(shape.main.width / 2f, shape.height / 2f); canvas.concat(matrix)
        }
        val paint = shape.main.paint
        paint.shader = null; paint.clearShadowLayer(); paint.color = color("text", "#ffffff"); paint.alpha = (255 * opacity).toInt()
        if (!selected && config.optBoolean("blur") && abs(distance) > 1.5f) {
            var bitmap = blur[index]
            if (bitmap == null) {
                bitmap = Bitmap.createBitmap(shape.main.width + (16 * dp).toInt(), shape.main.height + (16 * dp).toInt(), Bitmap.Config.ARGB_8888)
                paint.alpha = 255; paint.maskFilter = BlurMaskFilter(3 * dp, BlurMaskFilter.Blur.NORMAL)
                val software = Canvas(bitmap); software.translate(8 * dp, 8 * dp); shape.main.draw(software)
                paint.maskFilter = null; blur.put(index, bitmap)
            }
            bitmapPaint.alpha = (255 * opacity).toInt(); canvas.drawBitmap(bitmap, -8 * dp, -8 * dp, bitmapPaint)
        } else {
            if (selected) {
                if (config.optBoolean("shadow")) drawShadow(canvas, lines[index], shape.main)
                drawPhrase(canvas, shape.main, lines[index], now)
            } else shape.main.draw(canvas)
        }
        var y = shape.main.height.toFloat()
        for (extra in shape.extra) {
            y += 3 * dp; canvas.save(); canvas.translate(0f, y)
            extra.paint.color = color("muted", "#acb6c6"); extra.paint.alpha = (255 * opacity).toInt(); extra.draw(canvas); canvas.restore(); y += extra.height
        }
        canvas.restore()
        if (top < height && top + shape.height > 0) hitRows.add(index to RectF(left, max(0f, top), width - left, min(height.toFloat(), top + shape.height)))
    }

    private fun drawShadow(canvas: Canvas, line: Line, main: StaticLayout) {
        val phrases = line.text.split(Regex("[\\s，。！？、；：,.!?;:]+")).filter { it.isNotEmpty() }
        val phrase = phrases.getOrNull(phrases.size / 2) ?: return
        val chars = phrase.codePoints().toArray()
        val count = if (phrase.any { it.code in 0x2e80..0x9fff }) 2 else 9
        val from = max(0, (chars.size - count) / 2); val text = String(chars, from, min(count, chars.size - from))
        if (text.isEmpty()) return
        val key = "$text/$font/${main.width}"
        var bitmap = shadowImage?.takeIf { it.first == key }?.second
        if (bitmap == null) {
            val size = min(font * 2.45f, min(font * 13 / max(1, text.codePointCount(0, text.length)), main.width * .95f / max(1, text.codePointCount(0, text.length))))
            val layout = layout(text, size, false, main.width)
            bitmap = Bitmap.createBitmap(main.width + (32 * dp).toInt(), layout.height + (32 * dp).toInt(), Bitmap.Config.ARGB_8888)
            layout.paint.color = 0xc2000000.toInt(); layout.paint.maskFilter = BlurMaskFilter(font * .17f, BlurMaskFilter.Blur.NORMAL)
            val software = Canvas(bitmap); software.translate(16 * dp, 16 * dp); layout.draw(software)
            shadowImage = key to bitmap
        }
        bitmapPaint.alpha = 255; canvas.drawBitmap(bitmap, -16 * dp, (main.height - bitmap.height) / 2f, bitmapPaint)
    }

    private fun wordShader(layout: StaticLayout, line: Line, row: Int, from: Int, to: Int, x: Float, right: Float): Shader {
        val key = "$active/$row/$from/$to"
        wordShaders[key]?.let { return it }
        val colors = config.optJSONArray("colors") ?: JSONArray().put("#f5ca62").put("#f5ca62")
        val stops = IntArray(max(2, colors.length())) { Color.parseColor(colors.optString(min(it, colors.length() - 1), "#f5ca62")) }
        val length = max(1, line.text.codePointCount(0, line.text.length))
        val start = line.text.codePointCount(0, from).toFloat() / length
        val end = line.text.codePointCount(0, to).toFloat() / length
        fun at(position: Float): Int {
            val n = position * (stops.size - 1); val i = min(stops.size - 2, n.toInt()); val t = n - i
            fun mix(a: Int, b: Int) = (a + (b - a) * t).roundToInt()
            return Color.rgb(mix(Color.red(stops[i]), Color.red(stops[i + 1])), mix(Color.green(stops[i]), Color.green(stops[i + 1])), mix(Color.blue(stops[i]), Color.blue(stops[i + 1])))
        }
        val values = arrayListOf(at(start)); val positions = arrayListOf(0f)
        for (i in 1 until stops.lastIndex) { val t = i.toFloat() / stops.lastIndex; if (t > start && t < end) { values.add(stops[i]); positions.add((t - start) / (end - start)) } }
        values.add(at(end)); positions.add(1f)
        return LinearGradient(x, 0f, if (right == x) right + 1 else right, 0f, values.toIntArray(), positions.toFloatArray(), Shader.TileMode.CLAMP).also { wordShaders.put(key, it) }
    }

    private fun drawPhrase(canvas: Canvas, layout: StaticLayout, line: Line, time: Double) {
        val paint = layout.paint
        val effect = config.optString("effect", "per-word")
        if (effect == "solid") {
            paint.color = color("highlight", "#f5ca62")
            layout.draw(canvas)
            return
        }
        val words = if (line.words.isEmpty() || effect == "per-line") listOf(Word(0, line.text.length, line.time, line.end)) else line.words
        for ((index, word) in words.withIndex()) {
            val fraction = ((time - word.start) / max(1.0, word.end - word.start)).coerceIn(0.0, 1.0).toFloat()
            val from = word.from.coerceIn(0, line.text.length); val to = word.to.coerceIn(from, line.text.length)
            if (from == to) continue
            for (row in layout.getLineForOffset(from)..layout.getLineForOffset(max(from, to - 1))) {
                val a = max(from, layout.getLineStart(row)); val b = min(to, layout.getLineEnd(row))
                if (a == b) continue
                val x = layout.getPrimaryHorizontal(a)
                val right = if (b < line.text.length && layout.getLineForOffset(b) != row) {
                    if (layout.getParagraphDirection(row) < 0) layout.getLineLeft(row) else layout.getLineRight(row)
                } else layout.getPrimaryHorizontal(b)
                val top = layout.getLineTop(row).toFloat(); val bottom = layout.getLineBottom(row).toFloat()
                val baseline = layout.getLineBaseline(row).toFloat(); val rtl = layout.isRtlCharAt(a)
                val contextStart = layout.getLineStart(row); val contextEnd = layout.getLineEnd(row)
                val tilt = if (moving && config.optBoolean("tilt")) (((((line.time.toLong() xor (index + 1L)) * 2654435761L) ushr 24) % 9) - 4).toFloat() else 0f
                val phase = ((time - word.start) / (word.end - word.start).coerceIn(90.0, 270.0)).toFloat()
                val pulse = if (moving && playing && config.optBoolean("dance")) when { phase <= 0 || phase >= 1 -> 0f; phase < .24f -> phase / .24f; phase < .68f -> 1f - (phase - .24f) / .44f * .84f; else -> .16f * (1f - phase) / .32f } else 0f
                canvas.save(); canvas.translate(0f, -pulse * (4 + abs(tilt) * .5f) * dp)
                canvas.scale(1 + pulse * .055f, 1 + pulse * .055f, (x + right) / 2f, (top + bottom) / 2f)
                canvas.rotate(tilt * (1 - .45f * pulse), (x + right) / 2f, (top + bottom) / 2f)
                paint.shader = null; paint.clearShadowLayer(); paint.color = color("text", "#ffffff"); paint.alpha = 255
                canvas.drawTextRun(line.text, a, b, contextStart, contextEnd, x, baseline, rtl, paint)
                if (fraction > 0) {
                    paint.shader = wordShader(layout, line, row, a, b, x, right)
                    if (config.optBoolean("glow")) paint.setShadowLayer(4 * dp, 0f, 0f, 0x8cffffff.toInt())
                    val left = min(x, right); val width = abs(right - x)
                    canvas.save(); canvas.clipRect(if (rtl) left + width * (1 - fraction) else left, top - 6 * dp, if (rtl) left + width else left + width * fraction, bottom + 6 * dp)
                    canvas.drawTextRun(line.text, a, b, contextStart, contextEnd, x, baseline, rtl, paint); canvas.restore()
                }
                canvas.restore()
            }
        }
        paint.shader = null; paint.clearShadowLayer()
    }

    private fun browseBy(delta: Float) {
        if (active < 0) return
        if (browseLine < 0) { browseLine = active; browseOffset = if (single) 0f else followOffset; onBrowsingChanged?.invoke(true) }
        removeCallbacks(resumeFollow)
        browseOffset += delta
        while (browseLine > 0 && browseOffset > 0) { browseLine--; browseOffset -= shape(browseLine).height }
        while (browseLine < lines.lastIndex && browseOffset < -shape(browseLine).height) { browseOffset += shape(browseLine).height; browseLine++ }
        if (browseLine == 0) browseOffset = min(0f, browseOffset)
        if (browseLine == lines.lastIndex) browseOffset = max(0f, browseOffset)
        contentDescription = "浏览歌词，${lines[browseLine].text}"
        invalidate()
    }

    fun resumeFollowing() {
        removeCallbacks(resumeFollow)
        if (browseLine < 0) return
        scrollOffset = if (abs(browseLine - active) <= 4 && !single) {
            browseOffset + if (active >= browseLine) (browseLine until active).sumOf { shape(it).height.toDouble() }.toFloat()
            else -(active until browseLine).sumOf { shape(it).height.toDouble() }.toFloat()
        } else 0f
        browseLine = -1; previous = active; scrollStart = SystemClock.uptimeMillis()
        onBrowsingChanged?.invoke(false); invalidate(); schedule()
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> { touchLine = hitRows.firstOrNull { it.second.contains(event.x, event.y) }?.first ?: -1; touchY = event.y; lastTouchY = event.y; touchMoved = false; removeCallbacks(resumeFollow); if (touchLine < 0) onBackgroundDrag?.invoke("start", event.x, event.y); return true }
            MotionEvent.ACTION_MOVE -> {
                if (abs(event.y - touchY) > 8 * dp) touchMoved = true
                if (touchMoved && touchLine >= 0 && config.optBoolean("drag", true)) browseBy(event.y - lastTouchY)
                lastTouchY = event.y
                if (touchLine < 0 && touchMoved) onBackgroundDrag?.invoke("move", event.x, event.y)
                return true
            }
            MotionEvent.ACTION_UP -> { if (touchLine < 0) onBackgroundDrag?.invoke("end", event.x, event.y); if (!touchMoved) { if (touchLine >= 0) onLine?.invoke(touchLine) else onBlank?.invoke() }; if (browseLine >= 0) postDelayed(resumeFollow, 4000); performClick(); return true }
            MotionEvent.ACTION_CANCEL -> { touchLine = -1; if (browseLine >= 0) postDelayed(resumeFollow, 4000); return true }
        }
        return true
    }
    override fun performClick(): Boolean { super.performClick(); return true }
    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        info.className = "android.widget.TextView"
        info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
        info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD)
        info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD)
    }
    override fun performAccessibilityAction(action: Int, arguments: android.os.Bundle?): Boolean {
        if (action == AccessibilityNodeInfo.ACTION_CLICK && active >= 0) { onLine?.invoke(active); return true }
        if (action == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD || action == AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) {
            if (active >= 0) { browseBy((if (action == AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) -1 else 1) * shape(if (browseLine >= 0) browseLine else active).height); postDelayed(resumeFollow, 4000) }
            return true
        }
        return super.performAccessibilityAction(action, arguments)
    }
}
