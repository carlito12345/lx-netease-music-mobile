import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { processColor, StyleSheet, View } from 'react-native'
import GLShaderView, { type GLShaderViewHandle } from '@/components/common/GLShader/GLShaderView'
import { subscribeAudioSpectrum, type SpectrumFrame } from '@/components/echo/useAudioSpectrum'
import { useSettingValue } from '@/store/setting/hook'
import { type LyricPalette, type RippleMaterial } from './lyricStyles'
import { visualNumber } from './visualEffects'

// A continuous height field supplies normals, refraction and reflected light.
// Wave sources stay beyond the live viewport; no stroked circles or radius resets.
export const RIPPLE_WATER_SHADER = `
precision highp float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec3 uWarmCol;
uniform vec3 uGreenCol;
uniform vec3 uCoolCol;
uniform vec3 uBgCol;
uniform float uAmplitude;
uniform float uVolume;
uniform vec4 uRipples[8];
varying vec2 vUv;

vec3 waterWave(vec2 p, vec2 source, float speed, float phase) {
  vec2 delta = p - source;
  float r = max(length(delta), 0.0001);
  float angle = 17.0 * r + 1.7 * r * r - uTime * speed + phase;
  float envelope = 0.087 * (1.0 + uVolume * 0.52) * exp(-1.65 * r);
  float height = envelope * sin(angle);
  float slope = envelope * ((17.0 + 3.4 * r) * cos(angle) - 1.65 * sin(angle));
  return vec3(height, slope * delta / r);
}
vec3 field(vec2 p, float halfHeight) {
  // Slow cross-currents pull the crests into uneven ribbons.
  vec2 across = vec2(1.4, 3.8), along = vec2(4.1, -0.8);
  float a = dot(p, across) - uTime * 0.31;
  float b = dot(p, along) + uTime * 0.23 + 1.2;
  vec2 shifted = p + vec2(0.065 * sin(a), 0.034 * sin(b));
  vec3 wave = waterWave(shifted, vec2(-0.08, halfHeight + 0.12), 0.93, 0.2)
            + waterWave(shifted, vec2(0.10, -halfHeight - 0.18), 0.71, 1.6);
  vec2 slope = wave.yz + wave.y * 0.065 * cos(a) * across + wave.z * 0.034 * cos(b) * along;
  return vec3(wave.x, slope);
}
vec3 strikes(vec2 p) {
  vec3 result = vec3(0.0);
  vec2 ratio = uResolution.xy / max(1.0, min(uResolution.x, uResolution.y));
  for (int i = 0; i < 8; i++) {
    vec4 hit = uRipples[i];
    if (hit.z < 0.0 || hit.z >= 1.65 || hit.w <= 0.0) continue;
    vec2 delta = p - (hit.xy - 0.5) * ratio;
    float distance = max(length(delta), 0.001);
    float front = distance - hit.z * 0.79;
    float envelope = hit.w * 0.040 * exp(-55.0 * front * front) * (1.0 - smoothstep(0.07, 1.65, hit.z));
    float phase = front * 24.0;
    float height = envelope * sin(phase);
    float slope = envelope * (24.0 * cos(phase) - 110.0 * front * sin(phase));
    result += vec3(height, slope * delta / distance);
  }
  return result;
}
vec3 ground(vec2 uv) {
#if defined(MATERIAL_GRADIENT)
  float horizon = uv.y - 0.32;
  return mix(uBgCol, uGreenCol, 0.17 + 0.37 * exp(-16.0 * horizon * horizon));
#else
  vec3 lower = mix(uBgCol, uGreenCol, smoothstep(0.0, 0.58, uv.y));
  return mix(lower, uWarmCol, smoothstep(0.33, 0.99, uv.y));
#endif
}
vec3 chrome(vec2 p, float halfHeight) {
  vec3 wave = field(p, halfHeight) + strikes(p);
  vec3 normal = normalize(vec3(-wave.yz * 1.1, 1.0));
  vec2 refracted = vUv + normal.xy * 0.060;
  vec3 color = ground(refracted);
  float relief = dot(wave.yz, vec2(-0.31, 0.83));
  float trough = smoothstep(0.02, 0.78, -relief);
  float ridge = smoothstep(0.02, 0.78, relief);
  color *= 1.0 - trough * 0.40;
  color = mix(color, mix(uWarmCol, uCoolCol, 0.42), ridge * 0.22);
  float crest = smoothstep(0.008, 0.028, wave.x);
  // Reflect a long soft light in the moving surface, so the glint bends with it.
  vec3 reflected = reflect(vec3(0.0, 0.0, -1.0), normal);
  vec2 lightStrip = (reflected.xy - vec2(-0.25, 0.37)) * vec2(1.8, 7.5);
  float reflection = exp(-dot(lightStrip, lightStrip)) * crest;
  return mix(color, uCoolCol, reflection * (0.24 + uVolume * 0.18));
}
vec3 satin(vec2 p) {
  vec3 color = ground(vUv);
  for (int layer = 0; layer < 3; ++layer) {
    float n = float(layer);
    float phase = p.x * (4.8 + n * 0.48) + n * 0.33 - uTime * (0.31 + n * 0.07);
    float ridge = 0.335 - 0.10 * n + (0.054 + uVolume * 0.027) * sin(phase) + 0.018 * sin(phase * 1.65 + 1.2);
    float depth = ridge - vUv.y;
    float face = smoothstep(-0.008, 0.021, depth);
    float lobe = depth - 0.037;
    float sheen = exp(-440.0 * lobe * lobe) * (0.65 + 0.30 * cos(phase));
    vec3 satinColor = mix(uGreenCol, uWarmCol, 0.24 + n * 0.15 + sheen * 0.37);
    satinColor = mix(satinColor, uCoolCol, sheen * (0.07 + n * 0.026 + uVolume * 0.22));
    color = mix(color, satinColor, face * 0.94);
  }
  return color;
}
vec3 slices(vec2 p) {
  float stripe = p.x * 23.0;
  float sliceX = floor(stripe) / 23.0;
  float phase = sliceX * 6.8 - uTime * 0.64;
  float center = 0.18 + 0.085 * sin(phase) + 0.032 * sin(phase * 1.7);
  float halfSpan = (0.062 + 0.073 * (0.5 + 0.5 * sin(phase + 1.15))) * (1.0 + uVolume * 0.32);
  float taper = 1.0 - smoothstep(halfSpan * 0.72, halfSpan, abs(vUv.y - center));
  float cut = 1.0 - smoothstep(0.22, 0.40, abs(fract(stripe) - 0.5));
  float glow = cut * taper;
  vec3 ink = mix(uWarmCol, uCoolCol, 0.24 + 0.43 * taper);
  return mix(ground(vUv), ink, glow * 0.86);
}
vec3 molten(vec2 p) {
  float turn = length(p) * 2.4 + 0.34 * sin(uTime * 0.38);
  float s = sin(turn), c = cos(turn);
  vec2 q = mat2(c, -s, s, c) * p;
  float fold = 8.6 * q.x + 3.7 * q.y + 1.7 * sin(q.y * 6.2 - uTime * 0.36);
  float vein = abs(sin(fold));
  float heat = smoothstep(0.29, 0.93, 0.5 + 0.5 * cos(q.x * 9.0 - q.y * 12.0 + uTime * 0.44));
  float glow = exp(-(8.0 - uVolume * 3.6) * vein) * heat;
  float core = exp(-38.0 * vein) * heat * heat;
  return mix(mix(ground(vUv), uWarmCol, glow * 0.77), uCoolCol, core * 0.83);
}
vec3 grid(vec2 p, float halfHeight) {
  vec3 wave = field(p, halfHeight) + strikes(p);
  vec2 cells = (p + wave.yz * 0.039) * 15.0;
  vec2 line = 1.0 - smoothstep(vec2(0.012), vec2(0.068), abs(fract(cells + 0.5) - 0.5));
  float lit = smoothstep(0.015, 0.46, length(wave.yz));
  float edge = 1.0 - smoothstep(0.31, 0.68, abs(p.x));
  return mix(ground(vUv), mix(uWarmCol, uCoolCol, 0.38 + lit * 0.34), max(line.x, line.y) * edge * (0.17 + lit * 0.68));
}
void main() {
  float shortSide = max(1.0, min(uResolution.x, uResolution.y));
  vec2 p = (vUv - 0.5) * uResolution.xy / shortSide;
  float halfHeight = uResolution.y / shortSide * 0.5;
#if defined(MATERIAL_GRADIENT)
  vec3 color = satin(p);
#elif defined(MATERIAL_SLICES)
  vec3 color = slices(p);
#elif defined(MATERIAL_MOLTEN)
  vec3 color = molten(p);
#elif defined(MATERIAL_GRID)
  vec3 color = grid(p, halfHeight);
#else
  vec3 color = chrome(p, halfHeight);
#endif
  // Keep the lyric band readable through every phase and screen aspect ratio.
#if defined(MATERIAL_GRADIENT)
  float edge = smoothstep(0.10, 0.24, 0.5 - vUv.y);
#else
  float edge = smoothstep(0.13, 0.37, abs(vUv.y - 0.5));
#endif
#if !defined(MATERIAL_GRID) && !defined(MATERIAL_CHROME)
  float strikeLight = clamp(strikes(p).z, -0.45, 0.45);
  color += (uCoolCol - color) * strikeLight * 0.22;
#endif
  color = mix(ground(vUv), color, uAmplitude * mix(0.07, 1.0, edge));
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`

function rgb(color: string): [number, number, number] {
  const value = processColor(color)
  return typeof value === 'number' ? [((value >>> 16) & 255) / 255, ((value >>> 8) & 255) / 255, (value & 255) / 255] : [0.2, 0.04, 0.08]
}

function audioEnergy({ waveform = [], bins, silent }: SpectrumFrame) {
  if (silent) return 0
  const squares = waveform.reduce((total, value) => total + visualNumber(value, 0, -1, 1) ** 2, 0)
  const rms = Math.sqrt(squares / Math.max(1, waveform.length))
  // Bin zero is DC. The next few bands add weight to low percussion.
  const low = (visualNumber(bins[1], 0, 0, 1) + visualNumber(bins[2], 0, 0, 1) + visualNumber(bins[3], 0, 0, 1)) / 3
  return Math.min(1, rms * 1.8 + low * 0.34)
}

export interface RippleAtmosphereHandle { strike: (x: number, y: number) => void }

export default forwardRef<RippleAtmosphereHandle, { palette: LyricPalette, animate: boolean, material: RippleMaterial }>(function RippleAtmosphere({ palette: c, animate, material }, ref) {
  const view = useRef<GLShaderViewHandle>(null)
  const intensity = visualNumber(useSettingValue('ui.immersiveRippleIntensity'), 1.35, 0, 2)
  useImperativeHandle(ref, () => ({ strike: (x, y) => {
    if (animate && intensity > 0) view.current?.addRipple(x, 1 - y, intensity * 0.8)
  } }), [animate, intensity])
  useEffect(() => {
    if (!animate || intensity === 0) return
    let previous = 0, fast = 0, slow = 0, peak = 0.06, pulse = 0, kick = 0, lastFrame = 0, lastStrike = 0
    let upper = false
    let expiry: ReturnType<typeof setTimeout> | undefined
    const reset = () => {
      clearTimeout(expiry)
      previous = 0; fast = 0; slow = 0; peak = 0.06; pulse = 0; kick = 0; lastFrame = 0; lastStrike = 0
      view.current?.setVolume(0)
    }
    const unsubscribe = subscribeAudioSpectrum(frame => {
      const energy = audioEnergy(frame)
      const now = performance.now()
      const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0.05
      lastFrame = now
      // Adapt Mineradio's realtime kick bands, fast/slow envelopes and positive flux.
      const low = frame.silent ? 0 : visualNumber(frame.kick, energy * 0.45, 0, 1)
      fast += (low - fast) * (1 - Math.exp(-elapsed / (low > fast ? 0.016 : 0.07)))
      slow += (low - slow) * (1 - Math.exp(-elapsed / (low > slow ? 0.30 : 0.54)))
      peak = Math.max(0.06, low, peak * Math.pow(0.989, elapsed * 60))
      const flux = Math.max(0, low - previous)
      const onset = Math.min(1, (Math.max(0, fast - slow) * 1.62 + flux * 1.34) / peak)
      previous = low
      kick = Math.max(kick * Math.exp(-elapsed * 5.5), onset * Math.min(1, low / 0.06))
      const target = Math.min(1.5, (energy * 0.32 + kick * 0.83) * intensity)
      pulse += (target - pulse) * (target > pulse ? 0.72 : 0.24)
      view.current?.setVolume(pulse)
      if (flux > 0.008 && low > 0.018 && onset > 0.24 && now - lastStrike > 200) {
        lastStrike = now; upper = !upper
        view.current?.addRipple(upper ? 0.43 : 0.57, upper ? 0.97 : 0.03, Math.min(2, kick * intensity))
      }
      clearTimeout(expiry)
      expiry = setTimeout(reset, 1200)
    }, error => { if (error) reset() })
    return () => { unsubscribe(); reset() }
  }, [animate, intensity])
  const params = useMemo(() => ({ palette: [...rgb(c.raised), ...rgb(c.surface), ...rgb(c.text)] as [number, number, number, number, number, number, number, number, number], bgColor: rgb(c.background) }), [c.raised, c.surface, c.text, c.background])
  const shader = `#define MATERIAL_${material.toUpperCase()}\n${RIPPLE_WATER_SHADER}`
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
    <GLShaderView ref={view} shaderSource={shader} animate={animate} amplitude={c.isDark ? 1 : 0.48} maxRenderWidth={720} interactive={false} params={params} style={StyleSheet.absoluteFill} />
  </View>
})
