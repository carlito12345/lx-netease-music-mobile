package com.lxnetease.music.mobile.ui

import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.os.Bundle
import android.view.WindowManager

/** Links one gallery window and its preview resources to the Activity that opened it. */
internal class GalleryWindow(
    private val dialog: Dialog,
    private val owner: Activity?,
    private val onClosed: () -> Unit,
) : Application.ActivityLifecycleCallbacks {
    private var closed = false
    private var observingOwner = false

    init {
        owner?.let(dialog::setOwnerActivity)
        dialog.setOnDismissListener { finish() }
    }

    fun show(): Boolean {
        if (closed) return false
        if (owner?.let { it.isFinishing || it.isDestroyed } == true) {
            finish()
            return false
        }
        try {
            dialog.show()
        } catch (_: WindowManager.BadTokenException) {
            finish()
            return false
        }
        if (!observingOwner && owner != null) {
            owner.application.registerActivityLifecycleCallbacks(this)
            observingOwner = true
        }
        return true
    }

    fun dismiss() {
        if (closed) return
        try {
            // A newly registered Dialog can be showing before its DecorView attaches.
            if (dialog.isShowing) dialog.dismiss()
        } catch (error: IllegalArgumentException) {
            if (error.message?.contains("not attached to window manager") != true) throw error
        } finally {
            finish()
        }
    }

    private fun finish() {
        if (closed) return
        closed = true
        if (observingOwner) owner?.application?.unregisterActivityLifecycleCallbacks(this)
        observingOwner = false
        onClosed()
    }

    override fun onActivityDestroyed(activity: Activity) { if (activity === owner) dismiss() }
    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityResumed(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
}
