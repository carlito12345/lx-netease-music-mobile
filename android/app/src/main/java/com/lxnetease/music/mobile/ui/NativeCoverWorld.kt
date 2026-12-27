package com.lxnetease.music.mobile.ui

import android.app.Activity
import android.animation.ValueAnimator
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.drawee.generic.RoundingParams
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.NativeImmersiveSession as Session
import com.lxnetease.music.mobile.visual.NativeCoverCarousel
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** 封面视界接入 LX 曲库；图片、3D 展示与播放指令共用现有原生路径。 */
class NativeCoverWorld(private val owner:Activity,private val data:JSONObject,private val closed:()->Unit) {
    private val theme=data.getJSONObject("theme")
    private var profile=data.optJSONObject("profile") ?: JSONObject()
    private val dialog=NativeMotion.Panel(owner,android.R.style.Theme_Material_NoActionBar,anchored=false)
    private val root=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL;setBackgroundColor(color("background")) }
    private val header=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL;setPadding(dp(12),dp(6),dp(12),dp(4)) }
    private val title=label("封面视界",23f,true).apply { maxLines=1;ellipsize=android.text.TextUtils.TruncateAt.END }
    private val back=button("arrow-back","返回分类") { category(tab) }
    private val tabs=LinearLayout(owner).apply { gravity=Gravity.CENTER;setPadding(dp(12),dp(4),dp(12),dp(8)) }
    private val stage=FrameLayout(owner).apply { clipChildren=true }
    private val wall=Wall(owner)
    private val flow=NativeCoverCarousel(owner)
    private val lyric=ImmersiveLyricCanvas(owner).apply { isClickable=false }
    private var lyricKey=""
    private val empty=label("队列还没有歌曲",18f).apply { gravity=Gravity.CENTER }
    private val footer=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL;setPadding(dp(16),dp(6),dp(8),dp(6)) }
    private val now=label("选择封面开始播放",16f,true).apply { maxLines=1;ellipsize=android.text.TextUtils.TruncateAt.END }
    private val toggle=button("play-arrow","播放或暂停") { Session.emit(if(Session.playing) "pause" else "play") }
    private var rows=JSONArray()
    private var tab="queue"
    private var pendingCollection=""
    private var nested=false
    private var trackId=""
    private var mode=data.optString("mode","mosaic")
    private val queue=data.optJSONArray("queue") ?: JSONArray()
    private val playlists=data.optJSONArray("playlists") ?: JSONArray()
    private fun dp(n:Int)=(n*owner.resources.displayMetrics.density).roundToInt()
    private fun color(key:String)=theme.optInt(key,if(key=="background") Color.BLACK else Color.WHITE)
    private fun label(text:String,size:Float,bold:Boolean=false)=TextView(owner).apply { this.text=text;textSize=size;includeFontPadding=false;setTextColor(color("text"));typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),if(bold) Typeface.BOLD else Typeface.NORMAL,owner.assets) }
    private fun button(icon:String,name:String,action:()->Unit)=NativeGlyphButton(owner).apply { text=icon;contentDescription=name;setTextColor(color("text"));setOnClickListener { action() } }
    init {
        header.addView(back,LinearLayout.LayoutParams(dp(48),dp(48)));header.addView(title,LinearLayout.LayoutParams(0,-2,1f))
        for((id,name) in listOf("mosaic" to "平铺","flow" to "3D")) header.addView(label(name,15f,true).apply { gravity=Gravity.CENTER;tag=id;setOnTouchListener { view,event -> NativeMotion.press(view,event) };minimumWidth=dp(48);minimumHeight=dp(48);contentDescription="切换到$name 封面";setOnClickListener { Session.emit("coverMode",id) } })
        header.addView(button("close","关闭封面视界") { dialog.dismiss() },LinearLayout.LayoutParams(dp(48),dp(48)))
        root.addView(header)
        for((id,name) in listOf("playlists" to "歌单","albums" to "专辑","artists" to "歌手","queue" to "在播队列")) tabs.addView(label(name,15f,true).apply { gravity=Gravity.CENTER;minimumHeight=dp(48);tag=id;setOnClickListener { category(id) } },LinearLayout.LayoutParams(0,-2,1f))
        root.addView(tabs);stage.addView(wall,FrameLayout.LayoutParams(-1,-1));stage.addView(flow,FrameLayout.LayoutParams(-1,-1));stage.addView(empty,FrameLayout.LayoutParams(-1,-1));root.addView(stage,LinearLayout.LayoutParams(-1,0,1f))
        root.addView(lyric,LinearLayout.LayoutParams(-1,dp((130*owner.resources.configuration.fontScale).roundToInt().coerceAtMost(220))))
        footer.addView(button("my-location","定位当前歌曲") { category("queue");focusCurrent() },LinearLayout.LayoutParams(dp(48),dp(48)))
        footer.addView(now,LinearLayout.LayoutParams(0,-2,1f).apply { marginStart=dp(8) });footer.addView(toggle,LinearLayout.LayoutParams(dp(52),dp(52)));footer.addView(button("skip-next","下一首") { Session.emit("next") },LinearLayout.LayoutParams(dp(48),dp(48)))
        val capsule=FrameLayout(owner);val glass=NativeGlassBackdrop(owner).apply { source=root;exclude=capsule;appearance(JSONObject(theme.toString()).put("readable",true),dp(28).toFloat()) }
        capsule.addView(glass,FrameLayout.LayoutParams(-1,-1));capsule.addView(footer,FrameLayout.LayoutParams(-1,-2));root.addView(capsule,LinearLayout.LayoutParams(-1,-2).apply { setMargins(dp(12),dp(8),dp(12),dp(12)) })
        wall.onSelect={ select(it) };flow.onAction={ action,index -> if(action=="play") rows.optJSONObject(index)?.let { select(it) } }
        val frame=FrameLayout(owner);frame.addView(root,FrameLayout.LayoutParams(-1,-1));frame.addView(com.lxnetease.music.mobile.plugins.PluginDownloadBoard(owner).apply { configure(theme) },FrameLayout.LayoutParams(-1,-1))
        dialog.setOnKeyListener { _,key,event -> if(key==KeyEvent.KEYCODE_BACK && nested) { if(event.action==KeyEvent.ACTION_UP) category(tab);true } else false };dialog.setContentView(frame);dialog.setOnDismissListener { lyric.setForeground(false);wall.stop();flow.interactive(false);closed() };category("queue");setMode(mode);configureLyrics();updateTrack()
    }
    fun show() { dialog.show();dialog.window?.apply { setLayout(-1,-1);statusBarColor=color("background");navigationBarColor=color("background");decorView.systemUiVisibility=if(theme.optBoolean("isDark",true)) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR };updatePlayback() }
    fun dismiss()=dialog.dismiss()
    fun setMode(value:String,options:JSONObject?=null) { if(options!=null) profile=options;mode=value;if(value!="mosaic") wall.stop();flow.interactive(value=="flow");for(id in listOf("mosaic","flow")) header.findViewWithTag<TextView>(id)?.apply { isSelected=id==value;background=NativeSurface.drawable(theme,color(if(isSelected) "gold" else "surface"),dp(24).toFloat());setTextColor(color(if(isSelected) "onGold" else "text")) };wall.visibility=if(value=="mosaic") View.VISIBLE else View.GONE;flow.visibility=if(value=="flow") View.VISIBLE else View.GONE;lyric.visibility=if(value=="flow") View.VISIBLE else View.GONE;flow.configure(JSONObject(theme.toString()).put("persistentDepth",true).put("maxSize",profile.optInt("cardMaxDp",420)));flow.items(rows);focusCurrent();updatePlayback() }
    fun configureLyrics() {
        val appearance=Session.appearance
        val options=JSONObject(appearance.optJSONObject("lyric")?.toString() ?: "{}")
        options.put("single",true).put("center",true).put("drag",false).put("blur",false).put("font",if(owner.resources.configuration.fontScale>1.3f) 19 else 23)
        options.put("fontRevision",appearance.optInt("fontRevision")).put("fps",appearance.optInt("fps",20)).put("translation",appearance.optBoolean("translation",true))
        options.put("text",String.format("#%06x",color("text") and 0xffffff)).put("muted",String.format("#%06x",color("muted") and 0xffffff))
        options.put("reduced",!theme.optBoolean("motion",true) || !appearance.optBoolean("motion",true) || !ValueAnimator.areAnimatorsEnabled()).put("empty","暂无歌词，欣赏音乐")
        lyric.configure(options)
    }
    fun updateTrack() { val lines=Session.track.optJSONArray("lines") ?: JSONArray();val key=Session.track.optString("id")+lines.toString();if(key!=lyricKey) { lyricKey=key;lyric.setLines(lines) };updatePlayback() }
    fun updatePlayback() { val title=Session.track.optString("title","选择封面开始播放");if(now.text.toString()!=title) now.text=title;val icon=if(Session.playing) "pause" else "play-arrow";if(toggle.text.toString()!=icon) toggle.text=icon;val description=if(Session.playing) "暂停" else "播放";if(toggle.contentDescription!=description) toggle.contentDescription=description;val id=Session.track.optString("id");if(trackId!=id) { trackId=id;if(!nested && tab=="queue" && mode=="flow") focusCurrent() };lyric.setClock(Session.currentPosition+Session.appearance.optDouble("offset"),Session.rate,Session.playing);lyric.setForeground(mode=="flow" && dialog.isShowing) }
    fun collection(value:JSONObject) { if(value.has("listId") && value.optString("listId")!=pendingCollection) return;pendingCollection="";title.text=value.optString("title","歌单");nested=true;back.visibility=View.VISIBLE;showRows(value.getJSONArray("tracks")) }
    fun message(value:String) { empty.text=value;empty.visibility=View.VISIBLE }
    private fun select(item:JSONObject) {
        if(item.has("children")) collection(JSONObject().put("title",item.optString("title")).put("tracks",item.getJSONArray("children")))
        else if(item.optString("kind")=="playlist") { pendingCollection=item.optString("listId");empty.text="正在读取歌单…";empty.visibility=View.VISIBLE;Session.emit("coverCollection",item.optString("listId")) }
        else Session.emit("queuePlay",item.toString())
    }
    private fun category(value:String) {
        tab=value;pendingCollection="";nested=false;back.visibility=View.GONE;title.text="封面视界"
        for(i in 0 until tabs.childCount) (tabs.getChildAt(i) as TextView).apply { isSelected=tag==value;background=NativeSurface.drawable(theme,color(if(isSelected) "gold" else "surface"),dp(24).toFloat());setTextColor(color(if(isSelected) "onGold" else "text")) }
        if(value=="queue") showRows(queue)
        else if(value=="playlists") showRows(playlists)
        else {
            val groups=LinkedHashMap<String,JSONObject>()
            for(i in 0 until queue.length()) {
                val item=queue.getJSONObject(i);val name=item.optString(if(value=="albums") "album" else "artist",item.optString("detail")).ifBlank { if(value=="albums") "未标注专辑" else "未标注歌手" }
                val key=if(value=="albums") name+"/"+item.optString("artist",item.optString("detail")) else name
                val group=groups.getOrPut(key) { JSONObject().put("title",name).put("artist",if(value=="albums") item.optString("artist",item.optString("detail")) else "歌手作品").put("artwork",item.optString("artwork",item.optString("previewUri"))).put("children",JSONArray()) }
                group.getJSONArray("children").put(item)
            }
            showRows(JSONArray(groups.values.toList()))
        }
    }
    private fun showRows(value:JSONArray) { rows=value;if(!nested) title.text="封面视界 · ${rows.length()}";empty.text=if(tab=="playlists") "还没有歌单" else "队列还没有歌曲";empty.visibility=if(rows.length()==0) View.VISIBLE else View.GONE;wall.items(value);flow.items(value);focusCurrent() }
    private fun focusCurrent() { val index=(0 until rows.length()).firstOrNull { rows.getJSONObject(it).optString("id")==Session.track.optString("id") } ?: 0;flow.selected(index);if(mode=="mosaic") wall.center(index) }

    /** 固定数量的图片控件按可见区域复用；仅拖动和惯性期间更新位置。 */
    private inner class Wall(context:android.content.Context):FrameLayout(context) {
        var onSelect:((JSONObject)->Unit)?=null
        private val tiles=ArrayList<Tile>()
        private var items=JSONArray()
        private var x=0f;private var y=0f;private var startX=0f;private var startY=0f;private var downX=0f;private var downY=0f
        private var size=1;private var pitch=1;private var columns=0;private var lines=0;private var focused=0;private var dragged=false;private var pointer=0
        private var velocity:VelocityTracker?=null
        private val scroller=OverScroller(context)
        private val tick=object:Runnable { override fun run() { if(scroller.computeScrollOffset()) { x=scroller.currX.toFloat();y=scroller.currY.toFloat();position();postOnAnimation(this) } } }
        init { clipChildren=true;importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_YES }
        private inner class Tile {
            val root=FrameLayout(context).apply { clipToOutline=true;background=NativeSurface.drawable(theme,color("raised"),dp(16).toFloat());isFocusable=true }
            val content=FrameLayout(context)
            val image=SimpleDraweeView(context).apply { hierarchy.actualImageScaleType=com.facebook.drawee.drawable.ScalingUtils.ScaleType.CENTER_CROP;hierarchy.roundingParams=RoundingParams.fromCornersRadius(dp(16).toFloat()) }
            val text=label("",13f,true).apply { minLines=2;maxLines=2;gravity=Gravity.BOTTOM;ellipsize=android.text.TextUtils.TruncateAt.END;setTextColor(Color.WHITE);setPadding(dp(8),dp(16),dp(8),dp(8));background=GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,intArrayOf(Color.TRANSPARENT,0xc0000000.toInt())) }
            var index=-1
            init { content.addView(image,LayoutParams(-1,-1));content.addView(text,LayoutParams(-1,-2,Gravity.BOTTOM));root.addView(content,LayoutParams(-1,-1));root.setOnTouchListener { _,event -> NativeMotion.press(content,event) };root.setOnClickListener { if(!dragged) items.optJSONObject(index)?.let { onSelect?.invoke(it) } } }
            fun bind(value:Int) { if(index==value) return;index=value;val item=items.getJSONObject(value);text.text=item.optString("title",item.optString("label"));root.contentDescription=text.text.toString()+"，"+item.optString("artist",item.optString("detail"))+"，点按打开";val uri=item.optString("artwork",item.optString("previewUri"));image.controller=if(uri.isBlank()) null else Fresco.newDraweeControllerBuilder().setOldController(image.controller).setImageRequest(ImageRequestBuilder.newBuilderWithSource(Uri.parse(uri)).setResizeOptions(ResizeOptions(280,280)).build()).build() }
        }
        fun stop() { scroller.abortAnimation();removeCallbacks(tick);velocity?.recycle();velocity=null }
        fun items(value:JSONArray) { items=value;x=0f;y=0f;scroller.abortAnimation();tiles.forEach { it.index=-1 };position() }
        fun center(index:Int) { focused=index;if(items.length()==0 || pitch<=1 || width==0 || height==0) return;val virtual=max(4,ceil(sqrt(items.length()*1.35)).toInt()+1);val row=index/virtual;val col=index-row*virtual-Math.floorDiv(row,3)*2;val stagger=if(Math.floorMod(row,2)==1) pitch*.44f else 0f;x=width*.5f-col*pitch-stagger-size*.5f;y=height*.5f-row*pitch-size*.5f;position() }
        private fun position() {
            if(items.length()==0) { tiles.forEach { it.root.visibility=View.GONE };return }
            val rowStart=floor(-y/pitch).toInt()-1;val virtual=max(4,ceil(sqrt(items.length()*1.35)).toInt()+1)
            for(r in 0 until lines) { val row=rowStart+r;val stagger=if(Math.floorMod(row,2)==1) pitch*.44f else 0f;val colStart=floor(-(x+stagger)/pitch).toInt()-1
                for(c in 0 until columns) { val tile=tiles[r*columns+c];val col=colStart+c;tile.root.visibility=View.VISIBLE;tile.bind(Math.floorMod(row*virtual+col+Math.floorDiv(row,3)*2,items.length()));tile.root.translationX=x+stagger+col*pitch;tile.root.translationY=y+row*pitch }
            }
        }
        override fun onMeasure(widthSpec:Int,heightSpec:Int) { val w=MeasureSpec.getSize(widthSpec);val h=MeasureSpec.getSize(heightSpec);size=((w-dp(16))/3.24f).roundToInt().coerceIn(dp(88),dp(profile.optInt("tileMaxDp",190).coerceIn(128,220)));pitch=size+dp(profile.optInt("gapDp",8).coerceIn(4,16));columns=ceil(w/pitch.toFloat()).toInt()+3;lines=ceil(h/pitch.toFloat()).toInt()+3
            while(tiles.size<columns*lines) { val tile=Tile();tiles.add(tile);addView(tile.root,LayoutParams(size,size)) };while(tiles.size>columns*lines) removeView(tiles.removeAt(tiles.lastIndex).root)
            tiles.forEach { if(it.root.layoutParams.width!=size) it.root.layoutParams=LayoutParams(size,size) };super.onMeasure(widthSpec,heightSpec)
        }
        override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) { super.onSizeChanged(w,h,oldw,oldh);center(focused);position() }
        override fun onInterceptTouchEvent(e:MotionEvent):Boolean {
            when(e.actionMasked) {
                MotionEvent.ACTION_DOWN -> { scroller.abortAnimation();removeCallbacks(tick);downX=e.x;downY=e.y;startX=x;startY=y;dragged=false;pointer=e.getPointerId(0);velocity?.recycle();velocity=VelocityTracker.obtain();velocity?.addMovement(e) }
                MotionEvent.ACTION_MOVE -> if(hypot(e.x-downX,e.y-downY)>ViewConfiguration.get(context).scaledTouchSlop) { dragged=true;parent.requestDisallowInterceptTouchEvent(true);return true }
                MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { velocity?.recycle();velocity=null }
            };return false
        }
        override fun onTouchEvent(e:MotionEvent):Boolean { velocity?.addMovement(e)
            when(e.actionMasked) {
                MotionEvent.ACTION_MOVE -> { val at=e.findPointerIndex(pointer);if(at<0) return true;x=startX+e.getX(at)-downX;y=startY+e.getY(at)-downY;position() }
                MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { if(e.actionMasked==MotionEvent.ACTION_UP && theme.optBoolean("motion",true) && ValueAnimator.areAnimatorsEnabled()) { velocity?.computeCurrentVelocity(1000);scroller.fling(x.toInt(),y.toInt(),(velocity?.xVelocity ?: 0f).toInt(),(velocity?.yVelocity ?: 0f).toInt(),-1000000,1000000,-1000000,1000000);postOnAnimation(tick) };velocity?.recycle();velocity=null;parent.requestDisallowInterceptTouchEvent(false);dragged=false }
            };return true
        }
        override fun onDetachedFromWindow() { scroller.abortAnimation();removeCallbacks(tick);velocity?.recycle();velocity=null;super.onDetachedFromWindow() }
    }
}
