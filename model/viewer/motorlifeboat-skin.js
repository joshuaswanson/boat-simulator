import * as THREE from 'three'
import { FACES, LIGHTING } from './airboat-skin.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { SOAKING_GLSL } from './soaking.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uFlash: { value: 0 }, uWet: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() } }

const ALLOY = [0.46, 0.475, 0.485], BLACK = [0.016, 0.016, 0.017], WHITE = [0.70, 0.71, 0.70], BRONZE = [0.42, 0.27, 0.11], RED = [0.52, 0.020, 0.014]
const LOOKS = {
  hull: { tone: ALLOY, roughness: 0.50, metalness: 0.45, face: 'plated' }, plate: { tone: ALLOY, roughness: 0.50, metalness: 0.45, face: 'weathered' }, well: { tone: ALLOY, roughness: 0.52, metalness: 0.45, face: 'weathered' }, alloy: { tone: ALLOY, roughness: 0.46, metalness: 0.55, face: 'weathered' },
  deck: { tone: [0.42, 0.435, 0.445], roughness: 0.56, metalness: 0.4, face: 'weathered' }, frame: { tone: ALLOY, roughness: 0.46, metalness: 0.5, face: 'weathered' }, weld: { tone: [0.50, 0.51, 0.52], roughness: 0.42, metalness: 0.7 },
  polish: { tone: [0.66, 0.67, 0.67], roughness: 0.24, metalness: 1, face: 'milled' }, tube: { tone: [0.60, 0.615, 0.63], roughness: 0.36, metalness: 0.6, face: 'milled' }, steel: { tone: [0.58, 0.585, 0.59], roughness: 0.30, metalness: 0.75, face: 'milled' },
  rubber: { tone: [0.019, 0.019, 0.020], roughness: 0.72, face: 'chafed' }, black: { tone: BLACK, roughness: 0.5 }, seal: { tone: BLACK, roughness: 0.7 }, console: { tone: [0.021, 0.021, 0.023], roughness: 0.58, face: 'grained' }, vinyl: { tone: [0.022, 0.022, 0.024], roughness: 0.48, face: 'grained' }, cable: { tone: BLACK, roughness: 0.6 }, wire: { tone: [0.10, 0.10, 0.10], roughness: 0.5, metalness: 0.6 },
  grip: { tone: [0.028, 0.032, 0.037], roughness: 0.95, face: 'gritty' }, lining: { tone: [0.33, 0.34, 0.33], roughness: 0.72, face: 'grained' }, white: { tone: WHITE, roughness: 0.32 }, radar: { tone: WHITE, roughness: 0.28 }, orange: { tone: [0.78, 0.115, 0.010], roughness: 0.62, face: 'grained' }, red: { tone: RED, roughness: 0.34 }, green: { tone: [0.02, 0.22, 0.05], roughness: 0.4 },
  rope: { tone: [0.50, 0.48, 0.41], roughness: 0.92, face: 'laid' }, towline: { tone: [0.56, 0.55, 0.50], roughness: 0.92, face: 'laid' }, letters: { tone: BLACK, roughness: 0.5 }, sealwhite: { tone: WHITE, roughness: 0.4 }, sealblue: { tone: [0.012, 0.040, 0.16], roughness: 0.4 }, sealred: { tone: [0.56, 0.030, 0.020], roughness: 0.4 },
  dial: { tone: [0.66, 0.66, 0.63], roughness: 0.4 }, needle: { tone: [0.5, 0.03, 0.02], roughness: 0.4 }, bronze: { tone: BRONZE, roughness: 0.38, metalness: 1, face: 'milled' }, propport: { tone: BRONZE, roughness: 0.32, metalness: 1 }, propstar: { tone: BRONZE, roughness: 0.32, metalness: 1 },
  rudderport: { tone: [0.40, 0.41, 0.41], roughness: 0.5, metalness: 0.5 }, rudderstar: { tone: [0.40, 0.41, 0.41], roughness: 0.5, metalness: 0.5 }, wheel: { tone: [0.64, 0.64, 0.63], roughness: 0.2, metalness: 1 }, throttleport: { tone: RED, roughness: 0.25 }, throttlestar: { tone: RED, roughness: 0.25 },
  glass: { tone: [0.030, 0.038, 0.040], roughness: 0.05, opacity: 0.40, clear: true }, lexan: { tone: [0.30, 0.34, 0.35], roughness: 0.06, opacity: 0.16, clear: true },
  lamp: { tone: [0.90, 0.88, 0.82], roughness: 0.2, glows: [1, 0.93, 0.80], glow: 3 }, amber: { tone: [0.66, 0.27, 0.018], roughness: 0.25 }, navRed: { tone: [0.50, 0.018, 0.010], roughness: 0.25, glows: [1, 0.03, 0.01], glow: 2.2 }, navGreen: { tone: [0.020, 0.36, 0.09], roughness: 0.25, glows: [0.01, 1, 0.2], glow: 1.6 },
  bluelamp: { tone: [0.012, 0.07, 0.55], roughness: 0.12, glows: [0.05, 0.22, 1], glow: 5, by: 'uFlash' },
}

const CLOUDED = /* glsl */`
  vec3 turned_ = abs(facing_);
  bool level_ = turned_.y > 0.6;
  vec2 at = level_ ? vShip.xz : turned_.x > 0.6 ? vShip.zy : vShip.xy;
  float cloud_ = drift_(at * 0.9 + 3.0) * 0.5 + drift_(at * 3.7) * 0.3 + drift_(at * 13.0) * 0.2, runs_ = level_ ? 0.5 : drift_(vec2(at.x * 13.0, at.y * 0.7)) * 0.6 + drift_(vec2(at.x * 43.0, at.y * 1.6)) * 0.4;
  float brushed_ = mix(0.5, drift_(at * vec2(4.0, 260.0)), 1.0 - smoothstep(0.3, 1.0, length(fwidth(at * vec2(4.0, 260.0)))));
  diffuseColor.rgb *= 0.80 + 0.22 * cloud_ + 0.11 * runs_ + 0.07 * brushed_;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.63, 0.63), 0.20 * smoothstep(0.62, 0.92, runs_) * (level_ ? 0.0 : 1.0));
  gloss_ = 0.78 + 0.50 * cloud_ + 0.10 * brushed_;`
const OWN = {
  ...FACES,
  weathered: /* glsl */`{
    ${CLOUDED}
    diffuseColor.rgb *= 1.0 - 0.16 * soaked_;
  }`,
  plated: /* glsl */`{
    ${CLOUDED}
    vec2 sea_ = soaking_(vShip);
    float ragged_ = 0.06 * (drift_(at * vec2(3.0, 5.0)) - 0.5), chine_ = -0.12 + 0.0865 * max(vShip.x + 1.10, 0.0), soft_ = max(fwidth(vShip.y), 0.003);
    float seam_ = abs(fract(vShip.x / 1.22 + 0.31) - 0.5) * 1.22 - 0.61, wide_ = max(0.007, fwidth(vShip.x));
    float weld_ = (1.0 - smoothstep(wide_ * 0.6, wide_ * 1.6, abs(seam_))) * min(0.010 / wide_, 1.0) * step(chine_, vShip.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.57, 0.58), 0.35 * weld_);
    bump_.x += 0.10 * weld_ * sign(seam_) + 0.030 * sin(vShip.x * 5.15 + 1.9) * smoothstep(0.35, 0.8, vShip.y) * step(chine_, vShip.y);
    float over_ = smoothstep(-soft_, soft_, vShip.y - chine_), top_ = 0.33 + 0.67 * smoothstep(-1.0, 8.0, vShip.x), boot_ = over_ * (1.0 - smoothstep(-soft_, soft_, vShip.y - top_));
    float slash_ = vShip.x - 0.709 * (vShip.y - 0.37), edge_ = max(fwidth(slash_), 0.002);
    #define BAND(a, b) (smoothstep(a - edge_, a + edge_, slash_) * (1.0 - smoothstep(b - edge_, b + edge_, slash_)))
    float side_ = smoothstep(0.35, 0.5, abs(facing_.z)) * over_;
    float faded_ = 0.86 + 0.20 * cloud_;
    vec3 stripes_ = mix(mix(vec3(0.72, 0.73, 0.72), vec3(0.010, 0.036, 0.17), BAND(2.79, 2.92)), vec3(0.56, 0.026, 0.016), BAND(3.04, 3.81));
    float painted_ = side_ * BAND(2.74, 3.86);
    diffuseColor.rgb = mix(diffuseColor.rgb, stripes_ * faded_, painted_);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.017, 0.018) * (0.8 + 0.5 * cloud_), boot_);
    metal_ = -0.45 * max(boot_, painted_);
    gloss_ = mix(gloss_, 0.80 + 0.3 * cloud_, max(boot_, painted_));
    float growth_ = 1.0 - over_;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.205, 0.175) * (0.7 + 0.6 * cloud_), 0.5 * growth_);
    gloss_ += 0.3 * growth_;
    soaked_ = max(soaked_, 1.0 - smoothstep(-0.05, 0.03, vShip.y - sea_.y + ragged_));
    diffuseColor.rgb *= 1.0 - 0.18 * soaked_;
  }`,
  chafed: /* glsl */`{
    float scuff = drift_(vec2(vShip.x * 2.1, vShip.y * 9.0)) * 0.6 + drift_(vec2(vShip.x * 17.0, vShip.y * 61.0)) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085), 0.55 * smoothstep(0.55, 0.85, scuff));
    gloss_ = 0.85 + 0.35 * scuff;
  }`,
  gritty: /* glsl */`{
    float near_ = 1.0 - smoothstep(0.3, 1.0, length(fwidth(vShip.xz * 420.0)));
    diffuseColor.rgb *= 0.75 + 0.6 * mix(0.5, drift_(vShip.xz * 420.0), near_) + 0.4 * drift_(vShip.xz * 5.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.097, 0.098), 0.45 * smoothstep(0.45, 0.8, drift_(vShip.xz * 2.3) * 0.7 + drift_(vShip.xz * 11.0) * 0.3));
  }`,
  laid: /* glsl */`{
    float along = (vShip.x + vShip.z) * 420.0 + vShip.y * 300.0, near_ = 1.0 - smoothstep(0.6, 2.2, fwidth(along));
    diffuseColor.rgb *= (0.78 + 0.30 * drift_(vShip.xy * 9.0 + vShip.z * 7.0)) * (1.0 + 0.16 * sin(along) * near_) * (1.0 - 0.35 * soaked_);
  }`,
}

export function skin(name, print) {
  if (name === 'display') return new THREE.MeshStandardMaterial({ name, color: 0x020304, roughness: 0.16, emissive: 0xffffff, emissiveMap: print, emissiveIntensity: 1 })
  const { tone, face, glow = 0, glows = [0, 0, 0], by = 'uLit', clear, ...look } = LOOKS[name] ?? LOOKS.alloy, glsl = OWN[face] ?? '', afloat = glsl.includes('soaking_')
  const material = new THREE.MeshStandardMaterial({ ...look, color: new THREE.Color(...tone), emissive: new THREE.Color(...glows), emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear })
  material.name = name
  material.customProgramCacheKey = () => `motorlifeboat ${face ?? ''}${glow ? by : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * mat3(inverse(uToShip)) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uFlash;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}\n${afloat ? SOAKING_GLSL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace), bump_ = vec3(0.0);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.6, 0.5, facing_.y), gloss_ = 1.0, metal_ = 0.0;\n${glsl}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * gloss_, 0.03, 1.0), min(roughness, 0.20), 0.8 * soaked_);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metalness + metal_, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? `${by} * ${by}` : '0.0'};`)
  }
  return material
}
