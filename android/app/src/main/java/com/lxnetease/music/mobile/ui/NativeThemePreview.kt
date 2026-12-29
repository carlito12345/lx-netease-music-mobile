package com.lxnetease.music.mobile.ui

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.drawee.generic.RoundingParams
import com.facebook.react.views.text.ReactFontManager
import com.facebook.react.views.imagehelper.ResourceDrawableIdHelper
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** 使用全局导航与播放器的相同布局，按可用空间缩放主题预览。 */
class NativeThemePreview(context:Context,value:JSONObject,private val covers:JSONArray,private val family:String):FrameLayout(context) {
    private val theme=JSONObject(value.toString()).apply { if(!has("isDark")) put("isDark",Color.luminance(optInt("background",Color.BLACK))<.4) }
    private val page=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(d(20),d(18),d(20),d(12)); setBackgroundColor(color("background",Color.BLACK)) }
    private val photo=SimpleDraweeView(context)
    private val glassLayers=ArrayList<NativeGlassBackdrop>()
    private val designWidth=d(360)
    private val designHeight=d(390)
    private fun d(value:Int)=(value*resources.displayMetrics.density).roundToInt()
    private fun color(key:String,fallback:Int)=theme.optInt(key,fallback)
    private fun label(text:String,size:Float,bold:Boolean=false)=TextView(context).apply { this.text=text; textSize=size; includeFontPadding=false; setTextColor(color("text",Color.WHITE)); typeface=ReactFontManager.getInstance().getTypeface(family,if(bold) Typeface.BOLD else Typeface.NORMAL,context.assets) }
    private fun icon(name:String)=NativeGlyphButton(context).apply { text=name; textSize=22f; setTextColor(color("gold",Color.YELLOW)); isClickable=false; isFocusable=false }
    init {
        isClickable=false; importantForAccessibility=IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS; setBackgroundColor(color("background",Color.BLACK)); addView(photo); addView(page)
        val material=theme.optString("material","classic")
        val liquid=NativeSurface.usesGlass(material)
        if(liquid) {
            page.setBackgroundColor(Color.TRANSPARENT); photo.alpha=if(theme.optBoolean("isDark",true)) .34f else .15f
            photo.hierarchy.actualImageScaleType=com.facebook.drawee.drawable.ScalingUtils.ScaleType.CENTER_CROP
            val artwork=com.lxnetease.music.mobile.NativeImmersiveSession.track.optString("artwork")
            if(artwork.isNotEmpty()) photo.controller=com.facebook.drawee.backends.pipeline.Fresco.newDraweeControllerBuilder().setUri(Uri.parse(artwork)).setControllerListener(object:com.facebook.drawee.controller.BaseControllerListener<com.facebook.imagepipeline.image.ImageInfo>() {
                override fun onFinalImageSet(id:String?,info:com.facebook.imagepipeline.image.ImageInfo?,drawable:android.graphics.drawable.Animatable?) { glassLayers.forEach { it.refresh() } }
            }).build()
        }
        fun layer(content:View,radius:Int):View {
            if(!liquid) return content
            val card=FrameLayout(context); content.background=null
            card.addView(NativeGlassBackdrop(context).apply { source=this@NativeThemePreview; exclude=card; appearance(JSONObject(theme.toString()).put("readable",true),d(radius).toFloat()); glassLayers.add(this) },FrameLayout.LayoutParams(-1,-1))
            card.addView(content,FrameLayout.LayoutParams(-1,-1)); return card
        }
        val underline=material in listOf("record","cinema","metal","glass")
        val docked=material in listOf("ember","nightwave","cobalt","record","collage","cinema","frosted-glass")
        val navigation=LinearLayout(context).apply { setPadding(d(4),d(4),d(4),d(4)); background=NativeSurface.drawable(theme,color("surface",Color.DKGRAY),d(theme.optInt("radius",22)).toFloat(),glass=true) }
        for((i,name) in listOf("发现","歌单","排行榜","原车媒体","我的").withIndex()) {
            val cell=FrameLayout(context).apply { if(i==0 && !underline) background=GradientDrawable().apply { setColor(if(liquid) (color("raised",Color.GRAY) and 0x00ffffff) or 0x66000000 else color("gold",Color.YELLOW)); cornerRadius=d(max(6,theme.optInt("radius",22)-5)).toFloat() } }
            cell.addView(label(name,13f,i==0).apply { gravity=Gravity.CENTER; setTextColor(color(if(i==0) if(underline || liquid) "gold" else "onGold" else "muted",Color.WHITE)) },FrameLayout.LayoutParams(-1,-1))
            if(i==0 && underline) cell.addView(View(context).apply { setBackgroundColor(color("gold",Color.YELLOW)) },FrameLayout.LayoutParams(d(18),d(2),Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
            navigation.addView(cell,LinearLayout.LayoutParams(0,d(40),name.length+1.8f))
        }
        if(!docked) page.addView(layer(navigation,999),LinearLayout.LayoutParams(-1,d(48)))
        val header=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL }; header.addView(label("发现",30f,true),LinearLayout.LayoutParams(0,d(50),1f)); header.addView(icon("search"),LinearLayout.LayoutParams(d(40),d(40))); header.addView(icon("more-horiz"),LinearLayout.LayoutParams(d(40),d(40))); page.addView(header)
        page.addView(label("为你推荐",19f,true).apply { setPadding(0,d(20),0,d(12)) })
        val albums=LinearLayout(context)
        for(i in 0 until min(3,covers.length())) { val column=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(0,0,d(8),0) }; column.addView(SimpleDraweeView(context).apply { hierarchy.roundingParams=RoundingParams.fromCornersRadius(d(9).toFloat()); val address=covers.getString(i); val uri=Uri.parse(address); setImageURI(if(uri.scheme==null) ResourceDrawableIdHelper.getInstance().getResourceDrawableUri(context,address) else uri) },LinearLayout.LayoutParams(-1,d(94))); column.addView(label(listOf("随心听","歌单精选","新歌速递")[i],13f).apply { setPadding(0,d(8),0,0) }); albums.addView(column,LinearLayout.LayoutParams(0,-2,1f)) }; page.addView(albums)
        page.addView(View(context),LinearLayout.LayoutParams(1,0,1f))
        val mini=LinearLayout(context).apply { gravity=Gravity.CENTER_VERTICAL; setPadding(d(12),d(4),d(8),d(4)); background=NativeSurface.drawable(theme,color("surface",Color.DKGRAY),d(999).toFloat(),glass=true) }
        mini.addView(icon("album"),LinearLayout.LayoutParams(d(42),d(42))); mini.addView(label("好音乐，陪你继续",14f,true),LinearLayout.LayoutParams(0,-2,1f)); mini.addView(icon("play-arrow"),LinearLayout.LayoutParams(d(44),d(44))); page.addView(layer(mini,999),LinearLayout.LayoutParams(-1,d(56)))
        if(docked) page.addView(navigation,LinearLayout.LayoutParams(-1,d(48)).apply { topMargin=d(10) })
    }
    override fun onMeasure(widthSpec:Int,heightSpec:Int) { val w=MeasureSpec.getSize(widthSpec); val h=MeasureSpec.getSize(heightSpec); photo.measure(MeasureSpec.makeMeasureSpec(w,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(h,MeasureSpec.EXACTLY)); page.measure(MeasureSpec.makeMeasureSpec(designWidth,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(designHeight,MeasureSpec.EXACTLY)); setMeasuredDimension(w,h) }
    override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) { photo.layout(0,0,width,height); page.layout(0,0,designWidth,designHeight); val scale=min(width.toFloat()/designWidth,height.toFloat()/designHeight); page.pivotX=0f; page.pivotY=0f; page.scaleX=scale; page.scaleY=scale; page.translationX=(width-designWidth*scale)/2; page.translationY=(height-designHeight*scale)/2 }
}
