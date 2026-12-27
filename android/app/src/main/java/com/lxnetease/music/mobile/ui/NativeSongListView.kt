package com.lxnetease.music.mobile.ui

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.text.TextUtils
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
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
import com.lxnetease.music.mobile.NativeImmersiveSession
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.roundToInt

/** 原生列表负责触摸与惯性；桥接只在点击、翻页和滚动结束时发送动作。
 * 复用 AndroidX SwipeRefreshLayout（Apache-2.0）和项目已有 Fresco（MIT）。
 * 封面尺寸请求：https://frescolib.org/docs/resizing.html
 */
class NativeSongListView(context:ThemedReactContext):FrameLayout(context) {
    private val column=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }
    private val heading=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL; setPadding(dp(16),0,dp(16),0); visibility=View.GONE }
    private val title=TextView(context).apply { textSize=16f; includeFontPadding=false; maxLines=2 }
    private val playAll=NativeGlyphButton(context).apply { text="play-arrow"; contentDescription="播放全部歌曲"; gravity=Gravity.CENTER; textSize=26f }
    private val search=EditText(context).apply { isSingleLine=true; textSize=17f; imeOptions=EditorInfo.IME_ACTION_SEARCH; setPadding(dp(16),0,dp(16),0); visibility=View.GONE }
    private val refresh=SwipeRefreshLayout(context)
    private val list=ListView(context).apply { divider=null; clipToPadding=false; contentDescription="歌曲列表" }
    private val footer=LinearLayout(context).apply { gravity=Gravity.CENTER; minimumHeight=dp(56) }
    private val progress=ProgressBar(context)
    private val message=TextView(context).apply { textSize=14f; gravity=Gravity.CENTER; setPadding(dp(12),dp(16),dp(12),dp(16)); accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE }
    private var config=JSONObject(); private var theme=JSONObject()
    private var songs=emptyList<JSONObject>(); private var selected=emptySet<String>(); private var liked=emptySet<String>(); private var busy=emptySet<String>()
    private var rowText=""; private var configText=""; private var source=""; private var lastMore=""; private var target:JSONObject?=null
    @Volatile private var generation=0
    private var worker:ExecutorService?=null; private var parsing=false; private var committedText=""
    private var bindingSearch=false; private var pendingInput=false
    private val appeared=HashSet<String>()
    private val queryChange=object:Runnable {
        override fun run() {
            if(!config.optBoolean("search")) return
            if(BaseInputConnection.getComposingSpanStart(search.text)>=0 && search.hasFocus() && isShown) postDelayed(this,100) else emit("query")
        }
    }
    private fun dp(value:Int)=(value*resources.displayMetrics.density).roundToInt()
    private fun color(key:String)=theme.optInt(key,if(key=="text") Color.WHITE else Color.DKGRAY)
    private fun shape(fill:Int)=GradientDrawable().apply { setColor(fill); cornerRadius=dp(theme.optInt("radius",10).coerceAtMost(14)).toFloat() }
    private fun ids(key:String):Set<String> { val rows=config.optJSONArray(key) ?: return emptySet(); return (0 until rows.length()).map { rows.getString(it) }.toSet() }
    private fun emit(action:String,index:Int?=null,anchor:View?=null,offset:Double?=null) {
        val value=JSONObject().put("request",config.optString("request")).put("action",action)
        if(index!=null) songs.getOrNull(index)?.let { value.put("index",index).put("id",it.getString("id")) }
        if(anchor!=null) { val at=IntArray(2); anchor.getLocationOnScreen(at); val density=resources.displayMetrics.density
            value.put("position",JSONObject().put("x",at[0]/density).put("y",at[1]/density).put("w",anchor.width/density).put("h",anchor.height/density)) }
        if(offset!=null) value.put("offset",offset)
        if(action=="query") value.put("query",search.text.toString())
        NativeImmersiveSession.emit("songListAction",value.toString())
    }
    private fun reportPosition() {
        val pixels=list.firstVisiblePosition*rowHeight()-(list.getChildAt(0)?.top ?: list.paddingTop)+list.paddingTop
        emit("scroll",offset=(pixels.coerceAtLeast(0)/resources.displayMetrics.density).toDouble())
    }
    private inner class Holder {
        val root=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL; setPadding(dp(12),dp(8),dp(8),dp(8)) }
        val artwork=FrameLayout(context).apply { background=shape(color("raised")); clipToOutline=true; importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO }
        val cover=SimpleDraweeView(context).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.CENTER_CROP; hierarchy.roundingParams=RoundingParams.fromCornersRadius(dp(8).toFloat()) }
        val title=TextView(context).apply { textSize=17f; maxLines=1; ellipsize=TextUtils.TruncateAt.END; includeFontPadding=false }
        val detail=TextView(context).apply { textSize=14f; maxLines=1; ellipsize=TextUtils.TruncateAt.END; includeFontPadding=false }
        val quality=TextView(context).apply { textSize=10f; gravity=Gravity.CENTER; setPadding(dp(5),dp(2),dp(5),dp(2)) }
        val favorite=NativeGlyphButton(context).apply { textSize=23f; gravity=Gravity.CENTER }
        val menu=NativeGlyphButton(context).apply { text="more-vert"; textSize=23f; gravity=Gravity.CENTER }
        init {
            root.tag=this
            artwork.addView(NativeGlyphButton(context).apply { text="album"; setTextColor(color("muted")); gravity=Gravity.CENTER },LayoutParams(-1,-1))
            artwork.addView(cover,LayoutParams(-1,-1))
            root.addView(artwork,LinearLayout.LayoutParams(dp(54),dp(54)).apply { marginEnd=dp(12) })
            val text=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }
            text.addView(title); text.addView(detail,LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(4) })
            root.addView(text,LinearLayout.LayoutParams(0,-2,1f))
            root.addView(quality,LinearLayout.LayoutParams(-2,-2).apply { marginStart=dp(8) })
            root.addView(favorite,LinearLayout.LayoutParams(dp(48),dp(48)))
            root.addView(menu,LinearLayout.LayoutParams(dp(48),dp(48)))
        }
        fun bind(item:JSONObject,index:Int) {
            val id=item.getString("id"); val active=config.optString("playing")==id; val chosen=selected.contains(id)
            root.layoutParams=AbsListView.LayoutParams(-1,rowHeight())
            root.background=RippleDrawable(ColorStateList.valueOf(color("border")),shape(if(chosen || active && theme.optString("material")=="cobalt") color("raised") else Color.TRANSPARENT),null)
            root.isSelected=chosen; root.isFocusable=true; root.contentDescription="播放 ${item.optString("title")}，${item.optString("detail")}"+if(active) "，当前播放" else ""
            val family=theme.optString("interfaceFamily","sans-serif")
            title.typeface=ReactFontManager.getInstance().getTypeface(family,if(active) Typeface.BOLD else Typeface.NORMAL,context.assets)
            detail.typeface=ReactFontManager.getInstance().getTypeface(family,Typeface.NORMAL,context.assets)
            title.text=item.optString("title"); title.setTextColor(color(if(active) "gold" else "text"))
            detail.text=item.optString("detail"); detail.setTextColor(color("muted"))
            title.importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO; detail.importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO
            artwork.visibility=if(config.optBoolean("showCover",true)) View.VISIBLE else View.GONE
            val uri=item.optString("cover")
            if(cover.tag!=uri) {
                cover.tag=uri
                if(uri.isEmpty()) cover.setImageURI(null as Uri?)
                else cover.controller=Fresco.newDraweeControllerBuilder().setOldController(cover.controller)
                    .setImageRequest(ImageRequestBuilder.newBuilderWithSource(Uri.parse(uri)).setResizeOptions(ResizeOptions(dp(54),dp(54))).build()).build()
            }
            quality.text=item.optString("quality"); quality.setTextColor(color("muted")); quality.visibility=if(quality.text.isEmpty() || width<dp(600) && item.optBoolean("favorite")) View.GONE else View.VISIBLE
            favorite.visibility=if(item.optBoolean("favorite")) View.VISIBLE else View.GONE
            favorite.text=if(liked.contains(id)) "favorite" else "favorite-border"; favorite.setTextColor(color(if(liked.contains(id)) "gold" else "muted"))
            favorite.contentDescription=if(liked.contains(id)) "取消收藏 ${item.optString("title")}" else "收藏 ${item.optString("title")}"
            favorite.isEnabled=!busy.contains(id); favorite.alpha=if(favorite.isEnabled) 1f else .4f
            menu.setTextColor(color("muted")); menu.contentDescription="${item.optString("title")}，更多操作"
            root.setOnTouchListener { v,e -> NativeMotion.press(v,e) }
            root.setOnClickListener { NativeMotion.remember(root);emit("play",index) }
            root.setOnLongClickListener { emit("long",index); true }
            favorite.setOnClickListener { emit("favorite",index) }
            menu.setOnClickListener { emit("menu",index,menu) }
        }
    }
    private val adapter=object:BaseAdapter() {
        override fun getCount()=songs.size
        override fun getItem(position:Int)=songs[position]
        override fun getItemId(position:Int)=position.toLong()
        override fun getView(position:Int,recycled:View?,parent:ViewGroup):View {
            val holder=recycled?.tag as? Holder ?: Holder(); holder.bind(songs[position],position)
            val key=source+"/"+songs[position].optString("id")
            NativeMotion.reveal(holder.root,key,(position%4*24).toLong(),appeared.add(key) && theme.optBoolean("motion",true))
            return holder.root
        }
    }
    init {
        footer.addView(progress,LinearLayout.LayoutParams(dp(24),dp(24)))
        footer.addView(message); list.addFooterView(footer,null,false); list.adapter=adapter
        heading.addView(title,LinearLayout.LayoutParams(0,-2,1f)); heading.addView(playAll,LinearLayout.LayoutParams(dp(48),dp(48)))
        column.addView(heading,LinearLayout.LayoutParams(-1,-2))
        column.addView(search,LinearLayout.LayoutParams(-1,dp(52)).apply { marginStart=dp(16); marginEnd=dp(16); topMargin=dp(8); bottomMargin=dp(12) })
        refresh.addView(list,LayoutParams(-1,-1)); column.addView(refresh,LinearLayout.LayoutParams(-1,0,1f)); addView(column,LayoutParams(-1,-1))
        refresh.setOnRefreshListener { emit("refresh") }
        message.setOnClickListener { if(config.optString("status")=="error") emit(if(config.optBoolean("more")) "more" else "refresh") }
        playAll.setOnClickListener { emit("playAll") }
        search.addTextChangedListener(object:TextWatcher {
            override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int) {}
            override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int) {}
            override fun afterTextChanged(value:Editable?) {
                removeCallbacks(queryChange)
                if(!bindingSearch && value!=null) { pendingInput=true; postDelayed(queryChange,180) }
            }
        })
        search.setOnEditorActionListener { _, action, _ ->
            if(action==EditorInfo.IME_ACTION_SEARCH) {
                removeCallbacks(queryChange); emit("query"); search.clearFocus()
                (context.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as? InputMethodManager)?.hideSoftInputFromWindow(search.windowToken,0)
                true
            } else false
        }
        list.setOnScrollListener(object:AbsListView.OnScrollListener {
            override fun onScrollStateChanged(view:AbsListView,state:Int) {
                if(state==AbsListView.OnScrollListener.SCROLL_STATE_TOUCH_SCROLL) emit("drag")
                if(state==AbsListView.OnScrollListener.SCROLL_STATE_IDLE) reportPosition()
            }
            override fun onScroll(view:AbsListView,first:Int,count:Int,total:Int) {
                val key="${songs.size}/${config.optString("status")}" 
                if(songs.isNotEmpty() && first+count>=songs.size-5 && config.optBoolean("more") && config.optString("status")=="idle" && key!=lastMore) { lastMore=key; emit("more") }
            }
        })
    }
    private fun rowHeight()=dp((80*resources.configuration.fontScale.coerceAtLeast(1f)).roundToInt())
    fun configure(value:String) {
        if(value==configText) return
        configText=value; val next=JSONObject(value); val rowChanged=next.optJSONObject("theme").toString()!=theme.toString() || next.optString("playing")!=config.optString("playing") || next.optJSONArray("selected").toString()!=config.optJSONArray("selected").toString() || next.optJSONArray("liked").toString()!=config.optJSONArray("liked").toString() || next.optJSONArray("busy").toString()!=config.optJSONArray("busy").toString() || next.optBoolean("showCover",true)!=config.optBoolean("showCover",true)
        val changed=source!=next.optString("listId"); source=next.optString("listId"); config=next; theme=next.getJSONObject("theme")
        selected=ids("selected"); liked=ids("liked"); busy=ids("busy")
        val family=theme.optString("interfaceFamily","sans-serif")
        title.typeface=ReactFontManager.getInstance().getTypeface(family,Typeface.NORMAL,context.assets)
        title.text=config.optString("heading"); title.setTextColor(color("muted")); heading.visibility=if(title.text.isNotEmpty() || config.optBoolean("playAll")) View.VISIBLE else View.GONE
        playAll.visibility=if(config.optBoolean("playAll")) View.VISIBLE else View.GONE; playAll.setTextColor(color("gold")); playAll.isEnabled=songs.isNotEmpty(); playAll.alpha=if(playAll.isEnabled) 1f else .4f
        search.visibility=if(config.optBoolean("search")) View.VISIBLE else View.GONE
        search.typeface=title.typeface; search.setTextColor(color("text")); search.setHintTextColor(color("muted")); search.background=shape(color("surface"))
        search.hint=config.optString("searchLabel","搜索歌名、歌手、专辑"); search.contentDescription=search.hint
        if(changed || search.text.toString()==config.optString("query")) pendingInput=false
        if(search.text.toString()!=config.optString("query") && (changed || !search.hasFocus() && !pendingInput)) { bindingSearch=true; search.setText(config.optString("query")); bindingSearch=false }
        refresh.isEnabled=config.optBoolean("refresh"); refresh.isRefreshing=config.optString("status")=="refreshing" || refresh.isRefreshing && config.optString("status")=="loading"; refresh.setColorSchemeColors(color("gold"))
        progress.indeterminateTintList=ColorStateList.valueOf(color("gold")); progress.visibility=if(config.optString("status")=="loading") View.VISIBLE else View.GONE
        message.setTextColor(color("muted")); message.text=when(config.optString("status")) { "loading"->"正在加载…"; "error"->"加载失败，点此重试"; "end"->if(songs.isEmpty()) config.optString("emptyText","暂无歌曲") else "已显示全部歌曲"; else->if(songs.isEmpty()) config.optString("emptyText","暂无歌曲") else "" }
        list.setPadding(0,0,0,dp(config.optInt("bottom",12)))
        if(rowChanged) adapter.notifyDataSetChanged()
        if(changed) { appeared.clear();lastMore=""; list.setSelection(0);NativeMotion.reveal(heading,source,0,theme.optBoolean("motion",true)) }
    }
    fun rows(value:String) {
        if(value==rowText) return
        rowText=value; parsing=true; val ticket=++generation
        val executor=worker ?: Executors.newSingleThreadExecutor { run -> Thread(run,"lx-song-rows").apply { isDaemon=true } }.also { worker=it }
        executor.execute {
            if(ticket!=generation) return@execute
            val array=JSONArray(value); val result=(0 until array.length()).map { array.getJSONObject(it) }
            post { if(ticket==generation) { songs=result; committedText=value; parsing=false; lastMore=""; adapter.notifyDataSetChanged(); applyTarget(); val current=configText; configText=""; if(current.isNotEmpty()) configure(current) } }
        }
    }
    private val scrollTask=Runnable { applyTarget() }
    fun scroll(value:String) { if(value.isNotEmpty()) { target=JSONObject(value); removeCallbacks(scrollTask); post(scrollTask) } }
    private fun applyTarget() {
        val value=target ?: return
        if(value.optString("listId")!=source) { target=null; return }
        if(parsing || songs.isEmpty() || height==0) return
        target=null
        val offset=value.optDouble("offset",Double.NaN)
        val index=if(offset.isNaN()) value.optInt("index") else (dp(offset.toInt())/rowHeight())
        val top=if(offset.isNaN()) ((list.height-rowHeight())*value.optDouble("viewPosition")+dp(value.optInt("viewOffset"))).roundToInt() else -(dp(offset.toInt())%rowHeight())
        if(value.optBoolean("animated") && theme.optBoolean("motion",true)) list.smoothScrollToPositionFromTop(index.coerceIn(0,songs.lastIndex),top,180)
        else { list.setSelectionFromTop(index.coerceIn(0,songs.lastIndex),top); post { reportPosition() } }
    }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom); applyTarget() } }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); if(committedText!=rowText && rowText.isNotEmpty()) { val value=rowText; rowText=""; rows(value) } }
    override fun onDetachedFromWindow() { generation++; parsing=false; worker?.shutdownNow(); worker=null; removeCallbacks(relayout); removeCallbacks(queryChange); removeCallbacks(scrollTask); refresh.isRefreshing=false; super.onDetachedFromWindow() }
}

class NativeSongListViewManager:SimpleViewManager<NativeSongListView>() {
    override fun getName()="LXNativeSongList"
    override fun createViewInstance(context:ThemedReactContext)=NativeSongListView(context)
    @ReactProp(name="rows") fun rows(view:NativeSongListView,value:String?) { if(value!=null) view.rows(value) }
    @ReactProp(name="configuration") fun configure(view:NativeSongListView,value:String?) { if(value!=null) view.configure(value) }
    @ReactProp(name="scrollTarget") fun scroll(view:NativeSongListView,value:String?) { if(value!=null) view.scroll(value) }
}
