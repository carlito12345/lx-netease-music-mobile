package com.lxnetease.music.mobile.ui

import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewConfiguration
import android.widget.*
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.drawee.generic.RoundingParams
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.NativePlayerView
import org.json.JSONObject
import kotlin.math.roundToInt
import kotlin.math.abs
import kotlin.math.max

/** 复用 NativeGlyphButton 与 Fresco；按钮反馈、文字和进度均由原生控件绘制。 */
class NativeHomeChrome(private val react:ThemedReactContext):LinearLayout(react) {
    private var data=JSONObject(); private var theme=JSONObject(); private var previous=""; private var structure=""; private var artwork=""
    private val body=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL }
    private val art=FrameLayout(context).apply { clipToOutline=true }
    private val image=SimpleDraweeView(context).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.CENTER_CROP; hierarchy.roundingParams=RoundingParams.asCircle() }
    private val fallback=NativeGlyphButton(context).apply { text="album"; textSize=28f; gravity=Gravity.CENTER }
    private val labels=LinearLayout(context).apply { orientation=VERTICAL; gravity=Gravity.CENTER_VERTICAL }
    private val title=TextView(context).apply { isSingleLine=true; ellipsize=TextUtils.TruncateAt.END; includeFontPadding=false }
    private val detail=TextView(context).apply { isSingleLine=true; ellipsize=TextUtils.TruncateAt.END; includeFontPadding=false }
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
    private var fraction=0f
    private val progress=object:View(context) {
        override fun onDraw(canvas:Canvas) { paint.color=color("border"); canvas.drawRoundRect(0f,0f,width.toFloat(),height.toFloat(),height/2f,height/2f,paint); paint.color=color("gold"); canvas.drawRoundRect(0f,0f,width*fraction,height.toFloat(),height/2f,height/2f,paint) }
    }
    private val controls=NativeMotion.Dock(context).apply { gravity=Gravity.CENTER_VERTICAL }
    private val leading=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL }
    private var gestureStartX = 0f
    private var gestureStartY = 0f
    private var velocityTracker: VelocityTracker? = null
    private var drag: PlayerCardTransition.Drag? = null
    private fun dp(value:Int)=(value*resources.displayMetrics.density).roundToInt()
    private fun color(key:String)=theme.optInt(key,Color.WHITE)
    private fun shape(fill:Int,radius:Int)=NativeSurface.drawable(theme,fill,dp(radius).toFloat())
    private fun action(id:String) { NativeImmersiveSession.emit("homeChromeAction",JSONObject().put("request",data.getString("request")).put("id",id).toString()) }
    init {
        orientation=HORIZONTAL; gravity=Gravity.CENTER_VERTICAL
        art.addView(fallback,FrameLayout.LayoutParams(-1,-1)); art.addView(image,FrameLayout.LayoutParams(-1,-1))
        body.addView(art); labels.addView(title); labels.addView(detail,LayoutParams(-1,-2).apply { topMargin=dp(3) }); labels.addView(progress,LayoutParams(-1,dp(3)).apply { topMargin=dp(5) })
        body.addView(labels,LayoutParams(0,-2,1f)); addView(leading); addView(body,LayoutParams(0,-1,1f)); addView(controls)
    }
    fun configure(value:String) {
        if(previous==value) return
        previous=value; data=JSONObject(value); theme=data.getJSONObject("theme")
        fraction=(data.optDouble("position")/data.optDouble("duration",1.0)).toFloat().let { if(it.isFinite()) it.coerceIn(0f,1f) else 0f }; progress.invalidate()
        val layout=JSONObject(value).apply { remove("position"); remove("duration") }.toString()
        if(layout==structure) return
        structure=layout
        val mini=data.optString("mode")=="mini"; val minimal=data.optBoolean("minimal"); val size=dp(data.optInt("coverSize",44))
        art.visibility=if(mini) VISIBLE else GONE
        art.layoutParams=LayoutParams(size,size).apply { marginEnd=dp(11) }; art.background=shape(color("raised"),999)
        image.visibility=if(data.optString("artwork").isEmpty()) GONE else VISIBLE
        fallback.text=data.optString("icon","album"); fallback.setTextColor(color("gold"))
        val uri=data.optString("artwork")
        if(uri!=artwork) { artwork=uri; if(uri.isEmpty()) image.setImageURI(null as Uri?) else image.controller=Fresco.newDraweeControllerBuilder().setOldController(image.controller).setImageRequest(ImageRequestBuilder.newBuilderWithSource(Uri.parse(uri)).setResizeOptions(ResizeOptions(size,size)).build()).build() }
        title.text=data.optString("title"); title.textSize=if(mini) if(minimal) 15f else 17f else data.optDouble("titleSize",28.0).toFloat(); title.setTextColor(color("text"))
        title.typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),if(mini) Typeface.NORMAL else Typeface.BOLD,context.assets)
        if(android.os.Build.VERSION.SDK_INT>=28) title.isAccessibilityHeading=!mini
        detail.text=data.optString("detail"); detail.textSize=if(minimal) 12f else 14f; detail.setTextColor(color("muted")); detail.typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),Typeface.NORMAL,context.assets)
        detail.visibility=if(detail.text.isEmpty()) GONE else VISIBLE; progress.visibility=if(data.optBoolean("showProgress")) VISIBLE else GONE
        body.setPadding(0,0,dp(if(mini) 6 else 8),0)
        body.background=if(data.optBoolean("body")) RippleDrawable(ColorStateList.valueOf(color("border")),null,shape(Color.WHITE,20)) else null
        body.setOnClickListener(if (data.optBoolean("body")) OnClickListener {
            if (mini && PlayerCardTransition.previewInProgress()) return@OnClickListener
            val capsule = if (mini) parent as? android.view.View ?: this else body
            NativeMotion.remember(capsule)
            if (mini && theme.optBoolean("motion", true) && theme.optBoolean("continuousMotion", true) && NativeMotion.richVisuals(context)) {
                PlayerCardTransition.remember(capsule, art)
            }
            action("body")
        } else null)
        body.setOnLongClickListener(if(data.optBoolean("long")) OnLongClickListener { clearTracker(); action("long"); true } else null)
        body.isClickable=data.optBoolean("body"); body.isLongClickable=data.optBoolean("long"); body.isFocusable=body.isClickable || body.isLongClickable
        body.contentDescription=title.text.toString()+if(detail.text.isEmpty()) "" else "，"+detail.text
        leading.removeAllViews(); controls.removeAllViews()
        val buttons=data.getJSONArray("buttons")
        val frosted = theme.optString("uiMaterial", theme.optString("material")) == "frosted-glass"
        for(i in 0 until buttons.length()) {
            val button=buttons.getJSONObject(i); val id=button.getString("id")
            val play=mini && id=="play"; val selected=button.optBoolean("selected"); val disabled=button.optBoolean("disabled"); val labeled=button.optBoolean("showLabel")
            val key=(if(labeled) Button(context) else NativeGlyphButton(context)).apply {
                text=button.getString(if(labeled) "label" else "icon"); textSize=if(labeled) 15f else if(play) 27f else 24f; gravity=Gravity.CENTER
                contentDescription=button.getString("label"); isEnabled=!disabled; isFocusable=true
                if(labeled) {
                    isSingleLine=true; minWidth=0; minimumWidth=0; setPadding(dp(14),0,dp(14),0)
                    typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),Typeface.NORMAL,context.assets)
                    (this as Button).isAllCaps=false; stateListAnimator=null
                    setOnTouchListener { view,event -> NativeMotion.press(view,event) }
                }
                setTextColor(color(if(disabled) "muted" else if(play || selected) "gold" else "text"))
                val surface=NativeSurface.drawable(theme,if(labeled) color("surface") else Color.TRANSPARENT,dp(24).toFloat(),stroke=color(if(disabled || labeled) "border" else "gold"),strokeWidth=if(labeled || play && !frosted) dp(1) else 0)
                background=RippleDrawable(ColorStateList.valueOf(color("raised")),surface,shape(Color.WHITE,24))
                setOnClickListener { action(id) }
            }
            (if(id=="back") leading else controls).addView(key,LayoutParams(if(labeled) -2 else dp(48),dp(48)))
        }
        leading.layoutParams=LayoutParams(dp(48*leading.childCount),-1)
        controls.layoutParams=LayoutParams(-2,-1)
        body.visibility=if(!mini && title.text.isEmpty()) GONE else VISIBLE
        requestLayout()
    }

    override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                clearTracker()
                if (data.optString("mode") == "mini" && data.optBoolean("body") && theme.optBoolean("motion", true) &&
                    theme.optBoolean("continuousMotion", true) && !PlayerCardTransition.previewInProgress() &&
                    NativeMotion.allowed() && NativeMotion.richVisuals(context) &&
                    event.x >= body.left && event.x < body.right && event.y >= body.top && event.y < body.bottom) {
                    gestureStartX = event.rawX
                    gestureStartY = event.rawY
                    velocityTracker = VelocityTracker.obtain().also { it.addMovement(event) }
                }
            }
            MotionEvent.ACTION_MOVE -> velocityTracker?.let { tracker ->
                tracker.addMovement(event)
                val rise = gestureStartY - event.rawY
                val planned = data.optJSONObject("playerPreview")
                if (planned != null && rise > max(dp(10).toFloat(), ViewConfiguration.get(context).scaledTouchSlop.toFloat()) &&
                    rise > abs(event.rawX - gestureStartX) * 1.4f) {
                    val capsule = parent as? View ?: this
                    val look = JSONObject(theme.toString())
                    planned.optJSONObject("appearance")?.let { appearance -> for (key in appearance.keys()) look.put(key, appearance.get(key)) }
                    look.put("motion", false).put("advancedBlur", false)
                    val preview = NativePlayerView(react, preview = true)
                    preview.configure(look)
                    preview.details(planned.optJSONObject("details") ?: JSONObject())
                    drag = PlayerCardTransition.drag(capsule, art, preview)
                    drag?.let { active ->
                        parent?.requestDisallowInterceptTouchEvent(true)
                        active.move(rise)
                        return true
                    }
                    clearTracker()
                }
            }
            MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> clearTracker()
        }
        return super.onInterceptTouchEvent(event)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val active = drag ?: return super.onTouchEvent(event)
        velocityTracker?.addMovement(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_MOVE -> active.move(gestureStartY - event.rawY)
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN -> {
                if (event.actionMasked == MotionEvent.ACTION_UP) active.move(gestureStartY - event.rawY)
                velocityTracker?.computeCurrentVelocity(1000)
                val velocity = -(velocityTracker?.yVelocity ?: 0f)
                drag = null
                clearTracker()
                parent?.requestDisallowInterceptTouchEvent(false)
                active.finish(velocity, event.actionMasked != MotionEvent.ACTION_UP) { action("body") }
            }
        }
        return true
    }

    private fun clearTracker() {
        velocityTracker?.recycle()
        velocityTracker = null
    }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { forceLayout(); measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); requestLayout() }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() {
        drag?.abort()
        drag = null
        clearTracker()
        removeCallbacks(relayout)
        super.onDetachedFromWindow()
    }
}

class NativeHomeChromeManager:SimpleViewManager<NativeHomeChrome>() {
    override fun getName()="LXNativeHomeChrome"
    override fun createViewInstance(context:ThemedReactContext)=NativeHomeChrome(context)
    @ReactProp(name="configuration") fun configure(view:NativeHomeChrome,value:String?) { if(value!=null) view.configure(value) }
}
