package com.lxnetease.music.mobile.visual

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.drawee.generic.RoundingParams
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.*
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** 九个可复用封面承载任意长度的队列；拖动与惯性全部留在 UI 线程。 */
class NativeCoverCarousel(context:Context):FrameLayout(context) {
    private var rows=JSONArray()
    private val palette=HashMap<String,Int>()
    private var paletteIndex=-1
    private var configuration=JSONObject()
    private val holders=Array(9) { Cover() }
    private var offset=0f
    private var depth=0f
    private var origin=0f
    private var downX=0f
    private var downY=0f
    private var dragged=false
    private var pointer=-1
    private var velocity:VelocityTracker?=null
    private var transition:ValueAnimator?=null
    private var snap:ValueAnimator?=null
    private val scroller=OverScroller(context)
    private var pitch=1f
    private var itemWidth=1
    var onAction:((String,Int)->Unit)?=null
    private val flatten=Runnable { animateDepth(0f) }
    private val glide=object:Runnable { override fun run() { if(scroller.computeScrollOffset()) { offset=scroller.currX/1000f; position(); postOnAnimation(this) } else settle(offset.roundToInt()) } }
    init { clipChildren=false; clipToPadding=false; holders.forEach { addView(it.root) }; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_YES }
    private fun dp(v:Float)=(v*resources.displayMetrics.density).roundToInt()
    private fun reduced()=!configuration.optBoolean("motion",true) || !ValueAnimator.areAnimatorsEnabled()
    fun configure(value:JSONObject) { configuration=value; if(value.optBoolean("persistentDepth")) depth=1f; holders.forEach { it.theme() }; requestLayout() }
    fun items(value:JSONArray) { rows=value; offset=offset.coerceIn(0f,max(0,rows.length()-1).toFloat()); holders.forEach { it.index=-1 }; position() }
    fun selected(value:Int) {
        if(dragged || !scroller.isFinished || snap?.isRunning==true) return
        val target=value.coerceIn(0,max(0,rows.length()-1)).toFloat()
        if(abs(target-offset)<.01f) return
        if(width==0 || reduced()) { offset=target;position();return }
        animateDepth(1f);snap=ValueAnimator.ofFloat(offset,target).apply { duration=240;interpolator=NativeGlyphButton.curve;addUpdateListener { offset=it.animatedValue as Float;position() };start() }
        removeCallbacks(flatten);postDelayed(flatten,900)
    }
    fun interactive(value:Boolean) { isEnabled=value;if(!value) { transition?.cancel();snap?.cancel();scroller.abortAnimation();removeCallbacks(glide);removeCallbacks(flatten);velocity?.recycle();velocity=null };holders.forEach { it.root.isEnabled=value } }
    private inner class Cover {
        val root=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; clipChildren=false }
        val image=SimpleDraweeView(context).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.CENTER_CROP; hierarchy.roundingParams=RoundingParams.fromCornersRadius(dp(12f).toFloat()) }
        val picture=FrameLayout(context)
        val empty=NativeGlyphButton(context).apply { text="album"; textSize=44f; isClickable=false; isFocusable=false }
        val title=TextView(context).apply { textSize=16f; maxLines=2; includeFontPadding=false; setPadding(0,dp(9f),0,0) }
        val artist=TextView(context).apply { textSize=13f; maxLines=1; includeFontPadding=false; setPadding(0,dp(3f),0,0) }
        var index=-1
        init { picture.addView(empty,LayoutParams(-1,-1)); picture.addView(image,LayoutParams(-1,-1)); root.addView(picture); root.addView(title); root.addView(artist); root.setOnClickListener { if(index>=0 && !dragged) { selected(index); onAction?.invoke("play",index) } }; root.isFocusable=true; theme() }
        fun theme() { val family=configuration.optString("interfaceFamily","sans-serif"); title.typeface=ReactFontManager.getInstance().getTypeface(family,Typeface.BOLD,context.assets); artist.typeface=ReactFontManager.getInstance().getTypeface(family,Typeface.NORMAL,context.assets); title.setTextColor(configuration.optInt("text",Color.WHITE)); artist.setTextColor(configuration.optInt("muted",Color.LTGRAY)); empty.setTextColor(configuration.optInt("muted",Color.LTGRAY)); picture.background=GradientDrawable().apply { setColor(configuration.optInt("raised",Color.DKGRAY)); cornerRadius=dp(12f).toFloat() }; val labels=configuration.optBoolean("labels",true); title.visibility=if(labels) VISIBLE else GONE; artist.visibility=if(labels) VISIBLE else GONE }
        fun bind(value:Int) {
            if(value==index) return
            index=value;val item=rows.optJSONObject(value)
            if(item==null) { root.visibility=INVISIBLE;return }
            root.visibility=VISIBLE;title.text=item.optString("title",item.optString("label"));artist.text=item.optString("artist",item.optString("detail"))
            val uri=item.optString("artwork",item.optString("previewUri"));image.visibility=if(uri.isEmpty()) GONE else VISIBLE
            if(uri.isEmpty()) image.controller=null else image.controller=Fresco.newDraweeControllerBuilder().setOldController(image.controller).setImageRequest(ImageRequestBuilder.newBuilderWithSource(Uri.parse(uri)).setResizeOptions(ResizeOptions(360,360)).build()).setControllerListener(object:com.facebook.drawee.controller.BaseControllerListener<com.facebook.imagepipeline.image.ImageInfo>() {
                override fun onFinalImageSet(id:String?,info:com.facebook.imagepipeline.image.ImageInfo?,drawable:android.graphics.drawable.Animatable?) {
                    image.post {
                        if(image.width<=0 || index!=value || palette.containsKey(uri)) return@post
                        val sample=android.graphics.Bitmap.createBitmap(8,8,android.graphics.Bitmap.Config.ARGB_8888)
                        image.draw(android.graphics.Canvas(sample).apply { scale(8f/image.width,8f/image.height) })
                        var red=0;var green=0;var blue=0
                        for(y in 0..7) for(x in 0..7) { val pixel=sample.getPixel(x,y);red+=Color.red(pixel);green+=Color.green(pixel);blue+=Color.blue(pixel) }
                        palette[uri]=Color.rgb(red/64,green/64,blue/64);sample.recycle()
                        if(offset.roundToInt()==index) com.lxnetease.music.mobile.ui.NativeMotion.coverColor(palette.getValue(uri))
                    }
                }
            }).build()
            root.contentDescription="${title.text}，${artist.text}，点按播放"
            root.setOnClickListener { if(index>=0 && !dragged) { com.lxnetease.music.mobile.ui.NativeMotion.remember(root);selected(index);onAction?.invoke("play",index) } }
        }
    }
    private fun animateDepth(target:Float) { transition?.cancel(); transition=ValueAnimator.ofFloat(depth,if(configuration.optBoolean("persistentDepth")) 1f else if(reduced()) 0f else target).apply { duration=if(reduced()) 0 else 200; interpolator=NativeGlyphButton.curve; addUpdateListener { depth=it.animatedValue as Float; position() }; start() } }
    private fun position() {
        if(width<=0 || height<=0) return
        val persistent=configuration.optBoolean("persistentDepth")
        val selected=offset.roundToInt()
        if(selected!=paletteIndex) { paletteIndex=selected;rows.optJSONObject(selected)?.let { item -> palette[item.optString("artwork",item.optString("previewUri"))]?.let { com.lxnetease.music.mobile.ui.NativeMotion.coverColor(it) } } }
        val base=selected-4
        for(i in holders.indices) {
            val cover=holders[i]; val index=base+i; if(index !in 0 until rows.length()) { cover.root.visibility=INVISIBLE;continue }; cover.bind(index)
            val delta=index-offset
            if(persistent && abs(delta)>2.5f) { cover.root.visibility=INVISIBLE;continue }
            cover.root.visibility=VISIBLE
            val flatX=dp(16f)+delta*pitch; val ringX=if(persistent) width*.5f+delta*min(width*.28f,itemWidth*.82f)-itemWidth*.5f else width*.5f+sin(delta*.56f)*width*.44f-itemWidth*.5f
            val focus=max(0f,1-abs(delta)); val scale=1+depth*(focus*(if(configuration.optBoolean("persistentDepth")) .22f else .48f)-(1-focus)*.42f)
            cover.root.translationX=flatX+(ringX-flatX)*depth; cover.root.translationY=(if(configuration.optBoolean("persistentDepth")) max(dp(10f).toFloat(),(height-itemWidth-dp(76f))*.5f) else dp(10f).toFloat())+(1-focus)*depth*dp(18f)
            cover.root.scaleX=scale; cover.root.scaleY=scale; cover.root.rotationY=if(persistent) -delta.coerceIn(-2f,2f)*depth*32f else -delta.coerceIn(-3f,3f)*depth*38f; cover.root.cameraDistance=dp(1800f).toFloat(); cover.root.translationZ=focus*depth*dp(30f)
            cover.root.alpha=1-depth*(abs(delta)*.18f).coerceIn(0f,.74f); cover.root.pivotX=itemWidth*.5f; cover.root.pivotY=itemWidth*.5f
            cover.root.isSelected=index==offset.roundToInt()
            val labelAlpha=if(!persistent || cover.root.isSelected) 1f else 0f;cover.title.alpha=labelAlpha;cover.artist.alpha=labelAlpha
        }
    }
    private fun settle(index:Int) { val target=index.coerceIn(0,max(0,rows.length()-1)); snap?.cancel(); snap=ValueAnimator.ofFloat(offset,target.toFloat()).apply { duration=if(reduced()) 0 else 200; interpolator=NativeGlyphButton.curve; addUpdateListener { offset=it.animatedValue as Float; position() }; start() }; onAction?.invoke("select",target); removeCallbacks(flatten); postDelayed(flatten,1100) }
    override fun onInterceptTouchEvent(event:MotionEvent):Boolean {
        if(!isEnabled) return false
        when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> { downX=event.x; downY=event.y; origin=offset; dragged=false; pointer=event.getPointerId(0); snap?.cancel(); scroller.abortAnimation(); removeCallbacks(glide); removeCallbacks(flatten); velocity?.recycle(); velocity=VelocityTracker.obtain(); velocity?.addMovement(event) }
            MotionEvent.ACTION_MOVE -> if(abs(event.x-downX)>dp(8f) && abs(event.x-downX)>abs(event.y-downY)*1.2f) { dragged=true; parent?.requestDisallowInterceptTouchEvent(true); animateDepth(1f); return true }
            MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { velocity?.recycle(); velocity=null; if(depth>0) postDelayed(flatten,1100) }
        }; return false
    }
    override fun onTouchEvent(event:MotionEvent):Boolean {
        velocity?.addMovement(event)
        when(event.actionMasked) {
            MotionEvent.ACTION_MOVE -> { val dx=event.getX(event.findPointerIndex(pointer).coerceAtLeast(0))-downX; val target=origin-dx/pitch; val last=max(0,rows.length()-1).toFloat(); offset=if(target<0) target/(1+abs(target)*2) else if(target>last) last+(target-last)/(1+(target-last)*2) else target; position() }
            MotionEvent.ACTION_UP -> { velocity?.computeCurrentVelocity(1000); val speed=-(velocity?.xVelocity ?: 0f)/pitch*1000; if(reduced()) settle(offset.roundToInt()) else { scroller.fling((offset*1000).toInt(),0,speed.toInt(),0,0,max(0,rows.length()-1)*1000,0,0);postOnAnimation(glide) }; velocity?.recycle(); velocity=null; parent?.requestDisallowInterceptTouchEvent(false); dragged=false }
            MotionEvent.ACTION_CANCEL -> { velocity?.recycle(); velocity=null; parent?.requestDisallowInterceptTouchEvent(false); dragged=false; settle(offset.roundToInt()) }
        }; return true
    }
    override fun onMeasure(widthSpec:Int,heightSpec:Int) { val w=MeasureSpec.getSize(widthSpec); val h=MeasureSpec.getSize(heightSpec); itemWidth=if(configuration.optBoolean("persistentDepth")) min(dp(configuration.optDouble("maxSize",420.0).toFloat()),min(w*.42f,h*.65f).toInt().coerceAtLeast(dp(90f))) else min(dp(configuration.optDouble("maxSize",190.0).toFloat()),max(dp(90f),(w-dp(56f))/3)); pitch=itemWidth+dp(16f).toFloat(); for(cover in holders) { if(cover.picture.layoutParams?.width!=itemWidth || cover.picture.layoutParams?.height!=itemWidth) cover.picture.layoutParams=LinearLayout.LayoutParams(itemWidth,itemWidth); cover.root.measure(MeasureSpec.makeMeasureSpec(itemWidth,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(max(itemWidth+dp(72f),h),MeasureSpec.AT_MOST)) }; setMeasuredDimension(w,h) }
    override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) { for(cover in holders) cover.root.layout(0,0,itemWidth,cover.root.measuredHeight); position() }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() { transition?.cancel(); snap?.cancel(); scroller.abortAnimation(); velocity?.recycle(); velocity=null; removeCallbacks(glide); removeCallbacks(flatten); removeCallbacks(relayout); depth=0f; super.onDetachedFromWindow() }
    override fun onInitializeAccessibilityNodeInfo(info:android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(info); info.className="android.widget.HorizontalScrollView"; info.isScrollable=rows.length()>1; info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD); info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD) }
    override fun performAccessibilityAction(action:Int,arguments:android.os.Bundle?):Boolean { if(action==4096 || action==8192) { settle(offset.roundToInt()+if(action==4096) 1 else -1); return true }; return super.performAccessibilityAction(action,arguments) }
}

class NativeCoverCarouselManager:SimpleViewManager<NativeCoverCarousel>() {
    override fun getName()="LXNativeCoverCarousel"
    override fun createViewInstance(context:ThemedReactContext)=NativeCoverCarousel(context).apply { onAction={ action,index -> val data=Arguments.createMap(); data.putString("action",action); data.putInt("index",index); context.getJSModule(RCTEventEmitter::class.java).receiveEvent(id,"topAction",data) } }
    @ReactProp(name="configuration") fun configuration(view:NativeCoverCarousel,value:String?) { if(value!=null) view.configure(JSONObject(value)) }
    @ReactProp(name="items") fun items(view:NativeCoverCarousel,value:String?) { view.items(if(value==null) JSONArray() else JSONArray(value)) }
    @ReactProp(name="selected") fun selected(view:NativeCoverCarousel,value:Int) { view.selected(value) }
    @ReactProp(name="enabled",defaultBoolean=true) fun enabled(view:NativeCoverCarousel,value:Boolean) { view.interactive(value) }
    override fun getExportedCustomDirectEventTypeConstants():MutableMap<String,Any> = hashMapOf("topAction" to hashMapOf("registrationName" to "onAction"))
}
