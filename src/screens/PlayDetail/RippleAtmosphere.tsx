import { useMemo } from 'react'
import { processColor, StyleSheet, View } from 'react-native'
import GLShaderView from '@/components/common/GLShader/GLShaderView'
import { type LyricPalette } from './lyricStyles'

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
varying vec2 vUv;

vec3 waterWave(vec2 p, vec2 source, float speed, float phase) {
  vec2 delta = p - source;
  float r = max(length(delta), 0.0001);
  float angle = 15.0 * r + 1.7 * r * r - uTime * speed + phase;
  float envelope = 0.075 * exp(-2.3 * r);
  float height = envelope * sin(angle);
  float slope = envelope * ((15.0 + 3.4 * r) * cos(angle) - 2.3 * sin(angle));
  return vec3(height, slope * delta / r);
}
vec3 field(vec2 p, float halfHeight) {
  return waterWave(p, vec2(-0.08, halfHeight + 0.12), 0.93, 0.2)
       + waterWave(p, vec2(0.10, -halfHeight - 0.18), 0.71, 1.6);
}
vec3 ground(vec2 uv) {
  vec3 lower = mix(uBgCol, uGreenCol, smoothstep(0.0, 0.58, uv.y));
  return mix(lower, uWarmCol, smoothstep(0.40, 1.06, uv.y));
}
void main() {
  float shortSide = max(1.0, min(uResolution.x, uResolution.y));
  vec2 p = (vUv - 0.5) * uResolution.xy / shortSide;
  float halfHeight = uResolution.y / shortSide * 0.5;
  vec3 wave = field(p, halfHeight);
  vec3 normal = normalize(vec3(-wave.yz * 1.1, 1.0));
  vec3 light = normalize(vec3(-0.30, 0.55, 1.0));
  vec3 halfLight = normalize(light + vec3(0.0, 0.0, 1.0));
  vec2 refracted = vUv + normal.xy * 0.065;
  vec3 color = ground(refracted);
  float relief = dot(wave.yz, vec2(-0.45, 0.85));
  float diffuse = 0.94 + relief * 0.95;
  float reflection = max(0.0, pow(max(dot(normal, halfLight), 0.0), 28.0) - 0.36);
  color *= clamp(diffuse, 0.60, 1.24);
  color = mix(color, uCoolCol, reflection * 0.13);
  // The broad reflected field softens the crests into their neighboring troughs.
  color += wave.x * vec3(0.10, 0.025, 0.025);
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`

function rgb(color: string): [number, number, number] {
  const value = processColor(color)
  return typeof value === 'number' ? [((value >>> 16) & 255) / 255, ((value >>> 8) & 255) / 255, (value & 255) / 255] : [0.2, 0.04, 0.08]
}
export default function RippleAtmosphere({ palette: c, animate }: { palette: LyricPalette, animate: boolean }) {
  const params = useMemo(() => ({ palette: [...rgb(c.raised), ...rgb(c.surface), ...rgb(c.text)] as [number, number, number, number, number, number, number, number, number], bgColor: rgb(c.background) }), [c.raised, c.surface, c.text, c.background])
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: c.background }]}>
    <GLShaderView shaderSource={RIPPLE_WATER_SHADER} animate={animate} maxRenderWidth={960} interactive={false} params={params} style={StyleSheet.absoluteFill} />
  </View>
}
