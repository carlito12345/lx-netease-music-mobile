"use strict";

/*
 * Minimal GEELY DESKTOP adapter for Mineradio's GPL-3.0 visual stage.
 * The particle and lyric shader bodies below are retained from the pinned
 * Mineradio source; bridge, lifecycle, texture and safe-area glue is local.
 * Modified by GEELY DESKTOP, 2026-09-27.
 */
(() => {
  const THREE = window.THREE;
  const EFFECT_TO_PRESET = Object.freeze({
    emily_cover: 0,
    tunnel: 1,
    planet: 2,
    void: 3,
    vinyl: 4,
    star_river: 5,
    skull: 6,
    sonic_topography: 7,
    sonic_workshop: 8,
    tempera: 9,
    // 9 is shared by the built-in sonic imprint and the optional Tempera plugin.
    sonic_imprint: 9
  });

  function optionalVisualPlugin() {
    const plugin = window.GeelyMusicVisualPlugin;
    return plugin && typeof plugin.supportsPreset === "function" ? plugin : null;
  }
  const CAMERA_BASELINES = Object.freeze([
    { theta: -0.12, phi: 0.20, radius: 6.6 },
    { theta: 0.00, phi: 0.07, radius: 6.2 },
    { theta: 0.16, phi: 0.20, radius: 7.0 },
    { theta: 0.00, phi: 0.08, radius: 8.0 },
    { theta: -0.16, phi: 0.24, radius: 6.7 },
    { theta: -0.10, phi: 0.15, radius: 7.0 },
    { theta: -0.10, phi: 0.15, radius: 7.0 },
    { theta: -0.08, phi: 0.40, radius: 9.8 },
    { theta: 0.00, phi: 0.22, radius: 8.8 }
  ]);
  const CAMERA_MOTION = Object.freeze([
    { theta: 0.060, phi: 0.050, radius: 0.18, thetaRate: 0.055, phiRate: 0.043, radiusRate: 0.025, spin: 0.012 },
    { theta: 0.025, phi: 0.020, radius: 0.08, thetaRate: 0.052, phiRate: 0.041, radiusRate: 0.024, spin: 0.000 },
    { theta: 0.048, phi: 0.040, radius: 0.16, thetaRate: 0.050, phiRate: 0.039, radiusRate: 0.023, spin: 0.000 },
    { theta: 0.000, phi: 0.000, radius: 0.00, thetaRate: 0.000, phiRate: 0.000, radiusRate: 0.000, spin: 0.006 },
    { theta: 0.035, phi: 0.028, radius: 0.10, thetaRate: 0.047, phiRate: 0.037, radiusRate: 0.022, spin: 0.000 },
    { theta: 0.038, phi: 0.032, radius: 0.14, thetaRate: 0.045, phiRate: 0.035, radiusRate: 0.021, spin: 0.006 },
    { theta: 0.038, phi: 0.032, radius: 0.14, thetaRate: 0.045, phiRate: 0.035, radiusRate: 0.021, spin: 0.006 },
    { theta: 0.055, phi: 0.045, radius: 0.24, thetaRate: 0.041, phiRate: 0.033, radiusRate: 0.019, spin: 0.008 },
    { theta: 0.030, phi: 0.024, radius: 0.12, thetaRate: 0.043, phiRate: 0.035, radiusRate: 0.021, spin: 0.000 }
  ]);
  const BACKGROUND_ALPHA = Object.freeze([0.22, 0.14, 0.24, 0.06, 0.10, 0.00]);
  const PARTICLE_VISUAL_SCALE = 0.5;
  const POINTER_CLICK_THRESHOLD = 6;
  const POINTER_DOUBLE_TAP_MS = 320;
  const POINTER_SPIN_X = 0.0032;
  const POINTER_SPIN_Y = 0.0034;
  const POINTER_SPIN_MAX = 6.2;
  const POINTER_SPIN_DAMPING = 0.90;
  const POINTER_ROTATION_EASE = 0.055;
  const POINTER_MIN_RADIUS = 2.4;
  const POINTER_MAX_RADIUS = 14.0;
  const PARTICLE_VERTEX_SHADER = "\nprecision highp float;\nuniform float uTime, uBass, uMid, uTreble, uBeat, uEnergy, uBurstAmt;\nuniform float uPreset, uIntensity, uDepth, uPointScale, uSpeed, uTwist;\nuniform float uVinylSpin;\nuniform float uColorBoost, uScatter, uCoverRes, uBgFade;\nuniform float uHasCover, uHasDepth, uEdgeEnabled, uAiBoost;\nuniform float uMouseActive, uPixel, uColorMixT, uLoading;\nuniform sampler2D uCoverTex, uPrevCoverTex, uEdgeTex, uRippleTex;\nuniform int uRippleCount;\nuniform vec2 uMouseXY, uHandXY;\nuniform float uHandActive, uGestureGrip;\nuniform vec3 uTintColor;\nuniform float uTintStrength;\nattribute vec2 aUv;\nattribute float aRand;\nvarying vec3 vColor;\nvarying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;\n\n#define PI 3.14159265359\n\nvec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}\nvec4 mod289v(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}\nvec4 perm(vec4 x){return mod289v(((x*34.0)+1.0)*x);}\nfloat snoise(vec3 v){\n  const vec2 C=vec2(1.0/6.0,1.0/3.0);\n  const vec4 D=vec4(0.0,0.5,1.0,2.0);\n  vec3 i=floor(v+dot(v,C.yyy));\n  vec3 x0=v-i+dot(i,C.xxx);\n  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;\n  vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);\n  vec3 x1=x0-i1+C.xxx;\n  vec3 x2=x0-i2+C.yyy;\n  vec3 x3=x0-D.yyy;\n  i=mod289(i);\n  vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));\n  float n_=0.142857142857;\n  vec3 ns=n_*D.wyz-D.xzx;\n  vec4 j=p-49.0*floor(p*ns.z*ns.z);\n  vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);\n  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy;\n  vec4 h=1.0-abs(x)-abs(y);\n  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);\n  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0;\n  vec4 sh=-step(h,vec4(0.0));\n  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;\n  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);\n  vec4 norm=inversesqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));\n  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;\n  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);\n  m=m*m;\n  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));\n}\n\nfloat hash11(float p) {\n  return fract(sin(p * 127.1) * 43758.5453123);\n}\n\nvec2 safeCoverUv(vec2 uv) {\n  return clamp(uv, vec2(0.0012), vec2(0.9988));\n}\n\nvec3 sampleNewCoverColor(vec2 uv) {\n  return texture2D(uCoverTex, safeCoverUv(uv)).rgb;\n}\n\nvec3 samplePrevCoverColor(vec2 uv) {\n  return texture2D(uPrevCoverTex, safeCoverUv(uv)).rgb;\n}\n\nvec4 sampleEdgeColor(vec2 uv) {\n  return texture2D(uEdgeTex, safeCoverUv(uv));\n}\n\nfloat rippleSumAt(vec2 p, out float maxAmp) {\n  float sum = 0.0; maxAmp = 0.0;\n  for (int ri = 0; ri < 12; ri++) {\nif (ri >= uRippleCount) break;\nfloat vCoord = (float(ri) + 0.5) / 12.0;\nvec4 rd = texture2D(uRippleTex, vec2(0.5, vCoord));\nfloat age = rd.z; float str = rd.w;\nif (str < 0.005 || age < 0.0 || age > 2.0) continue;\nfloat dx = p.x - rd.x, dy = p.y - rd.y;\nfloat dist = sqrt(dx*dx + dy*dy);\nfloat lifeN = age / 2.0;\nfloat fadeIn  = smoothstep(0.0, 0.06, age);\nfloat fadeOut = 1.0 - smoothstep(0.7, 1.0, lifeN);\nfloat env = fadeIn * fadeOut;\n// v7.1: 把幅度放大 — 中心凸起更高更宽\nfloat bulgeW = 0.55 + age * 0.80;\nfloat bulge  = exp(-dist*dist / (2.0 * bulgeW * bulgeW)) * (1.0 - smoothstep(0.0, 0.55, lifeN));\nfloat waveR  = age * 2.10;\nfloat ringW  = 0.40 + age * 0.22;\nfloat ring   = exp(-pow((dist - waveR) / ringW, 2.0));\n// v7.1: 提升整体幅度 ×2\nfloat local  = (bulge * 2.4 + ring * 1.30) * env * str;\nsum += local;\nmaxAmp = max(maxAmp, abs(local));\n  }\n  return sum;\n}\n\nvoid main(){\n  float t = uTime * uSpeed;\n  vec3 pos;\n  vec2 sampleUv = safeCoverUv(aUv);\n  // 切歌颜色渐变: 在新旧封面间 mix\n  vec3 newCol = sampleNewCoverColor(sampleUv);\n  vec3 prevCol = samplePrevCoverColor(sampleUv);\n  vec3 coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));\n  vec4 edge = sampleEdgeColor(sampleUv);\n  float depthVal = edge.r;\n  float edgeVal  = edge.g;\n  float fgMask   = edge.b;\n  float lumVal   = edge.a;\n  float maxRippleAmp = 0.0;\n  float rippleZ = 0.0;\n\n  vec3 defaultColor = mix(\nvec3(0.36, 0.28, 0.72),\nmix(vec3(0.85, 0.55, 0.95), vec3(0.45, 0.78, 0.95), aUv.x),\naUv.y\n  );\n  vColor = mix(defaultColor, coverColor, uHasCover);\n  vAlpha = 1.0;\n\n  // 律动强度的真实倍数 (放大 intensity 滑块的影响)\n  float K = uIntensity * 1.6;   // 滑块 1.0 → K=1.6, 滑块 1.6 → K=2.56\n\n  // ====================================================\n  //  Preset 0: SILK — 丝绸 (xy 平面, z 涟漪)\n  //  v7.1: 全部位移 ×2.5\n  // ====================================================\n  if (uPreset < 0.5) {\npos = position;\nrippleZ = rippleSumAt(pos.xy, maxRippleAmp);\n\nfloat midN = snoise(vec3(pos.x*1.4, pos.y*1.4, t*0.55)) * 0.6\n           + snoise(vec3(pos.x*2.8+5.0, pos.y*2.8-3.0, t*0.85)) * 0.4;\nfloat midMask = 0.55 + 0.45 * snoise(vec3(pos.x*0.4, pos.y*0.4, t*0.18));\nfloat midDisp = midN * uMid * 0.55 * midMask * K;       // 0.20 → 0.55\n\nfloat trebleJ = snoise(vec3(pos.x*6.5, pos.y*6.5, t*3.5 + aRand*4.0)) * uTreble * 0.18 * K;  // 0.06→0.18\nfloat bassBreath = snoise(vec3(pos.x*0.35, pos.y*0.35, t*0.4)) * uBass * 0.42 * K;          // 0.14→0.42\n\n// AI 深度: 显著强化 (0.85 → 1.4)\nfloat depthZ = (depthVal - 0.5) * uAiBoost * uDepth * 1.40 * uHasDepth;\n\npos.z = rippleZ * 1.30 + midDisp + trebleJ + bassBreath + depthZ;\n  }\n\n  // ====================================================\n  //  Preset 1: TUNNEL — 隧道 + 自旋\n  // ====================================================\n  else if (uPreset < 1.5) {\n// v7.1: 整体自旋 — 整管缓慢绕 Z 轴\nfloat spin = t * 0.12;\nfloat angle = aUv.x * 2.0 * PI + spin;\nfloat flow = aUv.y - t * 0.08 * (1.0 + uBass * 0.55);\nflow = fract(flow);\nfloat zPos = (flow - 0.5) * 9.0;\nfloat baseR = 2.0 - uBass * 0.28 * K;                  // bass 收缩更明显\nfloat ripG  = sin(angle * 5.0 + zPos * 1.4 + t * 2.2) * 0.10 * (uMid + uTreble) * K;   // 0.04→0.10\nfloat r = baseR + ripG;\npos.x = cos(angle) * r;\npos.y = sin(angle) * r;\npos.z = zPos;\n\nsampleUv = vec2(aUv.x, flow);\nsampleUv = safeCoverUv(sampleUv);\nnewCol = sampleNewCoverColor(sampleUv);\nprevCol = samplePrevCoverColor(sampleUv);\ncoverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));\nvColor = mix(defaultColor, coverColor, uHasCover);\n\nfloat depthFade = smoothstep(-4.5, 4.5, zPos);\nvColor *= 0.4 + depthFade * 0.7;\n  }\n\n  // ====================================================\n  //  Preset 2: ORBIT — 星球 (保留自转)\n  //  v7.1: 律动幅度加大\n  // ====================================================\n  else if (uPreset < 2.5) {\nfloat theta = aUv.x * 2.0 * PI;\nfloat phi   = (aUv.y - 0.5) * PI;\nfloat baseR = 2.2;\nfloat trebFlare = snoise(vec3(theta * 1.5, phi * 1.5, t * 0.7)) * uTreble * 0.85 * K;   // 0.40→0.85\nfloat bassExpand = uBass * 0.35 * K;                                                      // 0.18→0.35\nfloat r = baseR * (1.0 + bassExpand) + trebFlare;\n\npos.x = r * cos(phi) * cos(theta);\npos.y = r * sin(phi);\npos.z = r * cos(phi) * sin(theta);\n\nfloat yaw = t * 0.18;\nfloat cy = cos(yaw), sy = sin(yaw);\npos.xz = mat2(cy, -sy, sy, cy) * pos.xz;\n  }\n\n  // ====================================================\n  //  Preset 3: VOID — 虚空 (无粒子, 适合自定义背景)\n  // ====================================================\n  else if (uPreset < 3.5) {\npos = vec3((aUv.x - 0.5) * 0.01, (aUv.y - 0.5) * 0.01, -90.0);\nvAlpha = 0.0;\nvColor = vec3(0.0);\nmaxRippleAmp = 0.0;\n  }\n\n  // ====================================================\n  //  Preset 4: VINYL RECORD\n  //  A real record layout: circular album cover in the center, black vinyl\n  //  grooves outside, and a complete white particle rim.\n  // ====================================================\n  else if (uPreset < 4.5) {\nfloat bassDrive = smoothstep(0.08, 0.78, uBass + uBeat * 0.82);\nfloat highDrive = smoothstep(0.05, 0.46, uTreble);\nfloat hiResGuard = smoothstep(1.08, 1.55, uCoverRes);\nfloat edgeGuard = mix(1.0, 0.38, hiResGuard);\nfloat depthGuard = mix(1.0, 0.44, hiResGuard);\nfloat grooveGuard = mix(1.0, 0.48, hiResGuard);\nfloat beatGuard = mix(1.0, 0.36, hiResGuard);\n\nvec2 p = (aUv - 0.5) * 5.12;\nfloat spin = uVinylSpin;\nfloat cs = cos(spin), sn = sin(spin);\nvec2 rp = mat2(cs, -sn, sn, cs) * p;\nfloat d = length(p);\nfloat angle0 = atan(p.y, p.x);\nfloat recordR = 2.46;\nfloat coverR = 1.18;\nfloat recordAlpha = 1.0 - smoothstep(recordR - 0.02, recordR + 0.05, d);\nfloat coverMask = 1.0 - smoothstep(coverR - 0.012, coverR + 0.018, d);\nfloat border = exp(-pow((d - coverR) / 0.064, 2.0)) * edgeGuard;\nfloat outerRim = exp(-pow((d - (recordR - 0.050)) / 0.055, 2.0)) * edgeGuard;\nfloat vinylN = clamp((d - coverR) / max(0.001, recordR - coverR), 0.0, 1.0);\n\npos = vec3(rp * (1.0 + bassDrive * 0.012 * beatGuard + uBeat * 0.026 * beatGuard), 0.0);\nvAlpha = recordAlpha;\n\nif (coverMask > 0.02) {\n  vec2 coverUv = p / (coverR * 2.0) + 0.5;\n  newCol = sampleNewCoverColor(coverUv);\n  prevCol = samplePrevCoverColor(coverUv);\n  coverColor = mix(prevCol, newCol, clamp(uColorMixT, 0.0, 1.0));\n  if (hiResGuard > 0.001) {\n    vec2 sx = vec2(0.0026, 0.0);\n    vec2 sy = vec2(0.0, 0.0026);\n    vec3 softNew = (sampleNewCoverColor(coverUv + sx) + sampleNewCoverColor(coverUv - sx) + sampleNewCoverColor(coverUv + sy) + sampleNewCoverColor(coverUv - sy)) * 0.25;\n    vec3 softPrev = (samplePrevCoverColor(coverUv + sx) + samplePrevCoverColor(coverUv - sx) + samplePrevCoverColor(coverUv + sy) + samplePrevCoverColor(coverUv - sy)) * 0.25;\n    coverColor = mix(coverColor, mix(softPrev, softNew, clamp(uColorMixT, 0.0, 1.0)), hiResGuard * 0.42);\n  }\n  vColor = mix(defaultColor, coverColor, uHasCover);\n  float coverShade = 1.02 + 0.10 * (1.0 - smoothstep(0.0, coverR, d));\n  vColor *= coverShade;\n  vColor = mix(vColor, vec3(1.0), border * 0.54);\n  pos.z = 0.040 + border * 0.026 * depthGuard + uBeat * 0.018 * beatGuard;\n  maxRippleAmp = max(maxRippleAmp, border * 0.30 + bassDrive * 0.075 * beatGuard + uBeat * 0.075 * beatGuard);\n} else {\n  float groove = 0.5 + 0.5 * sin((d - coverR) * mix(98.0, 58.0, hiResGuard));\n  float fineGroove = 0.5 + 0.5 * sin((d - coverR) * mix(170.0, 92.0, hiResGuard) + aRand * 3.0);\n  float tick = smoothstep(0.82, 0.995, hash11(floor((angle0 + PI) * 38.0) + floor(d * 72.0) * 2.1));\n  vec3 vinyl = vec3(0.052, 0.054, 0.058) + vec3(0.052 * grooveGuard) * groove + vec3(0.026 * grooveGuard) * fineGroove;\n  vinyl = mix(vinyl, coverColor * 0.32, 0.18 * (1.0 - vinylN));\n  float whiteRing = max(border * 0.92, outerRim * 0.26);\n  vColor = mix(vinyl, vec3(0.92, 0.94, 0.94), whiteRing);\n  vColor = mix(vColor, vec3(1.0), tick * highDrive * (0.06 + border * 0.12) * grooveGuard);\n  pos.z = groove * 0.010 * grooveGuard + border * 0.024 * depthGuard + bassDrive * vinylN * 0.016 * K * beatGuard + tick * highDrive * 0.010 * grooveGuard;\n  maxRippleAmp = max(maxRippleAmp, border * 0.32 + outerRim * 0.12 + bassDrive * vinylN * 0.11 * beatGuard + tick * highDrive * 0.10 * grooveGuard + uBeat * vinylN * 0.08 * beatGuard);\n}\n  }\n\n  // ====================================================\n  //  Preset 5: WALLPAPER PULSE\n  //  Layered music-particle wallpaper: aurora ribbons, depth sparks,\n  //  and cover-colored audio flow.\n  // ====================================================\n  else {\nfloat bassGlow = smoothstep(0.07, 0.78, uBass) * 0.34 + uBeat * 0.014;\nfloat midGlow = smoothstep(0.07, 0.62, uMid) * 0.42;\nfloat highGlow = smoothstep(0.04, 0.46, uTreble) * 0.46;\nfloat lane = aUv.y;\nfloat transition = clamp(uBurstAmt, 0.0, 1.0);\n\nif (lane < 0.80) {\n  float laneWarp = snoise(vec3(aUv.x * 0.42, lane * 1.7, t * 0.026)) * 0.11 + (hash11(aRand * 73.1) - 0.5) * 0.045;\n  float warpedLane = clamp(lane + laneWarp, 0.0, 0.80);\n  float bandCoord = warpedLane / 0.80 * 5.65 + snoise(vec3(aUv.x * 0.82, lane * 2.25, t * 0.032)) * 0.62;\n  float band = floor(bandCoord);\n  float local = fract(bandCoord + hash11(band * 9.13 + aRand * 2.4) * 0.18);\n  float bandN = clamp((band + 0.5) / 5.65, 0.0, 1.0);\n  float seed = hash11(band * 19.17 + aRand * 31.0);\n  float flow = fract(aUv.x + t * (0.0034 + bandN * 0.0038 + seed * 0.0022) + seed * 0.53);\n  float arc = (flow - 0.5) * PI * (1.35 + bandN * 0.72 + seed * 0.24);\n  float armCurve = sin(arc + bandN * 2.2 + seed * 5.3);\n  float spiralRadius = 9.2 + bandN * 11.8 + seed * 6.0 + local * 2.9;\n  float x = cos(arc * 0.72 + bandN * 0.92 + seed * 1.3) * spiralRadius + (flow - 0.5) * (13.5 + bandN * 9.5);\n  float ribbonPhase = flow * PI * 2.0 * (0.55 + bandN * 0.24 + seed * 0.10) + t * (0.010 + bandN * 0.007) + seed * 5.7;\n  float broadWave = sin(ribbonPhase) * 0.92;\n  float fineWave = sin(ribbonPhase * (1.36 + seed * 0.62) - t * 0.044 + seed * 5.0) * 0.045;\n  float yBase = (bandN - 0.5) * 13.2 + armCurve * (2.3 + bandN * 1.6) + (seed - 0.5) * 1.85 + snoise(vec3(bandN * 2.0, flow * 0.62, seed)) * 0.92;\n  float ridgeCenter = 0.43 + (seed - 0.5) * 0.18;\n  float ridge = exp(-pow((local - ridgeCenter) / (0.25 + seed * 0.04), 2.0));\n  float softMask = smoothstep(0.010, 0.12, lane) * (1.0 - smoothstep(0.72, 0.81, lane));\n  float ribbonNoise = snoise(vec3(flow * 1.18 + seed, bandN * 2.0, t * 0.018)) * 0.74;\n  float zLayer = mix(-23.5, 15.5, bandN) + (seed - 0.5) * 6.0;\n\n  pos.x = x + ribbonNoise * 1.40 + sin(t * 0.012 + seed * 8.0) * 0.22;\n  pos.y = yBase + broadWave + fineWave + (local - 0.5) * (0.58 + ridge * 0.14);\n  pos.z = zLayer + broadWave * 1.35 + ribbonNoise * 1.85;\n\n  float pulseLine = 0.5 + 0.5 * sin(ribbonPhase * (1.7 + seed * 0.9) - t * 0.32 + seed * 6.0);\n  vec3 aurora = mix(vec3(0.52, 0.86, 1.0), vec3(0.70, 0.58, 1.0), bandN);\n  aurora = mix(aurora, vec3(0.96, 0.98, 0.92), bassGlow * 0.05);\n  vAlpha = (0.18 + ridge * 0.78 + pulseLine * highGlow * 0.035 + bassGlow * 0.025) * softMask * (0.96 + transition * 0.02);\n  vColor = mix(coverColor, aurora, 0.62 + ridge * 0.22) * (0.76 + ridge * 0.86 + pulseLine * highGlow * 0.05 + bassGlow * 0.04);\n  maxRippleAmp = max(maxRippleAmp, ridge * (0.12 + midGlow * 0.05) + pulseLine * highGlow * 0.045 + bassGlow * 0.030);\n} else {\n  float q = (lane - 0.80) / 0.20;\n  float seed = hash11(aRand * 917.0 + floor(q * 130.0));\n  float depth = mix(-32.0, 18.0, seed);\n  float drift = fract(aUv.x + t * (0.0014 + seed * 0.0048) + seed * 0.63);\n  float cluster = snoise(vec3(seed * 2.0, q * 3.2, t * 0.007));\n  float x = (drift - 0.5) * (45.0 + seed * 22.0) + cluster * 3.4;\n  float y = (hash11(aRand * 331.0 + seed * 5.0) - 0.5) * 22.0 + sin(t * (0.018 + seed * 0.028) + seed * 7.0) * 0.86;\n  float z = depth + sin(t * (0.020 + seed * 0.032) + aRand * 8.0) * 1.05;\n  float twinkle = pow(0.5 + 0.5 * sin(t * (0.24 + seed * 0.42) + aRand * 17.0), 5.0);\n  float dust = smoothstep(0.22, 0.98, hash11(aRand * 661.0 + floor(q * 160.0)));\n\n  pos = vec3(x, y, z);\n  vAlpha = dust * (0.16 + twinkle * 0.46 + highGlow * 0.025 + bassGlow * 0.018) * (1.0 - q * 0.06);\n  vColor = mix(coverColor, vec3(0.92, 0.97, 1.0), 0.62 + twinkle * 0.14) * (0.72 + twinkle * 0.62 + bassGlow * 0.025);\n  maxRippleAmp = max(maxRippleAmp, twinkle * highGlow * 0.055 + dust * bassGlow * 0.030);\n}\n\nif (transition > 0.001) {\n  float bloom = smoothstep(0.0, 1.0, transition);\n  vec2 burstVec = pos.xy + vec2(hash11(aRand * 31.0) - 0.5, hash11(aRand * 47.0) - 0.5) * 0.75;\n  vec2 burstDir = burstVec / max(length(burstVec), 0.001);\n  pos.xy += burstDir * bloom * 0.026;\n  pos.xy += vec2(snoise(vec3(aRand, t * 0.014, 1.0)), snoise(vec3(aRand, t * 0.014, 5.0))) * bloom * 0.06;\n  pos.xy *= 1.0 + bloom * 0.014;\n  pos.z += (hash11(aRand * 123.0) - 0.5) * bloom * 0.18;\n  vAlpha *= 0.86 + bloom * 0.22;\n  maxRippleAmp = max(maxRippleAmp, bloom * 0.10);\n}\n  }\n\n  // ====================================================\n  //  鼠标交互 (仅 SILK)\n  // ====================================================\n  if (uMouseActive > 0.5 && uPreset < 0.5) {\nfloat mdx = pos.x - uMouseXY.x;\nfloat mdy = pos.y - uMouseXY.y;\nfloat md = sqrt(mdx*mdx + mdy*mdy);\nif (md < 1.0) {\n  float push = (1.0 - md) * (1.0 - md);\n  pos.z += push * 0.55;\n}\n  }\n\n  // ====================================================\n  //  v8 手势遮挡 — uHandActive 是 0..1 平滑过渡, 大半径推开\n  // ====================================================\n  if (uHandActive > 0.01) {\nfloat hdx = pos.x - uHandXY.x;\nfloat hdy = pos.y - uHandXY.y;\nfloat hd = sqrt(hdx*hdx + hdy*hdy);\nfloat rad = 1.55;\nif (hd < rad) {\n  float push = (rad - hd) / rad;\n  push = push * push * uHandActive;\n  pos.z += push * 1.10;\n  vec2 outDir = vec2(hdx, hdy) / max(0.001, hd);\n  pos.xy += outDir * push * 0.28;\n}\n  }\n  if (uGestureGrip > 0.001) {\nfloat grip = clamp(uGestureGrip, 0.0, 1.0);\nfloat gripWave = 0.5 + 0.5 * sin(uTime * 2.2 + aRand * 6.2831);\npos.xy *= mix(1.0, 0.66 + gripWave * 0.035, grip);\npos.z += grip * (0.18 + uBass * 0.22 + gripWave * 0.10);\n  }\n\n  // ====================================================\n  //  通用: 离散感 / 扭曲\n  // ====================================================\n  if (uScatter > 0.001) {\nvec2 jdir = vec2(cos(aRand * 6.2831), sin(aRand * 6.2831));\npos.xy += jdir * uScatter * (0.05 + uTreble * 0.10);\n  }\n  if (uTwist > 0.001 && uPreset < 0.5) {\nfloat ta = uTwist * pos.z * 0.6;\nfloat cs = cos(ta), sn = sin(ta);\npos.xy = mat2(cs, -sn, sn, cs) * pos.xy;\n  }\n\n  // 颜色\n  float vinylHiResGuard = smoothstep(1.08, 1.55, uCoverRes) * step(3.5, uPreset) * (1.0 - step(4.5, uPreset));\n  float edgeBoost = uEdgeEnabled * edgeVal * mix(1.0, 0.42, vinylHiResGuard);\n  vSourceLum = dot(max(vColor, vec3(0.0)), vec3(0.299, 0.587, 0.114));\n  float blackParticleGuard = 1.0 - smoothstep(0.025, 0.115, vSourceLum);\n  vEdgeBoost = edgeBoost * (uPreset > 3.5 ? 0.22 : 1.0) * (1.0 - blackParticleGuard);\n  vColor = pow(max(vColor, vec3(0.0)), vec3(1.0 / max(0.35, uColorBoost)));\n  float edgeColorMix = edgeBoost * (uPreset > 3.5 ? 0.20 : 0.50) * (1.0 - blackParticleGuard);\n  vColor = mix(vColor, vColor + vec3(0.20), edgeColorMix);\n  float tintLum = max(max(vColor.r, vColor.g), vColor.b);\n  vec3 tintedColor = uTintColor * max(0.24, tintLum * 1.12);\n  vColor = mix(vColor, tintedColor, clamp(uTintStrength, 0.0, 1.0) * (1.0 - blackParticleGuard));\n\n  vBright = 0.82 + maxRippleAmp * 0.55 + uBass * 0.10 + edgeBoost * 0.30 + uEnergy * 0.05 + uBurstAmt * 0.40;\n  if (uPreset > 4.5) {\nvBright = 0.94 + maxRippleAmp * 0.34 + uBass * 0.020 + uEnergy * 0.026 + uBurstAmt * 0.025;\n  } else if (uPreset > 3.5) {\nvBright = 0.94 + maxRippleAmp * 0.64 + uBass * 0.08 + edgeBoost * 0.12 + uEnergy * 0.05 + uBeat * 0.16 + uBurstAmt * 0.16;\n  }\n  vRipple = clamp(maxRippleAmp * 1.5, 0.0, 1.0);\n\n  if (uHasDepth > 0.5 && uPreset < 0.5) {\nfloat bgMul = mix(1.0, 0.55, uBgFade * (1.0 - fgMask));\nvBright *= bgMul;\n  }\n  vBright += uGestureGrip * 0.22;\n  float loadingMistSize = 1.0;\n\n  // 加载形态: 雾状微尘流，避免廉价旋转圆环\n  if (uLoading > 0.001) {\nfloat mistSeed = hash11(aRand * 931.7);\nfloat mistLayer = floor(mistSeed * 4.0);\nfloat layerN = (mistLayer + 0.5) / 4.0;\nfloat mistAngle = aRand * 6.2831 + uTime * (0.16 + mistSeed * 0.18) + snoise(vec3(aRand * 2.1, uTime * 0.24, 2.0)) * 1.85;\nfloat mistR = mix(1.35, 3.15, sqrt(hash11(aRand * 127.3))) * (1.0 + sin(uTime * 0.42 + aRand * 7.0) * 0.13);\nvec2 mistCurl = vec2(\n  snoise(vec3(aRand * 4.1, uTime * 0.32, 3.0)),\n  snoise(vec3(aRand * 4.7, uTime * 0.30, 8.0))\n);\nfloat mistBreath = 0.5 + 0.5 * sin(uTime * (0.82 + mistSeed * 0.55) + aRand * 17.0);\nfloat mistRibbon = sin(mistAngle * (1.35 + layerN * 0.55) + uTime * 0.34 + mistSeed * 4.0);\nfloat glowPick = smoothstep(0.88, 0.997, hash11(aRand * 1501.0 + mistLayer * 17.0));\nfloat dustPick = 0.34 + glowPick * 0.66;\nvec3 mistPos = vec3(\n  cos(mistAngle) * mistR * (1.24 + mistCurl.x * 0.16) + mistCurl.x * 0.72,\n  sin(mistAngle * 0.82 + mistRibbon * 0.25) * mistR * (0.56 + layerN * 0.10) + mistCurl.y * 0.62,\n  (layerN - 0.5) * 4.85 + mistCurl.x * 0.56 + mistBreath * 0.36 + mistRibbon * 0.24\n);\nvec3 mistCol = mix(vec3(0.62, 0.86, 0.84), vec3(0.36, 0.46, 0.78), mistSeed);\nmistCol = mix(mistCol, vec3(0.94, 1.0, 0.97), glowPick * (0.45 + mistBreath * 0.35));\nvColor = mix(vColor, mistCol, uLoading * 0.78);\nvBright = mix(vBright, 0.20 + mistBreath * 0.18 + abs(mistCurl.x) * 0.06 + glowPick * (0.72 + abs(mistRibbon) * 0.24), uLoading);\nvAlpha = mix(vAlpha, 0.08 + mistBreath * 0.11 + dustPick * 0.11 + glowPick * 0.30, uLoading);\npos = mix(pos, mistPos, uLoading);\nloadingMistSize = 1.26 + mistBreath * 0.24 + abs(mistRibbon) * 0.14 + glowPick * 0.78;\n  }\n\n  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);\n  float depthSize = 36.0 / max(0.5, -mvPos.z);\n  float audioBoost = 1.0 + maxRippleAmp * 0.7 + edgeBoost * 0.55 + uBeat * 0.30 + uBurstAmt * 0.5;\n  float sz = clamp(depthSize * audioBoost, 1.05, 4.95);\n  if (uPreset > 4.5) {\nfloat flowDrive = uBass * 0.070 + uMid * 0.046 + uTreble * 0.060 + uBurstAmt * 0.090 + uBeat * 0.055;\nsz = clamp(depthSize * (1.05 + flowDrive), 1.00, 5.45);\n  } else if (uPreset > 3.5) {\nfloat ringDrive = uBass * 0.30 + uMid * 0.18 + uTreble * 0.22 + uBeat * 0.30;\nsz = clamp(depthSize * (0.90 + ringDrive * 0.62), 1.05, 3.90);\n  }\n  // 加载态下粒子稍大\n  sz = mix(sz, sz * loadingMistSize, uLoading);\n  gl_PointSize = sz * uPixel * uPointScale;\n  gl_Position = projectionMatrix * mvPos;\n}\n";
  const PARTICLE_FRAGMENT_SHADER = "\nprecision highp float;\nuniform sampler2D uDotTex;\nuniform float uAlpha, uPreset, uParticleDim;\nvarying vec3 vColor;\nvarying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;\n\nvoid main(){\n  vec4 tex = texture2D(uDotTex, gl_PointCoord);\n  if (tex.a < 0.02) discard;\n  vec3 col = vColor * vBright;\n  col = mix(col, col * 1.3 + vec3(0.05), vEdgeBoost * 0.35);\n  col = mix(col, col * 1.2, vRipple * 0.4);\n  float keepBlack = 1.0 - smoothstep(0.025, 0.115, vSourceLum);\n  float nonBlack = 1.0 - keepBlack;\n  float dotDist = length(gl_PointCoord - vec2(0.5)) * 2.0;\n  float readableRim = smoothstep(0.44, 0.94, dotDist) * (1.0 - smoothstep(0.94, 1.08, dotDist)) * tex.a;\n  float outLum = dot(col, vec3(0.299, 0.587, 0.114));\n  float lightParticle = smoothstep(0.50, 0.82, outLum) * nonBlack;\n  float darkParticle = (1.0 - smoothstep(0.20, 0.50, outLum)) * nonBlack;\n  col = mix(col, vec3(0.0), readableRim * lightParticle * 0.38);\n  col = mix(col, vec3(1.0), readableRim * darkParticle * 0.20);\n  col = clamp(col, vec3(0.0), vec3(1.6));\n  gl_FragColor = vec4(col, tex.a * uAlpha * uParticleDim * vAlpha);\n}\n";
  const BACKGROUND_VERTEX_SHADER = "\nprecision highp float;\nattribute float aSeed, aLane, aDepthSeed;\nuniform float uTime, uBass, uTreble, uBeat, uEnergy, uPixel, uPointScale, uAlpha, uParticleDim;\nuniform vec3 uTintColor;\nvarying vec3 vColor;\nvarying float vAlpha, vTwinkle;\n\nfloat hash11(float p){ return fract(sin(p * 127.1) * 43758.5453123); }\n\nvoid main(){\n  float band = floor(aLane * 6.0);\n  float local = fract(aLane * 6.0);\n  float bandN = (band + 0.5) / 6.0;\n  float seed = aSeed + band * 19.17;\n  float flow = fract(hash11(seed * 2.13) + uTime * (0.0022 + bandN * 0.0028 + hash11(seed * 5.1) * 0.0034));\n  float arc = (flow - 0.5) * 6.2831853 * (0.68 + bandN * 0.46) + bandN * 2.4 + hash11(seed) * 6.2831853;\n  float wave = sin(arc * (1.18 + bandN * 0.28) + uTime * (0.014 + bandN * 0.012) + seed * 0.07);\n  float radius = 7.2 + bandN * 15.8 + hash11(seed * 3.7) * 6.2 + local * 1.8;\n  vec3 pos;\n  pos.x = cos(arc * 0.76 + bandN * 0.84) * radius + (flow - 0.5) * (18.0 + bandN * 14.0);\n  pos.y = (bandN - 0.5) * 13.2 + wave * (1.5 + bandN * 1.4) + (local - 0.5) * 1.2;\n  pos.z = mix(-31.0, -4.8, aDepthSeed) + wave * 1.2 + sin(uTime * (0.018 + hash11(seed) * 0.032) + seed) * 1.0;\n\n  float twinkle = pow(0.5 + 0.5 * sin(uTime * (0.22 + hash11(seed * 4.0) * 0.44) + seed * 9.0), 5.0);\n  float ridge = exp(-pow((local - (0.42 + hash11(seed * 6.0) * 0.16)) / (0.22 + hash11(seed * 7.0) * 0.10), 2.0));\n  float dust = smoothstep(0.20, 0.98, hash11(seed * 8.0 + band));\n  vec3 cool = mix(vec3(0.34, 0.76, 1.0), vec3(0.60, 0.44, 1.0), bandN);\n  vec3 warm = vec3(1.0, 0.78, 0.58);\n  vec3 tint = max(uTintColor, vec3(0.08));\n  vColor = mix(cool, warm, ridge * 0.35 + uBass * 0.06);\n  vColor = mix(vColor, tint, 0.22);\n  vTwinkle = twinkle;\n  vAlpha = uAlpha * uParticleDim * dust * (0.10 + ridge * 0.52 + twinkle * 0.32 + uBeat * 0.05) * (0.88 + uEnergy * 0.18);\n\n  vec4 mv = modelViewMatrix * vec4(pos, 1.0);\n  float depthSize = 30.0 / max(0.65, -mv.z);\n  float size = 1.10 + ridge * 2.40 + twinkle * 2.80 + uTreble * 0.80 + uBeat * 0.50;\n  gl_PointSize = clamp(size * depthSize * uPixel * uPointScale, 0.75, 5.60);\n  gl_Position = projectionMatrix * mv;\n}\n";
  const BACKGROUND_FRAGMENT_SHADER = "\nprecision highp float;\nuniform sampler2D uDotTex;\nvarying vec3 vColor;\nvarying float vAlpha, vTwinkle;\n\nvoid main(){\n  vec4 tex = texture2D(uDotTex, gl_PointCoord);\n  if (tex.a < 0.02) discard;\n  vec3 col = clamp(vColor * (0.66 + vTwinkle * 0.72), vec3(0.0), vec3(1.45));\n  gl_FragColor = vec4(col, tex.a * vAlpha);\n}\n";
  const LYRIC_VERTEX_SHADER = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  const LYRIC_FRAGMENT_SHADER = "precision highp float;\nuniform sampler2D uMap;\nuniform float uTime,uProgress,uTextMin,uTextMax,uOpacity,uFeather,uSolar,uSweep,uShimmer,uGlitch,uGlitchSlice,uGlitchChroma,uGlitchRate,uGlitchSeed,uGlitchBurst,uEdgeBoost,uActiveMix;\nuniform vec3 uBaseColor,uHiColor,uGlowColor,uSolarColor;\nvarying vec2 vUv;\nfloat hash(float n){ return fract(sin(n) * 43758.5453123); }\nfloat hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }\nvoid main(){\n  vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);\n  float sliceRows = mix(16.0, 38.0, clamp(uGlitchSlice / 1.4, 0.0, 1.0));\n  float row = floor((uv.y + hash(uGlitchSeed) * 0.035) * sliceRows);\n  float timeSlot = floor(uTime * mix(7.0, 24.0, clamp(uGlitchRate / 2.2, 0.0, 1.0)) + hash(uGlitchSeed * 1.37) * 5.0);\n  float rowRnd = hash2(vec2(row + uGlitchSeed, timeSlot));\n  float phaseRnd = hash2(vec2(timeSlot + uGlitchSeed * 0.71, row * 3.17));\n  float glitchGate = smoothstep(0.74, 0.99, rowRnd + uGlitchBurst * 0.28) * step(0.001, uGlitch);\n  float glitchDir = hash2(vec2(row * 5.11, timeSlot + uGlitchSeed)) < 0.5 ? -1.0 : 1.0;\n  float micro = hash2(vec2(floor(uv.x * 19.0) + row, timeSlot * 1.31 + uGlitchSeed));\n  float glitchWave = (phaseRnd * 2.0 - 1.0) * (0.55 + micro * 0.95);\n  float glitchWidth = (0.0020 + rowRnd * rowRnd * 0.0085) * (0.55 + uGlitchBurst * 1.85);\n  vec2 sampleUv = uv + vec2(glitchGate * glitchDir * glitchWave * uGlitch * uGlitchSlice * glitchWidth, 0.0);\n  float mask = texture2D(uMap, sampleUv).a;\n  if(mask < 0.01) discard;\n  float activeMix = clamp(uActiveMix, 0.0, 1.0);\n  float denom = max(0.001, uTextMax - uTextMin);\n  float p = clamp((uv.x - uTextMin) / denom, 0.0, 1.0);\n  float filled = (1.0 - smoothstep(uProgress, uProgress + uFeather, p)) * activeMix;\n  float edge = (1.0 - smoothstep(0.0, uFeather * 2.8, abs(p - uProgress))) * activeMix;\n  float sweepPhase = fract(uTime * (0.28 + uSweep * 0.10));\n  float sweepLine = (1.0 - smoothstep(0.0, 0.080, abs((uv.x + uv.y * 0.42) - (sweepPhase * 1.42 - 0.18)))) * activeMix;\n  float fineLine = pow(max(0.0, sin((uv.x - uv.y * 0.18 + uTime * 0.82) * 42.0)), 24.0) * uShimmer * activeMix;\n  float chromaOffset = (0.0028 + phaseRnd * 0.0048 + uGlitchBurst * 0.0038) * uGlitch * uGlitchChroma;\n  float chromaR = texture2D(uMap, sampleUv + vec2(chromaOffset * glitchDir, 0.0)).a;\n  float chromaB = texture2D(uMap, sampleUv - vec2(chromaOffset * glitchDir, 0.0)).a;\n  vec3 color = mix(uBaseColor, uHiColor, filled * 0.88);\n  color += uGlowColor * edge * 0.14 * uEdgeBoost;\n  color += uSolarColor * sweepLine * uSweep * (0.12 + filled * 0.30);\n  color += uGlowColor * fineLine * (0.08 + filled * 0.18);\n  color += vec3(chromaR, mask * 0.18, chromaB) * glitchGate * uGlitch * uGlitchChroma * activeMix * (0.20 + uGlitchBurst * 0.22);\n  vec3 solar = uSolarColor;\n  color = mix(color, color + solar * 0.34, uSolar * activeMix * (0.25 + filled * 0.45));\n  color += solar * edge * uSolar * 0.22;\n  float lum = dot(color, vec3(0.299, 0.587, 0.114));\n  color += vec3(max(0.0, 0.30 - lum));\n  float alpha = max(mask, max(chromaR, chromaB) * glitchGate * uGlitch * (0.30 + uGlitchBurst * 0.32));\n  gl_FragColor = vec4(color, alpha * uOpacity);\n}";
  /*
   * Clean-room preset 9: 声痕 / Sonic Imprint.
   * This branch is newly authored for GEELY DESKTOP. It does not use or derive
   * from Mineradio preset 7/8 code, shaders, assets, geometry, or equations.
   * Presets 0-5 remain byte-for-byte shader branches in the source constant.
   */
  const IMPRINT_VERTEX_SHADER = PARTICLE_VERTEX_SHADER
    .replace(
      "uniform float uTintStrength;\n",
      "uniform float uTintStrength;\n" +
        "uniform float uImprintPressure, uImprintFold, uImprintEdge, uImprintKick, uImprintDetail;\n" +
        "uniform vec4 uImprintEcho0, uImprintEcho1, uImprintEcho2, uImprintEcho3;\n" +
        "uniform vec4 uLyricSafe;\nuniform float uLyricAvoid;\n"
    )
    .replace("attribute float aRand;\n", "attribute float aRand;\nattribute float aImprintSeed;\n")
    .replace(
      "varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;\n",
      "varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum, vLyricAvoid;\n"
    )
    .replace(
      "void main(){\n",
      "float imprintEcho(vec2 point, vec4 echoData){\n" +
        "  float age=max(0.0,echoData.z);\n" +
        "  float life=1.0-smoothstep(1.75,3.25,age);\n" +
        "  float radius=0.22+age*1.28;\n" +
        "  float width=0.085+age*0.030;\n" +
        "  float ridge=exp(-pow((distance(point,echoData.xy)-radius)/width,2.0));\n" +
        "  return ridge*echoData.w*life;\n" +
        "}\n\nvoid main(){\n"
    )
    .replace("  else {\nfloat bassGlow", "  else if (uPreset < 5.5) {\nfloat bassGlow")
    .replace(
      "  // ====================================================\n  //  鼠标交互 (仅 SILK)",
      "  // ====================================================\n" +
        "  //  Preset 9: SONIC IMPRINT — original clean-room membrane\n" +
        "  // ====================================================\n" +
        "  else if (uPreset > 8.5 && uPreset < 9.5) {\n" +
        "vec2 membraneP=(aUv-0.5)*vec2(8.8,6.8);\n" +
        "vec2 weightedP=membraneP-vec2(-0.62,0.30);\n" +
        "float radial=length(weightedP/vec2(4.25,3.05));\n" +
        "float inside=1.0-smoothstep(0.92,1.015,radial);\n" +
        "float body=pow(max(0.0,1.0-radial),1.45);\n" +
        "float eccentricWeight=0.58+0.42*smoothstep(-3.4,2.8,membraneP.x);\n" +
        "float staticGrain=(aImprintSeed-0.5)*0.035*inside;\n" +
        "float sag=-0.24*body*eccentricWeight;\n" +
        "float pressure=(uImprintPressure*0.82+uImprintKick*0.18)*pow(body,0.72);\n" +
        "float polar=atan(weightedP.y,weightedP.x);\n" +
        "float fold=sin(radial*10.7-polar*2.3+t*0.55+aImprintSeed*1.2)*uImprintFold*0.16;\n" +
        "fold*=smoothstep(0.10,0.78,radial)*(1.0-smoothstep(0.82,1.0,radial));\n" +
        "float detail=clamp(uImprintDetail,0.0,1.0);\n" +
        "float rim=exp(-pow((radial-0.955)/0.032,2.0))*inside;\n" +
        "float echoPrimary=imprintEcho(membraneP,uImprintEcho0)+imprintEcho(membraneP,uImprintEcho1);\n" +
        "float echoFine=(imprintEcho(membraneP,uImprintEcho2)+imprintEcho(membraneP,uImprintEcho3))*detail;\n" +
        "float echoField=echoPrimary+echoFine;\n" +
        "float edgeBand=smoothstep(0.64,0.82,radial)*(1.0-smoothstep(0.91,1.01,radial));\n" +
        "float edgeFleck=(0.5+0.5*sin(aImprintSeed*83.0+t*2.7))*uImprintEdge*edgeBand*detail;\n" +
        "float displacement=(sag+pressure+fold+echoField*0.72+edgeFleck*0.09+staticGrain*0.20*detail)*inside;\n" +
        "pos=vec3(membraneP,displacement);\n" +
        "float contour=pow(0.5+0.5*cos((displacement+radial*0.075)*54.0),10.0);\n" +
        "float fineContour=pow(0.5+0.5*cos((radial*0.19-displacement)*83.0+polar*1.7),16.0)*detail;\n" +
        "float echoInk=smoothstep(0.05,0.42,echoField);\n" +
        "vec3 source=mix(defaultColor,coverColor,uHasCover*0.74);\n" +
        "vec3 cool=mix(vec3(0.055,0.11,0.16),max(uTintColor,vec3(0.12)),0.70);\n" +
        "vColor=mix(source,cool,0.58);\n" +
        "vColor=mix(vColor,vec3(0.72,0.91,1.0),clamp(contour*0.46+fineContour*0.14+echoInk*0.34+rim*0.24+edgeFleck*0.12,0.0,0.82));\n" +
        "vAlpha=max(rim*0.62,inside*(0.16+contour*0.43+fineContour*0.12+echoInk*0.27+edgeFleck*0.12));\n" +
        "maxRippleAmp=max(echoField,pressure*0.52+edgeFleck*0.24);\n" +
        "  } else {\n" +
        "pos=vec3(0.0,0.0,-90.0); vAlpha=0.0; vColor=vec3(0.0);\n" +
        "  }\n\n" +
        "  // ====================================================\n  //  鼠标交互 (仅 SILK)"
    )
    .replace(
      "  if (uPreset > 4.5) {\nfloat flowDrive",
      "  if (uPreset > 8.5) {\n" +
        "float membraneDrive=uImprintPressure*0.14+uImprintFold*0.10+uImprintEdge*0.08+uImprintKick*0.18;\n" +
        "sz=clamp(depthSize*(0.92+membraneDrive),0.90,4.65);\n" +
        "  } else if (uPreset > 4.5) {\nfloat flowDrive"
    )
    .replace(
      "  gl_Position = projectionMatrix * mvPos;\n}",
      "  gl_Position = projectionMatrix * mvPos;\n" +
        "  vec2 screenUv=gl_Position.xy/max(0.0001,gl_Position.w)*0.5+0.5;\n" +
        "  screenUv.y=1.0-screenUv.y;\n" +
        "  float safeX=smoothstep(uLyricSafe.x-0.035,uLyricSafe.x+0.015,screenUv.x)*(1.0-smoothstep(uLyricSafe.x+uLyricSafe.z-0.015,uLyricSafe.x+uLyricSafe.z+0.035,screenUv.x));\n" +
        "  float safeY=smoothstep(uLyricSafe.y-0.050,uLyricSafe.y+0.015,screenUv.y)*(1.0-smoothstep(uLyricSafe.y+uLyricSafe.w-0.015,uLyricSafe.y+uLyricSafe.w+0.050,screenUv.y));\n" +
        "  vLyricAvoid=safeX*safeY*uLyricAvoid*step(8.5,uPreset);\n}"
    );
  const IMPRINT_FRAGMENT_SHADER = PARTICLE_FRAGMENT_SHADER
    .replace(
      "varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum;\n",
      "varying float vBright, vRipple, vEdgeBoost, vAlpha, vSourceLum, vLyricAvoid;\n"
    )
    .replace(
      "gl_FragColor = vec4(col, tex.a * uAlpha * uParticleDim * vAlpha);",
      "gl_FragColor = vec4(col * mix(1.0,0.42,vLyricAvoid), tex.a * uAlpha * uParticleDim * vAlpha * mix(1.0,0.16,vLyricAvoid));"
    );
  const LYRIC_READABILITY_FRAGMENT_SHADER = "precision highp float;\nuniform sampler2D uMap;\nuniform vec3 uColor;\nuniform float uOpacity;\nvarying vec2 vUv;\nvoid main(){\n  vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);\n  vec4 tex = texture2D(uMap, uv);\n  gl_FragColor = vec4(uColor, tex.a * uOpacity);\n}";
  const LYRIC_WORLD_WIDTH = 6.10;
  const LYRIC_DISTANCE = 4.85;
  const LYRIC_CONTEXT_OPACITY = 0.54;
  const LYRIC_BACKGROUND_ADAPT = 0.72;
  const LYRIC_READABILITY = 0.86;
  const LYRIC_ENTER_SECONDS = 0.86;
  const LYRIC_EXIT_SECONDS = 0.76;
  const LYRIC_PROGRESS_EASE = 0.1188;
  const LYRIC_FONT_STACK = '"Noto Sans SC","PingFang SC","Microsoft YaHei",Arial,sans-serif';

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function average(values, start, end) {
    let sum = 0;
    const last = Math.min(values.length, end);
    for (let index = start; index < last; index += 1) sum += clamp(Number(values[index]) || 0, 0, 1);
    return sum / Math.max(1, last - start);
  }

  function smoothstep01(value) {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function followEnvelope(current, target, attackSeconds, releaseSeconds, dt) {
    const time = target > current ? attackSeconds : releaseSeconds;
    return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) / Math.max(0.001, time)));
  }

  function makeCanvas(width, height, fill) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D unavailable");
    if (fill) {
      context.fillStyle = fill;
      context.fillRect(0, 0, width, height);
    }
    return canvas;
  }

  function makeCanvasTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  function makeDotTexture() {
    const canvas = makeCanvas(64, 64);
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 31);
    gradient.addColorStop(0.00, "rgba(255,255,255,0.96)");
    gradient.addColorStop(0.42, "rgba(255,255,255,0.78)");
    gradient.addColorStop(0.72, "rgba(255,255,255,0.22)");
    gradient.addColorStop(1.00, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return makeCanvasTexture(canvas);
  }

function buildEdgeAndDepth(srcCanvas) {
  var W = 256, H = 256, N = W * H;
  var normalized = document.createElement('canvas');
  normalized.width = W;
  normalized.height = H;
  var sctx = normalized.getContext('2d');
  sctx.drawImage(srcCanvas, 0, 0, W, H);
  var src = sctx.getImageData(0, 0, W, H).data;
  var lum = new Float32Array(N), blur = new Float32Array(N), tmp = new Float32Array(N);
  // 1) Luminance
  for (var i = 0; i < N; i++) {
    var di = i * 4;
    lum[i] = (src[di] * 0.299 + src[di + 1] * 0.587 + src[di + 2] * 0.114) / 255;
  }
  // 2) Box blur 2 次 (深度基础)
  function blurH(s, d, r) {
    for (var y = 0; y < H; y++) {
      var sum = 0;
      for (var x = -r; x <= r; x++) sum += s[y * W + Math.max(0, Math.min(W - 1, x))];
      for (var x = 0; x < W; x++) {
        d[y * W + x] = sum / (2 * r + 1);
        var xR = Math.min(W - 1, x + r + 1), xL = Math.max(0, x - r);
        sum += s[y * W + xR] - s[y * W + xL];
      }
    }
  }
  function blurV(s, d, r) {
    for (var x = 0; x < W; x++) {
      var sum = 0;
      for (var y = -r; y <= r; y++) sum += s[Math.max(0, Math.min(H - 1, y)) * W + x];
      for (var y = 0; y < H; y++) {
        d[y * W + x] = sum / (2 * r + 1);
        var yD = Math.min(H - 1, y + r + 1), yU = Math.max(0, y - r);
        sum += s[yD * W + x] - s[yU * W + x];
      }
    }
  }
  blurH(lum, tmp, 4); blurV(tmp, blur, 4);

  // 3) Sobel 边缘 (在 blur 上做 - 减少噪声)
  var edge = new Float32Array(N);
  for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) {
    var gx = -blur[(y - 1) * W + (x - 1)] - 2 * blur[y * W + (x - 1)] - blur[(y + 1) * W + (x - 1)]
      + blur[(y - 1) * W + (x + 1)] + 2 * blur[y * W + (x + 1)] + blur[(y + 1) * W + (x + 1)];
    var gy = -blur[(y - 1) * W + (x - 1)] - 2 * blur[(y - 1) * W + x] - blur[(y - 1) * W + (x + 1)]
      + blur[(y + 1) * W + (x - 1)] + 2 * blur[(y + 1) * W + x] + blur[(y + 1) * W + (x + 1)];
    edge[y * W + x] = Math.min(1.0, Math.sqrt(gx * gx + gy * gy) * 1.4);
  }
  // 4) 启发式深度:亮度 + 中心 mask + 边缘累积
  var depth = new Float32Array(N);
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var i = y * W + x;
    var cx = (x / (W - 1) - 0.5) * 2.0;
    var cy = (y / (H - 1) - 0.5) * 2.0;
    var rr = Math.sqrt(cx * cx + cy * cy);
    var centerBias = 1.0 - Math.min(1, rr * 0.75);
    var bright = blur[i];
    depth[i] = Math.min(1.0, bright * 0.45 + centerBias * 0.55);
  }
  // 5) fg-mask: 中心 + 高对比区
  var fg = new Float32Array(N);
  for (var i = 0; i < N; i++) {
    var d = depth[i];
    var e = edge[i];
    fg[i] = Math.min(1.0, d * 0.6 + e * 0.5);
  }

  // 输出 256×256 RGBA
  var out = document.createElement('canvas'); out.width = W; out.height = H;
  var octx = out.getContext('2d'), imgOut = octx.createImageData(W, H);
  for (var i = 0; i < N; i++) {
    var di = i * 4;
    imgOut.data[di] = Math.round(depth[i] * 255);
    imgOut.data[di + 1] = Math.round(edge[i] * 255);
    imgOut.data[di + 2] = Math.round(fg[i] * 255);
    imgOut.data[di + 3] = Math.round(lum[i] * 255);
  }
  octx.putImageData(imgOut, 0, 0);
  return out;
}

  function buildCoverParticleGeometry() {
    const grid = 183;
    const count = grid * grid;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const randoms = new Float32Array(count);
    const imprintSeeds = new Float32Array(count);
    let imprintState = 0x51f15e;
    const texelStep = 1 / grid;
    for (let index = 0; index < count; index += 1) {
      const gx = index % grid;
      const gy = Math.floor(index / grid);
      const px = gx / (grid - 1);
      const py = gy / (grid - 1);
      positions[index * 3] = (px - 0.5) * 4.8;
      positions[index * 3 + 1] = (py - 0.5) * 4.8;
      positions[index * 3 + 2] = 0;
      uvs[index * 2] = (gx + 0.5) * texelStep;
      uvs[index * 2 + 1] = (gy + 0.5) * texelStep;
      randoms[index] = Math.random();
      imprintState = (Math.imul(imprintState, 1664525) + 1013904223) >>> 0;
      imprintSeeds[index] = imprintState / 4294967296;
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aUv", new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute("aRand", new THREE.BufferAttribute(randoms, 1));
    geometry.setAttribute("aImprintSeed", new THREE.BufferAttribute(imprintSeeds, 1));
    return geometry;
  }

  function buildBackgroundStarRiverGeometry() {
    const count = 1400;
    const geometry = new THREE.BufferGeometry();
    const seeds = new Float32Array(count);
    const lanes = new Float32Array(count);
    const depths = new Float32Array(count);
    for (let index = 0; index < count; index += 1) {
      seeds[index] = Math.random() * 1000 + index * 0.37;
      lanes[index] = Math.random();
      depths[index] = Math.random();
    }
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute("aLane", new THREE.BufferAttribute(lanes, 1));
    geometry.setAttribute("aDepthSeed", new THREE.BufferAttribute(depths, 1));
    return geometry;
  }

  function liftColor(value, fallback, floor) {
    const color = new THREE.Color(value || fallback);
    const luminance = color.r * 0.299 + color.g * 0.587 + color.b * 0.114;
    if (luminance < floor) {
      const lift = floor - luminance;
      color.r = Math.min(1, color.r + lift);
      color.g = Math.min(1, color.g + lift);
      color.b = Math.min(1, color.b + lift);
    }
    return color;
  }

  function lyricRgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h, s, l };
  }

  function lyricHslToRgb(h, s, l) {
    const hueToRgb = (p, q, value) => {
      let t = value;
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    let r;
    let g;
    let b;
    if (s === 0) {
      r = l;
      g = l;
      b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hueToRgb(p, q, h + 1 / 3);
      g = hueToRgb(p, q, h);
      b = hueToRgb(p, q, h - 1 / 3);
    }
    return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
  }

  function lyricRgbCss(color, alpha) {
    if (alpha === undefined) return "rgb(" + color.r + "," + color.g + "," + color.b + ")";
    return "rgba(" + color.r + "," + color.g + "," + color.b + "," + alpha + ")";
  }

  function defaultLyricPalette() {
    return {
      primary: "#d6f8ff",
      secondary: "#9cffdf",
      highlight: "#eef7ff",
      shadow: "rgba(2,8,12,0.42)",
      glow: "rgba(143,233,255,0.34)",
      glowColor: "#9cffdf"
    };
  }

  function lyricHighImpactTextHsl(hsl, options) {
    const opts = options || {};
    const source = hsl || { h: 0.52, s: 0.72, l: 0.72 };
    const averageLightness = opts.avgL === undefined ? source.l : Number(opts.avgL);
    const neutral = source.s < (opts.neutralCutoff === undefined ? 0.035 : opts.neutralCutoff);
    const sampledBright = source.l >= 0.62 || averageLightness >= 0.64 || opts.sampledBright === true;
    const minimumSaturation = opts.minS === undefined ? 0.88 : Number(opts.minS);
    const saturation = neutral ? 0 : (sampledBright
      ? clamp(Math.max(source.s, minimumSaturation), 0, 1)
      : clamp(Math.max(source.s * 1.20, minimumSaturation), 0, 1));
    const lightness = sampledBright
      ? clamp(Math.max(source.l, 0.70), 0.66, 0.94)
      : clamp(Math.max(source.l + 0.30, 0.74), 0.70, 0.90);
    return { h: source.h, s: saturation, l: lightness, neutral, sampledBright };
  }

  function silverBlueLyricPalette() {
    return {
      primary: "#d8f1ff",
      secondary: "#9db8cf",
      highlight: "#eef7ff",
      shadow: "rgba(0,7,12,0.48)",
      glow: "rgba(138,190,255,0.26)",
      glowColor: "#9db8cf"
    };
  }

  function lyricTextPaletteFromHsl(hsl, averageLightness, chroma, options) {
    const opts = options || {};
    const source = hsl || { h: 0.52, s: 0, l: 0.7 };
    const sampleChroma = Number.isFinite(Number(chroma)) ? Number(chroma) : 0;
    const averageChroma = Number.isFinite(Number(opts.avgChroma)) ? Number(opts.avgChroma) : sampleChroma;
    const maximumChroma = Number.isFinite(Number(opts.maxChroma)) ? Number(opts.maxChroma) : sampleChroma;
    const colorfulRatio = Number.isFinite(Number(opts.colorfulRatio)) ? Number(opts.colorfulRatio) : (sampleChroma > 0.055 ? 1 : 0);
    if (opts.monochrome === true || averageLightness < 0.16 || sampleChroma < 0.055 ||
        averageChroma < 0.026 || maximumChroma < 0.095 || colorfulRatio < 0.014 || source.s < 0.060) {
      return silverBlueLyricPalette();
    }
    const hue = source.h;
    if (averageLightness < 0.30 && (hue < 0.06 || hue > 0.86 || (hue > 0.75 && hue < 0.86))) {
      return silverBlueLyricPalette();
    }
    const tone = lyricHighImpactTextHsl(source, {
      avgL: averageLightness,
      minS: 0.90,
      sampledBright: averageLightness > 0.66 || source.l > 0.62
    });
    const primary = lyricHslToRgb(tone.h, tone.s, tone.l);
    const secondary = lyricHslToRgb(
      (tone.h + 0.08) % 1,
      clamp(Math.max(tone.s * 0.90, 0.78), 0, 1),
      clamp(tone.l - 0.10, 0.58, 0.86)
    );
    return {
      primary: lyricRgbCss(primary),
      secondary: lyricRgbCss(secondary),
      highlight: lyricRgbCss(lyricHslToRgb(
        (tone.h + 0.03) % 1,
        clamp(Math.max(tone.s * 0.82, 0.72), 0, 1),
        clamp(tone.l + 0.12, 0.80, 0.96)
      )),
      shadow: "rgba(0,6,10,0.48)",
      glow: lyricRgbCss(primary, 0.30),
      glowColor: lyricRgbCss(secondary)
    };
  }

  function lyricPaletteFromCover(coverCanvas) {
    const context = coverCanvas && coverCanvas.getContext("2d");
    if (!context) return defaultLyricPalette();
    const pixels = context.getImageData(0, 0, coverCanvas.width, coverCanvas.height).data;
    const width = coverCanvas.width;
    const height = coverCanvas.height;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;
    let sumChroma = 0;
    let maximumChroma = 0;
    let colorfulCount = 0;
    let usableColorfulCount = 0;
    let best = { score: -1, r: 143, g: 233, b: 255, chroma: 0, hsl: null };
    for (let y = 0; y < height; y += 8) {
      for (let x = 0; x < width; x += 8) {
        const offset = (y * width + x) * 4;
        const r = pixels[offset];
        const g = pixels[offset + 1];
        const b = pixels[offset + 2];
        const alpha = pixels[offset + 3] / 255;
        if (alpha < 0.5) continue;
        const luminance = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
        const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
        const score = chroma * 1.6 + (0.5 - Math.abs(luminance - 0.5)) * 0.45;
        const hsl = lyricRgbToHsl(r, g, b);
        sumR += r;
        sumG += g;
        sumB += b;
        count += 1;
        sumChroma += chroma;
        maximumChroma = Math.max(maximumChroma, chroma);
        if (chroma > 0.055 && hsl.s > 0.075) colorfulCount += 1;
        if (chroma > 0.080 && hsl.s > 0.10 && luminance > 0.08 && luminance < 0.92) usableColorfulCount += 1;
        if (luminance > 0.08 && luminance < 0.92 && score > best.score) {
          best = { score, r, g, b, chroma, hsl };
        }
      }
    }
    if (!count) return defaultLyricPalette();
    const averageR = Math.round(sumR / count);
    const averageG = Math.round(sumG / count);
    const averageB = Math.round(sumB / count);
    const averageLightness = (sumR / count * 0.299 + sumG / count * 0.587 + sumB / count * 0.114) / 255;
    const averageChroma = sumChroma / count;
    const colorfulRatio = colorfulCount / count;
    const usableColorfulRatio = usableColorfulCount / count;
    if (best.score < 0) {
      best = {
        score: count,
        r: averageR,
        g: averageG,
        b: averageB,
        chroma: averageChroma,
        hsl: lyricRgbToHsl(averageR, averageG, averageB)
      };
    }
    const monochrome = maximumChroma < 0.095 || averageChroma < 0.026 ||
      colorfulRatio < 0.014 || usableColorfulRatio < 0.006;
    return lyricTextPaletteFromHsl(best.hsl || lyricRgbToHsl(best.r, best.g, best.b), averageLightness, best.chroma, {
      avgChroma: averageChroma,
      maxChroma: maximumChroma,
      colorfulRatio,
      usableColorfulRatio,
      monochrome
    });
  }

  function effectiveLyricPalette(palette) {
    const source = palette || {};
    return {
      primary: source.primary || "#d6f8ff",
      secondary: source.secondary || "#9cffdf",
      highlight: source.highlight || "#eef7ff",
      shadow: source.shadow || "rgba(2,8,12,0.42)",
      glow: source.glow || "rgba(143,233,255,0.34)",
      glowColor: source.glowColor || source.secondary || "#9cffdf"
    };
  }

  function mixLyricPaletteColor(from, to, amount, fallback, floor) {
    const color = liftColor(from, fallback, floor);
    color.lerp(liftColor(to, fallback, floor), clamp(amount, 0, 1));
    return "#" + color.getHexString();
  }

  function mixLyricPalette(from, to, amount) {
    return {
      primary: mixLyricPaletteColor(from.primary, to.primary, amount, "#d6f8ff", 0.38),
      secondary: mixLyricPaletteColor(from.secondary, to.secondary, amount, "#9cffdf", 0.36),
      highlight: mixLyricPaletteColor(from.highlight, to.highlight, amount, "#fff0b8", 0.48),
      shadow: amount >= 0.999 ? to.shadow : from.shadow,
      glow: amount >= 0.999 ? to.glow : from.glow,
      glowColor: mixLyricPaletteColor(from.glowColor || from.secondary, to.glowColor || to.secondary, amount, "#9cffdf", 0.36)
    };
  }

  function lyricReadabilityColor(strength) {
    return new THREE.Color(0xffffff).lerp(
      new THREE.Color(0x04070c),
      clamp(strength * 0.92, 0, 0.92)
    );
  }

  function makeLyricReadabilityTexture(mask, text, renderer) {
    const canvas = makeCanvas(mask.width, mask.height);
    const context = canvas.getContext("2d");
    const pixelScale = clamp(Number(mask.rasterScale) || 1, 0.20, 1);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.font = mask.font;
    context.textAlign = "center";
    context.textBaseline = "alphabetic";
    context.lineJoin = "round";
    context.lineCap = "round";
    context.miterLimit = 2;
    const stroke = (offsetY) => {
      if (mask.fitScaleX < 1) {
        context.save();
        context.translate(canvas.width / 2, 0);
        context.scale(mask.fitScaleX, 1);
        context.strokeText(text, 0, mask.baseline + offsetY);
        context.restore();
      } else {
        context.strokeText(text, canvas.width / 2, mask.baseline + offsetY);
      }
    };
    const passes = [
      { blur: Math.max(1, 14 * pixelScale), alpha: 0.18, width: Math.max(18 * pixelScale, mask.fontSize * 0.16), color: "rgba(0,0,0,1)", offsetY: mask.fontSize * 0.018 },
      { blur: Math.max(0.8, 5 * pixelScale), alpha: 0.32, width: Math.max(9 * pixelScale, mask.fontSize * 0.075), color: "rgba(0,0,0,1)", offsetY: mask.fontSize * 0.012 },
      { blur: Math.max(0.7, 4 * pixelScale), alpha: 0.15, width: Math.max(9 * pixelScale, mask.fontSize * 0.070), color: "rgba(255,255,255,1)", offsetY: 0 },
      { blur: Math.max(0.45, 1.2 * pixelScale), alpha: 0.26, width: Math.max(3.2 * pixelScale, mask.fontSize * 0.030), color: "rgba(255,255,255,1)", offsetY: 0 }
    ];
    passes.forEach((pass) => {
      context.save();
      context.filter = "blur(" + pass.blur.toFixed(2) + "px)";
      context.globalAlpha = pass.alpha;
      context.lineWidth = pass.width;
      context.strokeStyle = pass.color;
      stroke(pass.offsetY);
      context.restore();
    });
    const texture = makeCanvasTexture(canvas);
    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1
    );
    return texture;
  }

  function disposeLyricGroup(group) {
    if (!group) return;
    group.traverse((item) => {
      if (item.geometry) item.geometry.dispose();
      if (item.material) {
        if (item.material.uniforms && item.material.uniforms.uMap && item.material.uniforms.uMap.value) {
          item.material.uniforms.uMap.value.dispose();
        }
        item.material.dispose();
      }
    });
    if (group.parent) group.parent.remove(group);
  }

  class MineradioStage {
    constructor(canvas, callbacks) {
      if (!THREE) throw new Error("Three.js unavailable");
      this.canvas = canvas;
      this.callbacks = callbacks || {};
      this.available = false;
      this.capability = "none";
      this.lyricsAvailable = false;
      this.lyricsReady = false;
      this.currentEffect = "emily_cover";
      this.currentPreset = 0;
      this.pluginFx = { preset: 0, performanceQuality: "balanced", speed: 1 };
      this.palette = ["#56A8FF", "#101827", "#7C5CFF"];
      this.lyricPalette = defaultLyricPalette();
      this.lyricPaletteTween = null;
      this.lyricReadabilityColor = lyricReadabilityColor(LYRIC_BACKGROUND_ADAPT);
      this.stageTime = 0;
      this.lastNow = 0;
      this.previousBass = 0;
      this.beat = 0;
      this.vinylSpin = 0;
      this.cameraMotionMix = 0;
      this.imprintPressure = 0;
      this.imprintFold = 0;
      this.imprintEdge = 0;
      this.imprintCooldown = 0;
      this.imprintBeatEnv = 0;
      this.imprintKick = 0;
      this.imprintSettling = false;
      this.imprintEchoCursor = 0;
      this.imprintEchoSequence = [
        [-1.18, 0.54],
        [0.92, -0.46],
        [-0.28, -0.72],
        [1.36, 0.34],
        [-0.86, -0.12],
        [0.48, 0.76]
      ];
      this.imprintEchoes = Array.from({ length: 4 }, () => ({ x: 0, y: 0, age: 99, strength: 0 }));
      this.colorMixStartedAt = 0;
      this.colorMixDuration = 520;
      this.lyricSafeRect = null;
      this.viewportCssWidth = Math.max(1, canvas.clientWidth || window.innerWidth);
      this.viewportCssHeight = Math.max(1, canvas.clientHeight || window.innerHeight);
      this.lyricText = "";
      this.nextLyricText = "";
      this.lyricsLines = [];
      this.lyricsLineKey = "";
      this.lyricTargetProgress = 0;
      this.lyricShownProgress = 0;
      this.lyricGroup = null;
      this.outgoingLyricGroups = [];
      this.reducedMotion = true;
      this.userRadius = CAMERA_BASELINES[0].radius;
      this.gestureRotation = { x: 0, y: 0 };
      this.pointerCameraOrbit = new THREE.Spherical();
      this.particleSpin = { vx: 0, vy: 0 };
      this.pointerRay = new THREE.Raycaster();
      this.pointerNdc = new THREE.Vector2();
      this.pointerPlane = new THREE.Plane();
      this.pointerPlanePoint = new THREE.Vector3();
      this.pointerPlaneNormal = new THREE.Vector3();
      this.pointerWorldHit = new THREE.Vector3();
      this.pointerLocalHit = new THREE.Vector3();
      this.pointerQuaternion = new THREE.Quaternion();
      this.pointerFrame = { dirty: false, ndcX: 0, ndcY: 0 };
      this.activePointers = new Map();
      this.pointerDrag = {
        active: false,
        pointerId: null,
        lastX: 0,
        lastY: 0,
        lastT: 0,
        startX: 0,
        startY: 0,
        hadDrag: false
      };
      this.lastPinchDistance = 0;
      this.lastTapAt = 0;
      this.pointerSequenceMultiTouch = false;

      this.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: callbacks?.preserveDrawingBuffer === true,
        powerPreference: "high-performance"
      });
      this.renderer.setClearColor(0x02050a, 1);
      this.renderer.setPixelRatio(1);
      const context = this.renderer.getContext();
      this.available = Boolean(context);
      this.capability = context && typeof WebGL2RenderingContext !== "undefined" && context instanceof WebGL2RenderingContext
        ? "webgl2"
        : this.available ? "webgl1" : "none";
      if (!this.available) return;

      this.scene = new THREE.Scene();
      this.scene.background = null;
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      this.lyricAnchor = new THREE.Group();
      this.lyricAnchor.renderOrder = 40;
      this.scene.add(this.lyricAnchor);

      this.dotTexture = makeDotTexture();
      this.coverCanvas = makeCanvas(4, 4, "#1c1c28");
      this.previousCoverCanvas = makeCanvas(4, 4, "#1c1c28");
      this.edgeCanvas = makeCanvas(4, 4, "rgb(128,0,0)");
      this.coverTexture = makeCanvasTexture(this.coverCanvas);
      this.previousCoverTexture = makeCanvasTexture(this.previousCoverCanvas);
      this.edgeTexture = makeCanvasTexture(this.edgeCanvas);
      this.rippleData = new Float32Array(12 * 4);
      this.rippleTexture = new THREE.DataTexture(this.rippleData, 1, 12, THREE.RGBAFormat, THREE.FloatType);
      this.rippleTexture.minFilter = THREE.NearestFilter;
      this.rippleTexture.magFilter = THREE.NearestFilter;
      this.rippleTexture.generateMipmaps = false;
      this.ripples = Array.from({ length: 12 }, () => ({ x: 0, y: 0, age: -10, strength: 0 }));
      this.rippleIndex = 0;
      this.lastRippleAt = 0;
      this.lastBassRising = false;
      this.rippleActiveCount = 0;
      this.rippleRegions = [];
      for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 3; column += 1) {
          this.rippleRegions.push({
            x: (column / 2 - 0.5) * 4.8 * 0.72,
            y: (row / 2 - 0.5) * 4.8 * 0.72
          });
        }
      }

      this.uniforms = {
        uTime: { value: 0 },
        uBass: { value: 0 },
        uMid: { value: 0 },
        uTreble: { value: 0 },
        uBeat: { value: 0 },
        uEnergy: { value: 0 },
        uBurstAmt: { value: 0 },
        uVinylSpin: { value: 0 },
        uPreset: { value: 0 },
        uIntensity: { value: 0.85 },
        uDepth: { value: 0.2 },
        uPointScale: { value: 1.0 },
        uSpeed: { value: 1.0 },
        uTwist: { value: 0 },
        uColorBoost: { value: 1.10 },
        uScatter: { value: 0 },
        uCoverRes: { value: 1.55 },
        uBgFade: { value: 0.20 },
        uBloomStrength: { value: 0.62 },
        uBloomSize: { value: 2.65 },
        uTintColor: { value: new THREE.Color("#9db8cf") },
        uTintStrength: { value: 0 },
        uCoverTex: { value: this.coverTexture },
        uPrevCoverTex: { value: this.previousCoverTexture },
        uColorMixT: { value: 1 },
        uEdgeTex: { value: this.edgeTexture },
        uRippleTex: { value: this.rippleTexture },
        uRippleCount: { value: 0 },
        uDotTex: { value: this.dotTexture },
        uHasCover: { value: 0 },
        uHasDepth: { value: 0 },
        uEdgeEnabled: { value: 0 },
        uAiBoost: { value: 0 },
        uMouseXY: { value: new THREE.Vector2(-999, -999) },
        uMouseActive: { value: 0 },
        uHandXY: { value: new THREE.Vector2(-999, -999) },
        uHandActive: { value: 0 },
        uGestureGrip: { value: 0 },
        uPixel: { value: 1 },
        uAlpha: { value: 1 },
        uParticleDim: { value: 1 },
        uFloatAlpha: { value: 0 },
        uLoading: { value: 0 },
        uImprintPressure: { value: 0 },
        uImprintFold: { value: 0 },
        uImprintEdge: { value: 0 },
        uImprintKick: { value: 0 },
        uImprintDetail: { value: 1 },
        uImprintEcho0: { value: new THREE.Vector4(0, 0, 99, 0) },
        uImprintEcho1: { value: new THREE.Vector4(0, 0, 99, 0) },
        uImprintEcho2: { value: new THREE.Vector4(0, 0, 99, 0) },
        uImprintEcho3: { value: new THREE.Vector4(0, 0, 99, 0) },
        uLyricSafe: { value: new THREE.Vector4(0, 0, 0, 0) },
        uLyricAvoid: { value: 0 }
      };

      const particleGeometry = buildCoverParticleGeometry();
      this.particleMaterial = new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: IMPRINT_VERTEX_SHADER,
        fragmentShader: IMPRINT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending
      });
      this.particles = new THREE.Points(particleGeometry, this.particleMaterial);
      this.particles.frustumCulled = false;
      this.particles.renderOrder = 1;
      this.particles.scale.setScalar(PARTICLE_VISUAL_SCALE);
      this.scene.add(this.particles);

      this.backgroundUniforms = {
        uDotTex: this.uniforms.uDotTex,
        uTime: this.uniforms.uTime,
        uBass: this.uniforms.uBass,
        uTreble: this.uniforms.uTreble,
        uBeat: this.uniforms.uBeat,
        uEnergy: this.uniforms.uEnergy,
        uPixel: this.uniforms.uPixel,
        uPointScale: this.uniforms.uPointScale,
        uParticleDim: this.uniforms.uParticleDim,
        uTintColor: this.uniforms.uTintColor,
        uAlpha: { value: BACKGROUND_ALPHA[0] }
      };
      this.backgroundMaterial = new THREE.ShaderMaterial({
        uniforms: this.backgroundUniforms,
        vertexShader: BACKGROUND_VERTEX_SHADER,
        fragmentShader: BACKGROUND_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending
      });
      this.backgroundParticles = new THREE.Points(buildBackgroundStarRiverGeometry(), this.backgroundMaterial);
      this.backgroundParticles.frustumCulled = false;
      this.backgroundParticles.renderOrder = -2;
      this.scene.add(this.backgroundParticles);

      this.lyricsAvailable = true;
      this.setEffect(this.currentEffect);
      this.setPalette(this.palette);
      this.updateCamera();

      this.onContextLost = (event) => {
        event.preventDefault();
        this.available = false;
        if (typeof this.callbacks.onContextLost === "function") this.callbacks.onContextLost();
      };
      this.onContextRestored = () => {
        if (typeof this.callbacks.onContextRestored === "function") this.callbacks.onContextRestored();
      };
      canvas.addEventListener("webglcontextlost", this.onContextLost, false);
      canvas.addEventListener("webglcontextrestored", this.onContextRestored, false);
      this.installPointerInteraction();
    }

    pointerInteractionEnabled() {
      const plugin = optionalVisualPlugin();
      const pluginPointer = Boolean(plugin && typeof plugin.supportsPointer === "function" && plugin.supportsPointer(this.currentPreset, this.currentEffect));
      return this.available && !this.reducedMotion &&
        ((this.currentPreset >= 0 && this.currentPreset <= 5) || pluginPointer);
    }

    requestInteractionFrame() {
      if (typeof this.callbacks.onInteraction === "function") this.callbacks.onInteraction();
    }

    clampSpinVelocity(value) {
      if (!Number.isFinite(value)) return 0;
      return clamp(value, -POINTER_SPIN_MAX, POINTER_SPIN_MAX);
    }

    pointerDistance() {
      const points = Array.from(this.activePointers.values());
      if (points.length < 2) return 0;
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    }

    beginPointerDrag(pointer) {
      this.pointerDrag.active = true;
      this.pointerDrag.pointerId = pointer.id;
      this.pointerDrag.lastX = pointer.x;
      this.pointerDrag.lastY = pointer.y;
      this.pointerDrag.lastT = performance.now();
      this.pointerDrag.startX = pointer.x;
      this.pointerDrag.startY = pointer.y;
      this.pointerDrag.hadDrag = false;
      this.particleSpin.vx = 0;
      this.particleSpin.vy = 0;
    }

    applyPointerSpinDrag(dx, dy, dt) {
      const rotationX = dy * POINTER_SPIN_X;
      const rotationY = dx * POINTER_SPIN_Y;
      this.gestureRotation.x += rotationX;
      this.gestureRotation.y += rotationY;
      if (this.callbacks.orbitCamera) this.gestureRotation.x = clamp(this.gestureRotation.x, -0.72, 0.72);
      if (dt > 0) {
        this.particleSpin.vx = this.clampSpinVelocity(rotationX / dt * 0.46);
        this.particleSpin.vy = this.clampSpinVelocity(rotationY / dt * 0.46);
      }
    }

    queuePointerFrame(clientX, clientY) {
      const width = Math.max(1, window.innerWidth || this.canvas.clientWidth || this.viewportCssWidth);
      const height = Math.max(1, window.innerHeight || this.canvas.clientHeight || this.viewportCssHeight);
      this.pointerFrame.ndcX = clientX / width * 2 - 1;
      this.pointerFrame.ndcY = -(clientY / height) * 2 + 1;
      this.pointerFrame.dirty = true;
    }

    particleLocalPointFromNdc(ndcX, ndcY, out) {
      this.pointerNdc.set(ndcX, ndcY);
      this.pointerRay.setFromCamera(this.pointerNdc, this.camera);
      if (this.particles) {
        this.particles.updateMatrixWorld(true);
        this.particles.getWorldPosition(this.pointerPlanePoint);
        this.particles.getWorldQuaternion(this.pointerQuaternion);
        this.pointerPlaneNormal.set(0, 0, 1).applyQuaternion(this.pointerQuaternion).normalize();
        if (Math.abs(this.pointerPlaneNormal.dot(this.pointerRay.ray.direction)) < 0.16) return false;
        this.pointerPlane.setFromNormalAndCoplanarPoint(this.pointerPlaneNormal, this.pointerPlanePoint);
        if (this.pointerRay.ray.intersectPlane(this.pointerPlane, this.pointerWorldHit)) {
          out.copy(this.pointerWorldHit);
          this.particles.worldToLocal(out);
          return Number.isFinite(out.x) && Number.isFinite(out.y) && Math.abs(out.x) < 8.5 && Math.abs(out.y) < 8.5;
        }
      }
      this.pointerPlaneNormal.set(0, 0, 1);
      this.pointerPlane.set(this.pointerPlaneNormal, 0);
      if (this.pointerRay.ray.intersectPlane(this.pointerPlane, this.pointerWorldHit)) {
        out.copy(this.pointerWorldHit);
        return Number.isFinite(out.x) && Number.isFinite(out.y) && Math.abs(out.x) < 8.5 && Math.abs(out.y) < 8.5;
      }
      return false;
    }

    updatePointerFrame() {
      if (!this.pointerFrame.dirty) return;
      this.pointerFrame.dirty = false;
      if (!this.pointerInteractionEnabled() ||
          !this.particleLocalPointFromNdc(this.pointerFrame.ndcX, this.pointerFrame.ndcY, this.pointerLocalHit)) {
        this.clearPointerDeformation();
        return;
      }
      this.uniforms.uMouseXY.value.set(this.pointerLocalHit.x, this.pointerLocalHit.y);
      this.uniforms.uMouseActive.value = 1;
    }

    clearPointerDeformation() {
      this.pointerFrame.dirty = false;
      this.uniforms.uMouseXY.value.set(-999, -999);
      this.uniforms.uMouseActive.value = 0;
    }

    currentCameraBaseline() {
      return this.currentPreset === 9
        ? { theta: 0.20, phi: 0.28, radius: 7.4 }
        : CAMERA_BASELINES[this.currentPreset] || CAMERA_BASELINES[0];
    }

    recenterPointerInteraction() {
      const baseline = this.currentCameraBaseline();
      this.userRadius = clamp(baseline.radius, POINTER_MIN_RADIUS, POINTER_MAX_RADIUS);
      this.gestureRotation.x = 0;
      this.gestureRotation.y = 0;
      this.particleSpin.vx = 0;
      this.particleSpin.vy = 0;
      this.lastTapAt = 0;
      this.clearPointerDeformation();
      this.requestInteractionFrame();
    }

    resetPointerInteraction(recenterCamera) {
      this.activePointers.forEach((_, pointerId) => {
        try {
          if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId);
        } catch (_) { }
      });
      this.activePointers.clear();
      this.pointerDrag.active = false;
      this.pointerDrag.pointerId = null;
      this.pointerDrag.hadDrag = false;
      this.lastPinchDistance = 0;
      this.lastTapAt = 0;
      this.pointerSequenceMultiTouch = false;
      this.gestureRotation.x = 0;
      this.gestureRotation.y = 0;
      this.particleSpin.vx = 0;
      this.particleSpin.vy = 0;
      if (recenterCamera) {
        const baseline = this.currentCameraBaseline();
        this.userRadius = clamp(baseline.radius, POINTER_MIN_RADIUS, POINTER_MAX_RADIUS);
      }
      this.clearPointerDeformation();
    }

    rebasePointerRotation() {
      ["x", "y"].forEach((axis) => {
        if (Math.abs(this.gestureRotation[axis]) < Math.PI * 10) return;
        const offset = Math.round(this.gestureRotation[axis] / (Math.PI * 2)) * Math.PI * 2;
        this.gestureRotation[axis] -= offset;
        this.particles.rotation[axis] -= offset;
      });
    }

    tickPointerRotation(dt) {
      if (!this.pointerInteractionEnabled() || (this.callbacks.orbitCamera && this.pointerDrag.active)) return;
      if (Math.abs(this.particleSpin.vx) > 0.0001 || Math.abs(this.particleSpin.vy) > 0.0001) {
        this.gestureRotation.x += this.particleSpin.vx * dt;
        this.gestureRotation.y += this.particleSpin.vy * dt;
        if (this.callbacks.orbitCamera) this.gestureRotation.x = clamp(this.gestureRotation.x, -0.72, 0.72);
        this.rebasePointerRotation();
      }
      const damping = Math.pow(POINTER_SPIN_DAMPING, dt * 60);
      this.particleSpin.vx *= damping;
      this.particleSpin.vy *= damping;
      if (Math.abs(this.particleSpin.vx) < 0.01) this.particleSpin.vx = 0;
      if (Math.abs(this.particleSpin.vy) < 0.01) this.particleSpin.vy = 0;
    }

    handlePointerDown(event) {
      if (!this.pointerInteractionEnabled() || event.button === 2) return;
      event.preventDefault();
      const pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      if (this.activePointers.size === 0) this.pointerSequenceMultiTouch = false;
      this.activePointers.set(event.pointerId, pointer);
      try { this.canvas.setPointerCapture(event.pointerId); } catch (_) { }
      if (this.activePointers.size === 1) {
        this.beginPointerDrag(pointer);
      } else if (this.activePointers.size === 2) {
        this.pointerSequenceMultiTouch = true;
        this.pointerDrag.active = false;
        this.pointerDrag.pointerId = null;
        this.lastPinchDistance = this.pointerDistance();
      } else {
        this.pointerDrag.active = false;
        this.pointerDrag.pointerId = null;
      }
      this.requestInteractionFrame();
    }

    handlePointerMove(event) {
      if (!this.pointerInteractionEnabled()) return;
      const tracked = this.activePointers.get(event.pointerId);
      if (tracked) {
        tracked.x = event.clientX;
        tracked.y = event.clientY;
      }
      if (this.activePointers.size >= 2) {
        event.preventDefault();
        const distance = this.pointerDistance();
        const delta = this.lastPinchDistance - distance;
        if (Math.abs(delta) > 0.5) {
          this.userRadius = clamp(this.userRadius + delta * 0.004, POINTER_MIN_RADIUS, POINTER_MAX_RADIUS);
          this.lastPinchDistance = distance;
          this.requestInteractionFrame();
        }
        return;
      }
      if (this.pointerDrag.active && this.pointerDrag.pointerId === event.pointerId) {
        event.preventDefault();
        const now = performance.now();
        const dx = event.clientX - this.pointerDrag.lastX;
        const dy = event.clientY - this.pointerDrag.lastY;
        const dt = clamp((now - this.pointerDrag.lastT) / 1000 || 1 / 60, 1 / 120, 0.08);
        this.applyPointerSpinDrag(dx, dy, dt);
        this.pointerDrag.lastX = event.clientX;
        this.pointerDrag.lastY = event.clientY;
        this.pointerDrag.lastT = now;
        const totalX = event.clientX - this.pointerDrag.startX;
        const totalY = event.clientY - this.pointerDrag.startY;
        if (Math.hypot(totalX, totalY) > POINTER_CLICK_THRESHOLD) this.pointerDrag.hadDrag = true;
        this.queuePointerFrame(event.clientX, event.clientY);
        this.requestInteractionFrame();
      } else if (event.pointerType === "mouse") {
        this.queuePointerFrame(event.clientX, event.clientY);
        this.requestInteractionFrame();
      }
    }

    handlePointerUp(event) {
      const pointer = this.activePointers.get(event.pointerId);
      if (!pointer) return;
      event.preventDefault();
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      this.activePointers.delete(event.pointerId);
      try {
        if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
      } catch (_) { }
      if (this.activePointers.size === 0) {
        if (this.pointerDrag.active && this.pointerDrag.pointerId === event.pointerId) {
          const totalX = event.clientX - this.pointerDrag.startX;
          const totalY = event.clientY - this.pointerDrag.startY;
          const tap = !this.pointerSequenceMultiTouch && !this.pointerDrag.hadDrag &&
            Math.hypot(totalX, totalY) < POINTER_CLICK_THRESHOLD;
          if (tap) {
            const plugin = optionalVisualPlugin();
            if (plugin && typeof plugin.pointerTap === "function" && plugin.supportsPreset(this.currentPreset, this.currentEffect)) {
              const bounds = this.canvas.getBoundingClientRect();
              const x = ((event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5) * 34;
              const z = (0.5 - (event.clientY - bounds.top) / Math.max(1, bounds.height)) * 34;
              plugin.pointerTap(this.currentPreset, x, z, 1.2);
            }
            const now = performance.now();
            if (this.lastTapAt > 0 && now - this.lastTapAt < POINTER_DOUBLE_TAP_MS) {
              this.recenterPointerInteraction();
            }
            else this.lastTapAt = now;
          }
        }
        this.pointerDrag.active = false;
        this.pointerDrag.pointerId = null;
        this.lastPinchDistance = 0;
        this.pointerSequenceMultiTouch = false;
      } else if (this.activePointers.size === 1) {
        this.beginPointerDrag(this.activePointers.values().next().value);
      } else {
        this.lastPinchDistance = this.pointerDistance();
      }
      this.requestInteractionFrame();
    }

    handlePointerCancel(event) {
      if (!this.activePointers.has(event.pointerId)) return;
      event.preventDefault();
      this.activePointers.forEach((_, pointerId) => {
        try {
          if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId);
        } catch (_) { }
      });
      this.activePointers.clear();
      this.pointerDrag.active = false;
      this.pointerDrag.pointerId = null;
      this.lastPinchDistance = 0;
      this.pointerSequenceMultiTouch = false;
      this.requestInteractionFrame();
    }

    handlePointerLeave(event) {
      if (event.pointerType === "touch" || this.activePointers.size > 0) return;
      this.clearPointerDeformation();
      this.requestInteractionFrame();
    }

    installPointerInteraction() {
      this.onPointerDown = (event) => this.handlePointerDown(event);
      this.onPointerMove = (event) => this.handlePointerMove(event);
      this.onPointerUp = (event) => this.handlePointerUp(event);
      this.onPointerCancel = (event) => this.handlePointerCancel(event);
      this.onPointerLeave = (event) => this.handlePointerLeave(event);
      this.canvas.addEventListener("pointerdown", this.onPointerDown, { passive: false });
      this.canvas.addEventListener("pointermove", this.onPointerMove, { passive: false });
      this.canvas.addEventListener("pointerup", this.onPointerUp, { passive: false });
      this.canvas.addEventListener("pointercancel", this.onPointerCancel, { passive: false });
      this.canvas.addEventListener("pointerleave", this.onPointerLeave, { passive: true });
    }

    removePointerInteraction() {
      if (!this.onPointerDown) return;
      this.canvas.removeEventListener("pointerdown", this.onPointerDown, false);
      this.canvas.removeEventListener("pointermove", this.onPointerMove, false);
      this.canvas.removeEventListener("pointerup", this.onPointerUp, false);
      this.canvas.removeEventListener("pointercancel", this.onPointerCancel, false);
      this.canvas.removeEventListener("pointerleave", this.onPointerLeave, false);
      this.resetPointerInteraction(false);
    }

    setEffect(effect) {
      const next = Object.prototype.hasOwnProperty.call(EFFECT_TO_PRESET, effect) ? effect : "emily_cover";
      const preset = EFFECT_TO_PRESET[next];
      const plugin = optionalVisualPlugin();
      if (next === this.currentEffect && preset === this.currentPreset) return;
      const previousPreset = this.currentPreset;
      const previousEffect = this.currentEffect;
      if (preset !== this.currentPreset) {
        this.uniforms.uBurstAmt.value = preset === 5 ? 0.03 : 0.07;
      }
      this.currentEffect = next;
      this.currentPreset = preset;
      this.pluginFx.preset = preset;
      if (plugin && typeof plugin.onPresetChange === "function") {
        plugin.onPresetChange(previousPreset, preset, {
          scene: this.scene,
          camera: this.camera,
          fx: this.pluginFx,
          effect: next,
          previousEffect
        });
      }
      this.uniforms.uPreset.value = preset;
      this.colorMixDuration = preset === 0 ? 520 : 960;
      this.cameraMotionMix = 0;
      const baseline = this.currentCameraBaseline();
      this.userRadius = clamp(baseline.radius, POINTER_MIN_RADIUS, POINTER_MAX_RADIUS);
      if (preset < 0 || preset > 5) this.resetPointerInteraction(false);
      this.updateCamera();
    }

    updateCamera() {
      if (!this.camera) return;
      const baseline = this.currentCameraBaseline();
      const radius = this.currentPreset >= 0 && this.currentPreset <= 5
        ? clamp(this.userRadius, POINTER_MIN_RADIUS, POINTER_MAX_RADIUS)
        : baseline.radius;
      const cosPhi = Math.cos(baseline.phi);
      this.camera.position.set(
        radius * cosPhi * Math.sin(baseline.theta),
        radius * Math.sin(baseline.phi),
        radius * cosPhi * Math.cos(baseline.theta)
      );
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld(true);
      this.layoutLyrics();
    }

    updateCameraMotion(audio, dt, motionScale, continuousMotion, reducedMotion) {
      if (!this.camera) return;
      const baseline = this.currentCameraBaseline();
      const motion = this.currentPreset === 9
        ? { theta: 0.067, phi: 0.056, radius: 0.20, thetaRate: 0.053, phiRate: 0.041, radiusRate: 0.024, spin: 0.009 }
        : CAMERA_MOTION[this.currentPreset] || CAMERA_MOTION[0];
      const targetMix = continuousMotion && !reducedMotion ? 1 : 0;
      this.cameraMotionMix += (targetMix - this.cameraMotionMix) * (1 - Math.exp(-1.8 * dt));
      const t = this.stageTime;
      const theta = baseline.theta + Math.sin(t * motion.thetaRate) * motion.theta * this.cameraMotionMix;
      const phi = baseline.phi + Math.sin(t * motion.phiRate + 1.0) * motion.phi * this.cameraMotionMix;
      const userRadius = this.currentPreset >= 0 && this.currentPreset <= 5 ? this.userRadius : baseline.radius;
      const radius = clamp(
        userRadius + Math.sin(t * motion.radiusRate + 2.0) * motion.radius * this.cameraMotionMix -
          audio.beat * 0.16 * clamp(motionScale, 0, 1) * this.cameraMotionMix,
        POINTER_MIN_RADIUS,
        POINTER_MAX_RADIUS
      );
      const cosPhi = Math.cos(phi);
      this.camera.position.set(
        radius * cosPhi * Math.sin(theta),
        radius * Math.sin(phi),
        radius * cosPhi * Math.cos(theta)
      );
      if (!reducedMotion) this.tickPointerRotation(dt);
      this.applyPointerCamera();
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld(true);

      const materialMotion = reducedMotion ? 0 : 1;
      if (reducedMotion) {
        this.particles.rotation.set(0, 0, 0);
      } else {
        const targetX = Math.sin(t * 0.037 + 0.8) * 0.018 + (this.callbacks.orbitCamera ? 0 : this.gestureRotation.x);
        const targetY = Math.sin(t * 0.031 + 1.6) * 0.032 + (this.callbacks.orbitCamera ? 0 : this.gestureRotation.y);
        const ease = 1 - Math.pow(1 - POINTER_ROTATION_EASE, dt * 60);
        this.particles.rotation.x += (targetX - this.particles.rotation.x) * ease;
        this.particles.rotation.y += (targetY - this.particles.rotation.y) * ease;
        this.particles.rotation.z = t * motion.spin;
      }
      this.backgroundParticles.rotation.y = t * 0.004 * materialMotion;
      this.backgroundParticles.rotation.z = Math.sin(t * 0.018) * 0.018 * materialMotion;
    }

    applyPointerCamera(target) {
      if (!this.callbacks.orbitCamera || !this.pointerInteractionEnabled()) return;
      const { x, y } = this.gestureRotation;
      if (!x && !y) return;
      if (target) this.camera.position.sub(target);
      const orbit = this.pointerCameraOrbit.setFromVector3(this.camera.position);
      orbit.theta -= y;
      orbit.phi = clamp(orbit.phi - x, 0.12, Math.PI - 0.12);
      this.camera.position.setFromSpherical(orbit);
      if (target) this.camera.position.add(target);
    }

    setPalette(colors) {
      if (!Array.isArray(colors) || colors.length < 2) return;
      this.palette = colors.slice(0, 4);
      this.uniforms.uTintColor.value.set(this.palette[0]);
      const ground = new THREE.Color("#02050a");
      ground.lerp(new THREE.Color(this.palette[1] || this.palette[0]), 0.08);
      this.renderer.setClearColor(ground, 1);
      const plugin = optionalVisualPlugin();
      if (plugin && typeof plugin.setPalette === "function") plugin.setPalette(this.palette);
      this.applyLyricPalette(this.lyricGroup);
      this.outgoingLyricGroups.forEach((entry) => this.applyLyricPalette(entry.group));
    }

    lyricColors() {
      const palette = effectiveLyricPalette(this.lyricPalette);
      return {
        base: liftColor(palette.primary, "#d6f8ff", 0.38),
        highlight: liftColor(palette.highlight || palette.primary, "#fff0b8", 0.48),
        glow: liftColor(palette.glowColor || palette.secondary, "#9cffdf", 0.36),
        solar: liftColor(palette.glowColor || palette.highlight || palette.primary, "#fff0b8", 0.50)
      };
    }

    applyLyricPalette(group) {
      if (!group) return;
      const colors = this.lyricColors();
      group.traverse((item) => {
        const values = item.material && item.material.uniforms;
        if (!values || !values.uBaseColor) return;
        values.uBaseColor.value.copy(colors.base);
        values.uHiColor.value.copy(colors.highlight);
        values.uGlowColor.value.copy(colors.glow);
        values.uSolarColor.value.copy(colors.solar);
      });
    }

    applyLyricPaletteNow(palette) {
      this.lyricPalette = effectiveLyricPalette(palette);
      this.applyLyricPalette(this.lyricGroup);
      this.outgoingLyricGroups.forEach((entry) => this.applyLyricPalette(entry.group));
    }

    setLyricPalette(palette, now) {
      const target = effectiveLyricPalette(palette);
      const current = effectiveLyricPalette(this.lyricPalette);
      const hasVisibleLyrics = Boolean(this.lyricGroup || this.outgoingLyricGroups.length);
      if (!hasVisibleLyrics) {
        this.lyricPaletteTween = null;
        this.applyLyricPaletteNow(target);
        return;
      }
      this.lyricPaletteTween = {
        from: current,
        to: target,
        startedAt: Number.isFinite(now) ? now : performance.now(),
        duration: 520
      };
    }

    updateLyricPalette(now) {
      const tween = this.lyricPaletteTween;
      if (!tween) return;
      const raw = clamp((now - tween.startedAt) / tween.duration, 0, 1);
      this.applyLyricPaletteNow(mixLyricPalette(tween.from, tween.to, smoothstep01(raw)));
      if (raw >= 1) {
        this.applyLyricPaletteNow(tween.to);
        this.lyricPaletteTween = null;
      }
    }

    setArtwork(image) {
      if (!image || !image.naturalWidth || !image.naturalHeight) {
        this.clearArtwork();
        return false;
      }
      this.coverImage = image;
      const previousWidth = this.coverCanvas.width || 4;
      const previousHeight = this.coverCanvas.height || 4;
      const previousScale = Math.min(1, 256 / Math.max(previousWidth, previousHeight, 1));
      const previous = makeCanvas(
        Math.max(1, Math.round(previousWidth * previousScale)),
        Math.max(1, Math.round(previousHeight * previousScale))
      );
      previous.getContext("2d").drawImage(this.coverCanvas, 0, 0, previous.width, previous.height);
      const next = makeCanvas(512, 512);
      next.getContext("2d").drawImage(image, 0, 0, 512, 512);
      const paletteChangedAt = performance.now();
      try {
        this.setLyricPalette(lyricPaletteFromCover(next), paletteChangedAt);
      } catch (_) {
        this.setLyricPalette(defaultLyricPalette(), paletteChangedAt);
      }
      this.previousCoverCanvas = previous;
      this.coverCanvas = next;
      this.previousCoverTexture.image = previous;
      this.previousCoverTexture.needsUpdate = true;
      this.coverTexture.image = next;
      this.coverTexture.needsUpdate = true;
      try {
        this.edgeCanvas = buildEdgeAndDepth(next);
        this.edgeTexture.image = this.edgeCanvas;
        this.edgeTexture.needsUpdate = true;
        this.uniforms.uHasDepth.value = 1;
        this.uniforms.uAiBoost.value = 0.55;
      } catch (_) {
        this.uniforms.uHasDepth.value = 0;
        this.uniforms.uAiBoost.value = 0;
      }
      this.uniforms.uHasCover.value = 1;
      this.uniforms.uColorMixT.value = 0;
      this.colorMixStartedAt = paletteChangedAt;
      this.colorMixDuration = this.currentPreset === 0 ? 520 : 960;
      return true;
    }

    clearArtwork() {
      if (!this.uniforms) return;
      this.coverImage = null;
      this.uniforms.uHasCover.value = 0;
      this.uniforms.uHasDepth.value = 0;
      this.uniforms.uAiBoost.value = 0;
      this.uniforms.uColorMixT.value = 1;
      this.colorMixStartedAt = 0;
      this.setLyricPalette(defaultLyricPalette());
    }

    makeLyricMask(text) {
      const value = String(text || "");
      const maxTextureSize = this.renderer.capabilities.maxTextureSize || 2048;
      const width = Math.max(512, Math.min(2048, maxTextureSize));
      const height = Math.max(192, Math.min(384, maxTextureSize));
      const measureCanvas = makeCanvas(1, 1);
      const measureContext = measureCanvas.getContext("2d");
      let fontSize = width < 2048 ? 64 : 128;
      const minFontSize = width < 2048 ? 28 : 42;
      const maxWidth = width - Math.max(44, width * 0.043);
      const font = (size) => (this.lyricFontWeight || 750) + " " + size + "px " + (this.lyricFont || LYRIC_FONT_STACK);
      measureContext.font = font(fontSize);
      let measured = Math.max(1, measureContext.measureText(value).width);
      while (fontSize > minFontSize && measured > maxWidth) {
        fontSize -= 4;
        measureContext.font = font(fontSize);
        measured = Math.max(1, measureContext.measureText(value).width);
      }
      const fitScaleX = measured > maxWidth ? maxWidth / measured : 1;
      const canvas = makeCanvas(width, height);
      const context = canvas.getContext("2d");
      context.clearRect(0, 0, width, height);
      context.textAlign = "center";
      context.textBaseline = "alphabetic";
      context.fillStyle = "#fff";
      context.font = font(fontSize);
      const baseline = height / 2 + fontSize * 0.36;
      if (fitScaleX < 1) {
        context.save();
        context.translate(width / 2, 0);
        context.scale(fitScaleX, 1);
        context.fillText(value, 0, baseline);
        context.restore();
      } else {
        context.fillText(value, width / 2, baseline);
      }
      const texture = makeCanvasTexture(canvas);
      texture.anisotropy = Math.min(
        8,
        this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 1
      );
      const textWidth = Math.min(maxWidth, measured * fitScaleX);
      return {
        texture,
        width,
        height,
        fontSize,
        font: font(fontSize),
        fitScaleX,
        baseline,
        rasterScale: 1,
        textHeight: fontSize,
        textWidth,
        textMin: (width / 2 - textWidth / 2) / width,
        textMax: (width / 2 + textWidth / 2) / width
      };
    }

    makeLyricMaterial(mask, active) {
      const colors = this.lyricColors();
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: mask.texture },
          uTime: this.uniforms.uTime,
          uProgress: { value: 0 },
          uTextMin: { value: mask.textMin },
          uTextMax: { value: mask.textMax },
          uOpacity: { value: 0 },
          uBaseColor: { value: colors.base },
          uHiColor: { value: colors.highlight },
          uGlowColor: { value: colors.glow },
          uSolarColor: { value: colors.solar },
          uFeather: { value: 0.055 },
          uSolar: { value: 0 },
          uSweep: { value: 0.36 },
          uShimmer: { value: 0.14 },
          uGlitch: { value: 0 },
          uGlitchSlice: { value: 0 },
          uGlitchChroma: { value: 0 },
          uGlitchRate: { value: 1 },
          uGlitchSeed: { value: Math.random() * 997 },
          uGlitchBurst: { value: 0 },
          uEdgeBoost: { value: 1.04 },
          uActiveMix: { value: active ? 1 : 0 }
        },
        vertexShader: LYRIC_VERTEX_SHADER,
        fragmentShader: LYRIC_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide
      });
    }

    makeLyricReadabilityMaterial(texture) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uColor: { value: this.lyricReadabilityColor.clone() },
          uOpacity: { value: 0 }
        },
        vertexShader: LYRIC_VERTEX_SHADER,
        fragmentShader: LYRIC_READABILITY_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending
      });
    }

    buildLyricGroup(current, next, now, reducedMotion) {
      const group = new THREE.Group();
      group.renderOrder = 42;
      group.userData.startedAt = now;
      group.userData.reducedMotion = reducedMotion;
      group.userData.rows = [];
      group.userData.lineStep = 0.38;
      group.userData.worldHeight = 1.2;
      const rows = [
        { text: current, active: true, alpha: 1, delta: 0 },
        { text: next, active: false, alpha: LYRIC_CONTEXT_OPACITY * 0.92, delta: 1 }
      ].filter((row) => Boolean(row.text));
      let currentWorldHeight = 1.14;
      rows.forEach((row) => {
        const mask = this.makeLyricMask(row.text);
        const worldHeight = LYRIC_WORLD_WIDTH * (mask.height / mask.width);
        currentWorldHeight = worldHeight;
        const lineStep = clamp(worldHeight * (mask.fontSize / mask.height), 0.20, 0.94);
        group.userData.lineStep = lineStep;
        const material = this.makeLyricMaterial(mask, row.active);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LYRIC_WORLD_WIDTH, worldHeight, 1, 1), material);
        mesh.position.set(0, -row.delta * lineStep, 0.055 - Math.pow(row.delta, 1.06) * 0.145);
        mesh.scale.setScalar(row.active ? 1 : 0.974);
        mesh.renderOrder = row.active ? 43.4 : 43.0;
        const readabilityTexture = makeLyricReadabilityTexture(mask, row.text, this.renderer);
        const readabilityMaterial = this.makeLyricReadabilityMaterial(readabilityTexture);
        const readability = new THREE.Mesh(
          new THREE.PlaneGeometry(LYRIC_WORLD_WIDTH, worldHeight, 1, 1),
          readabilityMaterial
        );
        readability.position.copy(mesh.position);
        readability.position.z -= 0.012;
        readability.scale.copy(mesh.scale);
        readability.renderOrder = mesh.renderOrder - 0.05;
        mesh.userData.targetOpacity = row.alpha;
        mesh.userData.activeLyric = row.active;
        mesh.userData.lyricDelta = row.delta;
        mesh.userData.readability = readability;
        mesh.userData.readabilityMaterial = readabilityMaterial;
        group.userData.rows.push(mesh);
        group.add(readability);
        group.add(mesh);
      });
      group.userData.worldHeight = currentWorldHeight + (rows.length > 1 ? group.userData.lineStep : 0);
      group.position.set(0, reducedMotion ? 0 : -group.userData.lineStep, reducedMotion ? 0 : -0.045);
      group.scale.setScalar(reducedMotion ? 1.015 : 0.96);
      this.lyricAnchor.add(group);
      return group;
    }

    setLyrics(current, next, options) {
      const primary = String(current || "");
      const context = String(next || "");
      const now = options && Number.isFinite(options.now) ? options.now : performance.now();
      const reducedMotion = Boolean(options && options.reducedMotion);
      const currentStartMs = options && Number.isFinite(options.currentLyricStartMs)
        ? Math.max(0, options.currentLyricStartMs)
        : 0;
      const nextStartMs = options && Number.isFinite(options.nextLyricStartMs)
        ? Math.max(0, options.nextLyricStartMs)
        : null;
      const durationMs = options && Number.isFinite(options.durationMs)
        ? Math.max(0, options.durationMs)
        : null;
      const suppliedLines = options && Array.isArray(options.lyricLines) ? options.lyricLines : null;
      const lyricsRevision = options && Number.isSafeInteger(options.lyricsRevision) ? options.lyricsRevision : 0;
      const lineKey = [primary, context, currentStartMs, nextStartMs, durationMs, lyricsRevision].join("\u0001");
      if (lineKey !== this.lyricsLineKey) {
        const start = currentStartMs / 1000;
        const nextStart = nextStartMs !== null && nextStartMs > currentStartMs
          ? nextStartMs / 1000
          : null;
        const end = nextStart || (durationMs !== null && durationMs > currentStartMs
          ? durationMs / 1000
          : start + 4.8);
        this.lyricsLines = suppliedLines && suppliedLines.length ? suppliedLines : [];
        if (!this.lyricsLines.length) {
          if (primary) this.lyricsLines.push({ t: start, duration: Math.max(0.1, end - start), text: primary });
          if (context && nextStart !== null) {
            const finalEnd = durationMs !== null && durationMs > nextStartMs
              ? durationMs / 1000
              : nextStart + 4.8;
            this.lyricsLines.push({ t: nextStart, duration: Math.max(0.1, finalEnd - nextStart), text: context });
          }
        }
        this.lyricsLineKey = lineKey;
      }
      if (primary === this.lyricText && context === this.nextLyricText && this.lyricsReady) return true;
      if (!this.lyricsAvailable) return false;
      try {
        if (reducedMotion || options?.singleLine) {
          disposeLyricGroup(this.lyricGroup);
          this.outgoingLyricGroups.forEach((entry) => disposeLyricGroup(entry.group));
          this.outgoingLyricGroups = [];
        } else if (this.lyricGroup) {
          this.outgoingLyricGroups.push({ group: this.lyricGroup, startedAt: now });
        }
        this.lyricText = primary;
        this.nextLyricText = context;
        this.lyricTargetProgress = 0;
        this.lyricShownProgress = 0;
        this.lyricGroup = primary ? this.buildLyricGroup(primary, context, now, reducedMotion) : null;
        this.lyricsReady = true;
        this.layoutLyrics();
        return true;
      } catch (_) {
        disposeLyricGroup(this.lyricGroup);
        this.lyricGroup = null;
        this.outgoingLyricGroups.forEach((entry) => disposeLyricGroup(entry.group));
        this.outgoingLyricGroups = [];
        this.lyricsAvailable = false;
        this.lyricsReady = false;
        return false;
      }
    }

    setLyricProgress(progress) {
      this.lyricTargetProgress = clamp(Number(progress) || 0, 0, 1);
    }

    setLyricSafeRect(rect, viewportWidth, viewportHeight) {
      this.lyricSafeRect = rect && rect.width > 0 && rect.height > 0
        ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        : null;
      this.viewportCssWidth = Math.max(1, Number(viewportWidth) || this.canvas.clientWidth || window.innerWidth);
      this.viewportCssHeight = Math.max(1, Number(viewportHeight) || this.canvas.clientHeight || window.innerHeight);
      if (this.lyricSafeRect) {
        this.uniforms.uLyricSafe.value.set(
          this.lyricSafeRect.x / this.viewportCssWidth,
          this.lyricSafeRect.y / this.viewportCssHeight,
          this.lyricSafeRect.width / this.viewportCssWidth,
          this.lyricSafeRect.height / this.viewportCssHeight
        );
        this.uniforms.uLyricAvoid.value = 1;
      } else {
        this.uniforms.uLyricSafe.value.set(0, 0, 0, 0);
        this.uniforms.uLyricAvoid.value = 0;
      }
      this.layoutLyrics();
    }

    layoutLyrics() {
      if (!this.lyricAnchor || !this.camera) return;
      const rect = this.lyricSafeRect;
      this.lyricAnchor.visible = Boolean(rect && this.lyricGroup);
      if (!rect || !this.lyricGroup) return;
      this.camera.updateMatrixWorld(true);
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * LYRIC_DISTANCE;
      const visibleWidth = visibleHeight * this.camera.aspect;
      const centerX = rect.x + rect.width / 2;
      const centerY = rect.y + rect.height / 2;
      const offsetX = (centerX / this.viewportCssWidth - 0.5) * visibleWidth;
      const offsetY = (0.5 - centerY / this.viewportCssHeight) * visibleHeight;
      const widthLimit = rect.width / this.viewportCssWidth * visibleWidth * 0.90;
      const heightLimit = rect.height / this.viewportCssHeight * visibleHeight * 0.88;
      const blockHeight = Math.max(0.8, this.lyricGroup.userData.worldHeight || 1.2);
      const safeScale = clamp(Math.min(widthLimit / LYRIC_WORLD_WIDTH, heightLimit / blockHeight), 0.16, 1.25);
      this.lyricAnchor.position.copy(this.camera.position)
        .addScaledVector(forward, LYRIC_DISTANCE)
        .addScaledVector(right, offsetX)
        .addScaledVector(up, offsetY);
      this.lyricAnchor.quaternion.copy(this.camera.quaternion);
      this.lyricAnchor.scale.setScalar(safeScale);
    }

    updateLyrics(dt, now, reducedMotion, energy, beat) {
      if (!this.lyricsAvailable) return;
      if (Math.abs(this.lyricTargetProgress - this.lyricShownProgress) > 0.52 || reducedMotion) {
        this.lyricShownProgress = this.lyricTargetProgress;
      } else {
        const ease = clamp(LYRIC_PROGRESS_EASE * Math.max(1, dt * 60), 0, 1);
        this.lyricShownProgress += (this.lyricTargetProgress - this.lyricShownProgress) * ease;
      }
      const updateRows = (group, opacity, outgoing) => {
        if (!group) return;
        const rows = group.userData.rows || [];
        rows.forEach((mesh) => {
          const values = mesh.material.uniforms;
          const target = mesh.userData.targetOpacity || 0;
          const active = Boolean(mesh.userData.activeLyric);
          const lineOpacity = target * opacity;
          values.uOpacity.value = lineOpacity;
          values.uProgress.value = active ? this.lyricShownProgress : 0;
          values.uSolar.value = active ? clamp(energy * 0.34 + beat * 0.55, 0, 1) : 0;
          const readabilityMaterial = mesh.userData.readabilityMaterial;
          if (readabilityMaterial && readabilityMaterial.uniforms) {
            const readability = mesh.userData.readability;
            const readabilityMix = active ? 0.74 : 0.52;
            const readabilityBoost = 1 + LYRIC_BACKGROUND_ADAPT * (active ? 0.86 : 0.46);
            const readabilityStrength = outgoing ? 0.58 : LYRIC_READABILITY;
            const depthFade = active
              ? 1
              : clamp(1 - Math.abs(Number(mesh.userData.lyricDelta) || 0) * 0.055, 0.54, 1);
            const readabilityLineOpacity = target * Math.min(opacity, 0.96);
            readabilityMaterial.uniforms.uOpacity.value = clamp(
              readabilityLineOpacity * readabilityStrength * readabilityMix * readabilityBoost * depthFade,
              0,
              1
            );
            if (readability) readability.renderOrder = mesh.renderOrder - 0.04;
          }
        });
        if (!outgoing && !reducedMotion) {
          group.rotation.z = Math.sin(this.stageTime * 0.46 + 1.7) * 0.0032 * 1.45;
        } else {
          group.rotation.z = 0;
        }
      };

      if (this.lyricGroup) {
        const age = reducedMotion ? 1 : (now - this.lyricGroup.userData.startedAt) / (LYRIC_ENTER_SECONDS * 1000);
        const amount = smoothstep01(age);
        const lineStep = this.lyricGroup.userData.lineStep || 0.38;
        const floatY = reducedMotion ? 0 : Math.sin(this.stageTime * 0.52 + 0.7) * 0.010 * 1.45;
        const breathe = reducedMotion ? 0 : Math.sin(this.stageTime * 0.38 + 2.1) * 0.004 * 1.45;
        this.lyricGroup.position.y = -lineStep * (1 - amount) + floatY;
        this.lyricGroup.position.z = -0.045 * (1 - amount);
        this.lyricGroup.scale.setScalar(0.96 + amount * 0.055 + breathe + energy * 0.038 + beat * 0.014);
        updateRows(this.lyricGroup, reducedMotion ? 1 : 0.34 + amount * 0.66, false);
      }

      const survivors = [];
      this.outgoingLyricGroups.forEach((entry) => {
        const amount = smoothstep01((now - entry.startedAt) / (LYRIC_EXIT_SECONDS * 1000));
        const lineStep = entry.group.userData.lineStep || 0.38;
        entry.group.position.y = lineStep * 1.02 * amount + 0.05 * amount;
        entry.group.position.z = -0.24 * amount;
        entry.group.scale.setScalar(0.98 - 0.06 * amount);
        updateRows(entry.group, (1 - amount) * 0.72, true);
        if (amount >= 1) {
          disposeLyricGroup(entry.group);
        } else {
          survivors.push(entry);
        }
      });
      this.outgoingLyricGroups = survivors;
    }

    resize(width, height) {
      if (!this.available) return;
      const safeWidth = Math.max(1, Math.round(width));
      const safeHeight = Math.max(1, Math.round(height));
      this.renderer.setSize(safeWidth, safeHeight, false);
      this.camera.aspect = safeWidth / safeHeight;
      this.camera.updateProjectionMatrix();
      this.uniforms.uPixel.value = clamp(
        safeWidth / Math.max(1, this.canvas.clientWidth || this.viewportCssWidth),
        0.5,
        2
      );
      this.layoutLyrics();
    }

    updateAudio(levels, dt, motionScale, reactiveMix) {
      const inputScale = motionScale > 0 ? clamp(reactiveMix, 0, 1) : 0;
      const smoothBass = average(levels, 0, 6) * inputScale;
      const smoothMid = average(levels, 6, 16) * inputScale;
      const smoothTreble = average(levels, 16, 24) * inputScale;
      const smoothEnergy = average(levels, 0, 24) * inputScale;
      const onset = Math.max(0, smoothBass - this.previousBass * 0.92);
      this.previousBass = smoothBass;
      this.beat = Math.max(this.beat * Math.exp(-dt * 5.5), clamp(onset * 3.2, 0, 1));

      let bass = Math.min(0.90, smoothBass * 1.05 + this.beat * 0.18) * 0.85;
      let mid = Math.min(0.72, smoothMid * 1.12) * 0.85;
      let treble = Math.min(0.62, smoothTreble * 1.20) * 0.85;
      let beat = this.beat;
      if (this.currentPreset === 4 || this.currentPreset === 5) {
        const wallpaper = this.currentPreset === 5;
        const ringBass = smoothBass * (wallpaper ? 1.10 : 1.58) + beat * (wallpaper ? 0.18 : 0.42) - smoothMid * 0.16 - smoothTreble * 0.06;
        const ringMid = smoothMid * (wallpaper ? 1.16 : 1.82) - smoothBass * 0.14 - smoothTreble * 0.07;
        const ringTreble = smoothTreble * (wallpaper ? 1.34 : 2.28) - smoothMid * 0.10 - smoothBass * 0.05;
        bass = Math.pow(clamp((ringBass - 0.050) / 0.58, 0, 1), 0.72) * 0.85;
        mid = Math.pow(clamp((ringMid - 0.045) / 0.46, 0, 1), 0.78) * 0.85;
        treble = Math.pow(clamp((ringTreble - 0.030) / 0.34, 0, 1), 0.84) * 0.85;
        if (wallpaper) {
          bass = Math.min(bass, 0.46 * 0.85);
          mid = Math.min(mid, 0.40 * 0.85);
          treble = Math.min(treble, 0.36 * 0.85);
          beat *= 0.34;
        }
      }
      this.uniforms.uBass.value = bass;
      this.uniforms.uMid.value = mid;
      this.uniforms.uTreble.value = treble;
      this.uniforms.uBeat.value = beat;
      this.uniforms.uEnergy.value = smoothEnergy;
      return {
        energy: smoothEnergy,
        beat,
        bassInput: smoothBass,
        midInput: smoothMid,
        trebleInput: smoothTreble
      };
    }

    triggerRipple(x, y, strength) {
      const ripple = this.ripples[this.rippleIndex];
      ripple.x = x;
      ripple.y = y;
      ripple.age = 0;
      ripple.strength = strength;
      this.rippleIndex = (this.rippleIndex + 1) % this.ripples.length;
    }

    updateRipples(dt, bass) {
      const bassHit = bass > 0.22 && !this.lastBassRising;
      this.lastBassRising = bass > 0.14;
      const hadActive = this.rippleActiveCount > 0;
      if (!hadActive && !bassHit) {
        this.uniforms.uRippleCount.value = 0;
        return;
      }
      if (bassHit && this.stageTime - this.lastRippleAt > 0.24) {
        this.lastRippleAt = this.stageTime;
        const count = 2 + (Math.random() < 0.5 ? 0 : 1);
        const used = new Set();
        for (let index = 0; index < count; index += 1) {
          let regionIndex = 0;
          let tries = 0;
          do {
            regionIndex = Math.floor(Math.random() * this.rippleRegions.length);
            tries += 1;
          } while (used.has(regionIndex) && tries < 12);
          used.add(regionIndex);
          const region = this.rippleRegions[regionIndex];
          this.triggerRipple(
            region.x + (Math.random() - 0.5) * 0.7,
            region.y + (Math.random() - 0.5) * 0.7,
            0.65 + bass * 1.4 + Math.random() * 0.25
          );
        }
      }
      this.ripples.forEach((ripple, index) => {
        if (ripple.strength > 0.005) {
          ripple.age += dt;
          if (ripple.age > 2) {
            ripple.strength = 0;
            ripple.age = -10;
          }
        }
        const offset = index * 4;
        this.rippleData[offset] = ripple.x;
        this.rippleData[offset + 1] = ripple.y;
        this.rippleData[offset + 2] = ripple.age;
        this.rippleData[offset + 3] = ripple.strength;
      });
      this.rippleActiveCount = this.ripples.reduce(
        (count, ripple) => count + (ripple.strength > 0.005 ? 1 : 0),
        0
      );
      if (this.rippleActiveCount || hadActive || bassHit) this.rippleTexture.needsUpdate = true;
      this.uniforms.uRippleCount.value = this.rippleActiveCount;
    }

    updateImprint(audio, dt, motionScale, playbackState, continuousMotion) {
      const playbackActive = playbackState === "playing";
      const settling = playbackState === "stopped" || playbackState === "idle";
      const safePlayback = playbackActive && !continuousMotion;
      const movingDt = playbackActive && continuousMotion && motionScale > 0
        ? dt * clamp(motionScale, 0, 1)
        : settling ? dt : 0;
      const beatRise = Math.max(0, audio.beat - this.imprintBeatEnv);
      const beatRate = audio.beat > this.imprintBeatEnv ? 18 : 6;
      this.imprintBeatEnv += (audio.beat - this.imprintBeatEnv) * (1 - Math.exp(-beatRate * dt));
      if (motionScale <= 0 || settling) {
        this.imprintPressure = 0;
        this.imprintFold = 0;
        this.imprintEdge = 0;
      } else if (playbackActive) {
        this.imprintPressure = followEnvelope(this.imprintPressure, audio.bassInput, 0.035, 0.22, dt);
        this.imprintFold = followEnvelope(this.imprintFold, audio.midInput, 0.055, 0.28, dt);
        this.imprintEdge = followEnvelope(this.imprintEdge, audio.trebleInput, 0.025, 0.14, dt);
      }
      if (safePlayback || motionScale <= 0) {
        this.imprintKick = 0;
        this.imprintEchoes.forEach((echo) => { echo.strength = 0; });
      }
      this.imprintCooldown = Math.max(0, this.imprintCooldown - movingDt);
      this.imprintKick *= Math.exp(-6.8 * movingDt);
      this.imprintEchoes.forEach((echo) => {
        echo.age += movingDt;
        if (echo.age > 3.25) echo.strength = 0;
      });
      if (this.currentPreset === 9 && playbackActive && continuousMotion && movingDt > 0 &&
          audio.beat >= 0.14 && beatRise >= 0.020 && this.imprintCooldown <= 0) {
        const echo = this.imprintEchoes[this.imprintEchoCursor % this.imprintEchoes.length];
        const center = this.imprintEchoSequence[this.imprintEchoCursor % this.imprintEchoSequence.length];
        echo.x = center[0];
        echo.y = center[1];
        echo.age = 0;
        echo.strength = clamp(0.46 + audio.beat * 0.72 + audio.bassInput * 0.38, 0, 1.2);
        this.imprintEchoCursor += 1;
        this.imprintKick = Math.max(this.imprintKick, clamp((audio.beat - 0.12) / 0.88, 0, 1));
        this.imprintCooldown = 0.24;
      }
      this.uniforms.uImprintPressure.value = this.imprintPressure;
      this.uniforms.uImprintFold.value = this.imprintFold;
      this.uniforms.uImprintEdge.value = this.imprintEdge;
      this.uniforms.uImprintKick.value = motionScale > 0 ? this.imprintKick : 0;
      this.imprintEchoes.forEach((echo, index) => {
        this.uniforms["uImprintEcho" + index].value.set(echo.x, echo.y, echo.age, echo.strength);
      });
      this.imprintSettling = settling && (
        this.imprintKick > 0.002 ||
        this.imprintEchoes.some((echo) => echo.strength > 0.005 && echo.age <= 3.25)
      );
    }

    setQualityTier(tier) {
      this.uniforms.uImprintDetail.value = tier === "low" ? 0 : 1;
    }

    render(levels, now, motionScale, reactiveMix, ambientPlaying, effect, lyricProgress, playbackState, continuousMotion, media) {
      if (!this.available) return;
      media = media || {};
      this.setEffect(effect);
      const dt = this.lastNow ? clamp((now - this.lastNow) / 1000, 0, 0.1) : 1 / 30;
      this.lastNow = now;
      const reducedMotion = media.reducedMotion ?? (motionScale <= 0);
      if (reducedMotion && !this.reducedMotion) this.resetPointerInteraction(true);
      this.reducedMotion = reducedMotion;
      const playbackActive = playbackState === "playing";
      const materialRate = continuousMotion
        ? clamp(motionScale, 0, 1)
        : Math.max(0.25, clamp(motionScale, 0, 1) * 0.7);
      if (playbackActive && !reducedMotion) {
        this.stageTime += dt * materialRate;
      }
      this.uniforms.uTime.value = this.stageTime;
      this.uniforms.uPreset.value = this.currentPreset;
      this.uniforms.uBurstAmt.value *= Math.pow(0.90, Math.max(1, dt * 60));
      this.vinylSpin = (this.vinylSpin + (playbackActive && !reducedMotion
        ? dt * (0.40 + this.previousBass * 0.09) * materialRate
        : 0)) % (Math.PI * 2);
      this.uniforms.uVinylSpin.value = this.vinylSpin;
      if (this.colorMixStartedAt) {
        const mix = (now - this.colorMixStartedAt) / this.colorMixDuration;
        this.uniforms.uColorMixT.value = smoothstep01(mix);
        if (mix >= 1) this.colorMixStartedAt = 0;
      }
      this.updateLyricPalette(now);
      const audio = this.updateAudio(levels, dt, motionScale, reactiveMix);
      const plugin = optionalVisualPlugin();
      const pluginActive = Boolean(plugin && plugin.supportsPreset(this.currentPreset, this.currentEffect));
      const pluginRequested = this.currentEffect === "tempera" || this.currentPreset === 6 || this.currentPreset === 7 || this.currentPreset === 8;
      const pluginGain = motionScale > 0 ? clamp(reactiveMix, 0, 1) : 0;
      const pluginAudio = {
        sonicDetailed: true,
        subBass: average(levels, 0, 3) * pluginGain,
        bass: average(levels, 3, 6) * pluginGain,
        lowMid: average(levels, 6, 9) * pluginGain,
        mid: average(levels, 9, 12) * pluginGain,
        highMid: average(levels, 12, 15) * pluginGain,
        presence: average(levels, 15, 18) * pluginGain,
        brilliance: average(levels, 18, 21) * pluginGain,
        air: average(levels, 21, 24) * pluginGain,
        treble: audio.trebleInput,
        beat: audio.beat,
        kickEnvelope: audio.beat,
        energy: audio.energy
      };
      this.updateRipples(playbackActive && !reducedMotion
        ? dt * materialRate
        : 0, this.uniforms.uBass.value);
      this.updateImprint(audio, dt, motionScale, playbackState, continuousMotion);
      this.updatePointerFrame();
      this.updateCameraMotion(audio, dt, motionScale, continuousMotion, reducedMotion);
      const backgroundTarget = pluginRequested ? 0 : this.currentPreset === 9
        ? 0.08
        : BACKGROUND_ALPHA[this.currentPreset] === undefined ? 0.22 : BACKGROUND_ALPHA[this.currentPreset];
      const backgroundEase = backgroundTarget > this.backgroundUniforms.uAlpha.value ? 0.085 : 0.16;
      this.backgroundUniforms.uAlpha.value += (backgroundTarget - this.backgroundUniforms.uAlpha.value) *
        Math.min(1, backgroundEase * Math.max(1, dt * 60));
      this.backgroundParticles.visible = this.backgroundUniforms.uAlpha.value > 0.006;
      this.particles.visible = !pluginRequested;
      if (plugin && typeof plugin.update === "function") {
        plugin.update(dt, {
          preset: this.currentPreset,
          scene: this.scene,
          camera: this.camera,
          fx: this.pluginFx,
          audio: pluginAudio,
          frequencyData: Array.from(levels || []),
          palette: this.palette,
          time: this.stageTime,
          playing: playbackState === "playing",
          effect: this.currentEffect,
          positionMs: media.positionMs,
          lyricPositionMs: media.lyricPositionMs,
          durationMs: media.durationMs,
          currentLyric: this.lyricText,
          nextLyric: this.nextLyricText,
          lyricsLines: this.lyricsLines,
          artworkCanvas: this.coverCanvas,
          reducedMotion
        });
      }
      const pluginRendersStageDirectly = Boolean(
        pluginActive && plugin && typeof plugin.rendersStageDirectly === "function" &&
        plugin.rendersStageDirectly(this.currentPreset, this.currentEffect)
      );
      if (pluginRendersStageDirectly) {
        if (this.lyricAnchor) this.lyricAnchor.visible = false;
        return;
      }
      const transparentStage = Boolean(pluginActive && typeof plugin.usesDomLayer === "function" && plugin.usesDomLayer(this.currentPreset, this.currentEffect));
      this.renderer.setClearAlpha(transparentStage ? 0 : 1);
      this.setLyricProgress(lyricProgress);
      this.updateLyrics(dt, now, reducedMotion, audio.energy, audio.beat);
      this.layoutLyrics();
      if (this.lyricAnchor) {
        this.lyricAnchor.visible = !(pluginActive && typeof plugin.hidesNativeLyrics === "function" && plugin.hidesNativeLyrics(this.currentPreset, this.currentEffect));
      }
      this.renderer.render(this.scene, this.camera);
    }

    needsFrame(now) {
      if (!this.available) return false;
      const plugin = optionalVisualPlugin();
      if (plugin && plugin.supportsPreset(this.currentPreset, this.currentEffect)) return true;
      if (this.pointerInteractionEnabled()) {
        if (this.pointerFrame.dirty || this.pointerDrag.active || this.activePointers.size > 0 ||
            Math.abs(this.particleSpin.vx) > 0 || Math.abs(this.particleSpin.vy) > 0) return true;
        const motion = CAMERA_MOTION[this.currentPreset] || CAMERA_MOTION[0];
        const targetX = Math.sin(this.stageTime * 0.037 + 0.8) * 0.018 + this.gestureRotation.x;
        const targetY = Math.sin(this.stageTime * 0.031 + 1.6) * 0.032 + this.gestureRotation.y;
        if (Math.abs(this.particles.rotation.x - targetX) > 0.0002 ||
            Math.abs(this.particles.rotation.y - targetY) > 0.0002 ||
            Math.abs(this.particles.rotation.z - this.stageTime * motion.spin) > 0.0002) return true;
      }
      if (this.colorMixStartedAt) return true;
      if (this.lyricPaletteTween) return true;
      if (this.currentPreset === 9 && this.imprintSettling) return true;
      if (this.outgoingLyricGroups.length > 0) return true;
      if (this.lyricGroup && !this.lyricGroup.userData.reducedMotion &&
          now - this.lyricGroup.userData.startedAt < LYRIC_ENTER_SECONDS * 1000) return true;
      const pluginRequested = this.currentEffect === "tempera" || this.currentPreset === 7 || this.currentPreset === 8;
      const backgroundTarget = pluginRequested ? 0 : this.currentPreset === 9
        ? 0.08
        : BACKGROUND_ALPHA[this.currentPreset] === undefined ? 0.22 : BACKGROUND_ALPHA[this.currentPreset];
      return Math.abs(this.backgroundUniforms.uAlpha.value - backgroundTarget) > 0.002;
    }

    dispose() {
      if (!this.renderer) return;
      this.removePointerInteraction();
      this.canvas.removeEventListener("webglcontextlost", this.onContextLost, false);
      this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored, false);
      disposeLyricGroup(this.lyricGroup);
      this.lyricGroup = null;
      this.outgoingLyricGroups.forEach((entry) => disposeLyricGroup(entry.group));
      this.outgoingLyricGroups = [];
      this.lyricPaletteTween = null;
      const plugin = optionalVisualPlugin();
      if (plugin && typeof plugin.clear === "function") plugin.clear();
      if (this.particles) {
        this.particles.geometry.dispose();
        this.particleMaterial.dispose();
      }
      if (this.backgroundParticles) {
        this.backgroundParticles.geometry.dispose();
        this.backgroundMaterial.dispose();
      }
      [this.dotTexture, this.coverTexture, this.previousCoverTexture, this.edgeTexture, this.rippleTexture]
        .forEach((texture) => texture && texture.dispose());
      this.renderer.dispose();
      this.available = false;
      this.lyricsAvailable = false;
      this.lyricsReady = false;
    }
  }

  window.MineradioStage = MineradioStage;
})();
