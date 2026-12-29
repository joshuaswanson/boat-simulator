import * as THREE from 'three'
import { FACES, LIGHTING } from './airboat-skin.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { DIALS_GLSL, pointers } from './seaplane-dials.js'
import { CABIN } from './seaplane-plan.js'
import { SOAKING_GLSL } from './soaking.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() } }

const CREAM = [0.62, 0.575, 0.43], RED = [0.46, 0.020, 0.012], BARE = [0.60, 0.61, 0.61]
const LOOKS = {
  livery: { tone: CREAM, roughness: 0.27, face: 'livery' }, wing: { tone: CREAM, roughness: 0.29, face: 'wing' }, redpaint: { tone: RED, roughness: 0.25, face: 'painted' }, aileronport: { tone: CREAM, roughness: 0.29, face: 'wing' }, aileronstar: { tone: CREAM, roughness: 0.29, face: 'wing' }, flaps: { tone: CREAM, roughness: 0.29, face: 'wing' }, elevator: { tone: CREAM, roughness: 0.29, face: 'painted' }, rudder: { tone: RED, roughness: 0.25, face: 'painted' },
  float: { tone: [0.54, 0.55, 0.56], roughness: 0.36, metalness: 0.5, face: 'float' }, steerport: { tone: BARE, roughness: 0.4, metalness: 0.9, face: 'milled' }, steerstar: { tone: BARE, roughness: 0.4, metalness: 0.9, face: 'milled' }, tread: { tone: [0.030, 0.030, 0.031], roughness: 0.85, face: 'gritty' },
  steel: { tone: [0.58, 0.58, 0.57], roughness: 0.28, metalness: 1 }, tube: { tone: BARE, roughness: 0.32, metalness: 1, face: 'milled' }, chrome: { tone: [0.78, 0.78, 0.78], roughness: 0.10, metalness: 1 }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.72 }, block: { tone: [0.040, 0.040, 0.044], roughness: 0.46, face: 'oily' }, cast: { tone: [0.42, 0.42, 0.41], roughness: 0.52, metalness: 1, face: 'oily' }, exhaust: { tone: [0.26, 0.17, 0.12], roughness: 0.55, metalness: 0.8, face: 'heated' },
  seam: { tone: [0.060, 0.045, 0.035], roughness: 0.7 }, letters: { tone: [0.016, 0.020, 0.040], roughness: 0.32 }, liner: { tone: [0.46, 0.43, 0.36], roughness: 0.75, face: 'grained' }, quilt: { tone: [0.10, 0.105, 0.10], roughness: 0.85, face: 'quilted' }, panel: { tone: [0.044, 0.045, 0.047], roughness: 0.52, face: 'crackle' }, floor: { tone: [0.23, 0.235, 0.225], roughness: 0.55, face: 'enamel' },
  vinyl: { tone: [0.128, 0.058, 0.031], roughness: 0.43, face: 'hide' }, welt: { tone: [0.075, 0.032, 0.017], roughness: 0.45, face: 'hide' }, thread: { tone: [0.36, 0.29, 0.19], roughness: 0.8 }, webbing: { tone: [0.060, 0.061, 0.058], roughness: 0.78, face: 'webbing' }, matting: { tone: [0.072, 0.071, 0.069], roughness: 0.78, face: 'matting' },
  trim: { tone: [0.40, 0.41, 0.355], roughness: 0.42, face: 'enamel' }, headlining: { tone: [0.56, 0.53, 0.45], roughness: 0.92, face: 'cloth' }, piped: { tone: [0.48, 0.38, 0.25], roughness: 0.5, face: 'grained' }, dials: { tone: [1, 1, 1], roughness: 0.16, face: 'dials' }, white: { tone: [0.70, 0.70, 0.67], roughness: 0.45 }, yellow: { tone: [0.70, 0.42, 0.020], roughness: 0.45 }, red: { tone: [0.50, 0.030, 0.020], roughness: 0.35 },
  rope: { tone: [0.40, 0.34, 0.23], roughness: 0.95, face: 'laid' }, wood: { tone: [0.36, 0.20, 0.090], roughness: 0.42, face: 'timber' }, canvas: { tone: [0.15, 0.16, 0.095], roughness: 0.9, face: 'grained' },
  lamp: { tone: [0.92, 0.88, 0.80], roughness: 0.2, glows: [1, 0.90, 0.70], glow: 3 }, navRed: { tone: [0.55, 0.020, 0.010], roughness: 0.2, glows: [1, 0.03, 0.01], glow: 2.2 }, navGreen: { tone: [0.020, 0.42, 0.10], roughness: 0.2, glows: [0.01, 1, 0.2], glow: 1.6 },
  propblade: { tone: [0.020, 0.020, 0.022], roughness: 0.34, fades: true }, proptip: { tone: [0.70, 0.42, 0.020], roughness: 0.4, fades: true }, prophub: { tone: [0.62, 0.62, 0.62], roughness: 0.18, metalness: 1 },
  yoke: { tone: [0.018, 0.018, 0.018], roughness: 0.42, face: 'grained' }, yokemetal: { tone: [0.56, 0.56, 0.56], roughness: 0.3, metalness: 1 }, throttle: { tone: [0.020, 0.020, 0.020], roughness: 0.35 }, throttlearm: { tone: [0.56, 0.56, 0.56], roughness: 0.3, metalness: 1 },
  glass: { tone: [0.10, 0.11, 0.11], roughness: 0.03, opacity: 0.13, clear: true },
}

const n = v => v.toFixed(3), RED_GLSL = `vec3(${RED.map(n)})`
const WEATHERED = /* glsl */`
  float cloud_ = drift_(vShip.xy * 1.7 + vShip.z * 1.3) * 0.6 + drift_(vShip.xz * 6.3 + vShip.y * 5.1) * 0.4;
  diffuseColor.rgb *= 0.93 + 0.12 * cloud_;
  gloss_ = 0.85 + 0.4 * cloud_;`
const PLATED = /* glsl */`
  float plate_(vec2 at, vec2 pitch, out vec2 dent) {
    vec2 cell = at / pitch, off = (fract(cell) - 0.5) * pitch, edge = 0.5 * pitch - abs(off);
    float soft = max(length(fwidth(at)), 1e-4), near_ = 1.0 - smoothstep(0.004, 0.016, soft);
    float line = 1.0 - smoothstep(0.0012, 0.0012 + 1.4 * soft + 0.0008, min(edge.x, edge.y));
    vec2 row = vec2(edge.x - 0.016, mod(at.y + 0.02, 0.04) - 0.02), column = vec2(mod(at.x + 0.02, 0.04) - 0.02, edge.y - 0.016);
    vec2 rivet = length(row) < length(column) ? row : column;
    float head = 1.0 - smoothstep(0.0022, 0.0048, length(rivet));
    dent = rivet * head * near_ * 90.0;
    return line * (0.18 + 0.5 * near_);
  }`
const ENCLOSED = /* glsl */`
  if (within_) {
    vec3 bounced_ = reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb;
    bounced_ = mix(vec3(dot(bounced_ / (diffuseColor.rgb + 0.004), vec3(0.2126, 0.7152, 0.0722))) * (diffuseColor.rgb + 0.004) * vec3(1.05, 1.0, 0.92), bounced_, 0.25);
    reflectedLight.indirectDiffuse += bounced_ * (2.3 * pow(max(shade_, 0.02), -0.38) - 1.0);
    float shine_ = dot(reflectedLight.indirectSpecular, vec3(0.2126, 0.7152, 0.0722));
    reflectedLight.indirectSpecular = mix(vec3(shine_), reflectedLight.indirectSpecular, 0.15) * mix(vec3(1.0), normalize(diffuseColor.rgb + 0.02) * 1.732, metalness) * vec3(1.04, 1.0, 0.93);
  }`
const ON_FACE = 'vec3 way_ = abs(facing_); vec2 at = way_.y > max(way_.x, way_.z) ? vShip.xz : way_.x > way_.z ? vShip.zy : vShip.xy;'
const LEATHER = /* glsl */`
  float pebble_(vec2 p) {
    vec2 cell = floor(p), off = fract(p);
    float one = 9.0, two = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j), h = fract(sin(vec2(dot(cell + g, vec2(127.1, 311.7)), dot(cell + g, vec2(269.5, 183.3)))) * 43758.5453), r = g + 0.15 + 0.7 * h - off;
      float d = dot(r, r);
      if (d < one) { two = one; one = d; } else if (d < two) two = d;
    }
    return smoothstep(0.02, 0.45, sqrt(two) - sqrt(one));
  }`
const OWN = {
  ...FACES,
  painted: `{ ${WEATHERED} }`,
  livery: /* glsl */`{
    ${WEATHERED}
    float sweep = 1.60 + 0.012 * (1.9 - vShip.x) + 0.0125 * pow(max(0.6 - vShip.x, 0.0), 2.0), above = vShip.y - sweep, soft = max(fwidth(above), 1e-4);
    float below = 1.0 - smoothstep(-soft, soft, above), stripe = smoothstep(0.045 - soft, 0.045 + soft, above) * (1.0 - smoothstep(0.085 - soft, 0.085 + soft, above));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RED_GLSL} * (0.93 + 0.12 * cloud_), max(below, stripe));
    float glare = smoothstep(0.86, 1.20, vShip.x) * smoothstep(0.42, 0.40, abs(vShip.z)) * smoothstep(0.35, 0.45, facing_.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.020), glare);
    gloss_ = mix(gloss_, 2.4, glare);
    vec2 dent;
    float side_ = smoothstep(0.45, 0.6, abs(facing_.z)) * step(vShip.x, -1.78), seam_ = plate_(vec2(vShip.x + 0.30, vShip.y * 0.9 + 0.31), vec2(0.74, 1.30), dent) * side_;
    diffuseColor.rgb *= 1.0 - 0.75 * seam_;
    bump_.xy += dent * side_;
    float sooty = smoothstep(1.75, 0.6, vShip.x) * smoothstep(-2.5, 0.8, vShip.x) * smoothstep(1.34, 1.18, vShip.y + 0.06 * cloud_);
    diffuseColor.rgb *= 1.0 - 0.62 * sooty;
    gloss_ += 0.8 * sooty;
  }`,
  wing: /* glsl */`{
    ${WEATHERED}
    float tip = smoothstep(6.92 - fwidth(vShip.z), 6.92 + fwidth(vShip.z), abs(vShip.z));
    diffuseColor.rgb = mix(diffuseColor.rgb, ${RED_GLSL}, tip);
    vec2 dent;
    float flat_ = smoothstep(0.6, 0.8, abs(facing_.y)) * (1.0 - tip), seam_ = plate_(vec2(vShip.z + 0.2, vShip.x + 0.42), vec2(0.86, 0.80), dent) * flat_;
    diffuseColor.rgb *= 1.0 - 0.7 * seam_;
    bump_.zx += dent * flat_;
  }`,
  float: /* glsl */`{
    float brushed = drift_(vec2(vShip.x * 2.0, (vShip.y + vShip.z) * 60.0)) * 0.5 + drift_(vShip.xy * 4.0 + vShip.z * 3.0) * 0.5, side_ = smoothstep(0.35, 0.6, abs(facing_.z));
    diffuseColor.rgb *= 0.80 + 0.28 * brushed;
    gloss_ = 0.75 + 0.6 * brushed;
    vec2 dent;
    float seam_ = plate_(vec2(vShip.x + 0.17, vShip.y + 0.42), vec2(0.68, 1.60), dent) * side_;
    diffuseColor.rgb *= 1.0 - 0.7 * seam_;
    bump_.xy += dent * side_;
    vec2 sea_ = soaking_(vShip);
    float ragged = 0.025 * (drift_(vShip.xz * vec2(6.0, 6.0) + 3.0) - 0.5), wet_ = 1.0 - smoothstep(-0.03, 0.02, vShip.y - sea_.y + ragged);
    float scum = smoothstep(0.10, -0.12, vShip.y + 0.5 * ragged) * (0.45 + 0.55 * drift_(vec2(vShip.x * 9.0, vShip.y * 3.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.165, 0.12), 0.38 * scum);
    metal_ = -0.4 * scum;
    soaked_ = max(soaked_, wet_);
    diffuseColor.rgb *= 1.0 - 0.22 * wet_;
  }`,
  gritty: /* glsl */`{
    float grit = drift_(vShip.xz * 420.0) * (1.0 - smoothstep(0.3, 1.0, length(fwidth(vShip.xz * 420.0))));
    diffuseColor.rgb *= 0.75 + 0.6 * grit + 0.25 * drift_(vShip.xz * 5.0);
  }`,
  crackle: /* glsl */`{
    vec2 at = abs(facing_.x) > 0.6 ? vShip.zy : vShip.xy + vShip.z;
    float near_ = 1.0 - smoothstep(0.3, 1.0, length(fwidth(at * 520.0)));
    diffuseColor.rgb *= 0.86 + 0.28 * drift_(at * 5.0);
    bump_ += (vec3(drift_(at * 520.0), drift_(at * 520.0 + 9.0), drift_(at * 520.0 + 31.0)) - 0.5) * 0.35 * near_;
  }`,
  hide: /* glsl */`{
    ${ON_FACE}
    float near_ = 1.0 - smoothstep(0.25, 0.9, length(fwidth(at * 430.0))), worn_ = drift_(at * 6.0 + 2.0) * 0.6 + drift_(at * 17.0) * 0.4, step_ = 0.16;
    if (near_ > 0.01) {
      vec2 grain = at * 430.0 + 1.5 * drift_(at * 90.0);
      float here = pebble_(grain);
      vec2 slope = vec2(pebble_(grain + vec2(step_, 0.0)), pebble_(grain + vec2(0.0, step_))) - here;
      vec3 lean = way_.y > max(way_.x, way_.z) ? vec3(slope.x, 0.0, slope.y) : way_.x > way_.z ? vec3(0.0, slope.y, slope.x) : vec3(slope.x, slope.y, 0.0);
      bump_ -= lean * 0.34 * near_;
      diffuseColor.rgb *= mix(1.0, 0.82 + 0.20 * here, near_);
    }
    diffuseColor.rgb *= 0.80 + 0.40 * worn_;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.135, 0.075), 0.20 * smoothstep(0.55, 0.85, drift_(at * 4.3 + 11.0)));
    gloss_ = 0.80 + 0.45 * worn_;
  }`,
  enamel: /* glsl */`{
    ${ON_FACE}
    float near_ = 1.0 - smoothstep(0.3, 1.0, length(fwidth(at * 190.0))), grime = drift_(at * 3.1) * 0.55 + drift_(at * 11.0) * 0.45;
    bump_ += (vec3(drift_(at * 190.0), drift_(at * 190.0 + 9.0), drift_(at * 190.0 + 31.0)) - 0.5) * 0.045 * near_;
    diffuseColor.rgb *= 0.90 + 0.16 * grime;
    float low = smoothstep(1.62, 1.25, vShip.y), scuff = smoothstep(0.74, 0.80, drift_(at * vec2(9.0, 34.0)) * 0.7 + drift_(at * 70.0) * 0.3) * low;
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.22 * low * grime), vec3(0.17, 0.17, 0.165), 0.7 * scuff);
    gloss_ = 0.85 + 0.35 * grime;
  }`,
  cloth: /* glsl */`{
    ${ON_FACE}
    vec2 weave = at * 1500.0;
    float near_ = 1.0 - smoothstep(0.5, 2.0, length(fwidth(weave)));
    diffuseColor.rgb *= 0.95 + 0.08 * drift_(at * 4.0) + 0.05 * near_ * sin(weave.x) * sin(weave.y);
  }`,
  webbing: /* glsl */`{
    ${ON_FACE}
    vec2 weave = vec2(at.x + at.y, at.x - at.y) * 1700.0;
    float near_ = 1.0 - smoothstep(0.6, 2.4, length(fwidth(weave)));
    diffuseColor.rgb *= 0.9 + 0.2 * drift_(at * 22.0) + 0.32 * near_ * sin(weave.x) * sin(weave.y);
  }`,
  matting: /* glsl */`{
    float rib = vShip.z * 6.2832 / 0.011, near_ = 1.0 - smoothstep(0.6, 2.2, fwidth(rib)), top = smoothstep(0.5, 0.8, facing_.y), dust = drift_(vShip.xz * 5.0) * 0.6 + drift_(vShip.xz * 23.0) * 0.4;
    bump_.z += 0.42 * cos(rib) * near_ * top;
    diffuseColor.rgb *= 1.0 - 0.30 * near_ * top * (0.5 - 0.5 * sin(rib));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.135, 0.11), 0.30 * smoothstep(0.42, 0.85, dust) * top);
  }`,
  quilted: /* glsl */`{
    vec2 at = abs(facing_.x) > 0.6 ? vShip.zy : vShip.xy, cell = mat2(0.7071, 0.7071, -0.7071, 0.7071) * at / 0.085;
    vec2 off = abs(fract(cell) - 0.5);
    float soft = max(length(fwidth(cell)), 1e-3), stitch = smoothstep(0.5 - 0.02 - soft, 0.5 - 0.02 + soft, max(off.x, off.y)) * (1.0 - smoothstep(0.1, 0.5, soft));
    diffuseColor.rgb *= (0.86 + 0.28 * drift_(at * 9.0)) * (1.0 - 0.45 * stitch);
  }`,
  laid: /* glsl */`{
    float strand = sin((vShip.x + vShip.z) * 420.0 + vShip.y * 300.0), near_ = 1.0 - smoothstep(0.6, 2.2, fwidth((vShip.x + vShip.z) * 420.0 + vShip.y * 300.0));
    diffuseColor.rgb *= 0.88 + 0.16 * strand * near_;
  }`,
  dials: 'diffuseColor.rgb = dial_(map, vMapUv);',
}

export function skin(name, print, uToShip = worn.uToShip) {
  const { tone, face, glow = 0, glows = [0, 0, 0], clear, fades, ...look } = LOOKS[name] ?? LOOKS.steel, dials = face === 'dials', soaks = face === 'float', plated = ['livery', 'wing', 'float'].includes(face)
  const material = new THREE.MeshStandardMaterial({ ...look, map: dials ? print : null, color: new THREE.Color(...tone), emissive: new THREE.Color(...dials ? [1, 0.93, 0.80] : glows), emissiveIntensity: dials ? 0.55 : glow, transparent: Boolean(clear || fades), depthWrite: !clear, side: clear ? THREE.DoubleSide : THREE.FrontSide })
  material.name = name
  material.customProgramCacheKey = () => `seaplane ${face ?? ''}${glow ? 'glow' : ''}${clear ? 'clear' : ''}${name === 'thread' ? name : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, dials && pointers, { uToShip })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\ncentroid varying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}\n${soaks ? SOAKING_GLSL : ''}\n${plated ? PLATED : ''}\n${dials ? DIALS_GLSL : ''}\n${face === 'hide' ? LEATHER : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace), bump_ = vec3(0.0);\nbool within_ = all(greaterThan(vShip, vec3(${CABIN.low.map(n)}))) && all(lessThan(vShip, vec3(${CABIN.high.map(n)})));\nfloat soaked_ = within_ ? 0.0 : uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.6, 0.5, facing_.y), gloss_ = 1.0, metal_ = 0.0;\n${OWN[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * gloss_, 0.03, 1.0), min(roughness, 0.16), 0.8 * soaked_);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metalness + metal_, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', clear ? '' : (name === 'thread' ? LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', 'max(pow(texture2D(uDay, vLight).r, 3.0), 0.2)') : LIGHTING) + (dials ? '' : ENCLOSED))
      .replace('#include <emissivemap_fragment>', dials ? 'totalEmissiveRadiance *= diffuseColor.rgb * (0.25 + 0.75 * uLit);' : `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
