package com.lxnetease.music.mobile.ui

import android.annotation.TargetApi
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.*
import android.provider.Settings
import android.view.*
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.facebook.react.uimanager.ThemedReactContext
import org.json.JSONObject
import com.facebook.imagepipeline.filter.IterativeBoxBlurFilter
import java.util.concurrent.Executors
import kotlin.math.*

// Bounds enforced by Fresco's IterativeBoxBlurFilter.
private const val MAX_BLUR_SAMPLE_SIDE = 2048f
private const val MAX_BLUR_RADIUS = 25
private const val FROST_BLUR_DP = 20f

@TargetApi(31)
private class FrostedRenderLayer {
    private val layer = RenderNode("LX Frosted Glass")
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val bitmapBounds = Rect()
    private var previousBitmap: Bitmap? = null
    private var previousFilter: ColorFilter? = null
    private var previousRadius = 0f

    fun draw(canvas: Canvas, bitmap: Bitmap, area: RectF, filter: ColorFilter, density: Float, radiusDp: Float) {
        val radius = (radiusDp * density * bitmap.width / area.width()).coerceIn(1f, 64f)
        if (radius != previousRadius) {
            layer.setRenderEffect(RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP))
            previousRadius = radius
        }
        if (bitmap !== previousBitmap || filter !== previousFilter) {
            layer.setPosition(0, 0, bitmap.width, bitmap.height)
            bitmapBounds.set(0, 0, bitmap.width, bitmap.height)
            val recording = layer.beginRecording()
            try {
                paint.colorFilter = filter
                recording.drawBitmap(bitmap, null, bitmapBounds, paint)
            } finally {
                layer.endRecording()
            }
            previousBitmap = bitmap
            previousFilter = filter
        }
        val save = canvas.save()
        try {
            canvas.translate(area.left, area.top)
            canvas.scale(area.width() / bitmap.width, area.height() / bitmap.height)
            canvas.drawRenderNode(layer)
        } finally {
            canvas.restoreToCount(save)
        }
    }
}

/** 光学公式取自画心人（simot0etf）· YeMotion，MIT。以 Canvas 网格采样真实窗口，兼容 Android 9。 */
internal class GlassOptics {
    private val path=Path()
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val edge=Paint(Paint.ANTI_ALIAS_FLAG).apply { style=Paint.Style.STROKE }
    private val vertices=Array(3) { FloatArray(41*17*2) }
    private val channels=Array(3) { channel -> ColorMatrixColorFilter(FloatArray(20).apply { this[channel*6]=1f; this[18]=1f }) }
    private val add=PorterDuffXfermode(PorterDuff.Mode.ADD)
    private val innerPath=Path()
    private var previous=""
    private val wash=Paint(Paint.ANTI_ALIAS_FLAG)
    private var washKey=""
    private val darkFrostSample = frostColorFilter(.52f, .93f, 0f)
    private val lightFrostSample = frostColorFilter(.54f, .94f, 119f)
    private var frostLayer: FrostedRenderLayer? = null
    private val frostRim = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val frostSheen = Paint(Paint.ANTI_ALIAS_FLAG)
    private var frostRimKey = ""
    private val frostGrain by lazy {
        val tile = Bitmap.createBitmap(IntArray(47 * 47) { index ->
            val tone = (index * 73 xor (index / 47 * 193) xor (index * index * 17)) and 15
            if (tone < 8) Color.argb(tone, 255, 250, 224) else Color.argb(tone - 8, 14, 23, 3)
        }, 47, 47, Bitmap.Config.ARGB_8888)
        Paint().apply { shader = BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT) }
    }

    private fun frostColorFilter(luminance: Float, saturation: Float, lift: Float): ColorMatrixColorFilter {
        // Keep the colors of the content below the glass while compressing its brightness.
        val mix = luminance - saturation
        val r = mix * .2126f
        val g = mix * .7152f
        val b = mix * .0722f
        return ColorMatrixColorFilter(floatArrayOf(
            r + saturation, g, b, 0f, lift,
            r, g + saturation, b, 0f, lift,
            r, g, b + saturation, 0f, lift,
            0f, 0f, 0f, 1f, 0f,
        ))
    }

    fun clearFrostedLayer() { frostLayer = null }

    fun drawFrosted(
        canvas: Canvas, bitmap: Bitmap?, sampleArea: RectF?, bounds: RectF, radius: Float, surface: Int,
        dark: Boolean, readable: Boolean, solid: Boolean, hardware: Boolean, density: Float, accent: Int, accentEnd: Int,
        radiusDp: Float, detailed: Boolean,
    ): Boolean {
        if (bounds.isEmpty) return true
        val r = min(radius, min(bounds.width(), bounds.height()) * .5f)
        path.reset()
        path.addRoundRect(bounds, r, r, Path.Direction.CW)
        canvas.save()
        canvas.clipPath(path)
        paint.alpha = 255
        val sample = bitmap?.takeUnless { it.isRecycled }
        var drewSample = false
        if (sample != null) {
            val target = sampleArea ?: bounds
            val filter = if (dark) darkFrostSample else lightFrostSample
            if (hardware && Build.VERSION.SDK_INT >= 31) {
                try {
                    val renderer = frostLayer ?: FrostedRenderLayer().also { frostLayer = it }
                    renderer.draw(canvas, sample, target, filter, density, radiusDp)
                    drewSample = true
                } catch (error: RuntimeException) {
                    clearFrostedLayer()
                    Log.w("NativeGlassBackdrop", "Hardware glass blur unavailable", error)
                }
            } else {
                paint.colorFilter = filter
                canvas.drawBitmap(sample, null, target, paint)
                paint.colorFilter = null
                drewSample = true
            }
        }
        val opacity = when {
            solid -> 255
            !drewSample -> if (dark) 185 else 170
            dark -> if (readable) 108 else 102
            else -> if (readable) 90 else 85
        }
        paint.color = (surface and 0x00ffffff) or (opacity shl 24)
        canvas.drawRect(bounds, paint)
        val key = "$bounds/$dark/$accent/$accentEnd"
        if (key != frostRimKey) {
            frostRimKey = key
            frostSheen.shader = LinearGradient(
                bounds.left, bounds.top, bounds.left, bounds.bottom,
                intArrayOf(Color.argb(if (dark) 21 else 43, 255, 253, 237), Color.TRANSPARENT, Color.TRANSPARENT),
                floatArrayOf(0f, .24f, 1f), Shader.TileMode.CLAMP,
            )
            frostRim.shader = LinearGradient(
                bounds.left, bounds.top, bounds.right, bounds.bottom,
                intArrayOf(
                    if (dark) 0xa0f5ffbc.toInt() else 0xeafffff4.toInt(),
                    (accent and 0x00ffffff) or 0x2e000000,
                    (accentEnd and 0x00ffffff) or 0x48000000,
                ),
                floatArrayOf(0f, .49f, 1f), Shader.TileMode.CLAMP,
            )
        }
        if (!solid && detailed) {
            canvas.drawRect(bounds, frostGrain)
            canvas.drawRect(bounds, frostSheen)
        }
        frostRim.strokeWidth = max(1f, density * .85f)
        val rim = RectF(bounds).apply { inset(frostRim.strokeWidth / 2f, frostRim.strokeWidth / 2f) }
        val rimRadius = max(0f, r - frostRim.strokeWidth / 2f)
        canvas.drawRoundRect(rim, rimRadius, rimRadius, frostRim)
        canvas.restore()
        return drewSample
    }
    fun draw(canvas:Canvas, image:Bitmap?, bounds:RectF, radius:Float, dark:Boolean, density:Float, magnify:Float=1f, readable:Boolean=false, softened:Bitmap?=null, live:Boolean=false, accent:Int=Color.TRANSPARENT, accentEnd:Int=accent) {
        if(bounds.width()<=0 || bounds.height()<=0) return
        val r=min(radius,min(bounds.width(),bounds.height())*.5f)
        path.reset(); path.addRoundRect(bounds,r,r,Path.Direction.CW)
        if(image!=null && !image.isRecycled) {
            val key="${image.width}/${image.height}/$bounds/$r/$density/$magnify"
            if(key!=previous) {
                previous=key
                val bezel=min(14*density,r*.65f).coerceAtLeast(1f)
                for(y in 0..16) for(x in 0..40) {
                    val sx=image.width*x/40f; val sy=image.height*y/16f
                    val qx=sx-bounds.centerX(); val qy=sy-bounds.centerY()
                    val dx=abs(qx)-(bounds.width()*.5f-r); val dy=abs(qy)-(bounds.height()*.5f-r)
                    val ox=max(dx,0f); val oy=max(dy,0f); val length=hypot(ox,oy)
                    val distance=length+min(max(dx,dy),0f)-r
                    val nx=if(length>0f) ox/length*sign(qx) else if(dx>dy) sign(qx) else 0f
                    val ny=if(length>0f) oy/length*sign(qy) else if(dy>=dx) sign(qy) else 0f
                    val bend=(1f-(-distance/bezel).coerceIn(0f,1f)).pow(2.5f)
                    for(channel in 0..2) {
                        val offset=bend*density*(7f+(1-channel)*1.3f)
                        val index=(y*41+x)*2
                        vertices[channel][index]=bounds.centerX()+qx*magnify+nx*offset
                        vertices[channel][index+1]=bounds.centerY()+qy*magnify+ny*offset
                    }
                }
            }
            canvas.save(); canvas.clipPath(path)
            val sampling=canvas.save()
            if(live) {
                val inset=min(6*density,bounds.height()*.15f)
                val inner=RectF(bounds).apply { inset(inset,inset) }
                innerPath.reset();innerPath.addRoundRect(inner,max(0f,r-inset),max(0f,r-inset),Path.Direction.CW)
                canvas.clipOutPath(innerPath)
            }
            val layer=canvas.saveLayer(bounds,null)
            paint.alpha=255
            for(channel in 0..2) {
                paint.colorFilter=channels[channel]; paint.xfermode=if(channel==0) null else add
                canvas.drawBitmapMesh(image,40,16,vertices[channel],0,null,0,paint)
            }
            paint.colorFilter=null; paint.xfermode=null; canvas.restoreToCount(layer)
            canvas.restoreToCount(sampling)
            if(readable) {
                val inset=min(6*density,bounds.height()*.15f)
                val inner=RectF(bounds).apply { inset(inset,inset) }
                innerPath.reset(); innerPath.addRoundRect(inner,max(0f,r-inset),max(0f,r-inset),Path.Direction.CW)
                canvas.save(); canvas.clipPath(innerPath); paint.alpha=255
                if(softened!=null) canvas.drawBitmap(softened,0f,0f,paint)
                paint.color=if(softened==null) if(dark) 0xff242224.toInt() else 0xfffffcf9.toInt() else if(dark) 0xd6242224.toInt() else 0xe6fffcf9.toInt()
                canvas.drawRect(bounds,paint); canvas.restore()
            }
            paint.color=if(live) if(dark) 0xa6242224.toInt() else 0x8cfffcf9.toInt() else if(dark) 0x24181718 else 0x18ffffff
            canvas.drawPath(path,paint); canvas.restore()
        } else {
            paint.color=if(live) if(dark) 0xa6242224.toInt() else 0x8cfffcf9.toInt() else if(readable) if(dark) 0xff242224.toInt() else 0xfffffcf9.toInt() else if(dark) 0xe6242224.toInt() else 0xf7fffcf9.toInt()
            canvas.drawPath(path,paint)
        }
        if(!dark && accent!=Color.TRANSPARENT) {
            val key="$bounds/$accent/$accentEnd"
            if(key!=washKey) {
                washKey=key
                fun pastel(color:Int,alpha:Int)=Color.argb(alpha,(Color.red(color)*.28f+255*.72f).roundToInt(),(Color.green(color)*.28f+255*.72f).roundToInt(),(Color.blue(color)*.28f+255*.72f).roundToInt())
                wash.shader=LinearGradient(bounds.left,bounds.top,bounds.right,bounds.bottom,intArrayOf(pastel(accent,96),pastel(accent,8),pastel(accentEnd,76)),floatArrayOf(0f,.55f,1f),Shader.TileMode.CLAMP)
            }
            canvas.drawPath(path,wash)
        }
        edge.strokeWidth=max(.65f,density*.55f)
        edge.shader=LinearGradient(bounds.left,bounds.top,bounds.right,bounds.bottom,
            if(!dark && accent!=Color.TRANSPARENT) intArrayOf(0xf5ffffff.toInt(),(accent and 0x00ffffff) or 0x55000000,0x246b746f,0xc2ffffff.toInt()) else intArrayOf(0xc7ffffff.toInt(),0x30d9ecff,0x0c8592a9,0x86ffffff.toInt()),floatArrayOf(0f,.25f,.65f,1f),Shader.TileMode.CLAMP)
        canvas.drawPath(path,edge)
        val inner=RectF(bounds).apply { inset(density*1.4f,density*1.4f) }
        edge.alpha=65; canvas.drawRoundRect(inner,max(0f,r-density),max(0f,r-density),edge); edge.alpha=255
    }
}

/** 仅在布局、滚动或交互时更新局部取样；静置与后台不持续绘制。 */
open class NativeGlassBackdrop(context:Context):View(context),ViewTreeObserver.OnScrollChangedListener {
    companion object { internal var capturing=false; private val blur=Executors.newSingleThreadExecutor { Thread(it,"lx-glass-reading").apply { isDaemon=true } } }
    private class Sample(val bitmap: Bitmap, val area: RectF)
    private var captured: Sample? = null
    internal val image: Bitmap? get() = captured?.bitmap?.takeIf { canSample() }
    internal var dark=true
    internal var corner=28f
    internal var accent=Color.TRANSPARENT
    internal var accentEnd=Color.TRANSPARENT
    private var backdropColor=0xff151416.toInt()
    private var surfaceColor=Color.WHITE
    private var frosted=false
    private var readable=false
    private var live=false
    private var advancedBlur = true
    private var enhancedVisuals = true
    private var radiusDp = FROST_BLUR_DP
    private var captureId=0
    private var retries=0
    private val handler=Handler(Looper.getMainLooper())
    private var softened: Sample? = null
    private var queued: Sample? = null
    private var blurring=false
    private var hardwareBlurFailed = false
    internal val optics=GlassOptics()
    var exclude:View?=null
    var source:View?=null
    var frame:RectF?=null
    private var nextCapture=0L
    private val snapshot=Runnable { takeSnapshot() }
    private var observer:ViewTreeObserver?=null
    private val origin=IntArray(2)
    internal var accessibleSurface=false
    fun appearance(theme:JSONObject,radius:Float) {
        dark=theme.optBoolean("isDark",true); corner=radius
        val material=theme.optString("uiMaterial",theme.optString("material"))
        val liquid=material=="liquid-glass"
        val nextFrosted = material == "frosted-glass"
        val advanced = theme.optBoolean("advancedBlur", true)
        val nextRadius = theme.optDouble("blurRadius", FROST_BLUR_DP.toDouble())
            .takeIf { it.isFinite() }?.toFloat()?.coerceIn(8f, 36f) ?: FROST_BLUR_DP
        if (nextFrosted != frosted || nextRadius != radiusDp || advanced != advancedBlur) {
            captured = null
            softened = null
            queued = null
            optics.clearFrostedLayer()
        }
        frosted = nextFrosted
        advancedBlur = advanced
        enhancedVisuals = theme.optBoolean("enhancedVisuals", true)
        radiusDp = nextRadius
        surfaceColor=theme.optInt("surface", if(dark) 0xff232f10.toInt() else 0xfffffdea.toInt())
        accent=if(liquid || frosted) theme.optInt("gold",Color.TRANSPARENT) else Color.TRANSPARENT;accentEnd=theme.optInt("accentEnd",accent)
        backdropColor=theme.optInt("background",if(dark) 0xff151416.toInt() else 0xfff4f1ee.toInt()); readable=theme.optBoolean("readable");live=theme.optBoolean("live")
        accessibleSurface=Settings.Secure.getInt(context.contentResolver,"high_text_contrast_enabled",0)!=0
        refresh()
    }
    fun refresh() = scheduleSnapshot(0L)
    private fun canSample() = advancedBlur && !accessibleSurface && NativeMotion.richVisuals(context)
    private fun scheduleSnapshot(delay: Long) {
        captureId++
        retries = 0
        removeCallbacks(snapshot)
        if (canSample() && isAttachedToWindow && width > 0 && height > 0 && windowVisibility == VISIBLE) {
            if (delay > 0L) postDelayed(snapshot, delay) else postOnAnimation(snapshot)
        }
        invalidate()
    }
    private fun hardwareFrostAvailable() = frosted && Build.VERSION.SDK_INT >= 31 && isHardwareAccelerated && !hardwareBlurFailed
    private fun surface(view:View):SurfaceView? {
        if(!view.isShown) return null
        if(view is SurfaceView) return view
        if(view is ViewGroup) for(i in view.childCount-1 downTo 0) surface(view.getChildAt(i))?.let { return it }
        return null
    }
    private fun retry(id:Int) { if(id==captureId && isAttachedToWindow && isShown && retries++<3) postDelayed(snapshot,120) }
    private fun activity():Activity? {
        (context as? ThemedReactContext)?.currentActivity?.let { return it }
        var current=context
        while(current is ContextWrapper) { if(current is Activity) return current; current=current.baseContext }
        return null
    }
    private fun world(view:View):Matrix {
        val result=Matrix()
        for(node in generateSequence(view as View?) { it.parent as? View }.toList().asReversed()) {
            (node.parent as? View)?.let { result.preTranslate(-it.scrollX.toFloat(),-it.scrollY.toFloat()) }
            result.preTranslate(node.left.toFloat(),node.top.toFloat());result.preConcat(node.matrix)
        }
        val at=floatArrayOf(0f,0f);result.mapPoints(at);view.getLocationOnScreen(origin)
        result.postTranslate(origin[0]-at[0],origin[1]-at[1]);return result
    }
    private fun takeSnapshot() {
        if(!canSample() || capturing || !isShown || windowVisibility!=VISIBLE) return
        val root=source ?: activity()?.window?.decorView ?: rootView
        if(root.width<=0 || root.height<=0 || width<=0 || height<=0) return
        val id=captureId
        val gpu=if(live) surface(root) else null
        if(gpu!=null && (gpu.width<=0 || gpu.height<=0 || !gpu.holder.surface.isValid || gpu.holder.surfaceFrame.isEmpty)) { retry(id);return }
        // Give the blur room to pick up light from content immediately outside the panel.
        val margin = if (frosted && gpu == null) min(radiusDp * resources.displayMetrics.density, min(width, height) * .35f) else 0f
        val area = RectF(-margin, -margin, width + margin, height + margin)
        val scale = minOf(1f, sqrt(180000f / (area.width() * area.height())), MAX_BLUR_SAMPLE_SIDE / max(area.width(), area.height()))
        val bitmap = Bitmap.createBitmap(max(1, (area.width() * scale).toInt()), max(1, (area.height() * scale).toInt()), Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(if(gpu==null) backdropColor else Color.TRANSPARENT)
        val transform=Matrix()
        if(!world(this).invert(transform)) { bitmap.recycle();return }
        transform.preConcat(world(root))
        val hidden=exclude?.takeIf { view -> generateSequence(view as View?) { it.parent as? View }.any { it===root } }
        val visibility=hidden?.visibility
        try {
            capturing=true; hidden?.visibility=INVISIBLE
            val canvas = Canvas(bitmap)
            canvas.scale(bitmap.width / area.width(), bitmap.height / area.height())
            canvas.translate(-area.left, -area.top)
            canvas.concat(transform)
            fun software(view:View) {
                if(view.visibility!=VISIBLE || view is SurfaceView) return
                if(gpu!=null && view is ViewGroup && surface(view)!=null) {
                    view.background?.draw(canvas)
                    for(i in 0 until view.childCount) {
                        val child=view.getChildAt(i)
                        canvas.save();canvas.translate((child.left-view.scrollX).toFloat(),(child.top-view.scrollY).toFloat());canvas.concat(child.matrix)
                        software(child);canvas.restore()
                    }
                } else view.draw(canvas)
            }
            software(root)
        } catch(_:RuntimeException) { bitmap.recycle();return }
        finally { if(visibility!=null) hidden?.visibility=visibility; capturing=false }
        fun publish(value:Bitmap) {
            if(id!=captureId || !isAttachedToWindow) { value.recycle();return }
            val sample = Sample(value, area)
            captured = sample
            if(!frosted) softened=null
            if ((readable || frosted) && !hardwareFrostAvailable()) soften(sample)
            invalidate()
        }
        if(gpu==null) publish(bitmap)
        else {
            val region=Matrix()
            if(!world(gpu).invert(region)) { bitmap.recycle();return }
            region.preConcat(world(this))
            val rect=RectF(0f,0f,width.toFloat(),height.toFloat());region.mapRect(rect)
            val buffer=gpu.holder.surfaceFrame
            val sx=buffer.width()/gpu.width.toFloat();val sy=buffer.height()/gpu.height.toFloat()
            val crop=Rect(floor(rect.left*sx).toInt(),floor(rect.top*sy).toInt(),ceil(rect.right*sx).toInt(),ceil(rect.bottom*sy).toInt())
            if(!crop.intersect(buffer)) { bitmap.recycle();return }
            val copy=Bitmap.createBitmap(bitmap.width,bitmap.height,Bitmap.Config.ARGB_8888)
            try {
                PixelCopy.request(gpu,crop,copy,{ result ->
                    if(result==PixelCopy.SUCCESS) { Canvas(copy).drawBitmap(bitmap,0f,0f,null);publish(copy) }
                    else { copy.recycle();retry(id) }
                    bitmap.recycle()
                },handler)
            } catch(_:IllegalArgumentException) { bitmap.recycle();copy.recycle();retry(id) }
        }
        nextCapture=android.os.SystemClock.uptimeMillis()+100
        invalidate()
    }
    private fun soften(input: Sample) {
        queued = input
        if(blurring) return
        val source = queued ?: return
        queued = null
        blurring = true
        val density = resources.displayMetrics.density
        val requestedRadius = (if (frosted) radiusDp * .4f * density * source.bitmap.width / source.area.width()
            else 16 * radiusDp / FROST_BLUR_DP).roundToInt().coerceIn(1, MAX_BLUR_RADIUS)
        blur.execute {
            var sample: Bitmap? = null
            try {
                source.bitmap.copy(Bitmap.Config.ARGB_8888, true)?.let { copy ->
                    sample = copy
                    val radius = min(requestedRadius, min(copy.width, copy.height) / 4).coerceAtLeast(1)
                    IterativeBoxBlurFilter.boxBlurBitmapInPlace(copy, 3, radius)
                }
            } catch (error: RuntimeException) {
                sample?.recycle()
                sample = null
                Log.w("NativeGlassBackdrop", "Could not blur the backdrop sample", error)
            }
            val result = sample
            handler.post {
                blurring = false
                if (isAttachedToWindow && captured === source) {
                    softened = result?.let { Sample(it, source.area) }
                    invalidate()
                } else {
                    result?.recycle()
                }
                queued?.takeIf { isAttachedToWindow }?.let { soften(it) }
            }
        }
    }
    override fun onDraw(canvas:Canvas) {
        if(capturing) return
        if(frosted) {
            val area=frame ?: RectF(0f,0f,width.toFloat(),height.toFloat())
            val sampling = canSample()
            val hardware = sampling && canvas.isHardwareAccelerated && hardwareFrostAvailable()
            val sample = if (!sampling) null else if (hardware) captured else softened
            val drewSample = optics.drawFrosted(
                canvas, sample?.bitmap, sample?.area, area, corner, surfaceColor, dark, readable, accessibleSurface,
                hardware, resources.displayMetrics.density, accent, accentEnd, radiusDp,
                NativeMotion.richVisuals(context, enhancedVisuals),
            )
            if (hardware && sample != null && !drewSample) {
                hardwareBlurFailed = true
                soften(sample)
            }
            return
        }
        val bitmap=image
        val scale=if(bitmap!=null) bitmap.width/width.toFloat() else 1f
        canvas.save(); canvas.scale(1/scale,1/scale)
        val area=frame ?: RectF(0f,0f,width.toFloat(),height.toFloat())
        val rect=RectF(area.left*scale,area.top*scale,area.right*scale,area.bottom*scale)
        optics.draw(canvas,bitmap,rect,corner*scale,dark,resources.displayMetrics.density*scale,readable=readable || accessibleSurface,softened=softened?.bitmap?.takeIf { bitmap != null },live=live && bitmap != null,accent=if(accessibleSurface) Color.TRANSPARENT else accent,accentEnd=accentEnd)
        canvas.restore()
    }
    override fun onMeasure(widthSpec:Int,heightSpec:Int) { setMeasuredDimension(if(MeasureSpec.getMode(widthSpec)==MeasureSpec.EXACTLY) MeasureSpec.getSize(widthSpec) else 0,if(MeasureSpec.getMode(heightSpec)==MeasureSpec.EXACTLY) MeasureSpec.getSize(heightSpec) else 0) }
    override fun onScrollChanged() {
        if (!isShown || capturing || !canSample()) return
        val delay = (nextCapture - android.os.SystemClock.uptimeMillis()).coerceAtLeast(0L)
        if (frosted || delay == 0L) scheduleSnapshot(delay)
    }
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) {
        super.onSizeChanged(w,h,oldw,oldh)
        captured = null
        softened = null
        queued = null
        optics.clearFrostedLayer()
        refresh()
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); observer=rootView.viewTreeObserver.also { it.addOnScrollChangedListener(this) }; refresh() }
    override fun onWindowVisibilityChanged(visibility:Int) { super.onWindowVisibilityChanged(visibility); if(visibility==VISIBLE) refresh() else removeCallbacks(snapshot) }
    override fun onDetachedFromWindow() { captureId++;removeCallbacks(snapshot); observer?.takeIf { it.isAlive }?.removeOnScrollChangedListener(this); observer=null; captured=null; softened=null; queued=null; optics.clearFrostedLayer(); super.onDetachedFromWindow() }
}
