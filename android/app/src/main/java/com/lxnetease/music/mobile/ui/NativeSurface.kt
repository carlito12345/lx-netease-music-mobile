package com.lxnetease.music.mobile.ui

import android.graphics.*
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.provider.Settings
import android.view.View
import com.facebook.imagepipeline.filter.IterativeBoxBlurFilter
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.min
import kotlin.math.roundToInt

/** 内容使用普通表面；导航、弹层和浮动播控按需使用玻璃材质。 */
object NativeSurface {
    fun usesGlass(material: String) = material == "liquid-glass" || material == "frosted-glass"

    fun optionRow(theme: JSONObject, density: Float, enabled: Boolean = true, selected: Boolean = false): Drawable {
        val radius = theme.optInt("optionRadius", 20).coerceIn(0, 22) * density
        val fill = if (selected) theme.optInt("optionPressed", theme.optInt("raised"))
            else theme.optInt("optionFill", theme.optInt("surface"))
        val panel = GradientDrawable().apply {
            setColor(fill)
            cornerRadius = radius
            setStroke(1, theme.optInt("optionBorder", theme.optInt("border")))
        }
        if (!enabled) return panel
        val overlay = (theme.optInt("gold", Color.WHITE) and 0xffffff) or 0x26000000
        return RippleDrawable(ColorStateList.valueOf(overlay), panel,
            GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = radius })
    }

    fun drawable(theme:JSONObject,fill:Int,radius:Float,corners:FloatArray?=null,stroke:Int=Color.TRANSPARENT,strokeWidth:Int=0,glass:Boolean=false):Drawable {
        val material=theme.optString("uiMaterial",theme.optString("material"))
        if(glass && usesGlass(material) && fill!=Color.TRANSPARENT && fill!=theme.optInt("gold")) {
            val accent = theme.optInt("gold",fill)
            return GlassDrawable(fill,radius,corners,theme.optBoolean("isDark",Color.luminance(fill)<.4),accent,theme.optInt("accentEnd",accent),material=="frosted-glass")
        }
        if(material=="liquid-glass" && fill==theme.optInt("gold")) return GradientDrawable(GradientDrawable.Orientation.TL_BR,intArrayOf(fill,theme.optInt("accentEnd",fill))).apply { if(corners!=null) cornerRadii=corners else cornerRadius=radius }
        return GradientDrawable().apply { setColor(fill); if(corners!=null) cornerRadii=corners else cornerRadius=radius; if(strokeWidth>0) setStroke(strokeWidth,stroke) }
    }
    private class GlassDrawable(private val tint:Int,private val radius:Float,private val corners:FloatArray?,private val dark:Boolean,private val accent:Int,private val accentEnd:Int,private val frosted:Boolean):Drawable() {
        private val shape=Path(); private val frame=RectF()
        private val fill=Paint(Paint.ANTI_ALIAS_FLAG)
        private val rim=Paint(Paint.ANTI_ALIAS_FLAG).apply { style=Paint.Style.STROKE; strokeWidth=1.25f }
        private val light=Paint(Paint.ANTI_ALIAS_FLAG)
        private val texture=Paint(Paint.FILTER_BITMAP_FLAG)
        private var image:Bitmap?=null
        private fun blend(a:Int,b:Int,f:Float,alpha:Int)=Color.argb(alpha,
            (Color.red(a)*(1-f)+Color.red(b)*f).roundToInt(),(Color.green(a)*(1-f)+Color.green(b)*f).roundToInt(),(Color.blue(a)*(1-f)+Color.blue(b)*f).roundToInt())
        override fun onBoundsChange(bounds:Rect) {
            if(bounds.width()<=0 || bounds.height()<=0) { image=null; return }
            frame.set(bounds); frame.inset(.75f,.75f); shape.reset()
            if(corners!=null) shape.addRoundRect(frame,corners,Path.Direction.CW) else shape.addRoundRect(frame,radius,radius,Path.Direction.CW)
            val alpha=if(dark) 42 else 28
            fill.shader=LinearGradient(frame.left,frame.top,frame.right,frame.bottom,
                if(dark) intArrayOf(blend(tint,Color.WHITE,.13f,alpha),blend(tint,Color.BLACK,.02f,alpha+8)) else intArrayOf(blend(Color.WHITE,accent,.28f,122),blend(Color.WHITE,accentEnd,.22f,92)),null,Shader.TileMode.CLAMP)
            val rimColors = if (frosted) intArrayOf(
                Color.argb(if (dark) 156 else 240, 255, 252, 225),
                (accent and 0x00ffffff) or 0x58000000,
                (accentEnd and 0x00ffffff) or 0x85000000.toInt(),
            ) else intArrayOf(
                Color.argb(if(dark) 125 else 240,255,255,255),
                Color.argb(if(dark) 24 else 70,120,150,185),
                Color.argb(if(dark) 52 else 160,245,250,255),
            )
            rim.shader=LinearGradient(frame.left,frame.top,frame.right,frame.bottom,rimColors,floatArrayOf(0f,.55f,1f),Shader.TileMode.CLAMP)
            light.shader=LinearGradient(frame.left,frame.top,frame.left,frame.top+frame.height().coerceAtMost(140f),
                intArrayOf(Color.argb(if(dark) 18 else 65,255,255,255),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            val scale=min(1f,1024f/maxOf(bounds.width(),bounds.height()))
            image=Bitmap.createBitmap((bounds.width()*scale).roundToInt().coerceAtLeast(1),(bounds.height()*scale).roundToInt().coerceAtLeast(1),Bitmap.Config.ARGB_8888).also {
                Canvas(it).apply { scale(scale,scale); translate(-bounds.left.toFloat(),-bounds.top.toFloat()); drawPath(shape,fill); drawPath(shape,light); drawPath(shape,rim) }
            }
        }
        override fun draw(canvas:Canvas) { image?.let { canvas.drawBitmap(it,null,bounds,texture) } }
        override fun getOutline(outline:Outline) { if(corners==null) outline.setRoundRect(bounds,min(radius,min(bounds.width(),bounds.height())/2f)) else outline.setConvexPath(shape) }
        override fun setAlpha(alpha:Int) { texture.alpha=alpha; invalidateSelf() }
        override fun setColorFilter(filter:ColorFilter?) { texture.colorFilter=filter; invalidateSelf() }
        override fun getOpacity()=PixelFormat.TRANSLUCENT
    }
}

class NativeSurfaceView(react:ThemedReactContext):NativeGlassBackdrop(react) {
    private var previous=""
    fun configure(value:String) {
        if(value==previous) return
        previous=value; val data=JSONObject(value)
        data.put("readable",true)
        appearance(data,(data.optDouble("radius",28.0)*resources.displayMetrics.density).toFloat())
    }
    override fun onAttachedToWindow() { exclude=parent as? View; super.onAttachedToWindow() }
    override fun onMeasure(widthSpec:Int,heightSpec:Int) { setMeasuredDimension(getDefaultSize(suggestedMinimumWidth,widthSpec),getDefaultSize(suggestedMinimumHeight,heightSpec)) }
}
class NativeSurfaceViewManager:SimpleViewManager<NativeSurfaceView>() {
    override fun getName()="LXNativeSurface"
    override fun createViewInstance(context:ThemedReactContext)=NativeSurfaceView(context)
    @ReactProp(name="configuration") fun configure(view:NativeSurfaceView,value:String?) { if(value!=null) view.configure(value) }
}
