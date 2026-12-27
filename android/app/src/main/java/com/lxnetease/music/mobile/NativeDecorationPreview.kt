package com.lxnetease.music.mobile

import android.content.Context
import android.view.View
import android.widget.FrameLayout
import com.facebook.react.uimanager.ThemedReactContext
import com.lxnetease.music.mobile.ui.NativeThemePreview
import org.json.JSONObject
import org.json.JSONArray
import kotlin.math.*

/** 展示真实播放器与沉浸界面，缩放整张界面并保留相同的字体、素材和渲染路径。 */
class NativeDecorationPreview(context: Context) : FrameLayout(context), AutoCloseable {
    private var player: NativePlayerView? = null
    private var immersive: NativeImmersiveView? = null
    private var kind=""
    private var artworkTrack=""
    private var appearanceKey=""
    private var playerKey=""
    private var homeKey=""
    private val pulse=object:Runnable { override fun run() { if(isAttachedToWindow) { updateTrack(); player?.updatePlayback(); immersive?.updatePlayback(); postDelayed(this,500) } } }
    init { clipChildren=true; importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS }
    fun configure(data: JSONObject) {
        val next=data.optString("previewKind","player")
        val nextHome=data.optJSONObject("homeTheme").toString()+data.optJSONArray("previewCovers").toString()+data.optJSONObject("player")?.optString("interfaceFamily")
        val react=NativeImmersiveSession.react ?: return
        if(next!=kind || next=="home" && nextHome!=homeKey) {
            close(); removeAllViews(); kind=next; artworkTrack=""
            val themed=ThemedReactContext(react,context)
            if(next=="home") { homeKey=nextHome; addView(NativeThemePreview(context,data.getJSONObject("homeTheme"),data.optJSONArray("previewCovers") ?: JSONArray(),data.getJSONObject("player").optString("interfaceFamily","sans-serif")),LayoutParams(-1,-1)) }
            else if(next=="immersive") immersive=NativeImmersiveView(themed,true,true).also { addView(it,LayoutParams(-1,-1)) }
            else player=NativePlayerView(themed,true).also { addView(it,LayoutParams(-1,-1)) }
        }
        val appearance=data.getJSONObject("previewAppearance"); val nextAppearance=appearance.toString()
        if(nextAppearance!=appearanceKey) { appearanceKey=nextAppearance; immersive?.configure(appearance) }
        val configuration=data.getJSONObject("player"); val nextPlayer=configuration.toString()
        if(nextPlayer!=playerKey) { playerKey=nextPlayer; player?.configure(configuration); player?.details(JSONObject().put("controls",true).put("canFavorite",false).put("seekEnabled",false).put("source","音乐")) }
        updateTrack(); requestLayout()
        removeCallbacks(pulse); if(isAttachedToWindow && kind!="home") post(pulse)
    }
    private fun updateTrack() {
        val track=NativeImmersiveSession.track; val key=track.toString()
        if(key==artworkTrack) return
        artworkTrack=key
        val displayed=if((track.optJSONArray("lines")?.length() ?: 0)==0) JSONObject(track.toString()).apply {
            remove("external"); if(optString("id").isEmpty()) put("id","decoration-preview"); if(optString("title").isEmpty()) put("title","这一刻，听见自己")
            if(optString("artist").isEmpty()) put("artist","LX Music")
            val at=max(0.0,NativeImmersiveSession.currentPosition-4000)
            put("lines",JSONArray().put(JSONObject().put("text","这一刻，听见自己").put("time",at)).put(JSONObject().put("text","让旋律慢慢靠近").put("time",at+4000)).put(JSONObject().put("text","好音乐，陪你继续").put("time",at+9000)))
        } else track
        player?.updateTrack(displayed); immersive?.updateTrack(displayed)
    }
    override fun onMeasure(w: Int,h: Int) {
        val width=MeasureSpec.getSize(w); val height=MeasureSpec.getSize(h)
        if(kind=="home") { for(i in 0 until childCount) getChildAt(i).measure(w,h); setMeasuredDimension(width,height); return }
        val metrics=resources.displayMetrics
        val virtualWidth=metrics.widthPixels.coerceAtLeast(1); val virtualHeight=metrics.heightPixels.coerceAtLeast(1)
        val scale=min(width.toFloat()/virtualWidth,height.toFloat()/virtualHeight)
        for(i in 0 until childCount) { val child=getChildAt(i); child.measure(MeasureSpec.makeMeasureSpec(virtualWidth,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(virtualHeight,MeasureSpec.EXACTLY)); child.pivotX=0f; child.pivotY=0f; child.scaleX=scale; child.scaleY=scale }
        setMeasuredDimension(width,height)
    }
    override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) {
        if(kind=="home") { for(i in 0 until childCount) getChildAt(i).layout(0,0,width,height); return }
        for(i in 0 until childCount) { val child=getChildAt(i); val x=((width-child.measuredWidth*child.scaleX)/2).roundToInt(); val y=((height-child.measuredHeight*child.scaleY)/2).roundToInt(); child.layout(x,y,x+child.measuredWidth,y+child.measuredHeight) }
    }
    override fun onAttachedToWindow() { super.onAttachedToWindow(); removeCallbacks(pulse); if(kind!="home") post(pulse) }
    override fun dispatchTouchEvent(event: android.view.MotionEvent): Boolean = true
    override fun onDetachedFromWindow() { removeCallbacks(pulse); super.onDetachedFromWindow() }
    override fun close() { removeCallbacks(pulse); player?.setActive(false); immersive?.dispose(); player=null; immersive=null; kind=""; appearanceKey=""; playerKey="" }
}
