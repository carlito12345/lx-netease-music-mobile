package com.lxnetease.music.mobile.immersive

import android.annotation.TargetApi
import android.app.Presentation
import android.app.Service
import android.content.Context
import android.content.Intent
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.RemoteException
import android.util.Log
import android.view.Surface
import android.view.Display
import com.carlito.lx.immersive.hud.HudLyricPresentation
import com.carlito.lx.immersive.hud.HudLyricTiming
import com.lxnetease.music.mobile.NativeHudLyricRenderView
import com.lxnetease.music.mobile.hudLyricEngine
import android.view.SurfaceControlViewHost
import android.view.WindowManager
import com.carlito.lx.immersive.surface.IImmersiveSurface
import com.carlito.lx.immersive.surface.IImmersiveSurfaceListener
import com.lxnetease.music.mobile.NativeImmersiveSession
import com.lxnetease.music.mobile.NativeImmersiveView
import com.lxnetease.music.mobile.immersiveEffectLayers
import org.json.JSONObject

private const val SURFACE_PROTOCOL = 1
private const val SURFACE_PACKAGE = "surface-package"
private const val OWN_CONTENT_DISPLAY = "own-content-display"
private const val MAX_DIMENSION = 4096
private const val MAX_PIXELS = 8_388_608L

class ImmersiveSurfaceService : Service(), DisplayManager.DisplayListener {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var bound = false
    private val sessions = SurfaceOutputSessions<IBinder, Session>(maxPerPurpose = 2)
    private val onPlaybackSessionEnded: () -> Unit = { closeAll("session-ended") }
    private val onAppearanceChanged: (JSONObject) -> Unit = { appearance ->
        sessions.snapshot().filter { it.purpose == SurfacePurpose.FULL_SCENE }.forEach { updateAttachment(it, appearance) }
    }

    private val endpoint = object : IImmersiveSurface.Stub() {
        override fun getCapabilities(): Bundle {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            return Bundle().apply {
                putInt("version", SURFACE_PROTOCOL)
                if (Build.VERSION.SDK_INT >= 30) {
                    putInt("outputApiVersion", 1)
                    putStringArray("purposes", arrayOf("fullScene", "lyricsOnly"))
                    putInt("maxPerPurpose", 2)
                    putIntArray("lyricRows", intArrayOf(1, 3))
                }
                putInt("maxDimension", MAX_DIMENSION)
                putLong("maxPixels", MAX_PIXELS)
                putStringArray("backends", if (Build.VERSION.SDK_INT >= 30) arrayOf(SURFACE_PACKAGE, OWN_CONTENT_DISPLAY) else emptyArray())
            }
        }

        override fun openSurface(requestId: Long, target: Bundle?, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            if (listener != null) mainHandler.post {
                if (target?.getString("purpose", "fullScene") == "lyricsOnly") openLyrics(requestId, target, listener)
                else open(requestId, target, listener)
            }
        }

        override fun resizeSurface(requestId: Long, width: Int, height: Int, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            mainHandler.post {
                val current = find(requestId, listener) ?: return@post
                if (!validSize(width, height, current.purpose)) {
                    report(current.listener, event(requestId, current.output.backend, "invalid", "invalid-size"))
                    return@post
                }
                try { current.output.resize(width, height) }
                catch (error: RuntimeException) { close(current, "resize-failed"); logSetupFailure(error) }
            }
        }

        override fun closeSurface(requestId: Long, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            mainHandler.post { find(requestId, listener)?.let { close(it, "client-closed", notify = false) } }
        }

        override fun updateOutput(requestId: Long, options: Bundle?, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            val state = options?.readLyricPresentation()?.takeIf { it.isValid() } ?: return
            mainHandler.post {
                (find(requestId, listener)?.output as? LyricsOutput)?.view?.updatePresentation(state)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        getSystemService(DisplayManager::class.java)?.registerDisplayListener(this, mainHandler)
    }

    override fun onDisplayAdded(displayId: Int) = Unit

    override fun onDisplayChanged(displayId: Int) {
        if (getSystemService(DisplayManager::class.java)?.getDisplay(displayId)?.state == Display.STATE_OFF) {
            onDisplayRemoved(displayId)
        }
    }

    override fun onDisplayRemoved(displayId: Int) {
        sessions.snapshot().filter { it.displayId == displayId }.forEach { close(it, "display-unavailable") }
    }

    override fun onBind(intent: Intent): IBinder {
        bound = true
        NativeImmersiveSession.onWallpaperSessionEnded = onPlaybackSessionEnded
        NativeImmersiveSession.onWallpaperAppearanceChanged = onAppearanceChanged
        return endpoint
    }

    override fun onUnbind(intent: Intent): Boolean {
        stop("unbind")
        return false
    }

    override fun onDestroy() {
        getSystemService(DisplayManager::class.java)?.unregisterDisplayListener(this)
        stop("service-stopped")
        super.onDestroy()
    }

    private fun stop(reason: String) {
        bound = false
        if (NativeImmersiveSession.onWallpaperSessionEnded === onPlaybackSessionEnded) {
            NativeImmersiveSession.onWallpaperSessionEnded = null
        }
        if (NativeImmersiveSession.onWallpaperAppearanceChanged === onAppearanceChanged) {
            NativeImmersiveSession.onWallpaperAppearanceChanged = null
        }
        closeAll(reason, notify = false)
    }

    private class Session(
        val id: Long, val listener: IImmersiveSurfaceListener, val output: Output, val death: IBinder.DeathRecipient,
        val purpose: SurfacePurpose, val displayId: Int? = null,
    ) {
        var announced = false
    }

    private fun find(id: Long, listener: IImmersiveSurfaceListener?): Session? =
        listener?.asBinder()?.let { sessions.find(it, id) }

    @Suppress("DEPRECATION")
    private fun open(requestId: Long, target: Bundle?, listener: IImmersiveSurfaceListener) {
        var backend = ""
        var borrowedSurface: Surface? = null
        val binder = listener.asBinder()
        val death = IBinder.DeathRecipient {
            mainHandler.post { find(requestId, listener)?.let { close(it, "client-died", notify = false) } }
        }
        var linked = false
        var adopted: Session? = null
        try {
            backend = target?.getString("backend").orEmpty()
            if (backend == OWN_CONTENT_DISPLAY) borrowedSurface = target?.getParcelable("targetSurface")
            val width = target?.getInt("width") ?: 0
            val height = target?.getInt("height") ?: 0
            if (requestId <= 0L || !validSize(width, height, SurfacePurpose.FULL_SCENE) ||
                target?.getString("purpose", "fullScene") != "fullScene" ||
                backend !in listOf(SURFACE_PACKAGE, OWN_CONTENT_DISPLAY)) {
                report(listener, event(requestId, backend, "invalid", "invalid-target"))
                return
            }
            if (!bound || Build.VERSION.SDK_INT < 30) {
                report(listener, event(requestId, backend, "unavailable", "service-unavailable"))
                return
            }
            if (sessions.latest(binder)?.id?.let { requestId <= it } == true) return
            if (!sessions.canOpen(binder, SurfacePurpose.FULL_SCENE)) {
                report(listener, event(requestId, backend, "unavailable", "too-many-hosts"))
                return
            }
            if (NativeImmersiveSession.react?.hasActiveReactInstance() != true || NativeImmersiveSession.appearance.length() == 0) {
                report(listener, event(requestId, backend, "unavailable", "session-not-ready"))
                return
            }
            val sceneProblem = unavailableScene(NativeImmersiveSession.appearance)
            if (sceneProblem != null) {
                report(listener, event(requestId, backend, "unavailable", sceneProblem))
                return
            }
            val displayManager = getSystemService(DisplayManager::class.java)
            if (displayManager == null) {
                report(listener, event(requestId, backend, "unavailable", "display-unavailable"))
                return
            }
            val token = target?.getBinder("hostToken")
            val display = if (backend == SURFACE_PACKAGE) displayManager.getDisplay(target?.getInt("displayId", -1) ?: -1) else null
            val density = target?.getInt("densityDpi") ?: 0
            if (backend == SURFACE_PACKAGE && token == null || backend == OWN_CONTENT_DISPLAY && (borrowedSurface?.isValid != true || density !in 72..800)) {
                report(listener, event(requestId, backend, "invalid", "invalid-target"))
                return
            }
            if (backend == SURFACE_PACKAGE && display == null) {
                report(listener, event(requestId, backend, "unavailable", "display-unavailable"))
                return
            }
            binder.linkToDeath(death, 0)
            linked = true
            sessions.latest(binder)?.let { close(it, "replaced") }
            val output = if (backend == SURFACE_PACKAGE) {
                hostedOutput(requireNotNull(display), requireNotNull(token), width, height)
            } else {
                displayOutput(displayManager, requireNotNull(borrowedSurface), width, height, density) {
                    find(requestId, listener)?.let { close(it, "display-stopped") }
                }
            }
            val current = Session(requestId, listener, output, death, SurfacePurpose.FULL_SCENE, display?.displayId)
            sessions.add(binder, requestId, current.purpose, current)
            adopted = current
            NativeImmersiveSession.setWallpaperVisible(true)
            val appearance = NativeImmersiveSession.appearance
            if (requiresVisualCheck(appearance) && !appearance.optBoolean("effectsAllowed", true)) {
                Log.d("LXImmersiveSurface", "request=$requestId backend=$backend state=awaiting-effects")
            }
            updateAttachment(current, appearance)
        } catch (_: RemoteException) {
            // The caller disappeared before the view could be created.
        } catch (error: RuntimeException) {
            adopted?.let { close(it, "backend-failed", notify = false) }
            logSetupFailure(error)
            report(listener, event(requestId, backend, "unavailable", "backend-failed"))
        } finally {
            if (adopted == null) {
                if (linked) unlink(binder, death)
                borrowedSurface?.release()
            }
        }
    }

    private fun updateAttachment(current: Session, appearance: JSONObject) {
        val backend = current.output.backend
        val problem = unavailableScene(appearance)
        if (problem != null) {
            val status = if (current.announced) "closed" else "unavailable"
            close(current, problem, notify = false)
            report(current.listener, event(current.id, backend, status, problem))
            return
        }
        if (current.announced || requiresVisualCheck(appearance) && !appearance.optBoolean("effectsAllowed", true)) return

        // The window already supplies render demand. Announce it once LX enables the selected effects.
        val surfacePackage = current.output.takeSurfacePackage()
        try {
            current.announced = true
            val result = event(current.id, backend, "attached").apply {
                putString("style", appearance.optString("style").take(24))
                putString("effectId", appearance.optString("effect").take(64))
                putString("backgroundMode", appearance.optString("backgroundMode").take(24))
                if (surfacePackage != null) putParcelable("surfacePackage", surfacePackage)
            }
            if (!report(current.listener, result)) close(current, "client-died", notify = false)
        } catch (error: RuntimeException) {
            close(current, "backend-failed", notify = false)
            logSetupFailure(error)
            report(current.listener, event(current.id, backend, "unavailable", "backend-failed"))
        } finally {
            // The authenticated GD process receives its own parcelled reference.
            surfacePackage?.release()
        }
    }

    @Suppress("DEPRECATION")
    @TargetApi(30)
    private fun hostedOutput(display: android.view.Display, token: IBinder, width: Int, height: Int): Output {
        val displayContext = createDisplayContext(display)
        val stage = wallpaperView(displayContext)
        var host: SurfaceControlViewHost? = null
        try {
            host = SurfaceControlViewHost(displayContext, display, token)
            host.setView(stage, width, height)
            val surfacePackage = checkNotNull(host.surfacePackage)
            return HostedOutput(host, stage, surfacePackage)
        } catch (error: RuntimeException) {
            try { host?.release() } finally { stage.dispose() }
            throw error
        }
    }

    private fun displayOutput(manager: DisplayManager, surface: Surface, width: Int, height: Int, density: Int, stopped: () -> Unit): Output {
        val callback = object : VirtualDisplay.Callback() {
            override fun onStopped() = stopped()
        }
        val display = checkNotNull(manager.createVirtualDisplay(
            "LX immersive wallpaper", width, height, density, surface,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY, callback, mainHandler,
        ))
        var presentation: Presentation? = null
        var stage: NativeImmersiveView? = null
        try {
            presentation = Presentation(this, checkNotNull(display.display)).apply {
                window?.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                    or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)
                window?.setWindowAnimations(0)
            }
            stage = wallpaperView(presentation.context)
            presentation.setContentView(stage)
            presentation.show()
            return DisplayOutput(display, presentation, stage, surface, density)
        } catch (error: RuntimeException) {
            try { presentation?.dismiss() } finally {
                try { stage?.dispose() } finally { display.release() }
            }
            throw error
        }
    }

    private fun wallpaperView(context: Context) = checkNotNull(NativeImmersiveSession.createWallpaper(context)).apply {
        importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        descendantFocusability = android.view.ViewGroup.FOCUS_BLOCK_DESCENDANTS
    }

    private fun Bundle.readLyricPresentation() = HudLyricPresentation(
        getInt("rows"), getFloat("opacity", 1f), getFloat("scale", 1f),
        getLong("startedAtMs", -1L), getInt("departingRows", 1),
        if (getBoolean("readableMotion")) HudLyricTiming.READABLE else HudLyricTiming.LEGACY,
    )

    @TargetApi(30)
    private fun openLyrics(id: Long, target: Bundle, listener: IImmersiveSurfaceListener) {
        val binder = listener.asBinder()
        val width = target.getInt("width")
        val height = target.getInt("height")
        val token = target.getBinder("hostToken")
        val display = getSystemService(DisplayManager::class.java)?.getDisplay(target.getInt("displayId", -1))
        val presentation = target.readLyricPresentation()
        val purpose = SurfacePurpose.LYRICS_ONLY
        if (sessions.latest(binder)?.id?.let { id <= it } == true) return
        val reason = when {
            id <= 0 || token == null || target.getString("backend") != SURFACE_PACKAGE ||
                !validSize(width, height, purpose) || !presentation.isValid() -> "invalid-target"
            !bound || Build.VERSION.SDK_INT < 30 -> "service-unavailable"
            display == null || display.state == Display.STATE_OFF -> "display-unavailable"
            !sessions.canOpen(binder, purpose) -> "too-many-hosts"
            hudLyricEngine(this, NativeImmersiveSession.appearance) == null -> "selected-engine-unavailable"
            else -> null
        }
        if (reason != null) {
            report(listener, event(id, SURFACE_PACKAGE, "unavailable", reason))
            return
        }
        val ownerDisplay = checkNotNull(display)
        val death = IBinder.DeathRecipient {
            mainHandler.post { find(id, listener)?.let { close(it, "client-died", notify = false) } }
        }
        try { binder.linkToDeath(death, 0) } catch (_: RemoteException) { return }
        var host: SurfaceControlViewHost? = null
        var adopted: Session? = null
        try {
            sessions.latest(binder)?.let { close(it, "replaced") }
            val displayContext = createDisplayContext(ownerDisplay)
            val view = NativeHudLyricRenderView(displayContext)
            view.updatePresentation(presentation)
            val owner = SurfaceControlViewHost(displayContext, ownerDisplay, checkNotNull(token))
            host = owner
            val current = Session(id, listener, LyricsOutput(owner, view), death, purpose, ownerDisplay.displayId)
            view.onRendererAvailability = { available ->
                if (!available) mainHandler.post {
                    if (find(id, listener) === current) close(current, "selected-engine-unavailable")
                }
            }
            view.onPresented = {
                // Always send this after the package event, even if the renderer signals during attachment.
                mainHandler.post {
                    if (find(id, listener) === current && !current.announced) {
                        current.announced = true
                        if (!report(listener, event(id, SURFACE_PACKAGE, "presenting"))) {
                            close(current, "client-died", notify = false)
                        }
                    }
                }
            }
            owner.setView(view, width, height)
            sessions.add(binder, id, purpose, current)
            adopted = current
            NativeImmersiveSession.setExternalLyricVisible(true)
            val child = checkNotNull(owner.surfacePackage)
            try {
                if (!report(listener, event(id, SURFACE_PACKAGE, "attached").apply {
                    putParcelable("surfacePackage", child)
                    putBoolean("readableMotion", true)
                })) close(current, "client-died", notify = false)
            } finally {
                child.release()
            }
        } catch (error: RuntimeException) {
            val current = adopted
            if (current != null) close(current, "backend-failed", notify = false)
            else {
                unlink(binder, death)
                host?.release()
            }
            logSetupFailure(error)
            report(listener, event(id, SURFACE_PACKAGE, "unavailable", "backend-failed"))
        }
    }

    @TargetApi(30)
    private class LyricsOutput(
        private val host: SurfaceControlViewHost, val view: NativeHudLyricRenderView,
    ) : Output {
        override val backend = SURFACE_PACKAGE
        override fun resize(width: Int, height: Int) = host.relayout(width, height)
        override fun release() {
            view.onPresented = null
            view.onRendererAvailability = null
            host.release()
        }
    }

    private interface Output {
        val backend: String
        fun takeSurfacePackage(): SurfaceControlViewHost.SurfacePackage? = null
        fun resize(width: Int, height: Int)
        fun release()
    }

    @TargetApi(30)
    private class HostedOutput(
        private val host: SurfaceControlViewHost,
        private val view: NativeImmersiveView,
        private var packageToSend: SurfaceControlViewHost.SurfacePackage?,
    ) : Output {
        override val backend = SURFACE_PACKAGE
        override fun takeSurfacePackage() = packageToSend.also { packageToSend = null }
        override fun resize(width: Int, height: Int) = host.relayout(width, height)
        override fun release() {
            packageToSend?.release()
            packageToSend = null
            try { host.release() } finally { view.dispose() }
        }
    }

    private class DisplayOutput(
        private val display: VirtualDisplay,
        private val presentation: Presentation,
        private val view: NativeImmersiveView,
        private val surface: Surface,
        private val density: Int,
    ) : Output {
        override val backend = OWN_CONTENT_DISPLAY
        override fun resize(width: Int, height: Int) = display.resize(width, height, density)
        override fun release() {
            try { presentation.dismiss() } finally {
                try { view.dispose() } finally {
                    try { display.release() } finally { surface.release() }
                }
            }
        }
    }

    private fun closeAll(reason: String, notify: Boolean = true) {
        sessions.snapshot().forEach { close(it, reason, notify) }
    }

    private fun close(current: Session, reason: String, notify: Boolean = true) {
        val binder = current.listener.asBinder()
        if (sessions.remove(binder, current.id) == null) return
        if (current.purpose == SurfacePurpose.FULL_SCENE && !sessions.has(SurfacePurpose.FULL_SCENE)) {
            NativeImmersiveSession.setWallpaperVisible(false)
        }
        if (current.purpose == SurfacePurpose.LYRICS_ONLY && !sessions.has(SurfacePurpose.LYRICS_ONLY)) {
            NativeImmersiveSession.setExternalLyricVisible(false)
        }
        unlink(binder, current.death)
        try { current.output.release() }
        catch (error: RuntimeException) { logSetupFailure(error) }
        if (notify) report(current.listener, event(current.id, current.output.backend, "closed", reason))
    }

    private fun unlink(binder: IBinder, death: IBinder.DeathRecipient) {
        try { binder.unlinkToDeath(death, 0) } catch (_: NoSuchElementException) { }
    }

    private fun validSize(width: Int, height: Int, purpose: SurfacePurpose): Boolean {
        val limit = if (purpose == SurfacePurpose.LYRICS_ONLY) 2048 else MAX_DIMENSION
        return width in 1..limit && height in 1..limit && width.toLong() * height <= MAX_PIXELS
    }

    private fun hasPluginBackground(appearance: JSONObject) =
        appearance.optString("backgroundMode") in listOf("aurora", "metal", "fluid")

    private fun requiresVisualCheck(appearance: JSONObject) =
        appearance.immersiveEffectLayers().external || hasPluginBackground(appearance)

    private fun unavailableScene(appearance: JSONObject): String? {
        val layers = appearance.immersiveEffectLayers()
        val pluginBackground = hasPluginBackground(appearance)
        return when {
            layers.external && !appearance.optBoolean("selectedInstalled", true) -> "plugin-missing"
            (layers.external || pluginBackground) && appearance.optBoolean("effectsBlocked") -> "effects-paused"
            pluginBackground && !layers.external && layers.shader.isEmpty() -> "background-plugin-missing"
            else -> null
        }
    }

    private fun event(id: Long, backend: String, status: String, reason: String? = null) = Bundle().apply {
        putInt("version", SURFACE_PROTOCOL)
        putLong("requestId", id)
        putString("backend", backend.take(32))
        putString("status", status)
        if (reason != null) putString("reason", reason)
    }

    private fun report(listener: IImmersiveSurfaceListener, result: Bundle): Boolean {
        val backend = result.getString("backend").takeIf { it == SURFACE_PACKAGE || it == OWN_CONTENT_DISPLAY } ?: "unknown"
        Log.d("LXImmersiveSurface", "request=${result.getLong("requestId")} backend=$backend state=${result.getString("status")} reason=${result.getString("reason").orEmpty()}")
        return try { listener.onSurfaceEvent(result); true } catch (_: RemoteException) { false }
    }

    private fun logSetupFailure(error: RuntimeException) {
        Log.w("LXImmersiveSurface", "Surface operation failed (" + error.javaClass.simpleName + ")")
    }
}
