package com.lxnetease.music.mobile.ui

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Bitmap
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
import android.view.VelocityTracker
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
            toggle.setOnCheckedChangeListener(null)
            toggle.visibility=if(isToggle) View.VISIBLE else View.GONE
            arrow.visibility=if(isToggle) View.GONE else View.VISIBLE; arrow.setTextColor(color("muted"))
            root.isFocusable=!isToggle; root.contentDescription=if(isToggle) null else row.getString("label")+if(detail.text.isEmpty()) "" else "，"+detail.text
            if(isToggle) {
                toggle.contentDescription=row.getString("label")+if(detail.text.isEmpty()) "" else "，"+detail.text
                toggle.isChecked=row.optBoolean("checked")
                toggle.thumbTintList=ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),intArrayOf(color("onGold"),color("muted")))
                toggle.trackTintList=ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),intArrayOf(color("gold"),color("border")))
                toggle.setOnCheckedChangeListener { _, checked -> action(row,checked) }
            }
            root.setOnClickListener { NativeMotion.remember(root);if(isToggle) toggle.toggle() else action(row) };root.setOnTouchListener { v,e -> NativeMotion.press(v,e) }
        }
    }
    private val adapter=object:BaseAdapter() {
        override fun getCount()=rows.length()
        override fun getItem(position:Int)=rows.getJSONObject(position)
        override fun getItemId(position:Int)=position.toLong()
        override fun getViewTypeCount()=4
        override fun getItemViewType(position:Int)=when(getItem(position).optString("kind")) { "identity"->0; "section"->1; "note"->2; else->3 }
        override fun isEnabled(position:Int)=getItemViewType(position)==3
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
class NativeHomeNavigation(context:ThemedReactContext):FrameLayout(context) {
    private val bar=NativeMotion.Menu(context)
    private val glass=NativeGlassBackdrop(context).apply { exclude=this@NativeHomeNavigation; visibility=GONE }
    private var liquid=false
    private var holding=false
    private var center=0f; private var target=0f; private var velocity=0f
    private var amount=0f; private var amountVelocity=0f; private var stretch=0f; private var lastFrame=0L
    private var tracker:VelocityTracker?=null
    private var scene:Bitmap?=null
    private val lensOptics=GlassOptics()
    private val lens=object:View(context) {
        override fun onDraw(canvas:Canvas) {
            val image=scene ?: return
            if(amount<.003f) return
            val scale=image.width/width.toFloat(); val itemWidth=bar.width/(data.optJSONArray("tabs")?.length() ?: 5).coerceAtLeast(1)
            val w=itemWidth*(1f+.20f*amount)*(1f+stretch)
            val h=bar.height+dp(22)*amount-dp(10)*stretch
            val rect=RectF((center-w/2)*scale,(height/2f-h/2)*scale,(center+w/2)*scale,(height/2f+h/2)*scale)
            canvas.save(); canvas.scale(1/scale,1/scale)
            lensOptics.draw(canvas,image,rect,min(w,h)*scale/2,glass.dark,resources.displayMetrics.density*scale,1+.28f*amount,accent=glass.accent,accentEnd=glass.accentEnd)
            canvas.restore()
        }
    }.apply { importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
    private val spring=object:Runnable {
        override fun run() {
            if(!isAttachedToWindow || !liquid || windowVisibility!=VISIBLE) return
            val now=System.nanoTime(); val dt=if(lastFrame==0L) .016f else ((now-lastFrame)/1e9f).coerceIn(.001f,.032f); lastFrame=now
            if(!holding) { velocity+=(260f*(target-center)-24.2f*velocity)*dt; center+=velocity*dt }
            amountVelocity+=(220f*((if(holding) 1f else 0f)-amount)-27f*amountVelocity)*dt; amount=(amount+amountVelocity*dt).coerceIn(0f,1.08f)
            stretch*=max(0f,1-dt*14)
            lens.invalidate()
            val moving=if(holding) abs(1f-amount)>.003f || abs(amountVelocity)>.02f || stretch>.002f else abs(target-center)>.2f || abs(velocity)>1 || amount>.003f || abs(amountVelocity)>.02f
            if(moving) postOnAnimation(this)
            else if(holding) { amount=1f; stretch=0f; lastFrame=0L; lens.invalidate() }
            else { center=target; amount=0f; scene=null; lastFrame=0L; lens.invalidate() }
        }
    }
    private var data=JSONObject()
    private var last=""
    private fun dp(value:Int)=(value*resources.displayMetrics.density).roundToInt()
    init { clipChildren=false; clipToPadding=false; addView(glass,LayoutParams(-1,-1)); addView(bar,LayoutParams(-1,-1)); addView(lens,LayoutParams(-1,-1)) }
    fun configure(value:String) { if(value==last) return; last=value; data=JSONObject(value); render() }
    private fun render() {
        val theme=data.getJSONObject("theme"); val rail=data.optBoolean("rail"); val underline=data.optBoolean("underline")
        val material=theme.optString("material")
        liquid=material=="liquid-glass" && !rail
        val frosted=material=="frosted-glass" && !rail
        val translucent=liquid || frosted
        glass.visibility=if(translucent) VISIBLE else GONE
        glass.appearance(theme,dp(if(frosted) theme.optInt("radius",24) else 999).toFloat())
        (bar.layoutParams as LayoutParams).apply { topMargin=dp(if(liquid) 12 else if(frosted) 6 else 0); bottomMargin=topMargin; bar.layoutParams=this }
        val color={ key:String -> theme.getInt(key) }; val radius=dp(theme.optInt("radius",22)).toFloat()
        bar.removeAllViews(); bar.orientation=if(rail) LinearLayout.VERTICAL else LinearLayout.HORIZONTAL; bar.setPadding(dp(4),dp(4),dp(4),dp(4))
        bar.background=if(rail || translucent) null else NativeSurface.drawable(theme,color("surface"),radius)
        val tabs=data.getJSONArray("tabs")
        for(i in 0 until tabs.length()) {
            val tab=tabs.getJSONObject(i); val selected=data.optString("active")==tab.getString("id")
            val item=FrameLayout(context).apply { isSelected=selected; isFocusable=true; contentDescription=tab.getString("title") }
            val shape=GradientDrawable().apply { setColor(if(selected && translucent) (color("raised") and 0x00ffffff) or 0x66000000 else if(selected && !underline) color("gold") else Color.TRANSPARENT); cornerRadius=if(liquid) dp(999).toFloat() else (radius-dp(5)).coerceAtLeast(dp(6).toFloat()) }
            item.background=RippleDrawable(ColorStateList.valueOf(color("raised")),null,shape)
            val title=TextView(context).apply {
                text=tab.getString("title"); textSize=if(rail) 15f else 16f; gravity=Gravity.CENTER; maxLines=2; includeFontPadding=false; isSelected=selected
                setTextColor(if(selected) color(if(underline || translucent) "gold" else "onGold") else color("text"))
                typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),Typeface.NORMAL,context.assets)
                importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            item.addView(title,LayoutParams(-1,-1))
            if(selected && (underline || frosted)) item.addView(View(context).apply { setBackgroundColor(color("gold")) },LayoutParams(dp(18),dp(2),Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin=dp(2) })
            item.setOnClickListener {
                select(i)
            }
            bar.addView(item,if(rail) LinearLayout.LayoutParams(-1,dp(if(data.optBoolean("short")) 48 else 56)) else LinearLayout.LayoutParams(0,-1,tab.getString("title").length+1.8f))
        }
        val selected=(0 until tabs.length()).firstOrNull { tabs.getJSONObject(it).getString("id")==data.optString("active") } ?: 0
        val fill=if(translucent) (color("gold") and 0x00ffffff) or 0x44000000 else color("gold")
        bar.enabledMotion=theme.optBoolean("motion",true)
        bar.highlight(if(underline || frosted) -1 else selected,fill,if(liquid) (theme.optInt("accentEnd",color("gold")) and 0x00ffffff) or 0x44000000 else fill)
        requestLayout()
    }
    private fun select(index:Int) {
        val tab=data.getJSONArray("tabs").getJSONObject(index)
        if(data.optString("active")==tab.getString("id")) return
        data.put("active",tab.getString("id")); render()
        NativeImmersiveSession.emit("homeNavigate",JSONObject().put("request",data.getString("request")).put("id",tab.getString("id")).toString())
    }
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) { super.onSizeChanged(w,h,oldw,oldh); glass.frame=RectF(0f,dp(12).toFloat(),w.toFloat(),h-dp(12).toFloat()) }
    override fun onInterceptTouchEvent(event:MotionEvent):Boolean=liquid && Settings.Secure.getInt(context.contentResolver,"high_text_contrast_enabled",0)==0
    override fun onTouchEvent(event:MotionEvent):Boolean {
        if(!liquid) return super.onTouchEvent(event)
        val reduced=!data.getJSONObject("theme").optBoolean("motion",true)
        val index=(0 until bar.childCount).minByOrNull { abs(event.x-(bar.getChildAt(it).left+bar.getChildAt(it).right)/2f) } ?: return false
        when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                parent.requestDisallowInterceptTouchEvent(true); holding=true; tracker?.recycle(); tracker=VelocityTracker.obtain()
                if(!reduced) {
                    val backdrop=glass.image
                    if(backdrop!=null) {
                        scene=Bitmap.createBitmap(backdrop.width,backdrop.height,Bitmap.Config.ARGB_8888).also { bitmap ->
                            val canvas=Canvas(bitmap); canvas.drawBitmap(backdrop,0f,0f,null); val scale=bitmap.width/width.toFloat(); canvas.scale(scale,scale); canvas.translate(bar.left.toFloat(),bar.top.toFloat()); bar.draw(canvas)
                        }
                    }
                    removeCallbacks(spring); center=event.x; target=center; velocity=0f; lastFrame=0L; postOnAnimation(spring)
                }
            }
            MotionEvent.ACTION_MOVE -> { center=event.x.coerceIn(0f,width.toFloat()); tracker?.computeCurrentVelocity(1000); stretch=(abs(tracker?.xVelocity ?: 0f)/dp(5000)).coerceIn(0f,.35f); lens.invalidate(); if(!reduced) { removeCallbacks(spring); postOnAnimation(spring) } }
            MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> {
                holding=false
                val destination=if(event.actionMasked==MotionEvent.ACTION_CANCEL) (0 until bar.childCount).firstOrNull { data.getJSONArray("tabs").getJSONObject(it).optString("id")==data.optString("active") } ?: index else index
                target=(bar.getChildAt(destination).left+bar.getChildAt(destination).right)/2f
                tracker?.computeCurrentVelocity(1000); velocity=(tracker?.xVelocity ?: 0f).coerceIn(-dp(2400).toFloat(),dp(2400).toFloat())*.18f
                tracker?.recycle(); tracker=null; parent.requestDisallowInterceptTouchEvent(false)
                if(event.actionMasked==MotionEvent.ACTION_UP) { select(index); performClick() }
                if(reduced) { amount=0f; scene=null; lens.invalidate() }
                else { removeCallbacks(spring); postOnAnimation(spring) }
            }
        }
        tracker?.addMovement(event)
        return true
    }
    override fun performClick():Boolean { super.performClick(); return true }
    override fun onWindowVisibilityChanged(visibility:Int) {
        super.onWindowVisibilityChanged(visibility)
        if(visibility!=VISIBLE) { holding=false; removeCallbacks(spring); amount=0f; scene=null; tracker?.recycle(); tracker=null; lens.invalidate() }
    }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { forceLayout(); measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); requestLayout() }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() { removeCallbacks(relayout); removeCallbacks(spring); tracker?.recycle(); tracker=null; scene=null; super.onDetachedFromWindow() }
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
