package com.lxnetease.music.mobile.ui

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.view.*
import android.widget.*
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.drawee.generic.RoundingParams
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.react.views.text.ReactFontManager
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** 推荐封面从同一入口摊开总览；点一张直接接入已有播放与播放器页面。 */
class NativeCoverOverview(private val owner:Activity,private val rows:JSONArray,private val theme:JSONObject,private val play:(Int)->Unit) {
    private val dialog=NativeMotion.Panel(owner,android.R.style.Theme_Material_NoActionBar).apply { setOwnerActivity(owner) }
    private val root=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL;setBackgroundColor(theme.optInt("background",Color.BLACK));setPadding(dp(20),dp(12),dp(20),dp(16)) }
    private val grid=GridView(owner).apply { numColumns=GridView.AUTO_FIT;columnWidth=dp(150);horizontalSpacing=dp(12);verticalSpacing=dp(16);stretchMode=GridView.STRETCH_COLUMN_WIDTH;clipToPadding=false }
    private val appeared=HashSet<Int>()
    private fun dp(n:Int)=(n*owner.resources.displayMetrics.density).roundToInt()
    private fun text(value:String,size:Float,bold:Boolean=false)=TextView(owner).apply { text=value;textSize=size;includeFontPadding=false;setTextColor(theme.optInt("text",Color.WHITE));typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),if(bold) Typeface.BOLD else Typeface.NORMAL,owner.assets) }
    init {
        val header=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL }
        header.addView(text("封面总览 · ${rows.length()}",24f,true),LinearLayout.LayoutParams(0,-2,1f))
        header.addView(NativeGlyphButton(owner).apply { text="close";contentDescription="关闭封面总览";setTextColor(theme.optInt("text",Color.WHITE));setOnClickListener { dialog.dismiss() } },LinearLayout.LayoutParams(dp(48),dp(48)))
        root.addView(header,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(16) });root.addView(grid,LinearLayout.LayoutParams(-1,0,1f))
        grid.adapter=object:BaseAdapter() {
            override fun getCount()=rows.length()
            override fun getItem(position:Int)=rows.getJSONObject(position)
            override fun getItemId(position:Int)=position.toLong()
            override fun getView(position:Int,recycled:View?,parent:ViewGroup):View {
                val item=getItem(position)
                val card=(recycled as? NativeMotion.Card) ?: NativeMotion.Card(owner).apply { orientation=LinearLayout.VERTICAL;tint=theme.optInt("gold",Color.WHITE);setPadding(dp(8),dp(8),dp(8),dp(12));background=NativeSurface.drawable(theme,theme.optInt("surface",Color.DKGRAY),dp(18).toFloat()) }
                card.removeAllViews()
                val size=((grid.width-grid.horizontalSpacing*(grid.numColumns.coerceAtLeast(1)-1))/grid.numColumns.coerceAtLeast(1)-dp(16)).coerceIn(dp(100),dp(300))
                card.addView(SimpleDraweeView(owner).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.CENTER_CROP;hierarchy.roundingParams=RoundingParams.fromCornersRadius(dp(12).toFloat());setImageURI(Uri.parse(item.optString("artwork"))) },LinearLayout.LayoutParams(-1,size))
                card.addView(text(item.optString("title"),16f,true).apply { maxLines=2;minHeight=dp(48);setPadding(0,dp(10),0,0) })
                card.addView(text(item.optString("artist"),13f).apply { maxLines=1;setTextColor(theme.optInt("muted",Color.LTGRAY)) })
                card.contentDescription="播放并打开播放器，"+item.optString("title");card.isFocusable=true
                card.setOnTouchListener { v,e -> NativeMotion.press(v,e) }
                card.setOnClickListener {
                    NativeMotion.remember(card);if(!NativeMotion.holdOverview(dialog)) return@setOnClickListener;play(position)
                    owner.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("lxmusic://player/open")).setPackage(owner.packageName))
                }
                NativeMotion.reveal(card,"overview/$position",(position%4*24).toLong(),appeared.add(position))
                return card
            }
        }
        dialog.setOnDismissListener { NativeMotion.dropOverview(dialog) }
        dialog.setContentView(root)
    }
    fun show() { dialog.show();dialog.window?.apply { setLayout(-1,-1);statusBarColor=theme.optInt("background",Color.BLACK);navigationBarColor=statusBarColor } }
}
