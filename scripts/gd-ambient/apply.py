"""Install the narrowly scoped LX ambience endpoint in a GD vehicle-bridge source tree."""

import argparse
import json
from pathlib import Path
import re


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Unexpected GD source near {old[:80]!r}")
    return source.replace(old, new, 1)


def apply(root):
    here = Path(__file__).resolve().parent
    lx = here.parents[1]
    source = root / "vehicle-bridge/src/main"
    kotlin = source / "java/com/geely/desktop/vehicle/bridge"
    host = kotlin / "VehicleBridgeService.kt"
    projection = kotlin / "ProjectionVehicleChannel.kt"
    manifest = source / "AndroidManifest.xml"
    gradle = root / "vehicle-bridge/build.gradle"
    vehicle_api = root / "vehicle-api/src/main/java/com/geely/desktop/vehicle"
    adapter = root / "vehicle-core/src/main/java/com/geely/desktop/vehicle/bridge/VehicleAdapter.kt"
    api = Path("com/geely/desktop/vehicle/ambient/ILxAmbientBridge.aidl")
    outputs = {}

    colors = json.loads((lx / "src/screens/Home/Auralis/ambientColors.json").read_text(encoding="utf-8"))
    ex = colors["ex"].split()
    gd = (vehicle_api / "VehicleCommand.kt").read_text(encoding="utf-8")
    kx = re.search(r"AMBIENCE_COLORS = intArrayOf\((.*?)\)", gd, re.DOTALL)
    if len(ex) != 64 or len(set(ex)) != 64 or not all(re.fullmatch(r"[0-9a-f]{6}", rgb) for rgb in ex):
        raise ValueError("Invalid 64-color EX palette")
    if kx is None or re.findall(r"0x([0-9a-fA-F]{6})", kx[1].lower()) != colors["kx"].split():
        raise ValueError("GD KX palette differs from the LX bridge protocol")
    rows = "\n".join("        " + ", ".join("0x" + rgb for rgb in ex[i:i + 8]) + "," for i in range(0, len(ex), 8))
    outputs[vehicle_api / "LxAmbientColors.kt"] = '''package com.geely.desktop.vehicle

/** Ordered EX RGB values from oneOS Settings, shared with LX's color picker. */
object LxAmbientColors {
    private val ex = intArrayOf(
''' + rows + '''
    )

    fun at(index: Int): Int? = if (index < 0) ex.getOrNull(-1 - index) else VehicleCommand.AMBIENCE_COLORS.getOrNull(index)

    fun contains(rgb: Int): Boolean = rgb in ex || rgb in VehicleCommand.AMBIENCE_COLORS
}
'''

    value = host.read_text(encoding="utf-8")
    if "internal fun lxAmbientSnapshot()" not in value:
        value = replace_once(value, '        private const val TAG = "GeelyVehicleBridge"',
            '        private const val TAG = "GeelyVehicleBridge"\n'
            '        @Volatile internal var ambientHost: VehicleBridgeService? = null\n'
            '            private set')
        value = replace_once(value, '        diagnostics.info("bridge service created")',
            '        ambientHost = this\n        diagnostics.info("bridge service created")')
        value = replace_once(value, '    override fun onDestroy() {\n        stopping = true',
            '    override fun onDestroy() {\n        stopping = true\n        if (ambientHost === this) ambientHost = null')
        anchor = '    override fun onCreate() {'
        value = replace_once(value, anchor, '''    internal fun lxAmbientSnapshot(): Bundle = runCatching {
        submitVehicle {
            val original = adapter.readProjectionAmbience() ?: return@submitVehicle Bundle()
            Bundle().apply {
                putBoolean("power", original.power == 1)
                putBoolean("dynamic", true)
                original.color?.let { VehicleCommand.AMBIENCE_COLORS.indexOf(it) }
                    ?.takeIf { it >= 0 }?.let { putInt("color", it) }
                original.theme?.let { VehicleCommand.AMBIENCE_THEMES.indexOf(it) }
                    ?.takeIf { it >= 0 }?.let { putInt("theme", it) }
            }
        }.getOrCancelOnTimeout(2, TimeUnit.SECONDS)
    }.getOrDefault(Bundle())

    internal fun lxAmbientCommand(operation: Int, value: Int): Boolean {
        val (type, argument) = when (operation) {
            0 -> if (value == 0) VehicleCommand.AMBIENCE_LIGHT_SET to 0f else return false
            1 -> if (value in VehicleCommand.AMBIENCE_COLORS.indices) VehicleCommand.AMBIENCE_COLOR_SET to
                VehicleCommand.packAmbienceColor(value, VehicleCommand.AMBIENCE_DEFAULT_INTENSITY) else return false
            2 -> if (value in VehicleCommand.AMBIENCE_THEMES.indices) VehicleCommand.AMBIENCE_THEME_SET to
                value.toFloat() else return false
            else -> return false
        }
        return runCatching {
            submitVehicle {
                if (adapter.readProjectionAmbience() == null) return@submitVehicle false
                projection.beforeCommand(type)
                val command = VehicleCommand(java.util.UUID.randomUUID().toString(), type, argument)
                adapter.execute(command, latestSnapshot).also { result ->
                    result.snapshot?.let { latestSnapshot = it }
                }.success
            }.getOrCancelOnTimeout(2, TimeUnit.SECONDS)
        }.getOrDefault(false)
    }

    internal fun lxAmbientFrame(owner: IBinder, uid: Int, colorIndex: Int): Boolean = runCatching {
        submitVehicle { projection.ambient(owner, uid, colorIndex) }.getOrCancelOnTimeout(1, TimeUnit.SECONDS)
    }.getOrDefault(false)

    internal fun lxAmbientRelease(owner: IBinder, uid: Int) {
        runCatching { submitVehicle { projection.release(owner, uid) } }
    }

''' + anchor)
    if 'putBoolean("exPalette", true)' not in value:
        value = replace_once(value, '                putBoolean("dynamic", true)', '''                putBoolean("dynamic", true)
                putBoolean("exPalette", true)
                original.color?.let { putInt("rgb", it) }''')
        value = replace_once(value, '''            1 -> if (value in VehicleCommand.AMBIENCE_COLORS.indices) VehicleCommand.AMBIENCE_COLOR_SET to
                VehicleCommand.packAmbienceColor(value, VehicleCommand.AMBIENCE_DEFAULT_INTENSITY) else return false
''', '')
        value = replace_once(value, '    internal fun lxAmbientCommand(operation: Int, value: Int): Boolean {', '''    internal fun lxAmbientCommand(operation: Int, value: Int): Boolean {
        if (operation == 1) {
            val rgb = com.geely.desktop.vehicle.LxAmbientColors.at(value) ?: return false
            return runCatching {
                submitVehicle {
                    val original = adapter.readProjectionAmbience() ?: return@submitVehicle false
                    projection.beforeCommand(VehicleCommand.AMBIENCE_COLOR_SET)
                    val applied = adapter.applyProjectionAmbience(rgb, null, true)
                    if (!applied) adapter.restoreProjectionAmbience(original)
                    applied
                }.getOrCancelOnTimeout(2, TimeUnit.SECONDS)
            }.getOrDefault(false)
        }''')
    outputs[host] = value

    value = projection.read_text(encoding="utf-8")
    if "fun ambient(token: IBinder" not in value:
        first = value.index("        if (!claim(token, caller)) return", value.index("    fun music("))
        last = value.index("    private fun restoreLights()", first)
        value = value[:first] + '''        if (!value.getBoolean("playing")) {
            if (claim(token, caller)) {
                lastMusic = SystemClock.elapsedRealtime()
                restoreLights()
                suppressed = false
            }
            return
        }
        val energy = (rms * 3f + bass * 4f).coerceIn(0f, 1f)
        val colors = VehicleCommand.AMBIENCE_COLORS
        val color = colors[(energy * (colors.size - 1)).roundToInt()]
        renderLights(token, caller, color, energy, 200)
    }

    fun ambient(token: IBinder, caller: Int, colorIndex: Int): Boolean {
        val color = VehicleCommand.AMBIENCE_COLORS.getOrNull(colorIndex) ?: return false
        return renderLights(token, caller, color, null, 300)
    }

    private fun renderLights(token: IBinder, caller: Int, color: Int, energy: Float?, minimumInterval: Long): Boolean {
        if (!claim(token, caller)) return false
        val now = SystemClock.elapsedRealtime()
        lastMusic = now
        if (suppressed || rollback != null) return false
        if (now - lastLampWrite < minimumInterval) return true
        if (original == null) {
            if (now - lampProbeAt < 5_000) return false
            lampProbeAt = now
            val read = adapter.readProjectionAmbience() ?: return false
            if (!journal(read)) return false
            lampProbeAt = -10_000L
            original = read
        }
        val intensity = if (energy == null) null else original?.intensity?.let { maximum ->
            (5 + energy * (maximum - 5).coerceAtLeast(0)).roundToInt().coerceIn(1, maximum)
        }
        val next = color to intensity
        if (next == lastLamp) return true
        val begin = lastLamp == null
        lastLampWrite = now
        if (adapter.applyProjectionAmbience(color, intensity, begin)) {
            lastLamp = next
            return true
        }
        suppressed = true
        restoreLights()
        return false
    }
''' + value[last:]
    if "LxAmbientColors.at(colorIndex)" not in value:
        value = replace_once(value, 'VehicleCommand.AMBIENCE_COLORS.getOrNull(colorIndex)',
            'com.geely.desktop.vehicle.LxAmbientColors.at(colorIndex)')
    outputs[projection] = value

    value = adapter.read_text(encoding="utf-8")
    if "LxAmbientColors.contains(rgb)" not in value:
        value = replace_once(value, 'if (rgb !in VehicleCommand.AMBIENCE_COLORS || hasModelProfile()',
            'if (!com.geely.desktop.vehicle.LxAmbientColors.contains(rgb) || hasModelProfile()')
    outputs[adapter] = value

    value = manifest.read_text(encoding="utf-8")
    if 'android:name=".LxAmbientService"' not in value:
        anchor = '        <service\n            android:name=".VehicleBridgeService"'
        value = replace_once(value, anchor, '''        <service
            android:name=".LxAmbientService"
            android:exported="true"
            android:process=":vehicle_bridge"
            tools:ignore="ExportedService" />
''' + anchor)
    outputs[manifest] = value

    value = gradle.read_text(encoding="utf-8")
    if "lx_ambient_client_certificate" not in value:
        anchor = "        targetSdk 30"
        value = replace_once(value, anchor, anchor + """
        def lxAmbientCert = providers.gradleProperty('lxAmbientClientCertificate').getOrElse('disabled')
        if (lxAmbientCert != 'disabled' && !(lxAmbientCert ==~ /[0-9a-f]{64}/)) {
            throw new GradleException('Invalid LX ambient client certificate digest')
        }
        resValue 'string', 'lx_ambient_client_certificate', lxAmbientCert""")
        value = re.sub(r"(?m)^(\s*versionName ')([^']+)('$)", r"\g<1>\g<2>-lx-ambient\3", value)
    value = re.sub(r"(?m)^(\s*versionCode )(\d+)$", lambda m: m[1] + str(max(84, int(m[2]))), value)
    outputs[gradle] = value
    outputs[kotlin / "LxAmbientService.kt"] = (here / "LxAmbientService.kt").read_text(encoding="utf-8")
    outputs[root / "vehicle-api/src/main/aidl" / api] = (lx / "android/app/src/main/aidl" / api).read_text(encoding="utf-8")

    for path, contents in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(contents, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("gd_source", type=Path)
    apply(parser.parse_args().gd_source.resolve())
