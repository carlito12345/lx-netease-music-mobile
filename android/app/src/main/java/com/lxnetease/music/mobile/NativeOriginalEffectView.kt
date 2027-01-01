package com.lxnetease.music.mobile

import android.content.Context
import android.graphics.Color
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.plugins.PluginStore
import com.lxnetease.music.mobile.spectrum.AudioSpectrumModule
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.*

/** Kotlin 承载上游原版渲染器；Folia 为 AGPL-3.0，Mineradio 为 GPL-3.0，来源随独立插件提供。 */
class NativeOriginalEffectView(context: Context) : FrameLayout(context), AutoCloseable {
    private var renderer: ImmersiveEffectsView? = null
    private var configuration = JSONObject()
    private var track = JSONObject()
    private var plugin = ""
    private var pluginVersion = 0
    private var engine = ""
    private var mode = ""
    private var requested = false
    private var hudLyricRows = 0
    private var disposed = false
    private var failed = false
    private var generation = 0
    private var capture = false
    private var framePending = false
    private var spectrumAt = 0L
    private val notice = TextView(context).apply { gravity = android.view.Gravity.CENTER; textSize = 16f; setPadding(24,24,24,24); setTextColor(Color.WHITE) }
    var onBlank: (() -> Unit)? = null
    internal var onHudAvailability: ((Boolean) -> Unit)? = null
    private val pulse = object : Runnable { override fun run() { if (active()) { updatePlayback(); removeCallbacks(this); postDelayed(this,500) } } }
    private val sink = AudioSpectrumModule.NativeSink { bins, silent, _, _ ->
        val now = SystemClock.uptimeMillis()
        if (!capture || framePending || now-spectrumAt<45) return@NativeSink
        spectrumAt=now
        val levels=JSONArray()
        val intensity=configuration.optDouble("intensity",1.35).coerceIn(0.0,2.5)
        for(i in 0 until 24) { val a=i*bins.size/24; val b=max(a+1,(i+1)*bins.size/24); var sum=0f; for(j in a until min(b,bins.size)) sum+=bins[j]; levels.put(if(silent) 0.0 else (sum/max(1,b-a)*intensity).coerceIn(0.0,1.0)) }
        val data=JSONObject().put("trackRevision", revision()).put("levels",levels).toString()
        framePending=true
        post { framePending=false; if(capture && !disposed) renderer?.sendFrame(data) }
    }
    companion object { private val files=Executors.newSingleThreadExecutor { task -> Thread(task,"lx-original-effects").apply { isDaemon=true } } }
    init { addView(notice,LayoutParams(-1,-1)); clipChildren=true; notice.setOnClickListener { if(renderer!=null) { plugin=""; configure(configuration) } } }
    internal fun setHudLyrics(rows: Int) {
        require(rows == 1 || rows == 3)
        if (hudLyricRows == rows) return
        hudLyricRows = rows
        renderer?.setHudLyricRows(rows)
        notice.visibility = View.GONE
    }

    private fun active()=requested && isAttachedToWindow && isShown && windowVisibility==View.VISIBLE && !disposed
    fun configure(value: JSONObject) {
        configuration=value
        val selected=value.optString("effect")
        val next=value.optString("effectPlugin")
        engine=selected.substringBefore(':'); mode=selected.substringAfter(':')
        notice.setTextColor(value.optInt("text",Color.WHITE)); setBackgroundColor(if (hudLyricRows == 0) value.optInt("background",Color.BLACK) else Color.TRANSPARENT)
        notice.typeface=ReactFontManager.getInstance().getTypeface(value.optString("interfaceFamily","sans-serif"),0,context.assets)
        val nextVersion=PluginStore.get(context).installedVersion(next)
        if(next!=plugin || nextVersion!=pluginVersion) {
            plugin=next; pluginVersion=nextVersion; failed=false; val ticket=++generation
            renderer?.setActive(false); renderer?.let { removeView(it); it.dispose() }; renderer=null
            notice.text="正在载入原版视效…"; notice.visibility=if (hudLyricRows == 0) View.VISIBLE else View.GONE
            files.execute {
                val profile=try { PluginStore.get(context).descriptor(next)?.optJSONObject("native") } catch(_:Exception) { null }
                post {
                    if(disposed || ticket!=generation) return@post
                    if(profile?.optString("renderer")!="original-web-v1" ||
                        hudLyricRows != 0 && profile.optInt("hudLyricsVersion") != 1) {
                        if (hudLyricRows != 0) onHudAvailability?.invoke(false)
                        else notice.text="请下载当前版本的原版视效插件"
                        return@post
                    }
                    val react=NativeImmersiveSession.react ?: return@post
                    val view=ImmersiveEffectsView(ThemedReactContext(react,context))
                    if (hudLyricRows != 0) view.setHudLyricRows(hudLyricRows)
                    renderer=view; addView(view,0,LayoutParams(-1,-1))
                    var x=0f; var y=0f
                    if (hudLyricRows == 0) view.setOnTouchListener { _,event ->
                        if(event.actionMasked==MotionEvent.ACTION_DOWN) { x=event.x; y=event.y }
                        if(event.actionMasked==MotionEvent.ACTION_UP && hypot(event.x-x,event.y-y)<8*resources.displayMetrics.density) onBlank?.invoke()
                        false
                    }
                    view.stateListener=java.util.function.BiConsumer { state, detail ->
                        if(ticket==generation && !disposed) {
                            failed=state=="fault"
                            if(state=="ready") android.util.Log.d("LXOriginalEffect","ready $selected plugin=$plugin display=${display?.displayId ?: -1} preview=${configuration.optBoolean("previewContainer")} backend=$detail")
                            notice.text=if(state=="fault") "视效暂未启动，$detail。点按重试" else ""
                            notice.visibility=if(state=="ready" || hudLyricRows != 0) View.GONE else View.VISIBLE
                            if (hudLyricRows != 0 && (state == "ready" || state == "fault")) onHudAvailability?.invoke(state == "ready")
                            if(state=="fault") android.util.Log.w("LXOriginalEffect","$selected: $detail")
                            refresh()
                        }
                    }
                    view.setPluginId(plugin); view.setScene(engine); updatePlayback(); refresh()
                }
            }
        } else { updatePlayback(); refresh() }
    }
    fun updateTrack(value: JSONObject) { track=value; updatePlayback() }
    private fun revision()=track.optJSONObject("external")?.optLong("trackRevision") ?: track.optLong("revision",track.optString("id").hashCode().ushr(1).toLong())
    fun updatePlayback() {
        if(plugin.isNotEmpty() && PluginStore.get(context).installedVersion(plugin)!=pluginVersion) { configure(configuration); return }
        if(failed) return
        val view=renderer ?: return
        val appearance=configuration; val external=JSONObject(track.optJSONObject("external")?.toString() ?: "{}")
        val position=NativeImmersiveSession.currentPosition
        val art=track.optString("artwork")
        if(!external.has("lyricLines")) external.put("lyricLines",JSONArray().apply {
            val lines=track.optJSONArray("lines") ?: JSONArray()
            for(i in 0 until lines.length()) { val row=lines.getJSONObject(i); val at=row.optDouble("time"); val end=lines.optJSONObject(i+1)?.optDouble("time") ?: at+6000
                put(JSONObject().put("t",at/1000).put("duration",(end-at)/1000).put("text",row.optString("text")).put("translation",row.optJSONArray("extra")?.optString(0))) }
        })
        val lyric=appearance.optJSONObject("lyric") ?: JSONObject()
        val font=lyric.optString("fontPlugin")
        val folia=JSONObject().put("mode",mode).put("background",appearance.optString("foliaBackground","common"))
            .put("backgroundUrl",appearance.optString("foliaBackgroundUrl")).put("fontScale",appearance.optDouble("fontRatio",1.0))
            .put("fontFamily",lyric.optString("family","sans-serif")).put("fontWeight",lyric.optInt("weight",600))
            .put("fontUrl",if(font.isEmpty()) "" else "https://appassets.androidplatform.net/music-wallpaper-media/font/$font")
            .put("quality",if(appearance.optBoolean("low")) "low" else "balanced").put("showLyrics",appearance.optBoolean("showLyrics",true))
        external.put("trackRevision",revision()).put("title",track.optString("title")).put("artist",track.optString("artist"))
            .put("playbackState",if(NativeImmersiveSession.playing) "playing" else "paused").put("positionMs",position)
            .put("lyricPositionMs",position+appearance.optDouble("offset")).put("playbackRate",NativeImmersiveSession.rate)
            .put("durationMs",NativeImmersiveSession.duration).put("effect",mode).put("folia",folia)
            .put("artworkRef",if(art.isEmpty()) JSONObject.NULL else "https://appassets.androidplatform.net/music-wallpaper-media/artwork/${revision()}")
            .put("palette",appearance.optJSONArray("externalPalette") ?: JSONArray().put(css(appearance.optInt("gold",Color.CYAN))).put(css(appearance.optInt("background",Color.BLACK))).put(css(appearance.optInt("muted",Color.LTGRAY))).put(css(appearance.optInt("text",Color.WHITE))))
        view.setArtwork(art); view.setFontPlugin(font); view.setExternalBackground(hudLyricRows == 0 && folia.optString("background")=="url"); view.setSnapshot(external.toString())
    }
    private fun css(value:Int)=String.format("#%06x",value and 0xffffff)
    fun setActive(value:Boolean) { requested=value; refresh() }
    private fun refresh() {
        val running=active(); renderer?.setActive(running && !failed)
        renderer?.setReduced(!configuration.optBoolean("motion",true) || !android.animation.ValueAnimator.areAnimatorsEnabled())
        val recording=running && !failed && renderer!=null && NativeImmersiveSession.playing && configuration.optBoolean("motion",true)
        if(recording!=capture) { capture=recording; if(capture) AudioSpectrumModule.addNativeSink(sink) else AudioSpectrumModule.removeNativeSink(sink) }
        removeCallbacks(pulse); if(running) post(pulse)
    }
    fun pointer(phase:String,x:Float,y:Float) { renderer?.sendPointer(phase,x.toDouble(),y.toDouble()) }
    override fun onInterceptTouchEvent(event: MotionEvent): Boolean = false
    override fun onAttachedToWindow() { super.onAttachedToWindow(); refresh() }
    override fun onDetachedFromWindow() { val keep=requested; setActive(false); requested=keep; super.onDetachedFromWindow() }
    override fun onVisibilityAggregated(visible:Boolean) { super.onVisibilityAggregated(visible); refresh() }
    override fun close() { if(disposed) return; disposed=true; generation++; setActive(false); renderer?.dispose(); renderer=null; removeAllViews() }
}
