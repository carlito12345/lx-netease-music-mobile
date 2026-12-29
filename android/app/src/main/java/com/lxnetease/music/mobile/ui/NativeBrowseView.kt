package com.lxnetease.music.mobile.ui

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.*
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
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
import com.facebook.react.views.imagehelper.ResourceDrawableIdHelper
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.visual.NativeCoverCarousel
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.*

private const val OPTION_ROW = 11

/** 复用项目的图标、封面墙和 Fresco（MIT），原生 ListView 持有首页布局。 */
class NativeBrowseView(context:ThemedReactContext):FrameLayout(context) {
    private data class Row(val section:JSONObject,val items:List<JSONObject>,val type:Int)
    private val refresh=SwipeRefreshLayout(context)
    private val list=ListView(context).apply { divider=null; clipToPadding=false; clipChildren=false; contentDescription="音乐内容" }
    private var config=JSONObject(); private var theme=JSONObject(); private var sections=emptyList<JSONObject>(); private var rows=emptyList<Row>()
    private var content=""; private var committed=""; private var lastConfig=""; private var scene=""; private var moreKey=""; private var endKey=""
    private var worker:ExecutorService?=null
    private val appeared=HashSet<String>()
    @Volatile private var generation=0
    private fun dp(value:Int)=(value*resources.displayMetrics.density).roundToInt()
    private fun color(key:String)=theme.optInt(key,if(key=="text") Color.WHITE else Color.DKGRAY)
    private fun shape(fill:Int,radius:Int=theme.optInt("radius",18))=NativeSurface.drawable(theme,fill,dp(radius).toFloat())
    private fun text(size:Float,bold:Boolean=false)=TextView(context).apply { textSize=size; includeFontPadding=false; maxLines=2; ellipsize=TextUtils.TruncateAt.END }
    private fun bindText(view:TextView,value:String,size:Float,bold:Boolean=false,muted:Boolean=false) {
        view.text=value; view.textSize=size; view.setTextColor(color(if(muted) "muted" else "text"))
        view.typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),if(bold) Typeface.BOLD else Typeface.NORMAL,context.assets)
    }
    private fun glyph()=NativeGlyphButton(context).apply { textSize=24f; gravity=Gravity.CENTER }
    private fun emit(action:String,key:String="",index:Int?=null) {
        val value=JSONObject().put("request",config.optString("request")).put("action",action).put("key",key)
        if(index!=null) value.put("index",index)
        NativeImmersiveSession.emit("browseAction",value.toString())
    }
    private fun wire(view:View,item:JSONObject,suffix:String="") {
        view.isEnabled=!item.optBoolean("disabled") && (suffix.isEmpty() || !item.optBoolean("secondaryDisabled")); view.alpha=if(view.isEnabled) 1f else .45f
        val press=suffix.isNotEmpty() || item.optBoolean("press")
        view.setOnClickListener(if(press) View.OnClickListener { NativeMotion.remember(view);emit("press",item.getString("actionKey")+suffix) } else null)
        view.setOnLongClickListener(if(item.optBoolean("longPress")) View.OnLongClickListener { emit("press",item.getString("actionKey")+"/long"); true } else null)
        view.isFocusable=press || item.optBoolean("longPress"); view.isClickable=press
        view.setOnTouchListener { v,e -> NativeMotion.press(v,e) }
    }
    private inner class Header {
        val root=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL; setPadding(dp(2),dp(24),dp(2),dp(10)) }
        val title=text(23f,true); val detail=text(14f); val action=glyph(); val actionText=text(14f)
        val actionArea=LinearLayout(context).apply { gravity=Gravity.CENTER; minimumHeight=dp(48); minimumWidth=dp(48); setPadding(dp(8),0,0,0); isFocusable=true }
        init { root.tag=this; val labels=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }; labels.addView(title); labels.addView(detail,LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(5) }); root.addView(labels,LinearLayout.LayoutParams(0,-2,1f)); actionArea.addView(actionText); actionArea.addView(action,LinearLayout.LayoutParams(dp(24),dp(48))); root.addView(actionArea,LinearLayout.LayoutParams(-2,-2)); action.importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO; actionText.importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
        fun bind(section:JSONObject) {
            bindText(title,section.optString("title"),23f,true); title.visibility=if(title.text.isEmpty()) GONE else VISIBLE
            bindText(detail,section.optString("detail"),14f,muted=true); detail.visibility=if(detail.text.isEmpty()) GONE else VISIBLE
            action.text=section.optString("actionIcon","chevron-right"); action.setTextColor(color("gold")); actionArea.contentDescription=section.optString("actionLabel")
            bindText(actionText,section.optString("actionText"),14f,muted=true); actionText.visibility=if(actionText.text.isEmpty()) GONE else VISIBLE
            actionArea.visibility=if(section.optString("actionLabel").isEmpty()) GONE else VISIBLE
            actionArea.isEnabled=!section.optBoolean("actionDisabled"); actionArea.alpha=if(actionArea.isEnabled) 1f else .4f
            actionArea.setOnClickListener { emit("press",section.getString("actionKey")) }
        }
    }
    private inner class Cell(private val kind:Int) {
        val root=NativeMotion.Card(context).apply { orientation=if(kind==1 || kind==2 || kind==6 || kind==9 || kind==10 || kind==OPTION_ROW) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL; gravity=if(kind==4 || kind==9) Gravity.CENTER else Gravity.CENTER_VERTICAL }
        val art=FrameLayout(context).apply { clipToOutline=true; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
        val image=SimpleDraweeView(context).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.CENTER_CROP; hierarchy.roundingParams=RoundingParams.fromCornersRadius(dp(10).toFloat()) }
        val icon=glyph(); val loading=ProgressBar(context); val title=text(if(kind==3) 18f else 17f,true); val detail=text(14f)
        val labels=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }
        val progress=ProgressBar(context,null,android.R.attr.progressBarStyleHorizontal).apply { max=1000; isIndeterminate=false; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
        val end=glyph(); val endBusy=ProgressBar(context); val endLabel=text(15f,true).apply { maxLines=1; gravity=Gravity.CENTER; minimumHeight=dp(48); minWidth=dp(68); setPadding(dp(14),0,dp(14),0) }; private var lastImage=""
        init {
            art.addView(icon,LayoutParams(-1,-1)); art.addView(image,LayoutParams(-1,-1)); art.addView(loading,LayoutParams(dp(24),dp(24),Gravity.CENTER))
            root.addView(art)
            labels.addView(title); labels.addView(detail,LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(4) })
            labels.addView(progress,LinearLayout.LayoutParams(-1,dp(5)).apply { topMargin=dp(10) })
            root.addView(labels)
            if(kind==3 || kind==8) { art.addView(end); art.addView(endBusy,LayoutParams(dp(22),dp(22),Gravity.BOTTOM or Gravity.END).apply { marginEnd=dp(21); bottomMargin=dp(21) }) } else { root.addView(end); root.addView(endLabel,LinearLayout.LayoutParams(-2,dp(48)).apply { marginStart=dp(12) }) }
        }
        fun bind(item:JSONObject,cellWidth:Int) {
            root.tint=color("gold");root.corner=theme.optInt("radius",18).toFloat()
            val cover=kind==3 || kind==8; val shortcut=kind==8; val filter=kind==9; val chip=kind==4; val library=kind==2 || kind==10
            val option = kind == OPTION_ROW
            val uri = item.optString("image")
            if (option) root.corner = theme.optInt("optionRadius", 20).toFloat()
            root.gravity=if(library && kind!=10) Gravity.TOP else Gravity.CENTER_VERTICAL
            val inset = dp(if (option) 14 else if (shortcut) 0 else if (cover) 10 else 12)
            root.setPadding(inset,dp(if(chip) 14 else if(filter) 8 else 10),inset,dp(10))
            root.minimumHeight=dp(if(option) 64 else if(filter) 48 else if(chip) 100 else if(library) 78 else 72)
            root.isSelected=item.optBoolean("selected")
            root.accessibilityDelegate=if(filter) object:View.AccessibilityDelegate() {
                override fun onInitializeAccessibilityNodeInfo(host:View,info:AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(host,info); info.className="android.widget.RadioButton"; info.isCheckable=true; info.isChecked=host.isSelected; info.isSelected=host.isSelected }
            } else null
            root.background=if (option) NativeSurface.optionRow(theme, resources.displayMetrics.density, !item.optBoolean("disabled"), root.isSelected)
                else RippleDrawable(ColorStateList.valueOf(color("border")),shape(if(filter && item.optBoolean("selected")) color("gold") else if(item.optBoolean("selected")) color("raised") else if(kind==1 || shortcut) Color.TRANSPARENT else color("surface")),null)
            val size=if(cover) (cellWidth-dp(if(shortcut) 0 else 20)).coerceAtLeast(dp(48))
                else dp(if(option) (if(uri.isEmpty()) 32 else 40) else if(chip) 36 else if(uri.isNotEmpty()) 54 else 42)
            art.layoutParams=LinearLayout.LayoutParams(if(cover) -1 else size,if(shortcut) dp(item.optInt("imageHeight",80)) else size).apply { if(!cover && !chip && !filter) marginEnd=dp(12); if(cover || chip) bottomMargin=dp(10) }
            art.visibility=if(filter) GONE else VISIBLE
            art.background=if(option) null else shape(color("raised"),min(13,theme.optInt("radius",13)))
            if(uri!=lastImage) {
                lastImage=uri
                if(uri.isEmpty()) image.setImageURI(null as Uri?)
                else {
                    val parsed=Uri.parse(uri)
                    val source=if(parsed.scheme==null) ResourceDrawableIdHelper.getInstance().getResourceDrawableUri(context,uri) else parsed
                    image.controller=Fresco.newDraweeControllerBuilder().setOldController(image.controller).setImageRequest(ImageRequestBuilder.newBuilderWithSource(source).setResizeOptions(ResizeOptions(if(cover) max(dp(100),size) else dp(64),if(cover) max(dp(100),size) else dp(64))).build()).build()
                }
            }
            image.visibility=if(uri.isEmpty() || item.optBoolean("loading")) GONE else VISIBLE
            loading.visibility=if(item.optBoolean("loading")) VISIBLE else GONE; loading.indeterminateTintList=ColorStateList.valueOf(color("gold"))
            icon.visibility=if(item.optBoolean("loading")) GONE else VISIBLE
            icon.text=item.optString("icon",if(cover) "album" else "library-music"); icon.setTextColor(color("gold"))
            icon.isClickable=false; icon.isFocusable=false
            bindText(title,item.optString("title"),if(shortcut) 14f else if(filter) 16f else if(cover) 19f else 17f,true)
            if(filter && item.optBoolean("selected")) title.setTextColor(color("onGold"))
            bindText(detail,item.optString("detail"),if(chip) 13f else 14f,muted=true); detail.visibility=if(detail.text.isEmpty()) GONE else VISIBLE
            detail.maxLines=item.optInt("detailLines",2).coerceIn(2,24)
            progress.visibility=if(item.has("progress")) VISIBLE else GONE
            progress.progress=(item.optDouble("progress",0.0).coerceIn(0.0,1.0)*1000).roundToInt()
            progress.progressTintList=ColorStateList.valueOf(color("gold")); progress.progressBackgroundTintList=ColorStateList.valueOf(color("border"))
            title.gravity=if(chip || filter) Gravity.CENTER else Gravity.START; detail.gravity=title.gravity
            labels.layoutParams=if(cover || chip) LinearLayout.LayoutParams(-1,-2) else LinearLayout.LayoutParams(0,-2,1f)
            end.visibility=if(filter && root.isSelected || item.optBoolean("secondary") || item.optBoolean("press") && (option || kind==1 || library && !chip || cover && item.has("endIcon"))) VISIBLE else GONE
            end.text=if(filter) "check" else item.optString(if(item.optBoolean("secondary")) "secondaryIcon" else "endIcon",if(item.optBoolean("secondary")) "play-arrow" else "chevron-right")
            end.textSize=if(option) 20f else 24f
            end.setTextColor(color(if(option) "muted" else if(cover || filter && root.isSelected) "onGold" else "gold")); end.contentDescription=item.optString("secondaryLabel",item.optString("title"))
            end.background=if(cover) shape(color("gold"),24) else null
            end.layoutParams=if(cover) LayoutParams(dp(48),dp(48),Gravity.BOTTOM or Gravity.END).apply { marginEnd=dp(8); bottomMargin=dp(8) }
                else LinearLayout.LayoutParams(dp(if(option) 24 else if(filter) 20 else 48),dp(if(option || filter) 24 else 48))
            endBusy.visibility=if(cover && item.optBoolean("secondaryLoading")) VISIBLE else GONE; endBusy.indeterminateTintList=ColorStateList.valueOf(color("onGold")); if(cover && item.optBoolean("secondaryLoading")) end.text=""
            val textAction=item.optBoolean("secondary") && item.optString("secondaryText").isNotEmpty()
            endLabel.visibility=if(textAction) VISIBLE else GONE
            if(textAction) {
                end.visibility=GONE; bindText(endLabel,item.getString("secondaryText"),15f,true)
                val accent=item.optBoolean("secondaryAccent"); endLabel.setTextColor(color(if(accent) "onGold" else "text"))
                endLabel.background=RippleDrawable(ColorStateList.valueOf(color("border")),shape(color(if(accent) "gold" else "raised"),999),null)
                endLabel.contentDescription=item.optString("secondaryLabel"); wire(endLabel,item,"/secondary")
            }
            root.contentDescription=item.optString("title")+if(detail.text.isEmpty()) "" else "，"+detail.text
            wire(root,item)
            if(item.optBoolean("secondary")) wire(end,item,"/secondary") else { end.isClickable=false; end.isFocusable=false; end.importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO }
        }
    }
    private inner class Grid(val kind:Int) {
        val root=object:LinearLayout(context) {
            override fun onMeasure(widthSpec:Int,heightSpec:Int) {
                for(i in 0 until childCount) if(getChildAt(i).visibility==VISIBLE) getChildAt(i).layoutParams.height=LayoutParams.WRAP_CONTENT
                super.onMeasure(widthSpec,heightSpec)
                if(childCount>1 && kind in listOf(2,3,8,OPTION_ROW)) {
                    val height=(0 until childCount).filter { getChildAt(it).visibility==VISIBLE }.maxOfOrNull { getChildAt(it).measuredHeight } ?: 0
                    for(i in 0 until childCount) if(getChildAt(i).visibility==VISIBLE) getChildAt(i).layoutParams.height=height
                    super.onMeasure(widthSpec,heightSpec)
                }
            }
        }.apply { orientation=LinearLayout.HORIZONTAL; gravity=Gravity.TOP; setPadding(0,0,0,dp(if(kind==OPTION_ROW) 8 else 10)); tag=this }
        val cells=ArrayList<Cell>()
        fun bind(items:List<JSONObject>,columns:Int) {
            if(cells.size!=columns) { root.removeAllViews(); cells.clear(); repeat(columns) { val cell=Cell(kind); cells.add(cell); root.addView(cell.root,LinearLayout.LayoutParams(0,-2,1f).apply { if(it>0) marginStart=dp(12) }) } }
            val cellWidth=((width-list.paddingLeft-list.paddingRight-dp(12)*(columns-1))/columns).coerceAtLeast(dp(64))
            cells.forEachIndexed { index,cell ->
                val visible=index<items.size
                cell.root.visibility=if(visible) VISIBLE else INVISIBLE
                // 空列保留宽度；高度由这一行实际显示的内容决定。
                val layout=cell.root.layoutParams as LinearLayout.LayoutParams; val height=if(visible) -2 else 0
                if(layout.height!=height) { layout.height=height; cell.root.layoutParams=layout }
                if(visible) cell.bind(items[index],cellWidth)
            }
        }
    }
    private inner class Wall {
        val root=FrameLayout(context).apply { clipChildren=false; clipToPadding=false; translationZ=dp(40).toFloat(); tag=this }
        val wall=NativeCoverCarousel(context); private var last="";private var wallRows=JSONArray()
        init { root.addView(wall,LayoutParams(-1,-1))
            root.addView(NativeGlyphButton(context).apply { text="fullscreen";contentDescription="总览推荐";setOnClickListener { val owner=(context as ThemedReactContext).currentActivity ?: return@setOnClickListener;NativeMotion.remember(wall);NativeCoverOverview(owner,wallRows,theme) { index -> wall.onAction?.invoke("play",index) }.show() } },LayoutParams(dp(48),dp(48),Gravity.TOP or Gravity.END)) }
        fun bind(section:JSONObject) {
            val items=section.getJSONArray("items")
            val covers=JSONArray((0 until items.length()).map { i -> val item=items.getJSONObject(i); JSONObject().put("title",item.optString("title")).put("artist",item.optString("detail")).put("artwork",item.optString("image")) })
            wallRows=covers;val value=covers.toString()
            wall.configure(JSONObject(theme.toString()).put("maxSize",210).put("labels",true).put("motion",section.optBoolean("motion",true) && theme.optBoolean("motion",true)))
            if(value!=last) { last=value; wall.items(covers) }
            wall.selected(section.optInt("selected")); wall.interactive(!section.optBoolean("loading"))
            wall.onAction={ action,index -> if(action=="select") emit("select",section.getString("key"),index) else items.optJSONObject(index)?.let { emit("press",it.getString("actionKey")) } }
            root.layoutParams=AbsListView.LayoutParams(-1,dp(300))
        }
    }
    private inner class Shelf {
        val root=HorizontalScrollView(context).apply { isHorizontalScrollBarEnabled=false; clipToPadding=false; setPadding(0,0,0,dp(8)); tag=this }
        private val strip=LinearLayout(context)
        private val cells=ArrayList<Cell>()
        init { root.addView(strip,LayoutParams(-2,-2)) }
        fun bind(items:List<JSONObject>) {
            while(cells.size<items.size) { val cell=Cell(3); cells.add(cell); strip.addView(cell.root) }
            val cellWidth=dp(((width/resources.displayMetrics.density-58)/2).coerceIn(140f,245f).roundToInt()+20)
            cells.forEachIndexed { index,cell ->
                cell.root.visibility=if(index<items.size) VISIBLE else GONE
                if(index<items.size) { cell.root.layoutParams=LinearLayout.LayoutParams(cellWidth,-2).apply { if(index>0) marginStart=dp(14) }; cell.bind(items[index],cellWidth) }
            }
        }
    }
    private val adapter=object:BaseAdapter() {
        override fun getCount()=rows.size
        override fun getItem(position:Int)=rows[position]
        override fun getItemId(position:Int)=position.toLong()
        override fun getViewTypeCount()=OPTION_ROW+1
        override fun getItemViewType(position:Int)=rows[position].type
        override fun areAllItemsEnabled()=false
        override fun isEnabled(position:Int)=false
        override fun getView(position:Int,recycled:View?,parent:ViewGroup):View {
            val row=rows[position]
            val view=when(row.type) {
                0 -> ((recycled?.tag as? Header) ?: Header()).also { it.bind(row.section) }.root
                5 -> ((recycled?.tag as? Wall) ?: Wall()).also { it.bind(row.section) }.root
                7 -> ((recycled?.tag as? Shelf) ?: Shelf()).also { it.bind(row.items) }.root
                else -> ((recycled?.tag as? Grid) ?: Grid(if(row.type==6) 1 else row.type)).also { holder ->
                    val columns=if(row.type==1 || row.type==6 || row.type==10) 1 else count(row.section)
                    holder.bind(row.items,columns)
                }.root
            }
            val key=scene+"/"+row.section.optString("key")+"/"+position
            NativeMotion.reveal(view,key,if(row.type==0) 0 else ((position%4+1)*24).toLong(),appeared.add(key) && theme.optBoolean("motion",true))
            return view
        }
    }
    private fun count(section:JSONObject):Int {
        val available=((width-list.paddingLeft-list.paddingRight)/resources.displayMetrics.density).coerceAtLeast(200f)
        val minimum=when(section.optString("kind")) { "chips","filters" -> 96; "options" -> 232; else -> 190 }
        return min(section.optInt("columns",if(section.optString("kind")=="chips") 3 else 6),max(1,(available/(minimum*resources.configuration.fontScale.coerceAtLeast(1f))).toInt())).coerceIn(1,6)
    }
    init {
        list.adapter=adapter; refresh.addView(list,LayoutParams(-1,-1)); addView(refresh,LayoutParams(-1,-1))
        refresh.setOnRefreshListener { emit("refresh") }
        list.setOnScrollListener(object:AbsListView.OnScrollListener {
            override fun onScrollStateChanged(view:AbsListView,state:Int) {}
            override fun onScroll(view:AbsListView,first:Int,count:Int,total:Int) {
                val key="$total/$endKey"
                if(config.optBoolean("more") && total>0 && first+count>=total-3 && moreKey!=key) { moreKey=key; emit("more") }
            }
        })
    }
    private fun rebuild() {
        val next=ArrayList<Row>()
        sections.forEach { section ->
            if(section.optString("title").isNotEmpty() || section.optString("detail").isNotEmpty()) next.add(Row(section,emptyList(),0))
            val array=section.optJSONArray("items") ?: JSONArray(); val items=(0 until array.length()).map { array.getJSONObject(it) }
            when(section.optString("kind","rows")) {
                "wall" -> if(items.isNotEmpty()) next.add(Row(section,items,5))
                "shelf" -> if(items.isNotEmpty()) next.add(Row(section,items,7))
                "rows","status","plugins" -> items.forEach { next.add(Row(section,listOf(it),when(section.optString("kind")) { "status"->6; "plugins"->10; else->1 })) }
                else -> {
                    val type=when(section.optString("kind")) { "covers"->3; "chips"->4; "shortcuts"->8; "filters"->9; "options"->OPTION_ROW; else->2 }
                    items.chunked(count(section)).forEach { next.add(Row(section,it,type)) }
                }
            }
        }
        rows=next; endKey=next.lastOrNull { (it.type in 1..5 || it.type==OPTION_ROW) && it.items.isNotEmpty() }?.items?.lastOrNull()?.optString("actionKey") ?: ""
        adapter.notifyDataSetChanged()
    }
    fun configure(value:String) {
        if(value==lastConfig) return
        lastConfig=value; val data=JSONObject(value); val changed=scene!=data.optString("scene"); val themeChanged=theme.toString()!=data.getJSONObject("theme").toString()
        config=data; theme=data.getJSONObject("theme"); scene=data.optString("scene")
        refresh.isEnabled=data.optBoolean("refresh"); refresh.isRefreshing=data.optBoolean("refreshing"); refresh.setColorSchemeColors(color("gold"))
        list.setPadding(dp(data.optInt("gutter",22)),0,dp(data.optInt("gutter",22)),dp(data.optInt("bottom",16)))
        if(themeChanged) rebuild()
        if(changed) { appeared.clear();moreKey=""; list.setSelection(0) }
    }
    fun content(value:String) {
        if(content==value) return
        content=value; val ticket=++generation
        val executor=worker ?: Executors.newSingleThreadExecutor { task -> Thread(task,"lx-browse-rows").apply { isDaemon=true } }.also { worker=it }
        executor.execute { if(ticket!=generation) return@execute; val array=JSONArray(value); val data=(0 until array.length()).map { array.getJSONObject(it) }; post { if(ticket==generation) { sections=data; committed=value; rebuild() } } }
    }
    fun scrollToStart() { list.setSelection(0) }
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) { super.onSizeChanged(w,h,oldw,oldh); if(w!=oldw) rebuild() }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); if(committed!=content && content.isNotEmpty()) { val value=content; content=""; content(value) } }
    override fun onDetachedFromWindow() { generation++; worker?.shutdownNow(); worker=null; removeCallbacks(relayout); super.onDetachedFromWindow() }
}

class NativeBrowseViewManager:SimpleViewManager<NativeBrowseView>() {
    override fun getName()="LXNativeBrowse"
    override fun createViewInstance(context:ThemedReactContext)=NativeBrowseView(context)
    @ReactProp(name="configuration") fun configure(view:NativeBrowseView,value:String?) { if(value!=null) view.configure(value) }
    @ReactProp(name="content") fun content(view:NativeBrowseView,value:String?) { if(value!=null) view.content(value) }
    @ReactProp(name="scrollTarget") fun scroll(view:NativeBrowseView,value:Int) { if(value>0) view.scrollToStart() }
}
