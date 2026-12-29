package com.lxnetease.music.mobile.ui

import android.animation.*
import android.app.ActivityManager
import android.app.Dialog
import android.content.Context
import android.graphics.*
import android.graphics.drawable.Drawable
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.PowerManager
import android.os.SystemClock
import android.view.*
import android.view.animation.PathInterpolator
import android.widget.LinearLayout
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.*

/** 全局原生动效：单一帧时钟、可打断弹簧；只在可见且尚未停稳时绘制。 */
object NativeMotion {
    val curve=PathInterpolator(.18f,.9f,.28f,1f)
    fun allowed()=android.os.Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled()
    private var visualCheckAt = -2000L
    private var visualBudget = true

    fun richVisuals(context: Context, requested: Boolean = true): Boolean {
        if (!requested) return false
        val now = SystemClock.uptimeMillis()
        if (now - visualCheckAt >= 2000L) {
            val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val memory = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val status = ActivityManager.MemoryInfo()
            memory?.getMemoryInfo(status)
            visualBudget = power?.isPowerSaveMode != true && memory?.isLowRamDevice != true && !status.lowMemory
            visualCheckAt = now
        }
        return visualBudget
    }
    private class State(view:View) {
        val view=WeakReference(view)
        val value=floatArrayOf(0f,0f,1f,1f); val target=value.copyOf(); val velocity=FloatArray(4)
        var press=1f; var dock=1f; var hover=1f; var lift=0f;var magnetY=0f;var reveal="";var active=false
        init { view.addOnAttachStateChangeListener(object:View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v:View) {}
            override fun onViewDetachedFromWindow(v:View) {
                v.animate().cancel();v.translationX=0f;v.translationY=0f;v.scaleX=1f;v.scaleY=1f;v.alpha=1f
                for(i in 0..3) { value[i]=if(i<2) 0f else 1f;target[i]=value[i];velocity[i]=0f }
                press=1f;dock=1f;hover=1f;lift=0f;magnetY=0f;active=false;reveal=""
            }
        }) }
    }
    private val states=WeakHashMap<View,State>()
    private var posted=false; private var last=0L
    private fun state(view:View)=states.getOrPut(view) { State(view) }
    private val frame=object:Choreographer.FrameCallback {
        override fun doFrame(now:Long) {
            posted=false; val dt=if(last==0L) .016f else ((now-last)/1e9f).coerceIn(.001f,.032f); last=now
            var moving=false
            for(s in states.values.toList()) {
                val view=s.view.get() ?: continue
                if(!s.active) continue
                if(!view.isAttachedToWindow || !view.isShown || view.windowVisibility!=View.VISIBLE) { s.active=false;continue }
                var pending=false
                for(i in 0..3) {
                    val difference=s.target[i]-s.value[i]
                    if(abs(difference)+abs(s.velocity[i])*.02f>.001f && allowed()) {
                        s.velocity[i]+=(420f*difference-35f*s.velocity[i])*dt; s.value[i]+=s.velocity[i]*dt; pending=true
                    } else { s.value[i]=s.target[i]; s.velocity[i]=0f }
                }
                view.translationX=s.value[0];view.translationY=s.value[1];view.scaleX=s.value[2];view.scaleY=s.value[2];view.alpha=s.value[3]
                s.active=pending;moving=moving || pending
            }
            if(moving) schedule() else last=0L
        }
    }
    private fun schedule() { if(!posted) { posted=true;Choreographer.getInstance().postFrameCallback(frame) } }
    fun press(view:View,event:MotionEvent):Boolean {
        if(!view.isEnabled) return false
        val s=state(view)
        when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> { remember(view);view.animate().cancel();view.alpha=1f;s.press=.94f; s.target[2]=s.press*s.dock*s.hover }
            MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { s.press=1f;s.target[2]=s.dock*s.hover }
            else -> return false
        }
        s.active=true;schedule();return false
    }
    fun hover(view:View,event:MotionEvent):Boolean {
        if(!view.isEnabled || !view.isClickable) return false
        val s=state(view);val exit=event.actionMasked==MotionEvent.ACTION_HOVER_EXIT || !allowed()
        s.target[0]=if(exit) 0f else ((event.x-view.width*.5f)*.14f).coerceIn(-8f*view.resources.displayMetrics.density,8f*view.resources.displayMetrics.density)
        s.magnetY=if(exit) 0f else ((event.y-view.height*.5f)*.14f).coerceIn(-6f*view.resources.displayMetrics.density,6f*view.resources.displayMetrics.density);s.target[1]=s.lift+s.magnetY
        s.hover=if(exit) 1f else 1.045f;s.target[2]=s.press*s.dock*s.hover;s.active=true;schedule();return false
    }
    fun reveal(view:View,key:String,delay:Long,animate:Boolean=true) {
        val s=state(view);if(s.reveal==key) return
        s.reveal=key;view.animate().cancel()
        if(!animate || !allowed()) { view.alpha=1f;view.translationY=0f;return }
        view.alpha=0f;view.translationY=14*view.resources.displayMetrics.density
        view.postOnAnimation { if(s.reveal==key && view.isAttachedToWindow) view.animate().alpha(1f).translationY(0f).setStartDelay(delay.coerceAtMost(96)).setDuration(220).setInterpolator(curve).withEndAction { s.value[3]=1f;s.target[3]=1f;s.value[1]=0f;s.target[1]=0f }.start() }
    }
    private var origin:Rect?=null;private var originTime=0L
    fun source()=origin?.takeIf { android.os.SystemClock.uptimeMillis()-originTime<1200 }?.let { Rect(it) }
    fun remember(view:View) { val rect=Rect();if(view.getGlobalVisibleRect(rect)) { origin=rect;originTime=android.os.SystemClock.uptimeMillis() } }
    fun expand(view:View,closing:Boolean=false,source:Rect?=null,done:()->Unit={}) {
        val rect=source ?: origin?.takeIf { closing || android.os.SystemClock.uptimeMillis()-originTime<1200 }
        if(!allowed() || rect==null || view.width<=0 || view.height<=0) { done();return }
        val at=IntArray(2);view.getLocationOnScreen(at)
        val x=rect.exactCenterX()-at[0]-view.width*.5f;val y=rect.exactCenterY()-at[1]-view.height*.5f
        val sx=(rect.width()/view.width.toFloat()).coerceIn(.08f,1f);val sy=(rect.height()/view.height.toFloat()).coerceIn(.08f,1f)
        view.animate().cancel();view.pivotX=view.width*.5f;view.pivotY=view.height*.5f
        if(!closing) { view.translationX=x;view.translationY=y;view.scaleX=sx;view.scaleY=sy;view.alpha=.2f }
        view.animate().translationX(if(closing) x else 0f).translationY(if(closing) y else 0f).scaleX(if(closing) sx else 1f).scaleY(if(closing) sy else 1f).alpha(if(closing) 0f else 1f).setDuration(if(closing) 180 else 280).setInterpolator(curve).withEndAction(done).start()
    }
    class Panel(context:Context,theme:Int,private val anchored:Boolean=true):Dialog(context,theme) {
        private var closing=false;private var from:Rect?=null
        override fun show() {
            from=if(anchored) source() else null
            if(!anchored) window?.apply {
                setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT));setFormat(PixelFormat.TRANSLUCENT)
                clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
                setWindowAnimations(com.lxnetease.music.mobile.R.style.LXPageWindowAnimation)
            }
            super.show()
            if(anchored) window?.decorView?.let { view -> androidx.core.view.OneShotPreDrawListener.add(view) { if(from!=null) expand(view,source=from) } }
        }
        override fun dismiss() {
            if(closing) return
            if(!isShowing || from==null || !allowed()) { super.dismiss();return }
            closing=true;window?.decorView?.let { expand(it,true,from) { super.dismiss();closing=false } } ?: super.dismiss()
        }
        fun resume() { super.show() }
        fun dispose() { super.dismiss() }
    }
    private var overview:Panel?=null
    private var overviewPlayer:WeakReference<View>?=null
    private var overviewCard:Rect?=null
    fun holdOverview(panel:Panel):Boolean {
        if(overview===panel) return false
        overview?.takeIf { it!==panel }?.dispose()
        overview=panel;overviewPlayer=null;overviewCard=source();return true
    }
    fun overviewFrame(view:View):Bitmap? {
        if(overviewPlayer?.get()!==view || view.width<=0 || view.height<=0) return null
        val decor=overview?.window?.decorView?.takeIf { it.isShown } ?: return null
        val scale=min(1f,sqrt(1000000f/(view.width.toFloat()*view.height)))
        val bitmap=Bitmap.createBitmap(max(1,(view.width*scale).toInt()),max(1,(view.height*scale).toInt()),Bitmap.Config.ARGB_8888)
        val source=IntArray(2);val target=IntArray(2);decor.getLocationOnScreen(source);view.getLocationOnScreen(target)
        Canvas(bitmap).apply { scale(scale,scale);translate((source[0]-target[0]).toFloat(),(source[1]-target[1]).toFloat());decor.draw(this) }
        return bitmap
    }
    fun revealOverviewPlayer(view:View) { if(overviewPlayer?.get()===view) overview?.hide() }
    fun dropOverview(panel:Panel) { if(overview===panel) { overview=null;overviewPlayer=null;overviewCard=null } }
    fun bindOverviewPlayer(view:View,front:Boolean=false):Rect? {
        if(overview==null) return null
        if(front || overviewPlayer?.get()==null) overviewPlayer=WeakReference(view)
        return if(overviewPlayer?.get()===view) overviewCard?.let { Rect(it) } else null
    }
    fun finishOverview(view:View) {
        if(overview!=null) android.util.Log.d("LXNativeMotion","overview return: view=${view.id}, bound=${overviewPlayer?.get()?.id}")
        if(overviewPlayer?.get()!==view) return
        val panel=overview ?: return;overview=null;overviewPlayer=null;overviewCard=null
        val owner=panel.ownerActivity
        android.util.Log.d("LXNativeMotion","overview owner available=${owner!=null && !owner.isFinishing && !owner.isDestroyed}")
        if(owner==null || owner.isFinishing || owner.isDestroyed) panel.dispose() else panel.resume()
    }
    /** 悬浮只点亮指针附近的一段边缘；触屏按下时给同位置的短反馈。 */
    class Card(context:Context):LinearLayout(context) {
        var tint=Color.WHITE;var corner=18f
        private val edge=object:Drawable() {
            val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply { style=Paint.Style.STROKE }
            var x=0f;var y=0f;var strength=0f
            override fun draw(canvas:Canvas) {
                if(strength<=.01f) return
                val density=resources.displayMetrics.density;paint.strokeWidth=density*1.3f
                paint.shader=RadialGradient(x,y,100*density,intArrayOf((tint and 0x00ffffff) or ((strength*230).toInt() shl 24),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
                val rect=RectF(.75f*density,.75f*density,width-.75f*density,height-.75f*density)
                canvas.drawRoundRect(rect,corner*density,corner*density,paint)
            }
            override fun setAlpha(alpha:Int) {};override fun setColorFilter(filter:ColorFilter?) {};override fun getOpacity()=PixelFormat.TRANSLUCENT
        }
        private var fade:ValueAnimator?=null
        init { foreground=edge }
        private fun point(event:MotionEvent,active:Boolean) {
            fade?.cancel();edge.x=event.x;edge.y=event.y
            if(active && allowed()) { edge.strength=1f;invalidate() }
            else { fade=ValueAnimator.ofFloat(edge.strength,0f).apply { duration=120;addUpdateListener { edge.strength=it.animatedValue as Float;invalidate() };start() } }
        }
        override fun dispatchHoverEvent(event:MotionEvent):Boolean { point(event,event.actionMasked!=MotionEvent.ACTION_HOVER_EXIT);return super.dispatchHoverEvent(event) }
        override fun dispatchTouchEvent(event:MotionEvent):Boolean { if(event.actionMasked==MotionEvent.ACTION_DOWN || event.actionMasked==MotionEvent.ACTION_UP || event.actionMasked==MotionEvent.ACTION_CANCEL) point(event,event.actionMasked==MotionEvent.ACTION_DOWN);return super.dispatchTouchEvent(event) }
        override fun onDetachedFromWindow() { fade?.cancel();super.onDetachedFromWindow() }
    }
    /** 胶囊工具栏的相邻按钮按指针距离抬升，不改变布局尺寸。 */
    class Dock(context:Context):LinearLayout(context) {
        var enabledMotion=true
        init { clipChildren=false;clipToPadding=false }
        override fun dispatchHoverEvent(event:MotionEvent):Boolean {
            val exit=event.actionMasked==MotionEvent.ACTION_HOVER_EXIT || !enabledMotion || !allowed()
            for(i in 0 until childCount) {
                val child=getChildAt(i);val s=state(child);val distance=abs(event.x-(child.left+child.right)*.5f)
                val proximity=if(exit) 0f else exp(-distance*distance/(2*child.width.coerceAtLeast(1).toFloat().pow(2)))
                s.dock=1f+.23f*proximity;s.target[2]=s.dock*s.press*s.hover;s.lift=-8*resources.displayMetrics.density*proximity;s.target[1]=s.lift+s.magnetY;s.active=true
                if(!exit) s.target[0]=((event.x-(child.left+child.right)*.5f)*.05f*proximity).coerceIn(-8*resources.displayMetrics.density,8*resources.displayMetrics.density) else s.target[0]=0f
            }
            schedule();return super.dispatchHoverEvent(event)
        }
    }
    /** 同一个圆角底片在导航项之间流动；内容与点击目标保持原位。 */
    open class Menu(context:Context):LinearLayout(context) {
        private var chosen=-1;private var color=Color.TRANSPARENT;private var end=Color.TRANSPARENT
        private val rect=RectF();private val target=RectF();private val speed=FloatArray(4);private var stamp=0L;private var running=false
        private var dragPosition: Float? = null
        private var dragIndex = -1
        internal var drawWaterDrop: ((Canvas, RectF, Boolean) -> Unit)? = null
        var enabledMotion=true
        private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
        private val tick=object:Runnable {
            override fun run() {
                running=false;if(!isAttachedToWindow || !isShown) return
                val now=System.nanoTime();val dt=if(stamp==0L) .016f else ((now-stamp)/1e9f).coerceIn(.001f,.032f);stamp=now
                val a=floatArrayOf(rect.left,rect.top,rect.right,rect.bottom);val b=floatArrayOf(target.left,target.top,target.right,target.bottom);var busy=false
                for(i in 0..3) if(abs(a[i]-b[i])+abs(speed[i])*.03f>.15f && enabledMotion && allowed()) { speed[i]+=(430*(b[i]-a[i])-37*speed[i])*dt;a[i]+=speed[i]*dt;busy=true } else { a[i]=b[i];speed[i]=0f }
                rect.set(a[0],a[1],a[2],a[3]);invalidate()
                if(busy) { running=true;postOnAnimation(this) } else stamp=0L
            }
        }
        fun highlight(index:Int,primary:Int,secondary:Int=primary) { chosen=index;color=primary;end=secondary;post { locate() } }
        fun dragHighlight(index: Int, position: Float) {
            dragIndex = index
            dragPosition = position
            locate()
        }
        fun releaseHighlight() {
            dragPosition = null
            dragIndex = -1
            locate()
        }
        private fun locate() {
            val index = if (dragPosition == null) chosen else dragIndex
            val child = if (index in 0 until childCount) getChildAt(index) else null
            if(child==null || child.width<=0 || child.height<=0) return
            target.set(child.left.toFloat(),child.top.toFloat(),child.right.toFloat(),child.bottom.toFloat())
            dragPosition?.let { position ->
                if (orientation == VERTICAL) {
                    target.offset(0f, position - target.centerY())
                    target.inset(-target.width() * .06f, -target.height() * .05f)
                } else {
                    target.offset(position - target.centerX(), 0f)
                    target.inset(-target.width() * .05f, -target.height() * .12f)
                }
            }
            if(rect.isEmpty || !enabledMotion || !allowed()) rect.set(target)
            if(!running) { running=true;postOnAnimation(tick) }
        }
        override fun dispatchDraw(canvas:Canvas) {
            if ((chosen >= 0 || dragPosition != null) && !rect.isEmpty) {
                val draw = drawWaterDrop
                if (draw != null) draw(canvas, rect, dragPosition != null)
                else {
                    paint.shader=LinearGradient(rect.left,rect.top,rect.right,rect.bottom,intArrayOf(color,end),null,Shader.TileMode.CLAMP)
                    canvas.drawRoundRect(rect,rect.height()*.5f,rect.height()*.5f,paint)
                }
            }
            super.dispatchDraw(canvas)
        }
        override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) { super.onLayout(changed,l,t,r,b);locate() }
        override fun onDetachedFromWindow() { removeCallbacks(tick);running=false;super.onDetachedFromWindow() }
    }
    private val backdrops=WeakHashMap<Atmosphere,Boolean>()
    fun coverColor(color:Int) { backdrops.keys.toList().forEach { it.tint(color) } }
    class Atmosphere(context:Context):View(context) {
        private var color=Color.TRANSPARENT;private var animation:ValueAnimator?=null
        private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
        fun tint(next:Int) { animation?.cancel();animation=ValueAnimator.ofObject(ArgbEvaluator(),color,(next and 0x00ffffff) or 0x30000000).apply { duration=if(allowed()) 260 else 0;interpolator=curve;addUpdateListener { color=it.animatedValue as Int;invalidate() };start() } }
        override fun onDraw(canvas:Canvas) { if(Color.alpha(color)>0) { paint.shader=RadialGradient(width*.5f,height*.35f,max(width,height).coerceAtLeast(1).toFloat(),color,Color.TRANSPARENT,Shader.TileMode.CLAMP);canvas.drawRect(0f,0f,width.toFloat(),height.toFloat(),paint) } }
        override fun onAttachedToWindow() { super.onAttachedToWindow();backdrops[this]=true }
        override fun onDetachedFromWindow() { backdrops.remove(this);animation?.cancel();super.onDetachedFromWindow() }
    }
}
class NativeAtmosphereManager:com.facebook.react.uimanager.SimpleViewManager<NativeMotion.Atmosphere>() {
    override fun getName()="LXNativeAtmosphere"
    override fun createViewInstance(context:com.facebook.react.uimanager.ThemedReactContext)=NativeMotion.Atmosphere(context)
}
