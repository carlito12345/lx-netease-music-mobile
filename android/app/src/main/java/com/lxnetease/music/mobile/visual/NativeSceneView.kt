package com.lxnetease.music.mobile.visual

import android.content.Context
import android.graphics.*
import android.os.SystemClock
import android.view.*
import android.widget.FrameLayout
import android.net.Uri
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.drawee.generic.RoundingParams
import com.lxnetease.music.mobile.ui.NativeGlyphButton
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.NativeOriginalEffectView
import com.lxnetease.music.mobile.lyric.ImmersiveLyricCanvas
import com.lxnetease.music.mobile.plugins.PluginStore
import com.lxnetease.music.mobile.spectrum.AudioSpectrumModule
import com.lxnetease.music.mobile.glshader.GLShaderView
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.*

/** 原生视效与上游渲染器共用播放锚点及插件资源。 */
class NativeSceneView(context: Context) : FrameLayout(context), AutoCloseable, Choreographer.FrameCallback {
    private val drawing = SceneCanvas(context)
    private val lyrics = ImmersiveLyricCanvas(context)
    private var original: NativeOriginalEffectView? = null
    private var shader: GLShaderView? = null
    private var shaderCode = ""
    private var carousel: NativeCoverCarousel? = null
    private var poster: FrameLayout? = null
    private var posterImage: SimpleDraweeView? = null
    private var particles: NativeLyricParticles? = null
    private var posterX = 0f
    private var config = JSONObject()
    private var track = JSONObject()
    private var plugin = ""
    private var mode = ""
    private var running = false
    private var requested = false
    private var disposed = false
    private var lastFrame = 0L
    private var elapsed = 0.0
    private var changedAt = SystemClock.uptimeMillis()
    private var preview = false
    private var generation = 0
    private var lineKey = ""
    private var geometry = ""
    private var hasSink = false
    var onBlank: (() -> Unit)? = null
    private val bands = FloatArray(32)
    private val wave = FloatArray(64)
    private val incomingBands = FloatArray(32)
    private val incomingWave = FloatArray(64)
    private val signalLock = Any()
    private val sink = AudioSpectrumModule.NativeSink { raw, silent, _, waveform ->
        synchronized(signalLock) {
            for(i in incomingBands.indices) { val from = i*raw.size/32; val end = ((i+1)*raw.size/32).coerceAtLeast(from+1); var sum=0f; for(j in from until min(end,raw.size)) sum += raw[j]; incomingBands[i] = if(silent) 0f else sum/(end-from) }
            for(i in incomingWave.indices) incomingWave[i] = if(silent || waveform.isEmpty()) 0f else waveform[(i*waveform.size/64).coerceAtMost(waveform.lastIndex)]
        }
    }
    companion object {
        private val files = Executors.newSingleThreadExecutor { r -> Thread(r,"lx-native-scenes").apply { isDaemon=true } }
        fun preview(context: Context, item: JSONObject, theme: JSONObject): NativeSceneView? {
            val id=item.optString("plugin"); val effect=item.optString("effect").let { if(it=="native") item.optString("style") else it }.ifEmpty { item.optString("previewType").ifEmpty { if(item.optString("key")=="player.visual.mode") item.optString("value") else "" } }
            if(effect.isEmpty() && item.optString("style").isEmpty()) return null
            val view=NativeSceneView(context); view.preview=true
            val data=JSONObject(theme.toString()).put("effect",effect.ifEmpty { item.optString("style") }).put("effectPlugin",id).put("fps",20).put("motion",theme.optBoolean("motion",true)).put("showLyrics",item.optString("key") !in listOf("player.visual.mode", "player.appearance.background"))
            if (item.has("shader")) data.put("shader", item.optString("shader"))
            if (!data.has("lyric")) data.put("lyric", NativeImmersiveSession.appearance.optJSONObject("lyric")).put("fontRevision", NativeImmersiveSession.appearance.optInt("fontRevision"))
            view.configure(data)
            view.updateTrack(JSONObject().put("id","preview").put("title","这一刻，听见自己").put("artist","让旋律慢慢靠近").put("artwork",NativeImmersiveSession.track.optString("artwork")).put("lines",JSONArray().put(JSONObject().put("text","让旋律慢慢靠近").put("time",0)).put(JSONObject().put("text","这一刻，听见自己").put("time",4000)).put(JSONObject().put("text","好音乐，陪你继续").put("time",9000))))
            view.setActive(true); return view
        }
    }
    init { clipChildren=true; addView(drawing,LayoutParams(-1,-1)); addView(lyrics,LayoutParams(-1,-1)); lyrics.onBlank={ onBlank?.invoke() }; lyrics.onLine={ onBlank?.invoke() }; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_YES }
    fun configure(value: JSONObject) {
        preview = value.optBoolean("preview", preview)
        config=value; val next=value.optString("effect",value.optString("style","classic")); mode=next.substringAfter(':'); drawing.clearLayouts(); geometry=""
        val id=value.optString("effectPlugin",value.optString("plugin")); val reload=plugin!=id; plugin=id
        if(next.startsWith("folia:") || next.startsWith("mineradio:")) {
            running=false; Choreographer.getInstance().removeFrameCallback(this); if(hasSink) { AudioSpectrumModule.removeNativeSink(sink); hasSink=false }; lyrics.setForeground(false)
            drawing.visibility=GONE; lyrics.visibility=GONE; carousel?.visibility=GONE; poster?.visibility=GONE
            shader?.setAnimating(false); shader?.let { removeView(it) }; shader=null; shaderCode=""
            if(original==null) original=NativeOriginalEffectView(context).also { view -> view.onBlank={onBlank?.invoke()}; addView(view,LayoutParams(-1,-1)) }
            original?.configure(value); original?.updateTrack(track); original?.setActive(requested); return
        }
        original?.close(); original?.let { removeView(it) }; original=null
        lyrics.visibility=if(value.optBoolean("showLyrics",true)) VISIBLE else GONE
        carousel?.visibility=if(mode in listOf("cover-ring","recommendation-wall")) VISIBLE else GONE
        poster?.visibility=if(mode=="particle-lyrics") VISIBLE else GONE
        if(mode in listOf("cover-ring","recommendation-wall")) {
            if(carousel==null) carousel=NativeCoverCarousel(context).also { addView(it,LayoutParams(-1,-1)) }
            carousel?.configure(JSONObject(value.toString()).put("labels",true).put("maxSize",240)); if(NativeImmersiveSession.queue.length()>1) carousel?.items(NativeImmersiveSession.queue)
            drawing.visibility=GONE; lyrics.visibility=GONE
        } else drawing.visibility=VISIBLE
        if(mode=="particle-lyrics") {
            lyrics.visibility=VISIBLE
            if(poster==null) {
                val frame=FrameLayout(context).apply { clipChildren=false }; poster=frame
                val empty=NativeGlyphButton(context).apply { text="album"; textSize=46f; setTextColor(value.optInt("gold",Color.WHITE)); isClickable=false }
                val image=SimpleDraweeView(context).apply { hierarchy.roundingParams=RoundingParams.fromCornersRadius(16*resources.displayMetrics.density) }; posterImage=image
                frame.addView(empty,LayoutParams(-1,-1)); frame.addView(image,LayoutParams(-1,-1)); addView(frame,LayoutParams(200,200,Gravity.TOP or Gravity.CENTER_HORIZONTAL))
                particles=NativeLyricParticles(context).also { addView(it,LayoutParams(-1,-1)) }
                image.setOnTouchListener { _,event -> when(event.actionMasked) { MotionEvent.ACTION_DOWN -> { posterX=event.rawX; frame.animate().cancel(); true }; MotionEvent.ACTION_MOVE -> { frame.translationX=event.rawX-posterX; parent?.requestDisallowInterceptTouchEvent(true); true }; MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { val delta=frame.translationX; frame.animate().translationX(0f).setDuration(160).setInterpolator(NativeGlyphButton.curve).start(); parent?.requestDisallowInterceptTouchEvent(false); if(event.actionMasked==MotionEvent.ACTION_UP) burst(if(delta<0) 1 else -1); true }; else -> true } }
            }
        }
        configureLyrics(); if(reload) loadProfile(); setActive(requested); drawing.invalidate()
        val code=value.optString("shader")
        if(code!=shaderCode) { shaderCode=code; shader?.setAnimating(false); shader?.let { removeView(it) }; shader=null
            if(code.isNotEmpty() && !value.optBoolean("low")) shader=GLShaderView(context).also { gl -> gl.setMaxRenderWidth(720); gl.setMaxFps(value.optInt("fps",20)); gl.renderer.setShaderSource(code); val color=value.optInt("background",Color.BLACK); gl.renderer.setBg(Color.red(color)/255f,Color.green(color)/255f,Color.blue(color)/255f); gl.renderer.setBaseColor(Color.red(color)/255f,Color.green(color)/255f,Color.blue(color)/255f); gl.setArtwork(track.optString("artwork")); addView(gl,0,LayoutParams(-1,-1)); drawing.backgroundVisible=false; setActive(requested) }
        }
    }
    private fun configureLyrics() {
        val lyric=JSONObject(config.optJSONObject("lyric")?.toString() ?: "{}")
        lyric.put("font",if(width/resources.displayMetrics.density<600) 26 else 36).put("single",mode !in listOf("flow","depth","sonnet","still")).put("center",mode !in listOf("fume","flow","depth")).put("anchor",.52)
        for(key in listOf("text","muted")) lyric.put(key,String.format("#%06x",config.optInt(key,Color.WHITE) and 0xffffff))
        lyric.put("fps",config.optInt("fps",20)).put("fontRevision",config.optInt("fontRevision")).put("reduced",!config.optBoolean("motion",true) || !android.animation.ValueAnimator.areAnimatorsEnabled()).put("translation",config.optBoolean("translation",true)).put("drag",false)
        lyrics.configure(lyric)
    }
    private fun loadProfile() {
        val ticket=++generation; val id=plugin
        if(id.isEmpty()) return
        files.execute {
            try {
                val store=PluginStore.get(context); val data=store.descriptor(id) ?: return@execute
                val profile=data.optJSONObject("native") ?: JSONObject()
                val demo=profile.optJSONArray("demoCovers")?.let { assets -> JSONArray().apply { for(i in 0 until assets.length()) store.asset(id,assets.getString(i))?.let { image -> put(JSONObject().put("id","preview-$i").put("title","封面预览 ${i+1}").put("artwork",Uri.fromFile(image).toString())) } } }
                post {
                    if(disposed || generation!=ticket) return@post
                    if(demo!=null) { if(NativeImmersiveSession.queue.length()<2) carousel?.items(demo); if(track.optString("artwork").isEmpty()) posterImage?.setImageURI(Uri.parse(demo.optJSONObject(0)?.optString("artwork") ?: "")) }

                }
            } catch(_:Exception) { post { if(ticket==generation && !disposed) { contentDescription="场景素材暂未载入，可在插件中心重新下载"; drawing.invalidate() } } }
        }
    }
    fun updateTrack(value: JSONObject) {
        original?.updateTrack(value)
        track=value; val lines=value.optJSONArray("lines") ?: JSONArray(); val key=value.optString("id")+lines.toString()
        if(key!=lineKey) { lineKey=key; lyrics.setLines(lines); drawing.rows=lines; drawing.times=DoubleArray(lines.length()) { lines.getJSONObject(it).optDouble("time") }; drawing.clearLayouts() }
        shader?.setArtwork(value.optString("artwork")); if(value.optString("artwork").isNotEmpty()) posterImage?.setImageURI(Uri.parse(value.optString("artwork"))); lyrics.setClock(position(),NativeImmersiveSession.rate,!preview && NativeImmersiveSession.playing); drawing.invalidate()
    }
    private fun position()=if(preview) 5000.0+(elapsed+if(running) (SystemClock.uptimeMillis()-changedAt)/1000.0 else 0.0)*1000%3500 else NativeImmersiveSession.currentPosition+config.optDouble("offset")
    fun updatePlayback() { original?.updatePlayback(); lyrics.setClock(position(),NativeImmersiveSession.rate,if(preview) running else NativeImmersiveSession.playing); drawing.invalidate() }
    fun pointer(phase:String,x:Float,y:Float) { original?.pointer(phase,x,y); drawing.pointerX=x; drawing.pointerY=y; drawing.invalidate() }
    private fun burst(direction:Int) { if(lyrics.width<=0 || lyrics.height<=0 || !android.animation.ValueAnimator.areAnimatorsEnabled()) return; val source=poster ?: return; val mask=Bitmap.createBitmap(lyrics.width,lyrics.height,Bitmap.Config.ARGB_8888); lyrics.draw(Canvas(mask)); particles?.cancel(); lyrics.alpha=0f; particles?.start(mask,RectF(source.left.toFloat(),source.top.toFloat(),source.right.toFloat(),source.bottom.toFloat()),lyrics.left.toFloat(),lyrics.top.toFloat(),direction) { lyrics.alpha=1f } }
    fun setActive(value: Boolean) {
        requested=value
        val next=value && isAttachedToWindow && isShown && windowVisibility==VISIBLE && !disposed
        original?.setActive(next)
        val motion=next && config.optBoolean("motion",true) && !config.optBoolean("low") && android.animation.ValueAnimator.areAnimatorsEnabled()
        if(running && !motion) elapsed+=(SystemClock.uptimeMillis()-changedAt)/1000.0
        if(!running && motion) changedAt=SystemClock.uptimeMillis()
        running=motion; Choreographer.getInstance().removeFrameCallback(this)
        if(motion && original==null && carousel?.visibility!=VISIBLE) Choreographer.getInstance().postFrameCallback(this)
        val capture=motion && original==null && !preview && carousel?.visibility!=VISIBLE
        if(capture!=hasSink) { hasSink=capture; if(capture) AudioSpectrumModule.addNativeSink(sink) else AudioSpectrumModule.removeNativeSink(sink) }
        lyrics.setForeground(next && original==null); shader?.setAnimating(motion); updatePlayback()
        if(!motion) { particles?.cancel(); lyrics.alpha=1f }
    }
    override fun doFrame(time: Long) {
        if(!running) return
        if(time-lastFrame>=1_000_000_000L/config.optInt("fps",20).coerceIn(10,30)) {
            lastFrame=time
            synchronized(signalLock) { for(i in bands.indices) bands[i]+=(incomingBands[i]-bands[i])*.55f; for(i in wave.indices) wave[i]+=(incomingWave[i]-wave[i])*.65f }
            drawing.invalidate(); if(preview) lyrics.setClock(position(),1.0,false)
        }; Choreographer.getInstance().postFrameCallback(this)
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); setActive(requested) }
    private val relayout=Runnable { if(isAttachedToWindow && width>0 && height>0) { measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY)); layout(left,top,right,bottom) } }
    override fun requestLayout() { super.requestLayout(); if(isAttachedToWindow) { removeCallbacks(relayout); post(relayout) } }
    override fun onDetachedFromWindow() { val wanted=requested; setActive(false); requested=wanted; super.onDetachedFromWindow() }
    override fun onWindowVisibilityChanged(value:Int) { super.onWindowVisibilityChanged(value); if(isAttachedToWindow) setActive(requested) }
    override fun onVisibilityAggregated(visible:Boolean) { super.onVisibilityAggregated(visible); if(isAttachedToWindow) setActive(requested) }
    override fun onSizeChanged(w:Int,h:Int,oldw:Int,oldh:Int) { geometry=""; drawing.clearLayouts(); configureLyrics(); if(mode=="particle-lyrics") { val size=min(w*.5f,h*.4f).toInt(); poster?.layoutParams=LayoutParams(size,size,Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin=(h*.08f).toInt() }; lyrics.layoutParams=LayoutParams(-1,(h*.38f).toInt(),Gravity.BOTTOM).apply { bottomMargin=(h*.05f).toInt() } } }
    override fun close() { disposed=true; generation++; setActive(false); original?.close(); original=null; shader?.setAnimating(false); shader=null; drawing.clearLayouts() }

    private inner class SceneCanvas(context: Context) : View(context) {
        private val ink=Paint(Paint.ANTI_ALIAS_FLAG)
        private val path=Path()
        private val random=java.util.Random(72)
        private val seeds=FloatArray(128) { random.nextFloat() }
        private var fill: Shader?=null
        var backgroundVisible=true
        var rows=JSONArray()
        var times=DoubleArray(0)
        var pointerX=.5f
        var pointerY=.5f
        fun clearLayouts() { fill=null }
        override fun onDraw(c: Canvas) {
            val w=width.toFloat(); val h=height.toFloat(); if(w<=0 || h<=0) return
            if(backgroundVisible && config.optBoolean("showLyrics",true)) c.drawColor(config.optInt("background",Color.BLACK))
            if(mode !in listOf("wave","spectrum","dots","blinds","aero-shards")) return
            val moving=config.optBoolean("motion",true) && !config.optBoolean("low") && android.animation.ValueAnimator.areAnimatorsEnabled()
            val t=if(moving) (elapsed+if(running) (SystemClock.uptimeMillis()-changedAt)/1000.0 else 0.0).toFloat() else 0f
            val v=config.optJSONObject("visual") ?: JSONObject(); val gain=v.optDouble("gain",1.0).toFloat()
            val accent=config.optInt("gold",Color.CYAN); val colors=v.optJSONArray("colors")
            val a=colors?.optString(0)?.takeIf { it.isNotEmpty() }?.let { Color.parseColor(it) } ?: accent
            val b=colors?.optString(1)?.takeIf { it.isNotEmpty() }?.let { Color.parseColor(it) } ?: accent
            if(fill==null) fill=LinearGradient(0f,h,w,0f,a,b,Shader.TileMode.CLAMP)
            ink.shader=fill; ink.alpha=(v.optDouble("opacity",.45)*255).toInt(); ink.style=Paint.Style.FILL
            if(mode=="wave") {
                path.rewind()
                for(i in wave.indices) { val x=w*i/63; val sample=if(preview) sin(i*.48f+t)*cos(i*.11f-t*.3f)*.58f else wave[i]; val y=h*.6f-sample*gain*h*.22f; if(i==0) path.moveTo(x,y) else path.lineTo(x,y) }
                ink.style=Paint.Style.STROKE; ink.strokeWidth=2*resources.displayMetrics.density; c.drawPath(path,ink)
            } else for(i in 0 until 32) {
                val level=if(preview) .12f+abs(sin(i*.49f+t))*.42f else (bands[i]*gain).coerceIn(0f,1f)
                val step=w/32; val x=(i+.5f)*step
                when(mode) {
                    "spectrum" -> c.drawRoundRect(x-step*.24f,h*.82f-level*h*.64f,x+step*.24f,h*.82f,step*.22f,step*.22f,ink)
                    "dots" -> for(j in 0 until (level*9).roundToInt()) c.drawCircle(x,h*.82f-j*h*.065f,min(step*.24f,4*resources.displayMetrics.density),ink)
                    "blinds" -> { val length=h*(.34f+sin((i+2)*PI.toFloat()/36)*.35f+level*.26f); c.drawRoundRect(x-step*.28f,(h-length)/2,x+step*.28f,(h+length)/2,step*.25f,step*.25f,ink) }
                    else -> { val y=(seeds[i]*h+t*(8+seeds[i+40]*14))%h; c.save(); c.rotate(seeds[i+90]*70,x,y); c.drawRoundRect(x-12,y-38-level*80,x+12,y+38+level*80,8f,8f,ink); c.restore() }
                }
            }
            ink.shader=null; ink.alpha=255; ink.style=Paint.Style.FILL
        }
    }
}
