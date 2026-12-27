package com.geely.desktop.vehicle.bridge

import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Binder
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import com.geely.desktop.vehicle.ambient.ILxAmbientBridge
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** A separate, certificate-gated endpoint for interior lighting only. */
class LxAmbientService : Service() {
    private val main = Handler(Looper.getMainLooper())
    private val ready = CountDownLatch(1)
    private var bound = false
    private var closed = false
    private val certificate by lazy {
        val hex = getString(R.string.lx_ambient_client_certificate)
        if (!hex.matches(Regex("[0-9a-f]{64}"))) null
        else hex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    }
    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, binder: IBinder) { ready.countDown() }
        override fun onServiceDisconnected(name: ComponentName) {}
        override fun onNullBinding(name: ComponentName) { ready.countDown() }
    }

    private fun caller(): Int {
        val uid = Binder.getCallingUid()
        val trusted = certificate ?: throw SecurityException("LX ambient certificate not configured")
        if (!packageManager.getPackagesForUid(uid).orEmpty().contentEquals(arrayOf(LX_PACKAGE)) ||
            !packageManager.hasSigningCertificate(uid, trusted, PackageManager.CERT_INPUT_SHA256)) {
            throw SecurityException("LX ambient caller is not authorized")
        }
        return uid
    }

    private fun host(): VehicleBridgeService? {
        VehicleBridgeService.ambientHost?.let { return it }
        // An unverified caller can bind this small service but cannot start the vehicle backend.
        main.post {
            if (!closed && !bound) {
                bound = bindService(Intent(this, VehicleBridgeService::class.java), connection, Context.BIND_AUTO_CREATE)
                if (!bound) ready.countDown()
            }
        }
        ready.await(1500, TimeUnit.MILLISECONDS)
        return VehicleBridgeService.ambientHost
    }

    private val endpoint = object : ILxAmbientBridge.Stub() {
        override fun snapshot(): Bundle {
            caller()
            return host()?.lxAmbientSnapshot() ?: Bundle()
        }

        override fun command(operation: Int, value: Int): Boolean {
            caller()
            return host()?.lxAmbientCommand(operation, value) == true
        }

        override fun frame(owner: IBinder?, colorIndex: Int): Boolean {
            val uid = caller()
            return owner != null && host()?.lxAmbientFrame(owner, uid, colorIndex) == true
        }

        override fun release(owner: IBinder?) {
            val uid = caller()
            if (owner != null) VehicleBridgeService.ambientHost?.lxAmbientRelease(owner, uid)
        }
    }

    override fun onBind(intent: Intent?): IBinder = endpoint

    override fun onDestroy() {
        closed = true
        if (bound) unbindService(connection)
        ready.countDown()
        super.onDestroy()
    }

    private companion object {
        const val LX_PACKAGE = "com.lxnetease.music.mobile.ambient"
    }
}
