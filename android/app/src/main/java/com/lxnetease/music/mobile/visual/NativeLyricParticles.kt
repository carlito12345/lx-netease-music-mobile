package com.lxnetease.music.mobile.visual

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.*
import android.view.View
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import kotlin.math.*

/** 终点直接取正在显示的歌词像素，完成时交回同一块原生文字。 */
class NativeLyricParticles(context:Context):View(context) {
    private data class Dot(val x:Float,val y:Float,val startX:Float,val startY:Float,val bend:Float,val color:Int)
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
    private var points=emptyList<Dot>()
    private var image:Bitmap?=null
    private var x=0f
    private var y=0f
    private var progress=1f
    private var animator:ValueAnimator?=null
    private var complete:(()->Unit)?=null
    init { visibility=GONE; isClickable=false; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
    fun start(mask:Bitmap,origin:RectF,targetX:Float,targetY:Float,direction:Int,finished:()->Unit) {
        cancel(); image=mask; x=targetX; y=targetY; progress=0f; complete=finished
        val random=java.util.Random(72); val step=max(2,sqrt(mask.width*mask.height/1800f).roundToInt()); val list=ArrayList<Dot>(1800)
        for(row in 0 until mask.height step step) for(col in 0 until mask.width step step) {
            val color=mask.getPixel(col,row); if(Color.alpha(color)<70) continue
            list.add(Dot(col+targetX,row+targetY,origin.left+random.nextFloat()*origin.width(),origin.top+random.nextFloat()*origin.height(),(random.nextFloat()-.5f)*width*.4f+direction*width*.12f,color))
        }
        points=list; visibility=VISIBLE; animator=ValueAnimator.ofFloat(0f,1f).apply { duration=1350; interpolator=android.view.animation.LinearInterpolator(); addUpdateListener { progress=it.animatedValue as Float; invalidate(); if(progress>=1f) finish() }; start() }
    }
    private fun finish() { val callback=complete; complete=null; visibility=GONE; points=emptyList(); image?.recycle(); image=null; callback?.invoke() }
    fun cancel() { animator?.cancel(); animator=null; finish() }
    override fun onDraw(canvas:Canvas) {
        val image=image ?: return; val t=progress.coerceIn(0f,1f); val flight=(t/.88f).coerceIn(0f,1f); val eased=1-(1-flight).pow(3); val handoff=((t-.84f)/.16f).coerceIn(0f,1f)
        for(dot in points) { val arc=sin(flight*PI).toFloat(); val px=dot.startX+(dot.x-dot.startX)*eased+dot.bend*arc; val py=dot.startY+(dot.y-dot.startY)*eased-arc*height*.12f; paint.color=dot.color; paint.alpha=(Color.alpha(dot.color)*(1-handoff)).roundToInt(); canvas.drawCircle(px,py,(1.3f+(1-flight)*1.5f)*resources.displayMetrics.density,paint) }
        if(handoff>0) { paint.color=Color.WHITE; paint.alpha=(handoff*255).roundToInt(); canvas.drawBitmap(image,x,y,paint) }; paint.alpha=255
    }
    override fun onDetachedFromWindow() { cancel(); super.onDetachedFromWindow() }
}

class NativeCoverReflection(context:Context,private val source:View):View(context) {
    private val mask=Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode=PorterDuffXfermode(PorterDuff.Mode.DST_IN) }
    private var gradient:Shader?=null
    init { isClickable=false; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO; alpha=.28f }
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) { gradient=LinearGradient(0f,0f,0f,h.toFloat(),intArrayOf(0xa0ffffff.toInt(),0x45ffffff,Color.TRANSPARENT),floatArrayOf(0f,.45f,1f),Shader.TileMode.CLAMP) }
    override fun onDraw(canvas:Canvas) { if(source.width==0 || source.height==0) return; val layer=canvas.saveLayer(0f,0f,width.toFloat(),height.toFloat(),null); canvas.save(); canvas.translate(0f,source.height.toFloat()); canvas.scale(1f,-1f); canvas.rotate(source.rotation,source.width*.5f,source.height*.5f); source.draw(canvas); canvas.restore(); mask.shader=gradient; canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),mask); canvas.restoreToCount(layer) }
}
