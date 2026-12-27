// FLOWING_BACKGROUND_V1。视觉参考 BetterLyrics 的封面色流光，使用 LX GLES 接口。
precision mediump float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec3 uCoverColors[4];
void main() {
  vec2 p = gl_FragCoord.xy / max(uResolution.xy, vec2(1.0));
  float t = uTime * 0.075;
  vec2 bend = vec2(sin(p.y * 4.5 + t), cos(p.x * 3.8 - t * 0.8)) * 0.18;
  vec2 q = p + bend;
  vec2 a = vec2(0.22 + 0.18 * sin(t * 0.7), 0.24 + 0.16 * cos(t));
  vec2 b = vec2(0.75 + 0.16 * cos(t * 0.6), 0.65 + 0.22 * sin(t * 0.8));
  vec2 c = vec2(0.58 + 0.24 * sin(t * 0.5), 0.18 + 0.17 * cos(t * 0.9));
  vec2 d = vec2(0.23 + 0.2 * cos(t * 0.4), 0.81 + 0.13 * sin(t * 0.7));
  vec4 weights = exp(-vec4(dot(q-a,q-a), dot(q-b,q-b), dot(q-c,q-c), dot(q-d,q-d)) * 5.0);
  vec3 color = (uCoverColors[0] * weights.x + uCoverColors[1] * weights.y + uCoverColors[2] * weights.z + uCoverColors[3] * weights.w) / max(dot(weights, vec4(1.0)), 0.01);
  float light = 0.06 * sin(q.x * 3.0 + q.y * 2.0 + t * 0.4);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;
  gl_FragColor = vec4(clamp(color * (0.9 + light) + grain, 0.0, 1.0), 1.0);
}
