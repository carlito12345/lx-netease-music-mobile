package com.lxnetease.music.mobile.ui

import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.text.Editable
import android.text.TextWatcher
import android.view.*
import android.widget.*
import com.facebook.drawee.drawable.ScalingUtils
import com.facebook.drawee.view.SimpleDraweeView
import com.facebook.react.views.text.ReactFontManager
import com.lxnetease.music.mobile.NativeDecorationPreview
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.plugins.PluginDownloadBoard
import com.lxnetease.music.mobile.plugins.PluginStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.*

/** 各功能页共用整体预览、下载与应用，窗口改变时重排选项与预览。 */
class NativeDecorationCenter(private val owner: Activity, initialTheme: JSONObject, private val onSelect: (JSONObject)->Unit, private val onDismiss: ()->Unit) {
    private var data=JSONObject()
    private var theme=initialTheme
    private var rows=emptyList<JSONObject>()
    private var filtered=rows
    private var closed=false
    private var layoutWide: Boolean?=null
    private var layoutMode=-1
    private var page=""
    private var controlsKey=""
    private var rowsKey=""
    private var navigationKey=""
    private var selectedKey=""
    private var category=""
    private var categoriesKey=""
    private var choicesKey=""
    private var previewActionsKey=""
    private var tuning=false
    private var expanded=false
    private val textFields=HashMap<String,EditText>()
    private val dialog=NativeMotion.Panel(owner,android.R.style.Theme_Material_NoActionBar,anchored=false)
    private val root=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL; isFocusableInTouchMode=true }
    private val body=LinearLayout(owner)
    private val navigation=NativeMotion.Menu(owner)
    private val navigationScroll=HorizontalScrollView(owner).apply { isHorizontalScrollBarEnabled=false;isFillViewport=true;clipToPadding=false }
    private val options=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL }
    private val previewPane=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL }
    private var preview=NativeDecorationPreview(owner)
    private val previewCard=FrameLayout(owner)
    private val previewActions=CapsuleFlow(owner)
    private val mask=label(17f).apply { gravity=Gravity.CENTER; setPadding(dp(24),dp(24),dp(24),dp(24)) }
    private val hint=label(14f).apply { minHeight=dp(32); setPadding(0,dp(6),0,dp(6)); accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE }
    private val selectedTitle=label(21f,true).apply { maxLines=2; ellipsize=android.text.TextUtils.TruncateAt.END }
    private val selectedInfo=label(13f).apply { maxLines=2; setPadding(0,0,0,dp(8)) }
    private val pageInfo=label(14f).apply { setPadding(0,0,0,dp(10)) }
    private val count=label(16f,true)
    private val tune=button("调节") { showTuning(!tuning) }
    private val zoom=button("放大预览") { showExpanded(!expanded) }
    private val search=EditText(owner)
    private val list=ListView(owner).apply { divider=null; dividerHeight=0; clipToPadding=false }
    private val empty=label(15f).apply { text="没有找到相关内容，换个名称或分类试试"; gravity=Gravity.CENTER; setPadding(dp(16),dp(16),dp(16),dp(16)); visibility=View.GONE }
    private val categories=CapsuleFlow(owner)
    private val choices=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL }
    private val choicesScroll=ScrollView(owner).apply { isFillViewport=false }
    private val controls=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(14),dp(12),dp(14),dp(16)) }
    private val controlsScroll=ScrollView(owner).apply { isFillViewport=true }
    private val actions=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL }
    private val download=button("重新下载") {
        send(when {
            offersFontHelp(data) -> "fontHelp"
            data.optBoolean("downloadsAvailable", true) -> "download"
            else -> "repository"
        })
    }
    private fun offersFontHelp(value: JSONObject): Boolean =
        value.optBoolean("fontHelp") && value.optBoolean("ready", true) &&
            !value.optBoolean("optionalLyricDownload") && value.optString("error").isEmpty()
    private val apply=button("应用当前搭配",true) { send("apply") }
    private val downloadBoard=PluginDownloadBoard(owner)
    private val previews=HashMap<String,String>()
    private val loading=HashSet<String>()
    private val files=Executors.newFixedThreadPool(2) { task -> Thread(task,"lx-decoration-font-preview").apply { isDaemon=true } }
    private val selectionSemantics=object:View.AccessibilityDelegate() {
        override fun onInitializeAccessibilityNodeInfo(host:View,info:android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(host,info); info.className="android.widget.RadioButton"; info.isCheckable=true; info.isChecked=host.isSelected; info.isSelected=host.isSelected }
    }
    private val adapter=object:BaseAdapter() {
        override fun getCount()=filtered.size
        override fun getItem(position:Int)=filtered[position]
        override fun getItemId(position:Int)=position.toLong()
        override fun getView(position:Int, recycled:View?, parent:ViewGroup):View {
            val item=filtered[position]; val id=item.optString("id"); val selected=item.optBoolean("selected")
            val cell=(recycled as? LinearLayout) ?: LinearLayout(owner)
            cell.removeAllViews(); cell.orientation=LinearLayout.VERTICAL
            cell.setPadding(dp(14),dp(12),dp(14),dp(12)); cell.background=if(selected) surface(color("raised")) else null
            val row=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL; minimumHeight=dp(48) }
            val text=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL }
            text.addView(label(17f,selected).apply { this.text=item.optString("label"); maxLines=2 })
            val detail=(if(item.optBoolean("installed")) "已下载 · " else "")+item.optString("detail")
            if(detail.isNotEmpty()) text.addView(label(13f).apply { this.text=detail; maxLines=3; setTextColor(color("muted")); setPadding(0,dp(5),0,0) })
            row.addView(text,LinearLayout.LayoutParams(0,-2,1f))
            row.addView(NativeGlyphButton(owner).apply { this.text=if(selected) "check-circle" else "chevron-right"; setTextColor(color(if(selected) "gold" else "muted")); importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO },LinearLayout.LayoutParams(dp(32),dp(48)))
            cell.addView(row)
            if(item.optBoolean("font") && item.optBoolean("preview")) {
                val image=SimpleDraweeView(owner).apply { hierarchy.actualImageScaleType=ScalingUtils.ScaleType.FIT_CENTER; setBackgroundColor(0xfff8f6f2.toInt()); importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO; tag=id }
                cell.addView(image,LinearLayout.LayoutParams(-1,dp(58)).apply { topMargin=dp(8) })
                previews[id]?.let { image.setImageURI(Uri.fromFile(File(it))) } ?: run {
                    if(loading.add(id)) files.execute {
                        val path=try { PluginStore.get(owner).preview(id) } catch(_:Exception) { null }
                        root.post { loading.remove(id); if(!closed && path!=null) { previews[id]=path; list.findViewWithTag<SimpleDraweeView>(id)?.setImageURI(Uri.fromFile(File(path))) } }
                    }
                }
            }
            cell.isSelected=selected; cell.accessibilityDelegate=selectionSemantics; cell.contentDescription=item.optString("label")+if(selected) "，正在预览" else "，点按预览"
            press(cell) { finishSearch(); onSelect(JSONObject(item.toString()).put("action","preview")) }
            return cell
        }
    }
    init {
        val header=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL; setPadding(dp(20),dp(10),dp(16),dp(8)) }
        header.addView(label(28f,true).apply { text="扩展中心" },LinearLayout.LayoutParams(0,-2,1f))
        header.addView(button("完成") { dismiss() }.apply { contentDescription="关闭扩展中心"; background=null },LinearLayout.LayoutParams(-2,dp(48)))
        root.addView(header); root.addView(body,LinearLayout.LayoutParams(-1,0,1f))
        val optionsHeader=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL }
        optionsHeader.addView(count,LinearLayout.LayoutParams(0,dp(48),1f)); optionsHeader.addView(tune,LinearLayout.LayoutParams(-2,dp(48)))
        options.addView(pageInfo); options.addView(optionsHeader)
        options.addView(categories,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(12) })
        search.apply {
            hint="搜索字体名称"; contentDescription=hint; textSize=16f; isSingleLine=true; setPadding(dp(14),0,dp(14),0)
            imeOptions=android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH or android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI
            setOnFocusChangeListener { _,focused -> if(layoutWide!=true && !expanded) previewPane.visibility=if(focused || page=="functions") View.GONE else View.VISIBLE }
            setOnEditorActionListener { _,_,_ -> finishSearch(); true }
            addTextChangedListener(object:TextWatcher { override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int) {}; override fun afterTextChanged(s:Editable?) {}; override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int) { filter() } })
        }
        options.addView(search,LinearLayout.LayoutParams(-1,dp(48)).apply { bottomMargin=dp(10) })
        list.adapter=adapter; controlsScroll.addView(controls); choicesScroll.addView(choices)
        val contents=FrameLayout(owner).apply { addView(list,FrameLayout.LayoutParams(-1,-1)); addView(choicesScroll,FrameLayout.LayoutParams(-1,-1)); addView(controlsScroll,FrameLayout.LayoutParams(-1,-1)); addView(empty,FrameLayout.LayoutParams(-1,-1)) }
        options.addView(contents,LinearLayout.LayoutParams(-1,0,1f)); showTuning(false)
        previewCard.clipToOutline=true; previewCard.addView(preview,FrameLayout.LayoutParams(-1,-1)); previewCard.addView(mask,FrameLayout.LayoutParams(-1,-1))
        val previewHeader=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL }
        previewHeader.addView(selectedTitle,LinearLayout.LayoutParams(0,-2,1f)); previewHeader.addView(zoom,LinearLayout.LayoutParams(-2,dp(48)))
        previewPane.addView(previewHeader,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(8) })
        previewPane.addView(selectedInfo,LinearLayout.LayoutParams(-1,-2)); previewPane.addView(previewActions,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(8) })
        previewPane.addView(previewCard,LinearLayout.LayoutParams(-1,0,1f)); previewPane.addView(hint)
        actions.addView(download,LinearLayout.LayoutParams(0,dp(48),1f).apply { marginEnd=dp(10) }); actions.addView(apply,LinearLayout.LayoutParams(0,dp(48),1.4f))
        previewPane.addView(actions)
        val frame=FrameLayout(owner); frame.addView(root,FrameLayout.LayoutParams(-1,-1)); frame.addView(downloadBoard,FrameLayout.LayoutParams(-1,-1)); dialog.setContentView(frame)
        root.addOnLayoutChangeListener { _,l,_,r,_,_,_,_,_ ->
            val width=(r-l)/owner.resources.displayMetrics.density
            val readable=width/owner.resources.configuration.fontScale.coerceAtLeast(1f)
            val mode=if(width>=1040 && readable>=850) 2 else if(width>=680 && readable>=560) 1 else 0
            if(layoutMode!=mode) arrange(mode) else if(data.length()>0) renderNavigation()
            if(mode==0 && !expanded) {
                val height=previewHeight()
                if(previewPane.layoutParams.height!=height) previewPane.layoutParams=previewPane.layoutParams.apply { this.height=height }
            }
        }
        dialog.setOnKeyListener { _,key,event -> if(key==KeyEvent.KEYCODE_BACK && event.action==KeyEvent.ACTION_UP && expanded) { showExpanded(false); true } else false }
    }
    private val galleryWindow = GalleryWindow(dialog, owner) {
        closed = true
        try { preview.close() } finally {
            files.shutdownNow()
            NativeImmersiveSession.decorationVisibility(false)
            onDismiss()
        }
    }
    private fun dp(v:Int)=(v*owner.resources.displayMetrics.density).roundToInt()
    private fun color(key:String)=theme.optInt(key,when(key) { "background"->0xff080d13.toInt(); "surface"->0xff141e2b.toInt(); "raised"->0xff213147.toInt(); "muted"->0xffb2bdcc.toInt(); "onGold"->Color.BLACK; "gold"->0xffffcd42.toInt(); else->Color.WHITE })
    private fun label(size:Float,bold:Boolean=false)=TextView(owner).apply { textSize=size; includeFontPadding=false; setTextColor(color("text")); typeface=ReactFontManager.getInstance().getTypeface(theme.optString("interfaceFamily","sans-serif"),if(bold) Typeface.BOLD else Typeface.NORMAL,owner.assets) }
    private fun surface(value:Int)=NativeSurface.drawable(theme,value,dp(18).toFloat())
    private fun capsule(value:Int)=NativeSurface.drawable(theme,value,dp(999).toFloat(),stroke=color("border"),strokeWidth=if(value!=color("gold")) max(1,dp(1)) else 0)
    private fun finishSearch() {
        if(!search.hasFocus()) return
        search.clearFocus(); root.requestFocus()
        (owner.getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(search.windowToken,0)
        previewPane.visibility=if(page=="functions") View.GONE else View.VISIBLE
    }
    private fun press(view:View,run:()->Unit) { view.isClickable=true; view.isFocusable=true; view.setOnClickListener { NativeMotion.remember(view);run() }; view.setOnTouchListener { v,e -> NativeMotion.press(v,e) };view.setOnHoverListener { v,e -> NativeMotion.hover(v,e) } }
    private fun button(text:String,primary:Boolean=false,run:()->Unit)=label(16f,true).apply { this.text=text; gravity=Gravity.CENTER; minHeight=dp(48); setPadding(dp(12),dp(8),dp(12),dp(8)); tag=primary; press(this,run) }
    private fun send(action:String) {
        if(action=="remove") {
            val prompt=AlertDialog.Builder(owner).setCustomTitle(label(21f,true).apply { text="移除当前插件？"; setPadding(dp(24),dp(24),dp(24),dp(12)) }).setMessage("已保存的偏好会保留，需要时可重新下载。")
                .setNegativeButton("取消",null).setPositiveButton("移除") { _,_ -> onSelect(JSONObject().put("action",action).put("confirmed",true)) }.create()
            prompt.setOnShowListener { prompt.window?.setBackgroundDrawable(surface(color("surface"))); prompt.findViewById<TextView>(android.R.id.message)?.setTextColor(color("text")); for(id in intArrayOf(AlertDialog.BUTTON_POSITIVE,AlertDialog.BUTTON_NEGATIVE)) prompt.getButton(id).setTextColor(color("gold")) }; prompt.show(); return
        }
        val event=JSONObject().put("action",action)
        if(action=="apply") event.put("settings",JSONObject().apply { for((key,field) in textFields) put(key,field.text.toString()) })
        onSelect(event)
    }
    private fun showTuning(value:Boolean) {
        tuning=value
        controlsScroll.visibility=if(value) View.VISIBLE else View.GONE
        list.visibility=if(!value && page in listOf("fonts","functions")) View.VISIBLE else View.GONE
        choicesScroll.visibility=if(!value && page !in listOf("fonts","functions")) View.VISIBLE else View.GONE
        search.visibility=if(!value) View.VISIBLE else View.GONE
        categories.visibility=if(!value && data.optBoolean("groupFilter")) View.VISIBLE else View.GONE
        empty.visibility=if(!value && filtered.isEmpty()) View.VISIBLE else View.GONE
        tune.text=if(value) "返回选项" else "调节与管理"
    }
    private fun showExpanded(value:Boolean) {
        expanded=value; navigation.visibility=if(value) View.GONE else View.VISIBLE; options.visibility=if(value) View.GONE else View.VISIBLE
        navigationScroll.visibility=if(value) View.GONE else View.VISIBLE
        zoom.text=if(value) "收起预览" else "放大预览"
        previewPane.visibility=if(page=="functions" && !value) View.GONE else View.VISIBLE
        previewPane.layoutParams=if(layoutWide==true) LinearLayout.LayoutParams(0,-1,1.25f) else if(value) LinearLayout.LayoutParams(-1,0,1f) else LinearLayout.LayoutParams(-1,previewHeight()).apply { bottomMargin=dp(12) }
        previewDetails()
    }
    private fun previewDetails() {
        val compact=layoutWide!=true && !expanded
        selectedInfo.visibility=if(compact || selectedInfo.text.isEmpty()) View.GONE else View.VISIBLE
        hint.visibility=if(compact || hint.text.isEmpty()) View.GONE else View.VISIBLE
        previewActions.visibility=if(!compact && previewActions.childCount>0) View.VISIBLE else View.GONE
        selectedTitle.textSize=if(compact) 17f else 21f
        selectedTitle.maxLines=if(compact) 1 else 2
    }
    private fun previewHeight():Int {
        val available=(body.height-navigation.measuredHeight-body.paddingTop-body.paddingBottom-dp(24)).coerceAtLeast(dp(440))
        return min(dp(380),(available*.43f).roundToInt()).coerceAtLeast(dp(238))
    }
    private fun remove(view:View) { (view.parent as? ViewGroup)?.removeView(view) }
    private fun arrange(mode:Int) {
        val replace=layoutWide!=null
        val wide=mode>0; layoutWide=wide; layoutMode=mode
        for(view in listOf(navigation,navigationScroll,options,previewPane)) remove(view)
        body.removeAllViews(); body.setPadding(dp(20),dp(4),dp(20),dp(16)); body.orientation=if(mode==2) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
        navigation.orientation=if(mode==2) LinearLayout.VERTICAL else LinearLayout.HORIZONTAL
        navigation.gravity=Gravity.CENTER_VERTICAL
        val navigationHost=if(mode==2) navigation else navigationScroll.also { it.removeAllViews();it.addView(navigation,FrameLayout.LayoutParams(-2,-2)) }
        if(wide) {
            val workspace=if(mode==2) body else LinearLayout(owner).apply { orientation=LinearLayout.HORIZONTAL }
            body.addView(navigationHost,if(mode==2) LinearLayout.LayoutParams(dp(120),-1).apply { marginEnd=dp(20) } else LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(16) })
            if(mode==1) body.addView(workspace,LinearLayout.LayoutParams(-1,0,1f))
            workspace.addView(options,LinearLayout.LayoutParams(0,-1,1f).apply { marginEnd=dp(20) })
            workspace.addView(previewPane,LinearLayout.LayoutParams(0,-1,1.25f))
        } else {
            body.addView(navigationHost,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(12) })
            body.addView(previewPane,LinearLayout.LayoutParams(-1,previewHeight()).apply { bottomMargin=dp(12) })
            body.addView(options,LinearLayout.LayoutParams(-1,0,1f))
        }
        if(data.length()>0) renderNavigation()
        downloadBoard.dockForDecoration(wide); showExpanded(expanded)
        if(replace) { preview.close(); previewCard.removeView(preview); preview=NativeDecorationPreview(owner); previewCard.addView(preview,0,FrameLayout.LayoutParams(-1,-1)); if(data.length()>0) preview.configure(data) }
    }
    private fun renderNavigation() {
        val key=page+data.optJSONArray("pages").toString()+theme.toString()+layoutMode+"/"+root.width+"/"+owner.resources.configuration.fontScale
        if(key==navigationKey) return
        navigationKey=key
        navigation.removeAllViews()
        navigation.setPadding(dp(4),dp(4),dp(4),dp(4)); navigation.background=if(layoutMode==2) null else capsule(color("surface"))
        val pages=data.optJSONArray("pages") ?: JSONArray()
        for(i in 0 until pages.length()) { val item=pages.getJSONObject(i); val selected=item.optString("id")==page
            val row=button(item.optString("label"),selected) { finishSearch(); onSelect(JSONObject().put("action","page").put("value",item.optString("id"))) }
            row.textSize=if(layoutMode==2) 16f else 14f;row.maxLines=1;row.minWidth=dp(64);row.setPadding(dp(8),dp(8),dp(8),dp(8))
            row.setTextColor(color(if(selected) "onGold" else "text")); row.background=null; row.isSelected=selected; row.accessibilityDelegate=selectionSemantics
            navigation.addView(row,if(layoutMode==2) LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(8) } else LinearLayout.LayoutParams(-2,-2,1f).apply { marginEnd=dp(4) })
        }
        navigation.highlight((0 until pages.length()).firstOrNull { pages.getJSONObject(it).optString("id")==page } ?: 0,color("gold"),theme.optInt("accentEnd",color("gold")))
        if(layoutMode!=2) navigationScroll.post { val index=(0 until pages.length()).firstOrNull { pages.getJSONObject(it).optString("id")==page } ?: 0;navigation.getChildAt(index)?.let { child -> val x=(child.left+child.right-navigationScroll.width)/2;if(NativeMotion.allowed()) navigationScroll.smoothScrollTo(x.coerceAtLeast(0),0) else navigationScroll.scrollTo(x.coerceAtLeast(0),0) } }
    }
    private fun renderCategories() {
        if(!data.optBoolean("groupFilter")) return
        val groups=rows.groupingBy { it.optString("category") }.eachCount()
        val key=page+groups.toString()+rows.count { it.optBoolean("installed") }+category+theme.toString()
        if(key==categoriesKey) return
        categoriesKey=key; categories.removeAllViews()
        val entries=mutableListOf<Pair<String,String>>()
        entries.add("" to "全部 ${rows.size}")
        if(groups.size>1) for((name,total) in groups) entries.add(name to "$name $total")
        entries.add("\$installed" to "已下载 ${rows.count { it.optBoolean("installed") }}")
        for((id,title) in entries) categories.addView(button(title,id==category) {
            finishSearch(); category=id; renderCategories(); filter(); list.setSelection(0); choicesScroll.scrollTo(0,0)
        }.apply { isSelected=id==category; accessibilityDelegate=selectionSemantics; setTextColor(color(if(isSelected) "onGold" else "text")); background=capsule(color(if(isSelected) "gold" else "raised")) })
    }
    private fun filter() {
        val q=search.text.toString().trim()
        filtered=rows.filter { item ->
            (!data.optBoolean("groupFilter") || category.isEmpty() || if(category=="\$installed") item.optBoolean("installed") else item.optString("category")==category) &&
                (q.isEmpty() || (item.optString("label")+item.optString("detail")+item.optString("category")).contains(q,true))
        }
        adapter.notifyDataSetChanged(); renderChoices(); showTuning(tuning)
    }
    private fun renderChoices() {
        if(page in listOf("fonts","functions")) return
        val key=page+filtered.toString()+theme.toString()
        if(key==choicesKey) return
        choicesKey=key; choices.removeAllViews()
        if(filtered.isEmpty()) choices.addView(label(15f).apply { text="没有可用选项"; setTextColor(color("muted")); setPadding(0,dp(16),0,dp(16)) })
        for((name,items) in filtered.groupBy { it.optString("category") }) {
            choices.addView(label(17f,true).apply { text=name; setPadding(0,dp(12),0,dp(10)); isAccessibilityHeading=true })
            val group=CapsuleFlow(owner)
            for(item in items) {
                val selected=item.optBoolean("selected")
                val chip=LinearLayout(owner).apply { gravity=Gravity.CENTER_VERTICAL; minimumHeight=dp(48); setPadding(dp(14),dp(8),dp(14),dp(8)); isSelected=selected; background=capsule(color(if(selected) "gold" else "surface")) }
                chip.addView(label(16f,selected).apply { text=item.optString("label"); maxLines=2; setTextColor(color(if(selected) "onGold" else "text")) },LinearLayout.LayoutParams(-2,-2))
                if(selected || !item.optBoolean("installed",true)) chip.addView(NativeGlyphButton(owner).apply { text=if(selected) "check" else "download"; setTextColor(color(if(selected) "onGold" else "muted")); importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO },LinearLayout.LayoutParams(dp(20),dp(24)).apply { marginStart=dp(6) })
                chip.contentDescription=item.optString("label")+if(selected) "，正在预览" else if(!item.optBoolean("installed",true)) "，下载并预览" else "，点按预览"
                chip.accessibilityDelegate=selectionSemantics
                press(chip) { onSelect(JSONObject(item.toString()).put("action","preview")) }; group.addView(chip)
            }
            choices.addView(group,LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(12) })
        }
    }
    fun update(value:JSONObject) {
        if(closed) return
        data=value; val nextTheme=value.getJSONObject("theme"); val changedTheme=theme.toString()!=nextTheme.toString(); theme=nextTheme
        if(changedTheme) { controlsKey=""; val header=root.getChildAt(0) as LinearLayout; for(i in 0 until header.childCount) (header.getChildAt(i) as? TextView)?.setTextColor(color("text")); updateWindowTheme() }
        downloadBoard.configure(theme)
        root.setBackgroundColor(color("background")); search.setTextColor(color("text")); search.setHintTextColor(color("muted")); search.background=surface(color("surface"))
        count.setTextColor(color("text")); selectedTitle.setTextColor(color("text")); hint.setTextColor(color("muted")); pageInfo.setTextColor(color("muted")); selectedInfo.setTextColor(color("muted")); empty.setTextColor(color("muted"))
        val nextPage=value.optString("page","themes"); val changedPage=nextPage!=page; page=nextPage
        if(changedPage) { tuning=false; category=""; categoriesKey="" }
        for(view in listOf(tune,zoom)) { view.setTextColor(color("gold")); view.background=capsule(color("raised")) }
        val all=value.optJSONArray("items") ?: JSONArray(); val nextRows=all.toString()
        if(changedPage || nextRows!=rowsKey) {
            rowsKey=nextRows; rows=(0 until all.length()).map { all.getJSONObject(it) }
            if(changedPage) search.setText("")
            filter(); if(changedPage) { list.setSelection(0); choicesScroll.scrollTo(0,0) }
        }
        else if(selectedKey!=value.optString("selectedId")) adapter.notifyDataSetChanged()
        selectedKey=value.optString("selectedId")
        renderNavigation(); renderCategories(); renderChoices(); showTuning(tuning)
        previewPane.visibility=if(!expanded && (page=="functions" || search.hasFocus() && layoutWide!=true)) View.GONE else View.VISIBLE
        val previewOptions=value.optJSONArray("previewActions") ?: JSONArray(); val optionsKey=previewOptions.toString()+theme.toString()
        if(optionsKey!=previewActionsKey) {
            previewActionsKey=optionsKey; previewActions.removeAllViews()
            for(i in 0 until previewOptions.length()) { val item=previewOptions.getJSONObject(i); val selected=item.optBoolean("selected")
                previewActions.addView(button(item.optString("label"),selected) { onSelect(JSONObject(item.toString())) }.apply { isSelected=selected; contentDescription=item.optString("description",item.optString("label")); setTextColor(color(if(selected) "onGold" else "text")); background=capsule(color(if(selected) "gold" else "surface")) })
            }
        }
        if(changedPage && layoutWide!=null) showExpanded(expanded)
        val currentPage=(0 until value.getJSONArray("pages").length()).map { value.getJSONArray("pages").getJSONObject(it) }.firstOrNull { it.optString("id")==page }
        count.text=currentPage?.optString("label").orEmpty()+" · "+rows.size; pageInfo.text=currentPage?.optString("detail").orEmpty()
        search.hint="搜索"+currentPage?.optString("label").orEmpty()
        selectedTitle.text=value.optJSONObject("selected")?.optString("label").orEmpty().ifEmpty { "当前搭配" }
        val selected=value.optJSONObject("selected")
        selectedInfo.text=listOf(selected?.optString("category"),selected?.optString("detail"),value.optString("selectedStatus")).filter { !it.isNullOrEmpty() }.joinToString(" · ")
        hint.text=value.optString("hint")+if((NativeImmersiveSession.track.optJSONArray("lines")?.length() ?: 0)==0 && !value.optBoolean("pending")) " · 歌词使用示例文字" else ""; val ready=value.optBoolean("ready",true)
        mask.visibility=if(ready) View.GONE else View.VISIBLE; mask.text=if(value.optBoolean("pending")) value.optString("hint") else value.optString("error").ifEmpty { "正在准备整体预览" }; mask.setBackgroundColor(color("surface")); mask.setTextColor(color("text"))
        previewCard.background=surface(value.optJSONObject("player")?.optInt("background",color("surface")) ?: color("surface"))
        preview.configure(value)
        val optionalLyricDownload=value.optBoolean("optionalLyricDownload")
        val fontHelp = offersFontHelp(value)
        download.visibility=if(!ready || optionalLyricDownload || fontHelp || value.optBoolean("pending") || value.optString("error").isNotEmpty()) View.VISIBLE else View.GONE
        download.text=when {
            value.optBoolean("pending") -> "下载中 · "+(value.optDouble("progress")*100).roundToInt()+"%"
            fontHelp -> if (value.optBoolean("recoverableFont")) "恢复所选字体" else "管理歌词字体"
            value.optBoolean("retryFontLoad") -> "重试字体加载"
            !value.optBoolean("downloadsAvailable",true) -> "查看插件仓库"
            optionalLyricDownload && value.optString("error").isEmpty() -> "下载附加效果"
            else -> "重试下载"
        }
        download.isEnabled=!value.optBoolean("pending"); updateApply()
        previewDetails()
        for(view in listOf(download,apply)) { val primary=view===apply; view.setTextColor(color(if(primary) "onGold" else "gold")); view.background=capsule(color(if(primary) "gold" else "raised")); view.alpha=if(view.isEnabled) 1f else .5f }
        val settings=value.optJSONArray("controls") ?: JSONArray(); val key=settings.toString()+value.optBoolean("canRemove")+value.optBoolean("canRollback")+selected?.optString("plugin")+selected?.optString("url")+value.optInt("updates")+value.optBoolean("catalogConfigured",true)+value.optBoolean("downloadsAvailable",true)
        if(key!=controlsKey) { controlsKey=key; renderControls(settings); updateApply() }
    }
    private fun renderControls(settings:JSONArray) {
        textFields.clear(); controls.removeAllViews(); controls.background=surface(color("surface"))
        controls.addView(label(19f,true).apply { text="调节"; setPadding(0,0,0,dp(10)) })
        var group=""
        for(i in 0 until settings.length()) {
            val item=settings.getJSONObject(i); val name=item.optString("group")
            if(name.isNotEmpty() && name!=group) { group=name; controls.addView(label(14f,true).apply { text=name; setTextColor(color("muted")); setPadding(0,dp(16),0,dp(6)) }) }
            val row=LinearLayout(owner).apply { orientation=LinearLayout.VERTICAL; setPadding(0,dp(8),0,dp(8)) }
            val title=label(16f).apply { text=item.optString("label"); minHeight=dp(32) }; row.addView(title)
            when(item.optString("type")) {
                "text" -> row.addView(EditText(owner).apply { setText(item.optString("value")); hint=item.optString("placeholder"); contentDescription=item.optString("label"); isSingleLine=true; textSize=16f; setTextColor(color("text")); setHintTextColor(color("muted")); background=surface(color("raised")); setPadding(dp(12),0,dp(12),0); inputType=android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
                    tag=item.optString("value"); textFields[item.optString("key")]=this
                    addTextChangedListener(object:TextWatcher { override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int) {}; override fun afterTextChanged(s:Editable?) { updateApply() }; override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int) {} })
                    setOnFocusChangeListener { _,focused -> if(!focused && text.toString()!=item.optString("value")) onSelect(JSONObject(item.toString()).put("value",text.toString()).put("action","setting")) }
                    setOnEditorActionListener { _,_,_ -> clearFocus(); true }
                },LinearLayout.LayoutParams(-1,dp(48)))
                "toggle" -> row.addView(Switch(owner).apply { contentDescription=item.optString("label"); isChecked=item.optBoolean("value"); minHeight=dp(48); thumbTintList=ColorStateList.valueOf(color("gold")); setOnCheckedChangeListener { _,v -> onSelect(JSONObject(item.toString()).put("value",v).put("action","setting")) } },LinearLayout.LayoutParams(-1,dp(48)))
                "range" -> {
                    val from=item.optDouble("min"); val step=item.optDouble("step",1.0)
                    fun format(v:Double)=if(step>=1) v.roundToInt().toString() else String.format(java.util.Locale.ROOT,"%.2f",v)
                    title.text=item.optString("label")+" · "+format(item.optDouble("value"))
                    row.addView(SeekBar(owner).apply { contentDescription=item.optString("label"); max=((item.optDouble("max")-from)/step).roundToInt(); progress=((item.optDouble("value")-from)/step).roundToInt(); progressTintList=ColorStateList.valueOf(color("gold")); thumbTintList=progressTintList
                        setOnSeekBarChangeListener(object:SeekBar.OnSeekBarChangeListener { override fun onStartTrackingTouch(v:SeekBar) {}; override fun onStopTrackingTouch(v:SeekBar) { onSelect(JSONObject(item.toString()).put("value",from+progress*step).put("action","setting")) }; override fun onProgressChanged(v:SeekBar,p:Int,user:Boolean) { if(user) title.text=item.optString("label")+" · "+format(from+p*step) } }) },LinearLayout.LayoutParams(-1,dp(48)))
                }
                else -> item.optJSONArray("choices")?.let { choices ->
                    val chips=CapsuleFlow(owner)
                    for(j in 0 until choices.length()) { val choice=choices.getJSONObject(j); val selected=choice.opt("value")==item.opt("value")
                        chips.addView(button(choice.optString("label"),selected) { val event=JSONObject(item.toString()); val keys=choice.keys(); while(keys.hasNext()) { val key=keys.next(); event.put(key,choice.get(key)) }; onSelect(event.put("action","setting")) }.apply { isSelected=selected; setTextColor(color(if(selected) "onGold" else "text")); background=capsule(color(if(selected) "gold" else "raised")) }) }
                    row.addView(chips,LinearLayout.LayoutParams(-1,-2))
                }
            }
            controls.addView(row)
        }
        controls.addView(label(14f,true).apply { text="插件管理"; setTextColor(color("muted")); setPadding(0,dp(20),0,dp(8)) })
        val management=mutableListOf("导入本地插件" to "import","插件仓库与许可" to "repository")
        if(data.optString("page")=="fonts") management.add("字体库原仓库" to "fontRepository")
        if(data.optBoolean("catalogConfigured",true)) management.add(0,"刷新目录" to "refresh")
        if(data.optInt("updates")>0) management.add(0,"更新全部 ${data.optInt("updates")} 款" to "updateAll")
        if(data.optBoolean("downloadsAvailable",true) && !data.optJSONObject("selected")?.optString("plugin").isNullOrEmpty()) management.add("重新下载当前插件" to "download")
        if(!data.optJSONObject("selected")?.optString("url").isNullOrEmpty()) management.add("字体来源与许可" to "license")
        if(data.optBoolean("canRollback")) management.add("恢复上一版插件" to "rollback")
        if(data.optBoolean("canRemove")) management.add("移除当前插件" to "remove")
        for((label,action) in management) controls.addView(button(label) { send(action) }.apply { gravity=Gravity.CENTER_VERTICAL; setTextColor(color("text")); background=null },LinearLayout.LayoutParams(-1,dp(48)))
    }
    private fun updateApply() {
        val edited=textFields.values.any { it.text.toString()!=it.tag }
        val ready=data.optBoolean("ready",true) && (!data.optBoolean("pending") || data.optBoolean("optionalLyricDownloadPending"))
        apply.isEnabled=(data.optBoolean("dirty") && !data.optBoolean("applied") || edited) && ready
        apply.text=if(data.optBoolean("applied") && !edited) "已应用" else "应用当前搭配"
        apply.alpha=if(apply.isEnabled) 1f else .5f
    }
    fun show(value:JSONObject) {
        update(value)
        dialog.window?.setWindowAnimations(0)
        if (!galleryWindow.show()) return
        NativeImmersiveSession.decorationVisibility(true)
        dialog.window?.apply { setLayout(-1,-1); setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE) }
        updateWindowTheme()
    }
    private fun updateWindowTheme() { dialog.window?.apply { statusBarColor=color("background"); navigationBarColor=statusBarColor; decorView.systemUiVisibility=if(theme.optBoolean("isDark",true)) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR } }
    fun message(text:String) { hint.text=text; hint.setTextColor(color("text")) }
    fun dismiss()=galleryWindow.dismiss()
}

/** 使用 Android 的测量与布局，让胶囊随可用宽度和系统字号换行。 */
private class CapsuleFlow(context:Context):ViewGroup(context) {
    private val gap=(8*resources.displayMetrics.density).roundToInt()
    override fun generateDefaultLayoutParams()=LayoutParams(LayoutParams.WRAP_CONTENT,LayoutParams.WRAP_CONTENT)
    override fun onMeasure(widthSpec:Int,heightSpec:Int) {
        val width=MeasureSpec.getSize(widthSpec)
        val available=(width-paddingLeft-paddingRight).coerceAtLeast(0)
        var x=0; var y=paddingTop; var lineHeight=0
        for(i in 0 until childCount) {
            val child=getChildAt(i); if(child.visibility==GONE) continue
            measureChild(child,MeasureSpec.makeMeasureSpec(available,MeasureSpec.AT_MOST),MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED))
            if(x>0 && x+child.measuredWidth>available) { x=0; y+=lineHeight+gap; lineHeight=0 }
            x+=child.measuredWidth+gap; lineHeight=max(lineHeight,child.measuredHeight)
        }
        setMeasuredDimension(resolveSize(width,widthSpec),resolveSize(y+lineHeight+paddingBottom,heightSpec))
    }
    override fun onLayout(changed:Boolean,l:Int,t:Int,r:Int,b:Int) {
        val available=width-paddingLeft-paddingRight; val rtl=layoutDirection==LAYOUT_DIRECTION_RTL
        var x=0; var y=paddingTop; var lineHeight=0
        for(i in 0 until childCount) {
            val child=getChildAt(i); if(child.visibility==GONE) continue
            if(x>0 && x+child.measuredWidth>available) { x=0; y+=lineHeight+gap; lineHeight=0 }
            val left=if(rtl) width-paddingRight-x-child.measuredWidth else paddingLeft+x
            child.layout(left,y,left+child.measuredWidth,y+child.measuredHeight)
            x+=child.measuredWidth+gap; lineHeight=max(lineHeight,child.measuredHeight)
        }
    }
}
