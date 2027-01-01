package com.lxnetease.music.mobile.immersive

internal enum class SurfacePurpose { FULL_SCENE, LYRICS_ONLY }

/** Main-thread leases. Request identities are local to the listener that owns their target. */
internal class SurfaceOutputSessions<Key, Output>(private val maxPerPurpose: Int) {
    private data class Lease<Output>(val id: Long, val purpose: SurfacePurpose, val output: Output)
    private val active = mutableMapOf<Key, Lease<Output>>()

    fun canOpen(key: Key, purpose: SurfacePurpose): Boolean =
        active.count { (owner, lease) -> owner != key && lease.purpose == purpose } < maxPerPurpose

    fun latest(key: Key): Output? = active[key]?.output
    fun find(key: Key, id: Long): Output? = active[key]?.takeIf { it.id == id }?.output
    fun has(purpose: SurfacePurpose): Boolean = active.values.any { it.purpose == purpose }
    fun snapshot(): List<Output> = active.values.map { it.output }

    fun add(key: Key, id: Long, purpose: SurfacePurpose, output: Output) {
        check(key !in active && canOpen(key, purpose))
        active[key] = Lease(id, purpose, output)
    }

    fun remove(key: Key, id: Long): Output? {
        val output = find(key, id) ?: return null
        active.remove(key)
        return output
    }
}
