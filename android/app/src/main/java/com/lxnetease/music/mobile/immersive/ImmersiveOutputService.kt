package com.lxnetease.music.mobile.immersive

import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Binder
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.ParcelFileDescriptor
import android.os.RemoteCallbackList
import android.os.RemoteException
import com.carlito.lx.immersive.IImmersiveListener
import com.carlito.lx.immersive.IImmersiveOutput
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicBoolean

class ImmersiveOutputService : Service() {
    private val listeners = RemoteCallbackList<IImmersiveListener>()
    private val dispatcher = Executors.newSingleThreadExecutor { task -> Thread(task, "LX-immersive-output") }
    private val queued = AtomicBoolean(false)
    private val changed: () -> Unit = ::scheduleSnapshot
    private val generation = ImmersiveOutputState.nextGeneration()
    // GD 0.20.198 / 293 baseline, attested in the shared V1 identity receipt.
    private val expectedSigner = "ddd0f7b7213f527502b7c60b164650494510f3661daf2a05dc24dfe59924dd9e"
        .chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    @Volatile private var destroyed = false

    private val endpoint = object : IImmersiveOutput.Stub() {
        override fun getProtocolVersion(): Int {
            enforceCaller()
            return ImmersiveOutputState.VERSION
        }

        override fun getCapabilities(): Bundle {
            enforceCaller()
            return ImmersiveOutputState.capabilities()
        }

        override fun getSnapshot(): Bundle {
            enforceCaller()
            return ImmersiveOutputState.snapshot(generation)
        }

        override fun subscribe(listener: IImmersiveListener?) {
            enforceCaller()
            if (listener != null && listeners.register(listener)) scheduleSnapshot()
        }

        override fun unsubscribe(listener: IImmersiveListener?) {
            enforceCaller()
            if (listener != null) listeners.unregister(listener)
        }

        override fun getLyricsPage(sessionGeneration: Long, trackRevision: Long, lyricsRevision: Long,
            start: Int, maxRows: Int): Bundle {
            enforceCaller()
            return ImmersiveOutputState.lyricsPage(generation, sessionGeneration, trackRevision, lyricsRevision, start, maxRows)
        }

        override fun openArtwork(sessionGeneration: Long, trackRevision: Long, artworkRevision: Long): ParcelFileDescriptor? {
            enforceCaller()
            return null
        }
    }

    override fun onCreate() {
        super.onCreate()
        ImmersiveOutputState.addObserver(changed)
    }

    override fun onBind(intent: Intent): IBinder = endpoint

    override fun onDestroy() {
        destroyed = true
        ImmersiveOutputState.removeObserver(changed)
        listeners.kill()
        dispatcher.shutdownNow()
        super.onDestroy()
    }

    private fun scheduleSnapshot() {
        if (destroyed || listeners.registeredCallbackCount == 0 || !queued.compareAndSet(false, true)) return
        try {
            dispatcher.execute {
                queued.set(false)
                if (destroyed) return@execute
                val snapshot = ImmersiveOutputState.snapshot(generation)
                val count = listeners.beginBroadcast()
                try {
                    for (index in 0 until count) {
                        try { listeners.getBroadcastItem(index).onState(snapshot) } catch (_: RemoteException) { }
                    }
                } finally { listeners.finishBroadcast() }
            }
        } catch (_: RejectedExecutionException) { queued.set(false) }
    }

    @Suppress("DEPRECATION")
    private fun enforceCaller() {
        val uid = Binder.getCallingUid()
        val gdPackage = "com.geely.desktop"
        if (destroyed || packageManager.getPackagesForUid(uid)?.singleOrNull() != gdPackage) {
            throw SecurityException("Immersive output caller is not GD")
        }
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val info = try { packageManager.getPackageInfo(gdPackage, flags) }
        catch (_: PackageManager.NameNotFoundException) { throw SecurityException("Immersive output caller package is unavailable") }
        if (info.applicationInfo?.uid != uid || info.sharedUserId != null) {
            throw SecurityException("Immersive output caller does not own the GD UID")
        }
        val current = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures
        val currentSigner = current?.singleOrNull()?.toByteArray()
        if (currentSigner == null || !MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(currentSigner), expectedSigner)) {
            throw SecurityException("Immersive output caller certificate is not authorized")
        }
    }
}
