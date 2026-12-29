import * as THREE from 'three'
import { FACES, LIGHTING } from './airboat-skin.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { SOAKING_GLSL } from './soaking.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() } }

const GREY = [0.175, 0.205, 0.222], STEEL = [0.42, 0.42, 0.41], IRON = [0.105, 0.115, 0.12]
const LOOKS = {
  hull: { tone: GREY, roughness: 0.52, face: 'planked' }, transom: { tone: GREY, roughness: 0.52, face: 'planked' }, strake: { tone: GREY, roughness: 0.58, face: 'chafed' }, armour: { tone: [0.168, 0.197, 0.213], roughness: 0.48, face: 'plated' }, ramp: { tone: [0.168, 0.197, 0.213], roughness: 0.48, face: 'plated' },
  rampin: { tone: [0.16, 0.185, 0.198], roughness: 0.52, face: 'trodden' }, deck: { tone: [0.135, 0.155, 0.166], roughness: 0.74, face: 'trodden' }, floor: { tone: [0.135, 0.152, 0.160], roughness: 0.72, face: 'trodden' },
  ply: { tone: [0.185, 0.213, 0.228], roughness: 0.60, face: 'brushed' }, frame: { tone: [0.180, 0.208, 0.222], roughness: 0.58, face: 'brushed' }, coaming: { tone: GREY, roughness: 0.56, face: 'brushed' }, box: { tone: [0.170, 0.197, 0.212], roughness: 0.56, face: 'brushed' },
  grit: { tone: [0.034, 0.035, 0.037], roughness: 0.95, face: 'gritty' }, steel: { tone: STEEL, roughness: 0.42, metalness: 1, face: 'milled' }, iron: { tone: IRON, roughness: 0.55, metalness: 0.5, face: 'rusting' }, wire: { tone: [0.22, 0.205, 0.185], roughness: 0.52, metalness: 1, face: 'rusting' },
  black: { tone: [0.020, 0.020, 0.021], roughness: 0.55 }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.85 }, bronze: { tone: [0.42, 0.27, 0.11], roughness: 0.36, metalness: 1, face: 'milled' }, brass: { tone: [0.55, 0.38, 0.13], roughness: 0.34, metalness: 1, face: 'milled' }, screw: { tone: [0.42, 0.27, 0.11], roughness: 0.3, metalness: 1 }, rudder: { tone: [0.020, 0.021, 0.022], roughness: 0.6 },
  rope: { tone: [0.33, 0.265, 0.17], roughness: 0.95, face: 'laid' }, canvas: { tone: [0.185, 0.172, 0.105], roughness: 0.95, face: 'grained' }, drab: { tone: [0.088, 0.088, 0.040], roughness: 0.66, face: 'brushed' }, stencil: { tone: [0.55, 0.53, 0.38], roughness: 0.75 }, letters: { tone: [0.62, 0.63, 0.62], roughness: 0.6, face: 'worn' }, red: { tone: [0.40, 0.022, 0.016], roughness: 0.4, face: 'brushed' },
  wood: { tone: [0.33, 0.215, 0.12], roughness: 0.62, face: 'timber' }, gun: { tone: [0.052, 0.054, 0.056], roughness: 0.46, metalness: 0.70, face: 'oily' }, gunsteel: { tone: [0.17, 0.17, 0.165], roughness: 0.34, metalness: 0.9, face: 'oily' }, mount: { tone: [0.085, 0.092, 0.092], roughness: 0.52, metalness: 0.2, face: 'oily' }, can: { tone: [0.082, 0.090, 0.046], roughness: 0.52, face: 'oily' }, stencil: { tone: [0.58, 0.50, 0.22], roughness: 0.6 }, webbing: { tone: [0.27, 0.23, 0.145], roughness: 0.92 }, copper: { tone: [0.62, 0.28, 0.13], roughness: 0.28, metalness: 1 }, grip: { tone: [0.028, 0.025, 0.022], roughness: 0.48 }, engraved: { tone: [0.55, 0.55, 0.52], roughness: 0.5 },
  dial: { tone: [0.010, 0.010, 0.010], roughness: 0.3 }, white: { tone: [0.66, 0.66, 0.62], roughness: 0.5 }, wheel: { tone: [0.030, 0.030, 0.031], roughness: 0.42, face: 'worn' }, shift: { tone: STEEL, roughness: 0.32, metalness: 1, face: 'milled' },
  ...Object.fromEntries([0, 1, 2].map(k => [`needle${k}`, { tone: [0.66, 0.66, 0.62], roughness: 0.5 }])),
  lamp: { tone: [0.90, 0.86, 0.78], roughness: 0.25, glows: [1, 0.90, 0.70], glow: 3 }, navRed: { tone: [0.50, 0.018, 0.010], roughness: 0.25, glows: [1, 0.03, 0.01], glow: 2.2 }, navGreen: { tone: [0.020, 0.36, 0.09], roughness: 0.25, glows: [0.01, 1, 0.2], glow: 1.6 },
}

const PAINT = /* glsl */`
  vec3 turned_ = abs(facing_);
  bool level_ = turned_.y > 0.6;
  vec2 at = level_ ? vShip.xz : turned_.x > 0.6 ? vShip.zy : vShip.xy;
  float cloud_ = drift_(at * 1.3 + 3.0) * 0.5 + drift_(at * 4.7) * 0.3 + drift_(at * 17.0) * 0.2, runs_ = level_ ? 0.5 : drift_(vec2(at.x * 24.0, at.y * 1.1)) * 0.65 + drift_(vec2(at.x * 71.0, at.y * 2.3)) * 0.35;
  diffuseColor.rgb *= 0.86 + 0.20 * cloud_ + 0.09 * runs_;
  gloss_ = 0.84 + 0.42 * cloud_;`
const BARED = /* glsl */`
  float grain_ = drift_(at * vec2(5.0, 150.0)) * 0.6 + drift_(at * vec2(13.0, 390.0)) * 0.4;
  vec3 wood_ = vec3(0.200, 0.160, 0.115) * (0.72 + 0.5 * grain_);`
const RUST = 'vec3(0.150, 0.056, 0.022)'
const AFLOAT = /* glsl */`
  vec2 sea_ = soaking_(vShip);
  float ragged_ = 0.05 * (drift_(at * vec2(5.0, 7.0)) - 0.5), slime_ = smoothstep(0.20, 0.02, vShip.y + ragged_) * (0.4 + 0.6 * drift_(vec2(vShip.x * 8.0, vShip.y * 3.0)));
  float bottom_ = 1.0 - smoothstep(-0.004, 0.004, vShip.y - 0.085);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.018, 0.019) * (0.8 + 0.4 * cloud_), bottom_);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.088, 0.055), 0.34 * slime_);
  soaked_ = max(soaked_, 1.0 - smoothstep(-0.05, 0.03, vShip.y - sea_.y + ragged_));
  diffuseColor.rgb *= 1.0 - 0.30 * soaked_;`
const OWN = {
  ...FACES,
  brushed: /* glsl */`{
    ${PAINT} ${BARED}
    float knocked = smoothstep(0.70, 0.76, drift_(at * vec2(19.0, 47.0)) * 0.45 + drift_(at * vec2(71.0, 160.0)) * 0.25 + drift_(at * 0.8 + 21.0) * 0.30);
    diffuseColor.rgb *= 0.94 + 0.09 * grain_;
    diffuseColor.rgb = mix(diffuseColor.rgb, wood_, 0.6 * knocked);
    gloss_ += 0.5 * knocked;
  }`,
  planked: /* glsl */`{
    ${PAINT} ${BARED}
    diffuseColor.rgb *= 0.96 + 0.06 * grain_;
    float scrape = smoothstep(0.76, 0.79, drift_(at * vec2(1.7, 21.0) + 9.0) * 0.6 + drift_(at * vec2(9.0, 63.0)) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, wood_, 0.75 * scrape);
    float weeps = smoothstep(0.60, 0.95, drift_(vec2(at.x * 9.0, 2.0)) * 0.55 + drift_(vec2(at.x * 38.0, at.y * 0.8)) * 0.45) * smoothstep(0.15, 0.95, vShip.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RUST} * 1.6, 0.30 * weeps);
    ${AFLOAT}
  }`,
  chafed: /* glsl */`{
    ${PAINT} ${BARED}
    float rubbed = smoothstep(0.52, 0.62, drift_(at * vec2(2.3, 9.0)) * 0.6 + drift_(at * vec2(16.0, 70.0)) * 0.4) * smoothstep(0.75, 0.98, abs(facing_.z));
    diffuseColor.rgb = mix(diffuseColor.rgb, wood_, 0.72 * rubbed);
    gloss_ += 0.4 * rubbed;
    ${AFLOAT}
  }`,
  plated: /* glsl */`{
    ${PAINT}
    float bite = drift_(at * 1.4 + 5.0) * 0.30 + drift_(at * vec2(19.0, 14.0)) * 0.25 + drift_(at * 61.0) * 0.27 + drift_(at * 170.0) * 0.18, rust = smoothstep(0.66, 0.75, bite), chip = smoothstep(0.645, 0.66, bite) * (1.0 - rust);
    float weeps = smoothstep(0.62, 0.95, drift_(vec2(at.x * 31.0, at.y * 1.4)) * 0.6 + drift_(vec2(at.x * 7.0, 1.0)) * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RUST} * 1.5, 0.38 * weeps);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.25, 0.25), 0.35 * chip);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RUST} * (0.6 + 0.9 * drift_(at * 140.0)), 0.70 * rust);
    gloss_ = mix(gloss_, 1.7, rust);
    ${AFLOAT}
  }`,
  trodden: /* glsl */`{
    ${PAINT} ${BARED}
    float inWell = step(-0.45, vShip.x) * step(vShip.y, 0.5), tread = drift_(at * vec2(1.1, 2.6)) * 0.42 + drift_(at * vec2(6.0, 9.0)) * 0.33 + drift_(at * 41.0) * 0.25;
    float worn_ = smoothstep(0.60, 0.70, tread + 0.09 * inWell * (1.0 - smoothstep(0.2, 1.0, abs(vShip.z))));
    diffuseColor.rgb = mix(diffuseColor.rgb, vShip.x > 4.9 ? ${RUST} * 1.3 : wood_ * 0.75, 0.62 * worn_);
    float sandy = smoothstep(0.46, 0.80, drift_(at * 2.3 + 11.0) * 0.6 + drift_(at * 13.0) * 0.4 + 0.10 * inWell);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.215, 0.180, 0.125) * (0.7 + 0.5 * drift_(at * 210.0)), 0.36 * sandy);
    gloss_ += 0.4 * max(worn_, sandy);
    diffuseColor.rgb *= 1.0 - 0.30 * soaked_;
  }`,
  rusting: /* glsl */`{
    ${PAINT}
    float rust = smoothstep(0.42, 0.85, drift_(at * 41.0 + vShip.z * 3.0) * 0.45 + drift_(at * 133.0) * 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RUST}, 0.42 * rust);
    metal_ = -0.5 * rust;
    gloss_ += 0.5 * rust;
  }`,
  worn: /* glsl */`{
    ${PAINT}
    diffuseColor.rgb *= 0.84 + 0.22 * drift_(at * 31.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.13, 0.135), 0.35 * smoothstep(0.55, 0.85, drift_(at * vec2(53.0, 71.0)) * 0.5 + drift_(at * 190.0) * 0.5));
  }`,
  gritty: /* glsl */`{
    float near_ = 1.0 - smoothstep(0.3, 1.0, length(fwidth(vShip.xz * 420.0)));
    diffuseColor.rgb *= 0.75 + 0.6 * mix(0.5, drift_(vShip.xz * 420.0), near_) + 0.4 * drift_(vShip.xz * 5.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.175, 0.150, 0.110), 0.30 * smoothstep(0.4, 0.8, drift_(vShip.xz * 7.0)));
  }`,
  laid: /* glsl */`{
    float strand = sin((vShip.x + vShip.z) * 420.0 + vShip.y * 300.0), near_ = 1.0 - smoothstep(0.6, 2.2, fwidth((vShip.x + vShip.z) * 420.0 + vShip.y * 300.0));
    diffuseColor.rgb *= (0.78 + 0.30 * drift_(vShip.xy * 9.0 + vShip.z * 7.0)) * (1.0 + 0.16 * strand * near_) * (1.0 - 0.35 * soaked_);
  }`,
}

export function skin(name) {
  const { tone, face, glow = 0, glows = [0, 0, 0], ...look } = LOOKS[name] ?? LOOKS.iron, glsl = OWN[face] ?? '', afloat = glsl.includes('soaking_')
  const material = new THREE.MeshStandardMaterial({ ...look, color: new THREE.Color(...tone), emissive: new THREE.Color(...glows), emissiveIntensity: glow })
  material.name = name
  material.customProgramCacheKey = () => `landingcraft ${face ?? ''}${glow ? 'glow' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}\n${afloat ? SOAKING_GLSL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace), bump_ = vec3(0.0);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.6, 0.5, facing_.y), gloss_ = 1.0, metal_ = 0.0;\n${glsl}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * gloss_, 0.03, 1.0), min(roughness, 0.22), 0.8 * soaked_);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metalness + metal_, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
