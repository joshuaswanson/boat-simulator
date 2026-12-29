import * as THREE from 'three'
import { clearness, submerged } from './sea.js'
import { tailor } from './submarine-skin.js'
import { LAMPLIGHT_GLSL, lit } from './submersible-lamps.js'

const DAY_BRIGHTEST = 1.1, LAMPS_BRIGHTEST = 0.12, n = v => v.toFixed(3)
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: lit.uToShip, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uFlashing: { value: 0 }, uDived: submerged, uAboard: { value: 0 } }
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null }, uDeepLight: { value: 1 } }

const lamp = (tone, glows, glow) => ({ tone, roughness: 0.3, glows, glow, always: true })
const LOOKS = {
  white: { tone: [0.70, 0.71, 0.69], roughness: 0.34, face: 'painted' }, orange: { tone: [0.74, 0.105, 0.012], roughness: 0.34, face: 'painted' }, letters: { tone: [0.78, 0.78, 0.76], roughness: 0.4 }, ink: { tone: [0.012, 0.022, 0.060], roughness: 0.4 },
  titanium: { tone: [0.36, 0.35, 0.33], roughness: 0.42, metalness: 0.75, face: 'brushed' }, steel: { tone: [0.50, 0.50, 0.49], roughness: 0.34, metalness: 0.85, face: 'brushed' }, frame: { tone: [0.38, 0.38, 0.37], roughness: 0.48, metalness: 0.6, face: 'brushed' }, housing: { tone: [0.27, 0.28, 0.28], roughness: 0.4, metalness: 0.7, face: 'brushed' }, arm: { tone: [0.38, 0.38, 0.37], roughness: 0.4, metalness: 0.7, face: 'brushed' },
  strap: { tone: [0.030, 0.031, 0.033], roughness: 0.75 }, black: { tone: [0.020, 0.020, 0.022], roughness: 0.5, face: 'painted' }, armblack: { tone: [0.03, 0.03, 0.032], roughness: 0.45 }, rubber: { tone: [0.016, 0.016, 0.016], roughness: 0.8 }, hose: { tone: [0.022, 0.022, 0.024], roughness: 0.55 }, crate: { tone: [0.045, 0.046, 0.048], roughness: 0.6 }, gap: { tone: [0.004, 0.004, 0.004], roughness: 0.9 }, weight: { tone: [0.12, 0.085, 0.065], roughness: 0.8, face: 'painted' }, zinc: { tone: [0.32, 0.33, 0.34], roughness: 0.7 },
  yellow: { tone: [0.75, 0.45, 0.02], roughness: 0.4 }, green: { tone: [0.03, 0.26, 0.10], roughness: 0.45 }, red: { tone: [0.52, 0.03, 0.02], roughness: 0.4 }, clear: { tone: [0.45, 0.52, 0.53], roughness: 0.12 }, glass: { tone: [0.010, 0.018, 0.022], roughness: 0.04 }, strobe: { tone: [0.8, 0.8, 0.75], roughness: 0.2, glows: [1, 0.97, 0.9], glow: 6, flashes: true }, lamp: { tone: [0.86, 0.86, 0.82], roughness: 0.25, glows: [1, 0.97, 0.90], glow: 3 },
  ...Object.fromEntries([0, 1, 2, 3, 4].map(k => [`prop${k}`, { tone: [0.035, 0.036, 0.038], roughness: 0.4 }])),

  liner: { tone: [0.50, 0.51, 0.485], roughness: 0.55, face: 'handled' }, mat: { tone: [0.030, 0.030, 0.032], roughness: 0.9, face: 'handled' }, cushion: { tone: [0.034, 0.040, 0.054], roughness: 0.75, face: 'handled' }, rack: { tone: [0.055, 0.058, 0.062], roughness: 0.5 }, module: { tone: [0.15, 0.155, 0.16], roughness: 0.45, face: 'handled' }, pale: { tone: [0.42, 0.43, 0.42], roughness: 0.45, face: 'handled' }, cable: { tone: [0.020, 0.020, 0.022], roughness: 0.6 }, bluecable: { tone: [0.02, 0.07, 0.25], roughness: 0.55 }, paper: { tone: [0.80, 0.79, 0.74], roughness: 0.85 },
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
  handled: /* glsl */`
    {
      float broad = drift_((vShip.xy + vShip.z) * 2.6) * 0.6 + drift_((vShip.xz + vShip.y) * 11.0) * 0.4;
      diffuseColor.rgb *= 0.88 + 0.20 * broad;
      gloss_ = 0.85 + 0.3 * broad;
    }`,
}

const CABIN_LIGHT = /* glsl */`
  float day_ = pow(texture2D(uDay, vLight).r, 3.0) * ${n(DAY_BRIGHTEST)}, lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${n(LAMPS_BRIGHTEST)};
  vec3 warm_ = vec3(1.0, 0.92, 0.80) * lamps_ * mix(20.0, 15.0, uAboard), sea_ = vec3(0.16, 0.36, 0.42) * uDeepLight * day_ * 5.0;
  reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0);
  reflectedLight.indirectDiffuse = (sea_ + warm_) * material.diffuseColor;
  {
    vec3 way = normalize(mat3(uToShip) * mat3(inverse(viewMatrix)) * reflect(-normalize(vViewPosition), normal));
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), ring_ = exp(-pow((way.y - 0.90) / (0.05 + 0.5 * material.roughness), 2.0)) / (1.0 + 7.0 * material.roughness);
    float around_ = 0.6 + 0.8 * drift_(vec2(atan(way.z, way.x) * 3.0, way.y * 4.0));
    vec3 room_ = vec3(0.20, 0.19, 0.17) * around_ * (0.45 + 0.55 * way.y + 0.3) + vec3(1.0, 0.93, 0.82) * 2.4 * ring_;
    reflectedLight.indirectSpecular = room_ * mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness)) * (0.35 + 0.65 * smoothstep(0.0, 0.03, lamps_)) * mix(1.0, 0.45, material.roughness);
  }`

const SPEC = { looks: LOOKS, faces: FACES, below: CABIN_LIGHT, worn, indoors, soaks: [0.55, 0.05], tint: [1.2, 1.12, 1.0], absorbs: [0.075, 0.026, 0.020], extra: 'uniform float uAboard, uDeepLight;', ending: 'vec4 dry_ = gl_FragColor;\n#include <fog_fragment>\ngl_FragColor = mix(gl_FragColor, dry_, uAboard);', sealed: false }
const FITTED = { titanium: { tone: [0.30, 0.295, 0.28], roughness: 0.42, metalness: 0.3, face: 'brushed' }, steel: { tone: [0.46, 0.46, 0.45], roughness: 0.32, metalness: 0.5, face: 'brushed' } }
const outer = tailor({ ...SPEC, key: 'submersible' }), inner = tailor({ ...SPEC, looks: { ...LOOKS, ...FITTED }, key: 'submersible cabin' })

export function skin(name, how = {}) {
  if (how.inside) return inner(name, how)
  const material = outer(name, how), wear = material.onBeforeCompile
  material.onBeforeCompile = shader => {
    wear(shader)
    Object.assign(shader.uniforms, lit)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LAMPLIGHT_GLSL}`)
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * lamplight(vShip, normalize(facing_ + bump_), 0.12) * mix(0.35, 1.0, shade_) * (1.0 - 0.45 * metalnessFactor) + diffuseColor.rgb * uBeam * vec3(0.078, 0.112, 0.116) * exp(0.13 * min(vShip.x - 2.4, 0.0)) * mix(0.4, 1.0, shade_) * (0.75 + 0.25 * facing_.x);\n#include <opaque_fragment>')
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
