import * as THREE from 'three'
import { MURK_GLSL, submerged, weather } from './sea.js'
import { tailor } from './submarine-skin.js'
import { CABIN } from './yellowsub-plan.js'

const n = v => v.toFixed(3)
const DAY_BRIGHTEST = 1.1, LAMPS_BRIGHTEST = 0.12
const aboard = { uAboard: { value: 0 } }
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uFlashing: { value: 0 }, uDived: submerged, ...aboard }
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null }, uUnder: { value: 0 } }

const LOOKS = {
  yellow: { tone: [0.78, 0.42, 0.012], roughness: 0.27, face: 'enamel' }, red: { tone: [0.52, 0.026, 0.012], roughness: 0.27, face: 'enamel' }, blue: { tone: [0.018, 0.095, 0.34], roughness: 0.30, face: 'enamel' }, white: { tone: [0.70, 0.67, 0.58], roughness: 0.30, face: 'enamel' }, orange: { tone: [0.72, 0.17, 0.010], roughness: 0.27, face: 'enamel' }, green: { tone: [0.03, 0.24, 0.075], roughness: 0.28, face: 'enamel' },
  rudder: { tone: [0.52, 0.026, 0.012], roughness: 0.27, face: 'enamel' }, planes: { tone: [0.52, 0.026, 0.012], roughness: 0.27, face: 'enamel' }, bowplanes: { tone: [0.52, 0.026, 0.012], roughness: 0.27, face: 'enamel' },
  brass: { tone: [0.72, 0.46, 0.17], roughness: 0.26, metalness: 0.95, face: 'bronze' }, screw: { tone: [0.70, 0.43, 0.15], roughness: 0.28, metalness: 0.9, face: 'bronze' }, steel: { tone: [0.46, 0.46, 0.45], roughness: 0.30, metalness: 0.9 }, zinc: { tone: [0.30, 0.31, 0.32], roughness: 0.7 }, iron: { tone: [0.032, 0.033, 0.035], roughness: 0.5 },
  rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.7 }, dark: { tone: [0.020, 0.020, 0.021], roughness: 0.6 }, rope: { tone: [0.36, 0.27, 0.15], roughness: 0.95, face: 'twisted' }, teak: { tone: [0.30, 0.17, 0.080], roughness: 0.62, face: 'planked' }, scopeglass: { tone: [0.008, 0.010, 0.020], roughness: 0.03 },
  lamp: { tone: [0.92, 0.84, 0.66], roughness: 0.3, glows: [1, 0.80, 0.50], glow: 2.4 }, navRed: { tone: [0.5, 0.02, 0.01], roughness: 0.3, glows: [1, 0.03, 0.01], glow: 2.4 }, navGreen: { tone: [0.02, 0.40, 0.10], roughness: 0.3, glows: [0.01, 1, 0.2], glow: 1.8 }, beacon: { tone: [0.6, 0.04, 0.02], roughness: 0.3, glows: [1, 0.06, 0.02], glow: 5, flashes: true },

  liner: { tone: [0.70, 0.64, 0.50], roughness: 0.40, face: 'enamel' }, rib: { tone: [0.74, 0.40, 0.015], roughness: 0.30, face: 'enamel' }, bulkhead: { tone: [0.60, 0.53, 0.38], roughness: 0.42, face: 'enamel' }, tiles: { tone: [1, 1, 1], roughness: 0.30, face: 'chequered' },
  walnut: { tone: [0.20, 0.085, 0.032], roughness: 0.26, face: 'timber' }, wheel: { tone: [0.36, 0.15, 0.055], roughness: 0.24, face: 'timber' }, leather: { tone: [0.36, 0.024, 0.015], roughness: 0.42, face: 'hide' }, cushion: { tone: [0.50, 0.44, 0.33], roughness: 0.95, face: 'striped' },
  throttle: { tone: [0.56, 0.024, 0.012], roughness: 0.18 }, ballast: { tone: [0.78, 0.44, 0.015], roughness: 0.18 }, record: { tone: [0.012, 0.012, 0.013], roughness: 0.24, face: 'grooved' }, leaf: { tone: [0.05, 0.18, 0.03], roughness: 0.6 }, petal: { tone: [0.82, 0.80, 0.73], roughness: 0.7 }, soil: { tone: [0.035, 0.022, 0.013], roughness: 1 },
  facing: { tone: [0.8, 0.8, 0.8], roughness: 0.22, glows: [1, 0.86, 0.62], glow: 0.16, always: true, pictured: true, printed: true },
  litGreen: { tone: [0.02, 0.10, 0.035], roughness: 0.3, glows: [0.10, 1, 0.28], glow: 0.9, always: true }, litRed: { tone: [0.14, 0.012, 0.010], roughness: 0.3, glows: [1, 0.10, 0.04], glow: 1, always: true }, litAmber: { tone: [0.15, 0.075, 0.010], roughness: 0.3, glows: [1, 0.52, 0.06], glow: 0.9, always: true }, litBlue: { tone: [0.02, 0.05, 0.2], roughness: 0.3, glows: [0.12, 0.42, 1], glow: 0.9, always: true },
}

const TIMBER = /* glsl */`
  float grain_ = drift_(vec2(vShip.z * 3.0 + vShip.x * 1.2, (vShip.y + vShip.x * 0.6) * 95.0)) * 0.6 + drift_(vec2(vShip.z * 9.0, (vShip.y + vShip.x * 0.6) * 260.0)) * 0.4;
  diffuseColor.rgb *= 0.62 + 0.76 * grain_;
  gloss_ = 0.9 + 0.3 * grain_;`
const FACES = {
  enamel: /* glsl */`
    {
      vec3 at = vShip * 1.0;
      float broad = drift_(at.xy * 0.55 + at.z * 0.37) * 0.6 + drift_(at.xz * 1.7 + at.y) * 0.4, fine = drift_((at.xy + at.z) * 9.0) * 0.6 + drift_((at.xz - at.y) * 27.0) * 0.4;
      float close_ = 1.0 - smoothstep(0.003, 0.02, length(fwidth(vShip)));
      vec3 paint = diffuseColor.rgb * (0.88 + 0.20 * broad + 0.05 * fine);
      float side_ = 1.0 - smoothstep(0.65, 0.95, abs(facing_.y)), outside_ = OUT_OF_DOORS;
      float run_ = drift_(vec2(at.x * 5.2, at.y * 0.32 + 3.0)) * 0.6 + drift_(vec2(at.x * 17.0, at.y * 0.7)) * 0.4;
      paint = mix(paint, paint * vec3(0.52, 0.42, 0.34), 0.42 * outside_ * side_ * smoothstep(0.60, 0.86, run_));
      paint = mix(paint, paint * 0.45 + vec3(0.10, 0.10, 0.09), 0.15 * outside_ * smoothstep(0.55, 0.85, drift_(at.xz * 1.1 + at.y)));
      float chip = drift_((at.xy + at.zx * 0.7) * 13.0) * 0.5 + drift_((at.xz + at.y) * 47.0) * 0.3 + drift_(at.xy * 0.9 + at.z * 1.3) * 0.2;
      float bare = smoothstep(0.865, 0.875, chip) * outside_, primer = smoothstep(0.845, 0.855, chip) * outside_;
      paint = mix(paint, vec3(0.25, 0.23, 0.20), primer);
      paint = mix(paint, vec3(0.070, 0.036, 0.020), bare);
      float weed = smoothstep(-1.0, -0.15, at.y) * (1.0 - smoothstep(0.02, 0.38, at.y + 0.25 * drift_(vec2(at.x * 2.3, at.z)))) * outside_;
      paint = mix(paint, vec3(0.050, 0.060, 0.022) + 0.25 * paint, 0.42 * weed * (0.5 + 0.7 * run_));
      paint = mix(paint, paint * vec3(0.62, 0.66, 0.52), 0.40 * outside_ * smoothstep(-0.4, -2.2, at.y) * (0.4 + broad));
      diffuseColor.rgb = paint;
      vec3 step_ = vec3(0.09, 0.0, 0.0);
      float dent = drift_(at.xy * 1.15 + at.z * 0.7), dentx = drift_((at.xy + step_.xy) * 1.15 + at.z * 0.7), denty = drift_((at.xy + step_.yx) * 1.15 + at.z * 0.7);
      bump_ = (vec3(dent - dentx, dent - denty, 0.0) * 0.24 + (vec3(chance(floor(at.xy * 260.0)), chance(floor(at.yz * 260.0)), chance(floor(at.zx * 260.0))) - 0.5) * 0.010 * close_) * mix(0.45, 1.0, outside_);
      gloss_ = 0.86 + 0.42 * broad + 0.35 * fine * outside_ + 1.6 * primer;
    }`,
  bronze: /* glsl */`
    {
      float cloud = drift_(vShip.xy * 2.9 + vShip.z) * 0.6 + drift_(vShip.zy * 11.0 + vShip.x) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.40, 0.42), 0.6 * smoothstep(0.42, 0.82, cloud));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.17, 0.13), 0.5 * OUT_OF_DOORS * smoothstep(0.62, 0.80, cloud));
      gloss_ = 0.75 + 0.8 * cloud;
    }`,
  planked: /* glsl */`
    {
      float across = vShip.z / 0.17 + 0.5, plank = floor(across), tone_ = chance(vec2(plank, 3.0));
      float grain_ = drift_(vec2(vShip.x * 4.0 + tone_ * 40.0, vShip.z * 120.0)) * 0.6 + drift_(vec2(vShip.x * 13.0, vShip.z * 330.0)) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.21, 0.17), 0.45) * (0.72 + 0.32 * tone_ + 0.36 * grain_);
    }`,
  twisted: /* glsl */`diffuseColor.rgb *= 0.68 + 0.5 * abs(sin((vShip.x + vShip.z * 0.8 + vShip.y * 1.4) * 95.0));`,
  timber: `{${TIMBER}\n}`,
  hide: /* glsl */`diffuseColor.rgb *= 0.82 + 0.34 * drift_((vShip.xz + vShip.y) * 14.0) + 0.14 * (drift_((vShip.xy + vShip.z) * 300.0) - 0.5);`,
  striped: /* glsl */`
    {
      float band = fract(vShip.x / 0.26);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.13, 0.30), smoothstep(0.0, 0.02, band - 0.62) * (1.0 - smoothstep(0.0, 0.02, band - 0.94))) * (0.84 + 0.3 * drift_((vShip.xz + vShip.y) * 210.0));
    }`,
  grooved: /* glsl */`gloss_ = 0.8 + 0.7 * drift_(vec2(length(vShip.xz - vec2(-3.62, 2.2)) * 900.0, 1.0));`,
  chequered: /* glsl */`
    {
      vec2 tile = vShip.xz / 0.42, own = floor(tile);
      float near_ = 1.0 - smoothstep(0.15, 0.7, length(fwidth(tile))), dark_ = mod(own.x + own.y, 2.0), marble = drift_(vShip.xz * 7.0 + chance(own) * 30.0) * 0.6 + drift_(vShip.xz * 23.0 + chance(own + 9.0) * 30.0) * 0.4;
      vec3 paint = mix(vec3(0.50, 0.46, 0.36), vec3(0.040, 0.105, 0.155), dark_) * (0.78 + 0.34 * marble) * (0.94 + 0.12 * chance(own + 4.0));
      paint *= 1.0 - 0.55 * max(seam(tile.x + 0.5, 0.008), seam(tile.y + 0.5, 0.008)) * near_;
      float scuffed = drift_(vShip.xz * 1.3) * 0.5 + drift_(vShip.xz * 6.0) * 0.5;
      diffuseColor.rgb = paint * (0.84 + 0.22 * scuffed);
      gloss_ = 0.7 + 0.9 * scuffed;
    }`,
}

const CABIN_LIGHT = /* glsl */`
  float day_ = pow(texture2D(uDay, vLight).r, 3.0) * ${n(DAY_BRIGHTEST)}, lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${n(LAMPS_BRIGHTEST)};
  vec3 open_sky = getIBLIrradiance(normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))) / PI;
  vec3 sea_ = vec3(0.17, 0.34, 0.36) * uDeepLight, outside_light = mix(open_sky, sea_, uUnder);
  float shimmer_ = mix(1.0, 0.72 + 0.56 * drift_(vShip.xz * 1.5 + vec2(uTime * 0.35, vShip.y * 1.3 - uTime * 0.28)), uUnder);
  vec3 warm_ = vec3(1.0, 0.85, 0.64) * lamps_ * mix(1.0 + 1.6 * uUnder, 1.0, uAboard) * mix(15.0, 26.0, uLit);
  reflectedLight.directDiffuse *= 1.0 - uUnder;
  reflectedLight.directSpecular *= 1.0 - uUnder;
  reflectedLight.indirectDiffuse = (outside_light * day_ * 3.4 * shimmer_ + warm_) * material.diffuseColor;
  {
    vec3 low = vec3(${CABIN.low.map(n)}), high = vec3(${CABIN.high.map(n)});
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.03 + 0.9 * material.roughness * material.roughness * (0.3 + reach);
    vec3 hit = from + way * reach, room_ = (open_sky * (1.0 - uUnder) + vec3(0.24) * uDeepLight * uUnder) * 0.17 + vec3(1.0, 0.80, 0.54) * mix(0.10, 0.20, uLit);
    vec3 seen = room_ * vec3(0.95, 0.80, 0.55) * (0.7 + 0.6 * drift_(hit.xy * 1.7 + hit.z));
    if (reach == far.y && way.y < 0.0) seen = room_ * vec3(0.28, 0.32, 0.34);
    float pane = 0.0;
    if (reach == far.z) for (int i = 0; i < 4; i++) pane = max(pane, 1.0 - smoothstep(0.56 - soft, 0.56 + soft, length(hit.xy - vec2(5.0 - 2.8 * float(i), 0.8))));
    else if (way.x > 0.0) pane = 1.0 - smoothstep(1.50 - soft, 1.50 + soft, length(hit.yz - vec2(0.2, 0.0)));
    seen = mix(seen, mix(outside_light, vec3(dot(outside_light, vec3(0.333))), 0.5 * uUnder) * mix(0.55, 1.5, smoothstep(-0.15, 0.2, way.y)), pane);
    float glare = 0.0;
    for (int i = 0; i < 3; i++) {
      vec3 to = vec3(i == 0 ? 4.35 : i == 1 ? 1.75 : -3.2, 2.02, 0.0) - from;
      float off = length(cross(normalize(to), way)) * length(to), wide = 0.12 + 0.7 * material.roughness * length(to) * 0.6;
      glare += step(0.0, dot(to, way)) * exp(-off * off / (wide * wide)) * 0.02 / (wide * wide);
    }
    seen += vec3(1.0, 0.82, 0.55) * glare * 2.2;
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), hidden_ = 0.42 + 0.58 * smoothstep(0.0, 0.10, day_ + lamps_ * 6.0);
    vec3 shine = mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness));
    reflectedLight.indirectSpecular = seen * shine * hidden_ * mix(1.0, 0.5, material.roughness);
  }`

const facesFor = where => Object.fromEntries(Object.entries(FACES).map(([name, glsl]) => [name, glsl.replaceAll('OUT_OF_DOORS', where)]))
const SPEC = { looks: LOOKS, below: CABIN_LIGHT, worn, indoors, soaks: [0.55, 0.05], tint: [1.85, 1.10, 0.80], absorbs: [0.016, 0.010, 0.012], sealed: false, extra: 'uniform float uAboard, uUnder, uDeepLight;', ending: 'vec4 dry_ = gl_FragColor;\n#include <fog_fragment>\ngl_FragColor = mix(gl_FragColor, dry_, uAboard);' }
indoors.uDeepLight = { value: 1 }
const outer = tailor({ ...SPEC, key: 'yellowsub', faces: facesFor('1.0') }), inner = tailor({ ...SPEC, key: 'yellowsub cabin', faces: facesFor('0.0') })
export const skin = (name, how = {}) => (how.inside ? inner : outer)(name, how)

const ACROSS = 16, ABEAM = 8, REACH = { x: 10.5, z: 4.5 }
export function createGlazing(model, seenHeight) {
  const heights = new Uint16Array(ACROSS * ABEAM), map = new THREE.DataTexture(heights, ACROSS, ABEAM, THREE.RedFormat, THREE.HalfFloatType), at = new THREE.Vector3()
  map.minFilter = map.magFilter = THREE.LinearFilter
  const uniforms = { uSea: { value: map }, uTime: worn.uTime, uAboard: aboard.uAboard, uWet: { value: 0 }, uUnder: indoors.uUnder, uDived: submerged, uFair: weather.uniforms.uFair, uToShip: worn.uToShip }
  const material = new THREE.MeshStandardMaterial({ color: 0x0a0e10, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
  material.name = 'glass'
  material.customProgramCacheKey = () => 'yellowsub glass'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uToShip;\nvarying vec3 vShip, vWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;\nvShip = (uToShip * vec4(vWorld, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        uniform sampler2D uSea;
        uniform float uTime, uAboard, uWet, uUnder, uDived, uFair;
        varying vec3 vShip, vWorld;
        float speck(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + 1.0), f.x), f.y); }`)
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${MURK_GLSL}`)
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 way = normalize(vWorld - cameraPosition);
        vec2 round_ = vec2(vShip.x * 0.8 + vShip.z * 1.3, vShip.y);
        float slop = cloudy(round_ * 3.1 + uTime * vec2(0.9, 0.3)) * 0.6 + cloudy(round_ * 8.0 - uTime * vec2(1.3, 0.7)) * 0.4 - 0.5;
        float deep_ = texture2D(uSea, vShip.xz / vec2(${n(2 * REACH.x)}, ${n(2 * REACH.z)}) + 0.5).r - vWorld.y + 0.09 * slop;
        float covered = smoothstep(-0.006, 0.006, deep_), grazing_ = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 5.0);
        float trail = cloudy(vec2(round_.x * 21.0 + 0.8 * cloudy(round_ * 4.0), round_.y * 2.2 + uTime * 1.6)) * 0.6 + cloudy(vec2(round_.x * 47.0, round_.y * 5.0 + uTime * 2.7)) * 0.4;
        float film = smoothstep(0.66, 0.80, trail) * uWet * (1.0 - covered);
        if (uAboard > 0.5) {
          vec3 brine = murk(way) * (1.25 - 0.45 * smoothstep(0.0, 1.8, deep_)) * mix(1.0, 1.35, exp(-3.0 * max(deep_, 0.0)));
          float froth = exp(-pow(deep_ / (0.022 + 0.02 * slop), 2.0)) + 0.55 * smoothstep(0.58, 0.85, cloudy(round_ * 17.0 + uTime * vec2(1.7, 2.6))) * exp(-abs(deep_) * 9.0) * covered;
          vec3 airy = vec3(0.42, 0.50, 0.52);
          float shut = mix(covered * 0.97, (1.0 - covered) * 0.80, uDived);
          outgoingLight = mix(mix(brine, airy, uDived), vec3(0.62, 0.70, 0.70) * (0.55 + 0.45 * uFair), clamp(froth, 0.0, 1.0) * 0.75);
          diffuseColor.a = clamp(max(shut, froth * 0.75) + 0.16 * film + 0.03 + 0.10 * grazing_, 0.0, 1.0);
          outgoingLight = mix(outgoingLight, airy * 0.9, film * (1.0 - shut));
        } else {
          outgoingLight = reflectedLight.directSpecular + reflectedLight.indirectSpecular + vec3(0.02, 0.03, 0.03) * film;
          diffuseColor.a = clamp(0.10 + 0.75 * grazing_ + 0.8 * max(outgoingLight.g - 0.15, 0.0) + 0.08 * film, 0.0, 1.0);
        }
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'vec4 dry_ = gl_FragColor;\n#include <fog_fragment>\ngl_FragColor = mix(gl_FragColor, dry_, uAboard);')
  }
  return {
    material, uniforms,
    measure() {
      for (let j = 0; j < ABEAM; j++) for (let i = 0; i < ACROSS; i++) {
        model.localToWorld(at.set(((i + 0.5) / ACROSS - 0.5) * 2 * REACH.x, 0, ((j + 0.5) / ABEAM - 0.5) * 2 * REACH.z))
        heights[j * ACROSS + i] = THREE.DataUtils.toHalfFloat(seenHeight(at.x, at.z))
      }
      map.needsUpdate = true
    },
  }
}
