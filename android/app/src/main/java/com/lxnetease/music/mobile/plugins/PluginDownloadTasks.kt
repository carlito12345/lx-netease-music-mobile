package com.lxnetease.music.mobile.plugins

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.util.function.Consumer

/** 下载状态由原生持有，普通页面和沉浸窗口共用同一份任务。 */
object PluginDownloadTasks {
    data class Task(val id: String, val name: String, val phase: String, val fraction: Double, val error: String = "", val serial: Long, val updatedAt: Long)
    private val main = Handler(Looper.getMainLooper())
    private val tasks = LinkedHashMap<String, Task>()
    private val listeners = LinkedHashSet<(List<Task>) -> Unit>()
    private var serial = 0L
    @JvmField @Volatile var retry: Consumer<String>? = null
    private val dispatch = Runnable { val rows = snapshot(); listeners.toList().forEach { it(rows) } }
    @JvmStatic @Synchronized fun begin(id: String, name: String) {
        tasks[id] = Task(id, name, "queued", 0.0, serial = ++serial, updatedAt = SystemClock.uptimeMillis()); notifyChanged()
    }
    @JvmStatic @Synchronized fun progress(id: String, phase: String, fraction: Double): Boolean {
        val now = SystemClock.uptimeMillis(); val previous = tasks[id]
        if (previous != null && previous.phase == phase && fraction < 1 && now - previous.updatedAt < 150) return false
        val task = Task(id, previous?.name ?: id, phase, fraction.coerceIn(0.0, 1.0), serial = previous?.serial ?: ++serial, updatedAt = now)
        tasks[id] = task; notifyChanged()
        if (phase == "ready") main.postDelayed({ synchronized(this) { if (tasks[id]?.serial == task.serial && tasks[id]?.phase == "ready") { tasks.remove(id); notifyChanged() } } }, 1200)
        return true
    }
    @JvmStatic @Synchronized fun failed(id: String, message: String) {
        val previous = tasks[id] ?: return
        tasks[id] = previous.copy(phase = "failed", error = message, updatedAt = SystemClock.uptimeMillis()); notifyChanged()
    }
    @JvmStatic @Synchronized fun discard(id: String) { if (tasks[id]?.phase in listOf("failed", "ready")) { tasks.remove(id); notifyChanged() } }
    @Synchronized fun snapshot() = tasks.values.toList()
    fun subscribe(listener: (List<Task>) -> Unit) { listeners.add(listener); listener(snapshot()) }
    fun unsubscribe(listener: (List<Task>) -> Unit) { listeners.remove(listener) }
    private fun notifyChanged() { main.removeCallbacks(dispatch); main.post(dispatch) }
}
