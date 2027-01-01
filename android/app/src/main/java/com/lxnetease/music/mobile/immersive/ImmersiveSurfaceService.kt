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

class ImmersiveSurfaceService : Service() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var bound = false
    private var session: Session? = null
    private val onPlaybackSessionEnded: () -> Unit = { close("session-ended") }
    private val onAppearanceChanged: (JSONObject) -> Unit = ::updateAttachment

    private val endpoint = object : IImmersiveSurface.Stub() {
        override fun getCapabilities(): Bundle {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            return Bundle().apply {
                putInt("version", SURFACE_PROTOCOL)
                putInt("maxDimension", MAX_DIMENSION)
                putLong("maxPixels", MAX_PIXELS)
                putStringArray("backends", if (Build.VERSION.SDK_INT >= 30) arrayOf(SURFACE_PACKAGE, OWN_CONTENT_DISPLAY) else emptyArray())
            }
        }

        override fun openSurface(requestId: Long, target: Bundle?, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            if (listener != null) mainHandler.post { open(requestId, target, listener) }
        }

        override fun resizeSurface(requestId: Long, width: Int, height: Int, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            mainHandler.post {
                val current = session?.takeIf { it.matches(requestId, listener) } ?: return@post
                if (!validSize(width, height)) {
                    report(current.listener, event(requestId, current.output.backend, "invalid", "invalid-size"))
                    return@post
                }
                try { current.output.resize(width, height) }
                catch (error: RuntimeException) { close("resize-failed"); logSetupFailure(error) }
            }
        }

        override fun closeSurface(requestId: Long, listener: IImmersiveSurfaceListener?) {
            ImmersiveOutputCaller.enforce(this@ImmersiveSurfaceService)
            mainHandler.post { if (session?.matches(requestId, listener) == true) close("client-closed", notify = false) }
        }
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
        close(reason, notify = false)
    }

    private class Session(val id: Long, val listener: IImmersiveSurfaceListener, val output: Output, val death: IBinder.DeathRecipient) {
        var announced = false
        fun matches(requestId: Long, callback: IImmersiveSurfaceListener?) = id == requestId && listener.asBinder() == callback?.asBinder()
    }

    @Suppress("DEPRECATION")
    private fun open(requestId: Long, target: Bundle?, listener: IImmersiveSurfaceListener) {
        var backend = ""
        var borrowedSurface: Surface? = null
        val binder = listener.asBinder()
        val death = IBinder.DeathRecipient {
            mainHandler.post { if (session?.matches(requestId, listener) == true) close("client-died", notify = false) }
        }
        var linked = false
        var adopted = false
        try {
            backend = target?.getString("backend").orEmpty()
            if (backend == OWN_CONTENT_DISPLAY) borrowedSurface = target?.getParcelable("targetSurface")
            val width = target?.getInt("width") ?: 0
            val height = target?.getInt("height") ?: 0
            if (requestId <= 0L || !validSize(width, height) || backend !in listOf(SURFACE_PACKAGE, OWN_CONTENT_DISPLAY)) {
                report(listener, event(requestId, backend, "invalid", "invalid-target"))
                return
            }
            if (!bound || Build.VERSION.SDK_INT < 30) {
                report(listener, event(requestId, backend, "unavailable", "service-unavailable"))
                return
            }
            if (session?.matches(requestId, listener) == true) return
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
            close("replaced")
            val output = if (backend == SURFACE_PACKAGE) {
                hostedOutput(requireNotNull(display), requireNotNull(token), width, height)
            } else {
                displayOutput(displayManager, requireNotNull(borrowedSurface), width, height, density) {
                    if (session?.matches(requestId, listener) == true) close("display-stopped")
                }
            }
            session = Session(requestId, listener, output, death)
            adopted = true
            NativeImmersiveSession.setWallpaperVisible(true)
            val appearance = NativeImmersiveSession.appearance
            if (requiresVisualCheck(appearance) && !appearance.optBoolean("effectsAllowed", true)) {
                Log.d("LXImmersiveSurface", "request=$requestId backend=$backend state=awaiting-effects")
            }
            updateAttachment(appearance)
        } catch (_: RemoteException) {
            // The caller disappeared before the view could be created.
        } catch (error: RuntimeException) {
            if (adopted) close("backend-failed", notify = false)
            logSetupFailure(error)
            report(listener, event(requestId, backend, "unavailable", "backend-failed"))
        } finally {
            if (!adopted) {
                if (linked) unlink(binder, death)
                borrowedSurface?.release()
            }
        }
    }

    private fun updateAttachment(appearance: JSONObject) {
        val current = session ?: return
        val backend = current.output.backend
        val problem = unavailableScene(appearance)
        if (problem != null) {
            val status = if (current.announced) "closed" else "unavailable"
            close(problem, notify = false)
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
            if (!report(current.listener, result)) close("client-died", notify = false)
        } catch (error: RuntimeException) {
            close("backend-failed", notify = false)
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

    private fun close(reason: String, notify: Boolean = true) {
        val current = session ?: return
        session = null
        NativeImmersiveSession.setWallpaperVisible(false)
        unlink(current.listener.asBinder(), current.death)
        try { current.output.release() }
        catch (error: RuntimeException) { logSetupFailure(error) }
        if (notify) report(current.listener, event(current.id, current.output.backend, "closed", reason))
    }

    private fun unlink(binder: IBinder, death: IBinder.DeathRecipient) {
        try { binder.unlinkToDeath(death, 0) } catch (_: NoSuchElementException) { }
    }

    private fun validSize(width: Int, height: Int) =
        width in 1..MAX_DIMENSION && height in 1..MAX_DIMENSION && width.toLong() * height <= MAX_PIXELS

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
