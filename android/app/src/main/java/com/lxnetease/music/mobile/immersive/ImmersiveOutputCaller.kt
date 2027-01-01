package com.lxnetease.music.mobile.immersive

import android.content.Context
import android.content.pm.PackageManager
import android.os.Binder
import android.os.Build
import java.security.MessageDigest

internal object ImmersiveOutputCaller {
    private const val GD_PACKAGE = "com.geely.desktop"
    // GD 0.20.198 / 293 baseline, attested in the shared V1 identity receipt.
    private val expectedSigner = "ddd0f7b7213f527502b7c60b164650494510f3661daf2a05dc24dfe59924dd9e"
        .chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    @Suppress("DEPRECATION")
    fun enforce(context: Context) {
        val uid = Binder.getCallingUid()
        val packages = context.packageManager
        if (packages.getPackagesForUid(uid)?.singleOrNull() != GD_PACKAGE) {
            throw SecurityException("Immersive output caller is not GD")
        }
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val info = try { packages.getPackageInfo(GD_PACKAGE, flags) }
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
