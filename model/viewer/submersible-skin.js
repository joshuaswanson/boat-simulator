import * as THREE from 'three'
import { clearness, submerged } from './sea.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { tailor } from './submarine-skin.js'
import { LAMPLIGHT_GLSL, lit } from './submersible-lamps.js'
import { CREW, PORTS } from './submersible-plan.js'

const DAY_BRIGHTEST = 1.1, LAMPS_BRIGHTEST = 0.12, n = v => v.toFixed(3)
const LAMPS_REACH_HULL = 4
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: lit.uToShip, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uFlashing: { value: 0 }, uDived: submerged, uAboard: { value: 0 } }
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null }, uDeepLight: { value: 1 }, uRoom: { value: null }, uSeen: { value: 0 } }

const lamp = (tone, glows, glow) => ({ tone, roughness: 0.3, glows, glow, always: true })
const LOOKS = {
  white: { tone: [0.70, 0.71, 0.69], roughness: 0.34, face: 'painted' }, orange: { tone: [0.74, 0.105, 0.012], roughness: 0.34, face: 'painted' }, letters: { tone: [0.78, 0.78, 0.76], roughness: 0.4 }, ink: { tone: [0.012, 0.022, 0.060], roughness: 0.4 },
  titanium: { tone: [0.36, 0.35, 0.33], roughness: 0.42, metalness: 0.75, face: 'brushed' }, steel: { tone: [0.50, 0.50, 0.49], roughness: 0.34, metalness: 0.85, face: 'brushed' }, frame: { tone: [0.38, 0.38, 0.37], roughness: 0.48, metalness: 0.6, face: 'brushed' }, housing: { tone: [0.27, 0.28, 0.28], roughness: 0.4, metalness: 0.7, face: 'brushed' }, arm: { tone: [0.38, 0.38, 0.37], roughness: 0.4, metalness: 0.7, face: 'brushed' },
  strap: { tone: [0.030, 0.031, 0.033], roughness: 0.75 }, black: { tone: [0.020, 0.020, 0.022], roughness: 0.5, face: 'painted' }, armblack: { tone: [0.03, 0.03, 0.032], roughness: 0.45 }, rubber: { tone: [0.016, 0.016, 0.016], roughness: 0.8 }, hose: { tone: [0.022, 0.022, 0.024], roughness: 0.55 }, crate: { tone: [0.045, 0.046, 0.048], roughness: 0.6 }, gap: { tone: [0.004, 0.004, 0.004], roughness: 0.9 }, weight: { tone: [0.12, 0.085, 0.065], roughness: 0.8, face: 'painted' }, zinc: { tone: [0.32, 0.33, 0.34], roughness: 0.7 },
  yellow: { tone: [0.75, 0.45, 0.02], roughness: 0.4 }, green: { tone: [0.03, 0.26, 0.10], roughness: 0.45 }, red: { tone: [0.52, 0.03, 0.02], roughness: 0.4 }, clear: { tone: [0.45, 0.52, 0.53], roughness: 0.12 }, glass: { tone: [0.010, 0.018, 0.022], roughness: 0.04 }, strobe: { tone: [0.8, 0.8, 0.75], roughness: 0.2, glows: [1, 0.97, 0.9], glow: 6, flashes: true }, lamp: { tone: [0.86, 0.86, 0.82], roughness: 0.25, glows: [1, 0.97, 0.90], glow: 3 },
  ...Object.fromEntries([0, 1, 2, 3, 4].map(k => [`prop${k}`, { tone: [0.035, 0.036, 0.038], roughness: 0.4 }])),

  facing: { tone: [0.006, 0.007, 0.008], roughness: 0.14, glows: [1, 1, 1], glow: 0.85, always: true, pictured: true },
  litGreen: lamp([0.02, 0.10, 0.035], [0.10, 1, 0.28], 0.8), litRed: lamp([0.14, 0.012, 0.010], [1, 0.10, 0.04], 0.9), litAmber: lamp([0.15, 0.075, 0.010], [1, 0.52, 0.06], 0.85), litBlue: lamp([0.02, 0.05, 0.2], [0.12, 0.42, 1], 0.9),
}

const FACES = {
  painted: /* glsl */`
    {
      float broad = drift_(vShip.xy * 0.8 + vShip.z * 0.6) * 0.6 + drift_((vShip.xz + vShip.y) * 2.7) * 0.4, fine = drift_((vShip.xy + vShip.z) * 14.0), side_ = 1.0 - smoothstep(0.6, 0.95, abs(facing_.y));
      float run_ = drift_(vec2(vShip.x * 7.0, vShip.y * 0.5)) * 0.6 + drift_(vec2(vShip.x * 21.0, vShip.y * 0.9)) * 0.4;
      diffuseColor.rgb *= 0.90 + 0.13 * broad + 0.04 * fine;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.74, 0.64), 0.50 * side_ * smoothstep(0.60, 0.88, run_));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.78, 0.68), 0.55 * smoothstep(-0.5, -1.7, vShip.y) * (0.4 + broad));
      gloss_ = 0.85 + 0.35 * broad + 0.15 * fine;
    }`,
  brushed: /* glsl */`
    {
      float broad = drift_((vShip.xy + vShip.z) * 3.1) * 0.6 + drift_((vShip.xz - vShip.y) * 9.0) * 0.4;
      diffuseColor.rgb *= 0.78 + 0.36 * broad;
      gloss_ = 0.8 + 0.5 * broad;
    }`,
}

const ACROSS = 256, vec3 = v => `vec3(${v.map(x => x.toFixed(5)).join(', ')})`, MIDDLE = vec3([CREW.x, CREW.y, CREW.z])
const MIRRORED_GLSL = /* glsl */`
  uniform samplerCube uRoom;
  uniform float uSeen;
  vec3 mirrored(vec3 from, vec3 way, float rough) {
    vec3 p = from - ${MIDDLE};
    float b = dot(p, way), far = -b + sqrt(max(b * b - dot(p, p) + ${n(CREW.r ** 2)}, 0.0));
    return textureLod(uRoom, p + way * far, clamp(log2(${n(ACROSS)} * (1.5 * rough * rough * (0.25 + far) + 0.003)), 0.0, 6.5)).rgb * uSeen;
  }`
const INSIDE_GLSL = /* glsl */`
  uniform float uAboard, uDeepLight;
  vec3 comb_ = vec3(0.0);
  ${MIRRORED_GLSL}
  float chance3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float grain_(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(chance3(i), chance3(i + e.yxx), f.x), mix(chance3(i + e.xyx), chance3(i + e.yyx), f.x), f.y), mix(mix(chance3(i + e.xxy), chance3(i + e.yxy), f.x), mix(chance3(i + e.xyy), chance3(i + 1.0), f.x), f.y), f.z);
  }
  vec3 slope_(vec3 p) {
    vec2 e = vec2(0.35, 0.0);
    return vec3(grain_(p + e.xyy) - grain_(p - e.xyy), grain_(p + e.yxy) - grain_(p - e.yxy), grain_(p + e.yyx) - grain_(p - e.yyx));
  }
  float close_(float often) { return 1.0 - smoothstep(0.25, 0.9, length(fwidth(vShip)) * often); }
  vec4 nearestPort(vec3 at, out vec3 out_) {
    vec3 axes[${PORTS.length}] = vec3[](${PORTS.map(vec3).join(', ')}), p = at - ${MIDDLE}, best = axes[0];
    for (int i = 1; i < ${PORTS.length}; i++) if (dot(p, axes[i]) > dot(p, best)) best = axes[i];
    vec3 aside = p - best * dot(p, best);
    out_ = aside / max(length(aside), 1e-4);
    return vec4(best, length(aside));
  }`

const INDOOR_FACES = {
  enamel: /* glsl */`
    {
      float broad = drift_((vShip.xy + vShip.z) * 2.6) * 0.6 + drift_((vShip.xz + vShip.y) * 11.0) * 0.4, mark = 0.0;
      vec3 out_;
      vec4 port_ = nearestPort(vShip, out_);
      bump_ = (slope_(vShip * 330.0) * 0.115 + slope_(vShip * 140.0) * 0.060) * close_(330.0) + slope_(vShip * 26.0) * 0.018;
      for (int i = 0; i < 3; i++) {
        float turn = 0.7 + 2.1 * float(i);
        vec2 at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(vShip.y * 1.3, vShip.x - vShip.z) * vec2(17.0, 210.0), row = vec2(floor(at.x + chance(vec2(floor(at.y), 3.0)) * 7.0), floor(at.y));
        float line_ = abs(fract(at.y) - 0.5 + 0.10 * sin(at.x * 3.0));
        mark = max(mark, step(0.994, chance(row + float(i) * 17.0)) * (1.0 - smoothstep(0.03, 0.16, line_)) * smoothstep(0.45, 0.70, drift_(vShip.xy * 6.0 + vShip.z * 5.0 + float(i))));
      }
      float worn_ = smoothstep(0.62, 0.86, grain_(vShip * 21.0) * 0.6 + grain_(vShip * 67.0) * 0.4) * smoothstep(0.42, 0.27, port_.w), grime = smoothstep(0.52, 0.80, grain_(vShip * vec3(5.0, 2.2, 5.0)) * 0.7 + grain_(vShip * 19.0) * 0.3);
      diffuseColor.rgb *= 0.93 + 0.11 * broad;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.80, 0.69), 0.45 * grime + 0.55 * worn_);
      diffuseColor.rgb *= 1.0 - 0.22 * mark * close_(110.0);
      gloss_ = 0.88 + 0.30 * broad - 0.30 * worn_ + 0.25 * grime;
    }`,
  turned: /* glsl */`
    {
      vec3 out_;
      vec4 port_ = nearestPort(vShip, out_);
      float along = port_.w * 2300.0, fine = 1.0 - smoothstep(0.35, 1.1, fwidth(along)), cut_ = drift_(vec2(along, 0.5)) - 0.5, flat_ = smoothstep(0.7, 0.95, abs(dot(facing_, port_.xyz)));
      vec3 sideways = cross(port_.xyz, out_);
      float round_ = atan(dot(out_, vec3(0.0, 1.0, 0.0)), dot(out_, normalize(cross(port_.xyz, vec3(0.0, 1.0, 0.0)))));
      float wiped = drift_(vec2(round_ * 2.3, port_.w * 24.0)) * 0.55 + drift_(vec2(round_ * 9.0, port_.w * 70.0)) * 0.45, smear = smoothstep(0.50, 0.82, grain_(vShip * 46.0) * 0.55 + wiped * 0.45);
      float arc_ = step(0.955, chance(vec2(floor(port_.w * 900.0), floor(round_ * 3.0 + chance(vec2(floor(port_.w * 900.0), 8.0)) * 6.0)))) * fine;
      vec3 radial = normalize(out_ - facing_ * dot(out_, facing_));
      bump_ = radial * cut_ * 0.16 * fine;
      comb_ = radial * 0.21 * mix(0.45, 1.0, flat_);
      diffuseColor.rgb *= 0.84 + 0.20 * wiped + 0.16 * cut_ * fine;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.66, 0.58), 0.40 * smear);
      diffuseColor.rgb *= 1.0 + 0.45 * arc_;
      gloss_ = 0.80 + 0.45 * smear + 0.25 * wiped;
    }`,
  machined: /* glsl */`
    {
      float broad = grain_(vShip * 60.0), fine = grain_(vShip * vec3(900.0, 240.0, 900.0));
      diffuseColor.rgb *= 0.80 + 0.22 * broad + 0.16 * (fine - 0.5) * close_(600.0);
      gloss_ = 0.75 + 0.5 * broad;
    }`,
  crackle: /* glsl */`
    {
      float broad = drift_((vShip.xy + vShip.z) * 3.1), dust = smoothstep(0.55, 1.0, facing_.y) * (0.4 + 0.6 * grain_(vShip * 40.0));
      bump_ = slope_(vShip * 760.0) * 0.20 * close_(700.0) + slope_(vShip * 300.0) * 0.05 * close_(300.0);
      diffuseColor.rgb *= 0.86 + 0.20 * broad;
      diffuseColor.rgb += vec3(0.030, 0.028, 0.025) * dust;
      gloss_ = 0.85 + 0.25 * broad + 0.3 * dust;
    }`,
  leatherette: /* glsl */`
    {
      float broad = grain_(vShip * 9.0), crease = pow(1.0 - abs(2.0 * grain_(vShip * vec3(34.0, 15.0, 34.0)) - 1.0), 9.0), dust = smoothstep(0.35, 1.0, facing_.y) * grain_(vShip * 24.0);
      bump_ = slope_(vShip * 620.0) * 0.30 * close_(600.0) + slope_(vShip * 40.0) * 0.07 + slope_(vShip * vec3(34.0, 15.0, 34.0)) * crease * 0.30;
      diffuseColor.rgb *= (0.80 + 0.45 * broad) * (1.0 - 0.25 * crease);
      diffuseColor.rgb += vec3(0.020, 0.019, 0.017) * dust;
      gloss_ = 0.72 + 0.50 * broad;
    }`,
  webbing: /* glsl */`
    {
      vec3 at = vShip * 820.0;
      float fine = close_(560.0), weave = sin(at.x + at.y * 0.7) * sin(at.z - at.y * 0.7);
      bump_ = slope_(vShip * 520.0) * 0.32 * fine;
      diffuseColor.rgb *= 0.82 + 0.40 * grain_(vShip * 30.0) + 0.26 * weave * fine;
    }`,
  studded: /* glsl */`
    {
      vec2 at = vShip.xz / 0.024, off = fract(at + vec2(0.5 * mod(floor(at.y), 2.0), 0.0)) - 0.5;
      float fine = 1.0 - smoothstep(0.2, 0.6, length(fwidth(at))), away = length(off);
      bump_ = vec3(off.x, 0.0, off.y) / max(away, 0.02) * smoothstep(0.20, 0.27, away) * smoothstep(0.36, 0.29, away) * 0.75 * fine * smoothstep(0.6, 0.9, facing_.y);
      diffuseColor.rgb *= 0.80 + 0.5 * grain_(vShip * 11.0) + 0.35 * grain_(vShip * 170.0) * close_(170.0);
    }`,
}

const CABIN_LIGHT = /* glsl */`
  float day_ = pow(texture2D(uDay, vLight).r, 3.0) * ${n(DAY_BRIGHTEST)}, lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${n(LAMPS_BRIGHTEST)};
  vec3 above_ = normalize(${MIDDLE} + vec3(0.0, 0.86, 0.0) - vShip), rough_ = normalize(facing_ + bump_);
  float relief_ = (max(dot(rough_, above_), 0.0) + 0.30) / (max(dot(facing_, above_), 0.0) + 0.30);
  vec3 warm_ = vec3(1.0, 0.92, 0.80) * lamps_ * mix(20.0, 15.0, uAboard) * relief_, sea_ = vec3(0.16, 0.36, 0.42) * uDeepLight * day_ * 5.0;
  reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0);
  reflectedLight.indirectDiffuse = (sea_ + warm_) * material.diffuseColor;
  if (uSeen > 0.0) {
    mat3 aboard_ = mat3(uToShip) * mat3(inverse(viewMatrix));
    vec3 view_ = normalize(aboard_ * normalize(vViewPosition)), seen_ = vec3(0.0);
    float facingUs = clamp(dot(rough_, view_), 0.0, 1.0);
    if (dot(comb_, comb_) > 0.0) {
      float total = 0.0;
      for (int i = -4; i < 5; i++) {
        float k = float(i) / 4.0, share = exp(-3.0 * k * k);
        seen_ += share * mirrored(vShip, reflect(-view_, normalize(rough_ + comb_ * k)), material.roughness * 0.75);
        total += share;
      }
      seen_ /= total;
    } else seen_ = mirrored(vShip, reflect(-view_, rough_), material.roughness);
    vec3 grazed = material.specularColor + (max(vec3(1.0 - material.roughness), material.specularColor) - material.specularColor) * pow(1.0 - facingUs, 5.0);
    reflectedLight.indirectSpecular = seen_ * grazed * mix(1.0, 0.72, material.roughness) * (0.18 + 0.82 * smoothstep(0.0, 0.035, lamps_));
  } else reflectedLight.indirectSpecular = warm_ * material.specularColor;`

const SPEC = { looks: LOOKS, faces: FACES, below: CABIN_LIGHT, worn, indoors, soaks: [0.55, 0.05], tint: [1.2, 1.12, 1.0], absorbs: [0.075, 0.026, 0.020], extra: INSIDE_GLSL, ending: 'vec4 dry_ = gl_FragColor;\n#include <fog_fragment>\ngl_FragColor = mix(gl_FragColor, dry_, uAboard);', sealed: false }
const FITTED = {
  liner: { tone: [0.64, 0.64, 0.60], roughness: 0.42, face: 'enamel' }, bezel: { tone: [0.60, 0.585, 0.555], roughness: 0.30, metalness: 1, face: 'turned' }, seat: { tone: [0.34, 0.42, 0.41], roughness: 0.26, metalness: 1, face: 'turned' },
  titanium: { tone: [0.56, 0.545, 0.52], roughness: 0.36, metalness: 1, face: 'machined' }, steel: { tone: [0.66, 0.655, 0.64], roughness: 0.24, metalness: 1, face: 'machined' },
  rubber: { tone: [0.014, 0.014, 0.015], roughness: 0.52, face: 'leatherette' }, vinyl: { tone: [0.024, 0.026, 0.031], roughness: 0.48, face: 'leatherette' }, cushion: { tone: [0.030, 0.037, 0.054], roughness: 0.85, face: 'webbing' }, strap: { tone: [0.020, 0.021, 0.024], roughness: 0.85, face: 'webbing' }, mat: { tone: [0.026, 0.026, 0.028], roughness: 0.72, face: 'studded' },
  module: { tone: [0.085, 0.089, 0.094], roughness: 0.52, face: 'crackle' }, rack: { tone: [0.045, 0.048, 0.052], roughness: 0.55, face: 'crackle' }, pale: { tone: [0.46, 0.465, 0.45], roughness: 0.5, face: 'crackle' }, black: { tone: [0.018, 0.018, 0.020], roughness: 0.42, face: 'crackle' },
  cable: { tone: [0.016, 0.016, 0.018], roughness: 0.42 }, bluecable: { tone: [0.02, 0.07, 0.25], roughness: 0.42 }, yellow: { tone: [0.72, 0.42, 0.015], roughness: 0.38, face: 'crackle' }, green: { tone: [0.025, 0.22, 0.085], roughness: 0.30, face: 'crackle' }, white: { tone: [0.70, 0.70, 0.67], roughness: 0.32, face: 'crackle' }, red: { tone: [0.50, 0.028, 0.018], roughness: 0.34 },
  paper: { tone: [0.80, 0.79, 0.74], roughness: 0.85 }, print: { tone: [0.92, 0.92, 0.90], roughness: 0.55, printed: true }, needle: { tone: [0.75, 0.05, 0.02], roughness: 0.4 },
}
const outer = tailor({ ...SPEC, key: 'submersible' }), inner = tailor({ ...SPEC, faces: INDOOR_FACES, looks: { ...LOOKS, ...FITTED }, key: 'submersible cabin' })

export function skin(name, how = {}) {
  if (how.inside) return inner(name, how)
  const material = outer(name, how), wear = material.onBeforeCompile
  material.onBeforeCompile = shader => {
    wear(shader)
    Object.assign(shader.uniforms, lit)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LAMPLIGHT_GLSL}`)
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * lamplight(vShip, normalize(facing_ + bump_), 0.12) * mix(0.35, 1.0, shade_) * (1.0 - 0.45 * metalnessFactor) + diffuseColor.rgb * uBeam * vec3(0.078, 0.112, 0.116) * exp(0.13 * min(vShip.x - 2.4, 0.0)) * mix(0.4, 1.0, shade_) * (0.75 + 0.25 * facing_.x);\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('float fogReach = length(vFogView);', `float fogReach = mix(length(vFogView), ${LAMPS_REACH_HULL.toFixed(1)}, uBeam);`))
  }
  return material
}

export function createPane() {
  const material = new THREE.MeshStandardMaterial({ color: 0x05080a, roughness: 0.03, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  material.name = 'glass'
  material.customProgramCacheKey = () => 'submersible glass'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uAboard: worn.uAboard, uDeepLight: indoors.uDeepLight, ...clearness })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uAboard, uDeepLight;')
      .replace('#include <opaque_fragment>', /* glsl */`
        float grazing_ = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 4.0);
        outgoingLight = mix((reflectedLight.directSpecular + reflectedLight.indirectSpecular) * uDeepLight, vec3(0.010, 0.012, 0.012), uAboard);
        diffuseColor.a = mix(0.10 + 0.55 * grazing_, 0.05 + 0.25 * grazing_, uAboard);
        #include <opaque_fragment>`)
  }
  return material
}

/** the inner face of a window: a thick block of acrylic in which the lit cabin hangs twice over */
export function createAcrylic() {
  return Object.assign(new THREE.ShaderMaterial({
    uniforms: { uToShip: worn.uToShip, uAboard: worn.uAboard, uRoom: indoors.uRoom, uSeen: indoors.uSeen }, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform mat4 uToShip; varying vec3 vShip, vEye; void main() { vec4 at = modelMatrix * vec4(position, 1.0); vShip = (uToShip * at).xyz; vEye = (uToShip * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: /* glsl */`
      uniform float uAboard;
      varying vec3 vShip, vEye;
      ${FACES_GLSL.shared}
      ${INSIDE_GLSL.replace('uniform float uAboard, uDeepLight;', '')}
      void main() {
        vec3 out_, away = normalize(vShip - vEye);
        vec4 port_ = nearestPort(vShip, out_);
        float edge = port_.w / 0.1312, facing = clamp(dot(away, port_.xyz), 0.0, 1.0), glance = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
        vec3 back = reflect(away, port_.xyz), near_ = mirrored(vShip, back, 0.05), deep_ = mirrored(vShip + port_.xyz * 0.17, back, 0.07);
        float print_ = smoothstep(0.55, 0.85, grain_(vShip * 31.0)) * smoothstep(0.45, 0.75, grain_(vShip * 9.0 + 4.0)) * (0.7 + 0.3 * sin(420.0 * length(vShip.yz - vec2(-0.90, 0.03)))), scratch = 0.0;
        for (int i = 0; i < 3; i++) {
          float turn = 0.4 + 1.9 * float(i);
          vec2 at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (vShip.yz + 0.15 * vShip.x) * vec2(14.0, 260.0);
          scratch += step(0.995, chance(vec2(floor(at.x), floor(at.y)))) * (1.0 - smoothstep(0.04, 0.14, abs(fract(at.y) - 0.5))) * smoothstep(0.0, 0.2, fract(at.x)) * smoothstep(1.0, 0.8, fract(at.x));
        }
        vec3 haze = mirrored(vShip, normalize(-port_.xyz + vec3(0.0, 0.9, 0.0)), 1.0) * (0.0025 + 0.006 * print_ + 0.008 * scratch);
        float rim = smoothstep(0.930, 0.985, edge), lip = smoothstep(0.978, 0.990, edge) * smoothstep(1.0, 0.994, edge);
        vec3 light = glance * 0.62 * (near_ + 0.5 * vec3(0.86, 1.0, 0.95) * deep_) + haze + vec3(0.35, 0.60, 0.55) * lip * 0.10 * near_;
        gl_FragColor = vec4(light * uAboard, (glance + 0.30 * rim) * uAboard);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), { name: 'acrylic' })
}
