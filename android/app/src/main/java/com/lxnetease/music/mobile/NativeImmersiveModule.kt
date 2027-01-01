package com.lxnetease.music.mobile

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.view.WindowManager
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ThemedReactContext
import com.lxnetease.music.mobile.immersive.ImmersiveOutputState
import com.lxnetease.music.mobile.immersive.OutputTrack
import org.json.JSONObject
import java.util.Collections
import java.util.WeakHashMap

/** RN 仅同步业务数据；沉浸窗口、菜单、时钟和绘制由 Kotlin 持有。 */
object NativeImmersiveSession {
    var react: ReactApplicationContext? = null
    var track = JSONObject()
    var appearance = JSONObject()
    var queue = org.json.JSONArray()
    var position = 0.0
    var duration = 0.0
    var rate = 1.0
    @Volatile var playing = false
    var updatedAt = SystemClock.uptimeMillis()
    var activity: NativeImmersiveActivity? = null
    var opening = false
    var decorationForeground = false
    internal var onWallpaperSessionEnded: (() -> Unit)? = null
    internal var onWallpaperAppearanceChanged: ((JSONObject) -> Unit)? = null
    private var wallpaperVisible = false
    private var externalLyricVisible = false
    private val hudLyricObservers = linkedSetOf<() -> Unit>()

    internal fun attachHudLyrics(observe: () -> Unit) {
        hudLyricObservers += observe
        try {
            observe()
        } catch (failure: RuntimeException) {
            hudLyricObservers -= observe
            throw failure
        }
    }

    internal fun detachHudLyrics(observe: () -> Unit) {
        hudLyricObservers -= observe
    }

    private fun publishHudLyrics() {
        if (hudLyricObservers.isEmpty()) return
        hudLyricObservers.toList().forEach { listener ->
            try { listener() } catch (failure: RuntimeException) {
                android.util.Log.w("LXHudLyrics", "Lyrics view update failed", failure)
            }
        }
    }
    var coverWorld: com.lxnetease.music.mobile.ui.NativeCoverWorld? = null
    fun coverVisibility() { players.toList().forEach { it.refreshVisibility() }; views.toList().forEach { it.updatePlayback() } }
    fun decorationVisibility(value: Boolean) { decorationForeground=value; players.toList().forEach { it.refreshVisibility() }; views.toList().forEach { it.updatePlayback() } }
    private val views = Collections.newSetFromMap(WeakHashMap<NativeImmersiveView, Boolean>())
    private val players = Collections.newSetFromMap(WeakHashMap<NativePlayerView, Boolean>())
    val currentPosition get() = position + if (playing) (SystemClock.uptimeMillis() - updatedAt) * rate else 0.0
    fun attach(view: NativeImmersiveView) { views.add(view); view.updateTrack(track); view.configure(appearance); view.updatePlayback(); visibilityChanged() }
    fun detach(view: NativeImmersiveView) { views.remove(view); visibilityChanged() }
    val immersiveForeground get() = views.any { it.isForegroundActive }
    fun visibilityChanged() { emit("visibility", immersiveForeground); players.toList().forEach { it.refreshVisibility() } }
    internal fun setWallpaperVisible(visible: Boolean) {
        if (wallpaperVisible == visible) return
        wallpaperVisible = visible
        reportWallpaperVisibility()
    }
    internal fun setExternalLyricVisible(visible: Boolean) {
        if (externalLyricVisible == visible) return
        externalLyricVisible = visible
        reportExternalLyricVisibility()
    }

    internal fun reportExternalLyricVisibility() { emit("externalLyricVisibility", externalLyricVisible) }
    internal fun reportWallpaperVisibility() { emit("wallpaperVisibility", wallpaperVisible) }
    fun attachPlayer(view: NativePlayerView) { players.add(view); view.updateTrack(track); view.configureLyrics(); view.updatePlayback() }
    fun detachPlayer(view: NativePlayerView) { players.remove(view) }
    fun collapseForegroundPlayer(): Boolean {
        val player = players.firstOrNull { it.isForegroundActive } ?: return false
        player.collapsePlayer()
        return true
    }
    internal fun updateTrack(value: JSONObject, output: OutputTrack) {
        if (track.optString("id") != value.optString("id")) {
            position = 0.0; duration = 0.0; updatedAt = SystemClock.uptimeMillis()
        }
        track = value
        ImmersiveOutputState.updateTrack(output)
        views.toList().forEach { it.updateTrack(value) }
        players.toList().forEach { it.updateTrack(value) }
        coverWorld?.updateTrack()
        publishHudLyrics()
    }
    fun updateQueue(rows: org.json.JSONArray) { queue = rows; players.toList().forEach { it.updateQueue() }; views.toList().forEach { it.updateQueue(rows) } }
    fun configure(value: JSONObject) {
        appearance = value
        ImmersiveOutputState.configure(value)
        views.toList().forEach { it.configure(value) }
        players.toList().forEach { it.configureLyrics() }
        coverWorld?.configureLyrics()
        activity?.configureDownloadBoard(value)
        onWallpaperAppearanceChanged?.invoke(value)
        publishHudLyrics()
    }
    fun playback(at: Double, length: Double, speed: Double, running: Boolean) {
        position = at; duration = length; rate = speed; playing = running; updatedAt = SystemClock.uptimeMillis()
        ImmersiveOutputState.updatePlayback(at, length, speed, running)
        views.toList().forEach { it.updatePlayback() }
        players.toList().forEach { it.updatePlayback() }
        coverWorld?.updatePlayback()
        publishHudLyrics()
    }
    fun showQueue(rows: org.json.JSONArray) { views.toList().filter { it.isForegroundActive }.forEach { it.showQueue(rows) }; players.toList().filter { it.isForegroundActive }.forEach { it.showQueue(rows) } }
    fun message(text: String) { views.toList().filterNot { it.wallpaper }.forEach { it.message(text) }; players.toList().forEach { it.message(text) }; coverWorld?.message(text) }
    fun emit(action: String, value: Any? = null) {
        val context = react ?: return
        if (!context.hasActiveReactInstance()) return
        val event = Arguments.createMap(); event.putString("action", action)
        when (value) {
            is String -> event.putString("value", value)
            is Number -> event.putDouble("value", value.toDouble())
            is Boolean -> event.putBoolean("value", value)
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("lxNativeImmersiveAction", event)
    }
    @JvmStatic fun create(context: Context, screensaver: Boolean): NativeImmersiveView? {
        val react = react ?: return null
        if (appearance.length() == 0) return null
        return NativeImmersiveView(ThemedReactContext(react, if (context is Activity) context else ComfortDisplay.wrap(context)), screensaver)
    }
    internal fun createWallpaper(context: Context): NativeImmersiveView? {
        val react = react?.takeIf { it.hasActiveReactInstance() } ?: return null
        if (appearance.length() == 0) return null
        return NativeImmersiveView(ThemedReactContext(react, ComfortDisplay.wrap(context)), screensaver = true, wallpaper = true)
    }
    @JvmStatic @JvmOverloads fun open(context: Context, screensaver: Boolean = false) {
        if (activity != null || opening || appearance.length() == 0) return
        opening = true
        try { context.startActivity(Intent(context, NativeImmersiveActivity::class.java).putExtra("screensaver", screensaver).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        catch (error: RuntimeException) { opening = false; throw error }
    }
}

class NativeImmersiveModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private var gallery: com.lxnetease.music.mobile.ui.NativeFeatureGallery? = null
    private var decorations: com.lxnetease.music.mobile.ui.NativeDecorationCenter? = null
    private var galleryRequest = ""
    init { NativeImmersiveSession.react = context }
    override fun getName() = "NativeImmersiveLyrics"
    @ReactMethod fun updateTrack(value: String) {
        val data = JSONObject(value)
        val output = OutputTrack.fromNativeTrack(data)
        UiThreadUtil.runOnUiThread { NativeImmersiveSession.updateTrack(data, output) }
    }
    @ReactMethod fun configure(value: String) { val data = JSONObject(value); UiThreadUtil.runOnUiThread { NativeImmersiveSession.configure(data) } }
    @ReactMethod fun syncWallpaperVisibility() { UiThreadUtil.runOnUiThread {
        NativeImmersiveSession.reportWallpaperVisibility()
        NativeImmersiveSession.reportExternalLyricVisibility()
    } }
    @ReactMethod fun updatePlayback(position: Double, duration: Double, rate: Double, playing: Boolean) {
        UiThreadUtil.runOnUiThread { NativeImmersiveSession.playback(position, duration, rate, playing) }
    }
    @ReactMethod fun reportOutputSeek(position: Double) {
        UiThreadUtil.runOnUiThread { ImmersiveOutputState.seekTo(position) }
    }
    @ReactMethod fun open() { UiThreadUtil.runOnUiThread { NativeImmersiveSession.open(context) } }
    @ReactMethod fun openScreensaver() { UiThreadUtil.runOnUiThread { NativeImmersiveSession.open(context, true) } }
    @ReactMethod fun showQueue(value: String) { val rows = org.json.JSONArray(value); UiThreadUtil.runOnUiThread { NativeImmersiveSession.showQueue(rows) } }
    @ReactMethod fun requestQueue() { UiThreadUtil.runOnUiThread { NativeImmersiveSession.emit("queue") } }
    @ReactMethod fun requestPlayerClose(result: Promise) {
        UiThreadUtil.runOnUiThread { result.resolve(NativeImmersiveSession.collapseForegroundPlayer()) }
    }
    @ReactMethod fun requestQueueData() { UiThreadUtil.runOnUiThread { NativeImmersiveSession.emit("queueData") } }
    @ReactMethod fun performAction(value: String) { UiThreadUtil.runOnUiThread { NativeImmersiveSession.emit(value) } }
    @ReactMethod fun syncQueue(value: String) { val rows = org.json.JSONArray(value); UiThreadUtil.runOnUiThread { NativeImmersiveSession.updateQueue(rows) } }
    @ReactMethod fun openCoverWorld(value: String) { val data=JSONObject(value); UiThreadUtil.runOnUiThread {
        val owner=context.currentActivity?.takeUnless { it.isFinishing || it.isDestroyed } ?: return@runOnUiThread
        NativeImmersiveSession.coverWorld?.dismiss()
        NativeImmersiveSession.coverWorld=com.lxnetease.music.mobile.ui.NativeCoverWorld(owner,data) { NativeImmersiveSession.coverWorld=null;NativeImmersiveSession.coverVisibility() }
        NativeImmersiveSession.coverVisibility();NativeImmersiveSession.coverWorld?.show()
    } }
    @ReactMethod fun coverWorldData(value:String) { val data=JSONObject(value);UiThreadUtil.runOnUiThread { NativeImmersiveSession.coverWorld?.collection(data) } }
    @ReactMethod fun coverWorldMode(value:String) { val data=JSONObject(value);UiThreadUtil.runOnUiThread { NativeImmersiveSession.coverWorld?.setMode(data.getString("mode"),data.optJSONObject("profile")) } }
    @ReactMethod fun message(value: String) { UiThreadUtil.runOnUiThread { NativeImmersiveSession.message(value); gallery?.message(value); decorations?.message(value) } }
    @ReactMethod fun openGallery(request: String, value: String) {
        val data = JSONObject(value)
        UiThreadUtil.runOnUiThread {
            if (request == galleryRequest) return@runOnUiThread
            val owner = NativeImmersiveSession.activity?.takeUnless { it.isFinishing || it.isDestroyed }
                ?: context.currentActivity?.takeUnless { it.isFinishing || it.isDestroyed }
            if (owner == null) {
                NativeImmersiveSession.emit("galleryClosed", request)
                return@runOnUiThread
            }
            dismissActiveGallery()
            galleryRequest = request
            if (data.optString("presentation") == "decorations") {
                val panel = com.lxnetease.music.mobile.ui.NativeDecorationCenter(owner, data.getJSONObject("theme"), { item ->
                    NativeImmersiveSession.emit("gallerySelect", JSONObject().put("request", request).put("item", item).toString())
                }, { galleryClosed(request) })
                decorations = panel
                panel.show(data)
                return@runOnUiThread
            }
            val rows = galleryItems(data)
            val theme = data.getJSONObject("theme").put("lyric", NativeImmersiveSession.appearance.optJSONObject("lyric")).put("fontRevision", NativeImmersiveSession.appearance.optInt("fontRevision"))
            val panel = com.lxnetease.music.mobile.ui.NativeFeatureGallery(owner, theme, { item ->
                NativeImmersiveSession.emit("gallerySelect", JSONObject().put("request", request).put("item", item).toString())
            }, { galleryClosed(request) }, { item -> com.lxnetease.music.mobile.visual.NativeSceneView.preview(owner, item, theme) })
            gallery = panel
            panel.show(data.getString("title"), rows, data.optString("presentation", "gallery"))
        }
    }
    private fun dismissActiveGallery() { gallery?.dismiss(); decorations?.dismiss() }
    private fun galleryClosed(request: String) {
        if (request != galleryRequest) return
        gallery = null
        decorations = null
        galleryRequest = ""
        NativeImmersiveSession.emit("galleryClosed", request)
    }
    private fun galleryItems(data: JSONObject): org.json.JSONArray { val rows = data.getJSONArray("items"); if (data.optBoolean("includeLyricSettings")) { rows.put(JSONObject().put("label", "歌词排版与高亮").put("detail", "字体、字号、渐变、翻译与显示设置").put("choices", NativeImmersiveSession.appearance.optJSONArray("settings"))) }; return rows }
    @ReactMethod fun updateGallery(request: String, value: String) { val data = JSONObject(value); UiThreadUtil.runOnUiThread { if (request == galleryRequest) { decorations?.update(data); gallery?.update(galleryItems(data)) } } }
    @ReactMethod fun dismissGallery(request: String) { UiThreadUtil.runOnUiThread { if (request == galleryRequest) dismissActiveGallery() } }
    @ReactMethod fun close() { UiThreadUtil.runOnUiThread { NativeImmersiveSession.activity?.finish() } }
    @ReactMethod fun closeForGallery(promise: Promise) { UiThreadUtil.runOnUiThread {
        val owner = NativeImmersiveSession.activity
        if (owner == null || owner.isDestroyed) promise.resolve(null)
        else { owner.afterClose = { promise.resolve(null) }; owner.finish() }
    } }
    @ReactMethod fun addListener(name: String) {}
    @ReactMethod fun removeListeners(count: Double) {}
    override fun invalidate() {
        UiThreadUtil.runOnUiThread {
            NativeImmersiveSession.coverWorld?.dismiss()
            dismissActiveGallery()
            if (NativeImmersiveSession.react === context) {
                NativeImmersiveSession.activity?.finish()
                NativeImmersiveSession.react = null
                NativeImmersiveSession.onWallpaperSessionEnded?.invoke()
            }
        }
        super.invalidate()
    }
}

class NativeImmersiveActivity : Activity() {
    var afterClose: (() -> Unit)? = null
    private var stage: NativeImmersiveView? = null
    private var downloadBoard: com.lxnetease.music.mobile.plugins.PluginDownloadBoard? = null
    private var closing = false
    override fun attachBaseContext(base: Context) { super.attachBaseContext(ComfortDisplay.wrap(base)) }
    override fun onConfigurationChanged(value: android.content.res.Configuration) { super.onConfigurationChanged(ComfortDisplay.refresh(this, value)) }
    override fun onCreate(state: Bundle?) {
        ComfortDisplay.refresh(this, resources.configuration)
        super.onCreate(state)
        NativeImmersiveSession.opening = false
        if (NativeImmersiveSession.react == null) { super.finish(); return }
        NativeImmersiveSession.activity = this
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        val screensaver = intent.getBooleanExtra("screensaver", false)
        stage = NativeImmersiveSession.create(this, screensaver)
        val content = stage ?: run { super.finish(); return }
        content.onExit = { finish() }
        val frame = android.widget.FrameLayout(this)
        frame.addView(content, android.widget.FrameLayout.LayoutParams(-1, -1))
        if (screensaver) {
            val close = View(this); close.contentDescription = "收起沉浸歌词屏保"; close.setOnClickListener { finish() }
            frame.addView(close, android.widget.FrameLayout.LayoutParams(-1, -1))
        }
        downloadBoard = com.lxnetease.music.mobile.plugins.PluginDownloadBoard(this).apply { configure(NativeImmersiveSession.appearance) }
        frame.addView(downloadBoard, android.widget.FrameLayout.LayoutParams(-1, -1)); setContentView(frame)
        overridePendingTransition(0, 0)
    }
    override fun onStart() { super.onStart(); ImmersiveLyricsService.setActivityVisible(this, true) }
    fun configureDownloadBoard(value: JSONObject) { downloadBoard?.configure(value) }
    override fun onStop() { ImmersiveLyricsService.setActivityVisible(this, false); super.onStop() }
    override fun onResume() { super.onResume(); stage?.setForeground(true) }
    override fun onPause() { stage?.setForeground(false); super.onPause() }
    override fun onBackPressed() { finish() }
    override fun dump(prefix: String, fd: java.io.FileDescriptor?, writer: java.io.PrintWriter, args: Array<out String>?) {
        super.dump(prefix, fd, writer, args)
        writer.println(prefix + "LX_NATIVE_MOTION " + stage?.motionState())
    }
    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean =
        com.guichaguri.trackplayer.service.MusicManager.handleLxSteeringKey(event) || super.dispatchKeyEvent(event)
    override fun finish() {
        if (closing) return
        closing = true
        NativeImmersiveSession.emit("exit")
        super.finish(); overridePendingTransition(0, android.R.anim.fade_out)
    }
    override fun onDestroy() {
        if (!closing && !isChangingConfigurations) NativeImmersiveSession.emit("exit")
        stage?.dispose(); stage = null
        if (NativeImmersiveSession.activity === this) NativeImmersiveSession.activity = null
        super.onDestroy()
        afterClose?.invoke(); afterClose = null
    }
}
