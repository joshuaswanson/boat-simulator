import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToYacht: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 },
}

const LOOKS = {
  gloss: { color: 0xe9e9e6, roughness: 0.17 }, scanner: { color: 0xe9e9e6, roughness: 0.25 }, sweeper: { color: 0xe9e9e6, roughness: 0.25 }, soffit: { color: 0xe2e1dc, roughness: 0.42 }, antifoul: { color: 0x171c26, roughness: 0.6 }, stripe: { color: 0x0f1a30, roughness: 0.16 },
  teak: { color: 0xffffff, roughness: 0.72, face: 'teak' }, varnish: { color: 0x7a3f17, roughness: 0.12, face: 'varnish' }, nonskid: { color: 0xcfcec8, roughness: 0.85 },
  glazing: { color: 0x050607, roughness: 0.03, face: 'glazing' }, black: { color: 0x0b0b0c, roughness: 0.25 }, steel: { color: 0xd4d4d1, roughness: 0.15, metalness: 1 }, chain: { color: 0x9d9d99, roughness: 0.42, metalness: 1 },
  cushion: { color: 0xd9d2c3, roughness: 0.92, face: 'cloth' }, piping: { color: 0x202c42, roughness: 0.8 }, accent: { color: 0x26395a, roughness: 0.92, face: 'cloth' }, rope: { color: 0x1f2536, roughness: 0.9, face: 'cloth' }, rubber: { color: 0x141414, roughness: 0.75 },
  stone: { color: 0x26262a, roughness: 0.12 }, tile: { color: 0x4d9aa8, roughness: 0.2, face: 'tile' }, pool: { color: 0x0d5c66, roughness: 0.03, face: 'pool' }, orange: { color: 0xd2601a, roughness: 0.6 },
  navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf3ead8, roughness: 0.5, emissive: 0xffd9a0, glow: 2.6 },
  windscreen: { color: 0x05080a, roughness: 0.03, opacity: 0.42, clear: true }, clear: { color: 0x9fb4b4, roughness: 0.03, opacity: 0.14, clear: true, both: true }, smoked: { color: 0x0a0d10, roughness: 0.04, opacity: 0.80, clear: true, both: true },
}

const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12, 1.0, shine_);
  vec3 warm_ = vec3(1.0, 0.80, 0.55) * lamps_ * uLit * 62.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.05 * metalnessFactor;`

export function skin(name) {
  const { face, glow = 0, clear, both, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.gloss
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  material.name = name
  material.customProgramCacheKey = () => `motoryacht ${face ?? ''}${glow ? 'glow' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToYacht;\nvarying vec2 vLight;\nvarying vec3 vYacht, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toYacht = uToYacht * modelMatrix;\nvYacht = (toYacht * vec4(position, 1.0)).xyz;\nvFace = mat3(toYacht) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform vec3 uEye;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vYacht, vFace, vUpright;\n${FACES_GLSL.shared}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 glow_ = vec3(0.0), bump_ = vec3(0.0);\n${FACES_GLSL[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.16), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToYacht)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = totalEmissiveRadiance * ${glow ? '(0.15 + 0.85 * uLit)' : '0.0'} + glow_;`)
      .replace('uniform vec3 uEye;', 'uniform vec3 uEye;\nuniform mat4 uToYacht;')
  }
  return material
}
