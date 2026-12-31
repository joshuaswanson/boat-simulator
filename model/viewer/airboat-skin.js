import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const LOOKS = {
  hull: { tone: [0.030, 0.062, 0.028], roughness: 0.40, face: 'scuffed' }, bare: { tone: [0.42, 0.43, 0.43], roughness: 0.44, metalness: 0.6, face: 'milled' }, deck: { tone: [0.33, 0.34, 0.34], roughness: 0.50, metalness: 0.45, face: 'treadplate' }, slick: { tone: [0.030, 0.030, 0.030], roughness: 0.42, face: 'scraped' },
  cream: { tone: [0.66, 0.60, 0.44], roughness: 0.46 }, tube: { tone: [0.58, 0.59, 0.59], roughness: 0.34, metalness: 1, face: 'milled' }, steel: { tone: [0.55, 0.55, 0.54], roughness: 0.30, metalness: 1 },
  block: { tone: [0.040, 0.040, 0.044], roughness: 0.48, face: 'oily' }, cover: { tone: [0.44, 0.020, 0.012], roughness: 0.28 }, chrome: { tone: [0.78, 0.78, 0.78], roughness: 0.10, metalness: 1 }, header: { tone: [0.42, 0.33, 0.24], roughness: 0.38, metalness: 1, face: 'heated' }, cast: { tone: [0.45, 0.45, 0.44], roughness: 0.56, metalness: 1, face: 'oily' }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.75 },
  vinyl: { tone: [0.028, 0.030, 0.030], roughness: 0.46, face: 'grained' }, piped: { tone: [0.60, 0.55, 0.42], roughness: 0.5, face: 'grained' }, wire: { tone: [0.50, 0.030, 0.010], roughness: 0.5 }, yellow: { tone: [0.70, 0.42, 0.020], roughness: 0.45 }, white: { tone: [0.70, 0.70, 0.67], roughness: 0.45 }, red: { tone: [0.50, 0.030, 0.020], roughness: 0.4 }, orange: { tone: [0.65, 0.16, 0.020], roughness: 0.7 },
  rope: { tone: [0.36, 0.30, 0.20], roughness: 0.95 }, wood: { tone: [0.36, 0.20, 0.090], roughness: 0.5, face: 'timber' }, dial: { tone: [0.010, 0.010, 0.010], roughness: 0.3 }, glass: { tone: [0.10, 0.11, 0.11], roughness: 0.04, opacity: 0.16, clear: true },
  lamp: { tone: [0.92, 0.88, 0.80], roughness: 0.25, glows: [1, 0.90, 0.70], glow: 3 }, navRed: { tone: [0.55, 0.020, 0.010], roughness: 0.25, glows: [1, 0.03, 0.01], glow: 2.2 }, navGreen: { tone: [0.020, 0.42, 0.10], roughness: 0.25, glows: [0.01, 1, 0.2], glow: 1.6 },
  propblade: { tone: [0.020, 0.020, 0.022], roughness: 0.34, fades: true }, proptip: { tone: [0.70, 0.42, 0.020], roughness: 0.4, fades: true }, prophub: { tone: [0.62, 0.62, 0.62], roughness: 0.22, metalness: 1 },
  rudderport: { tone: [0.030, 0.062, 0.028], roughness: 0.40 }, rudderstar: { tone: [0.030, 0.062, 0.028], roughness: 0.40 }, rudderportname: { tone: [0.66, 0.60, 0.44], roughness: 0.46 }, rudderstarname: { tone: [0.66, 0.60, 0.44], roughness: 0.46 }, tiebar: { tone: [0.58, 0.59, 0.59], roughness: 0.34, metalness: 1 },
  ...Object.fromEntries([0, 1, 2].map(k => [`needle${k}`, { tone: [0.75, 0.045, 0.012], roughness: 0.5 }])),
  stick: { tone: [0.60, 0.61, 0.61], roughness: 0.3, metalness: 1 }, stickgrip: { tone: [0.018, 0.018, 0.018], roughness: 0.7 },
}

export const FACES = {
  scuffed: /* glsl */`
    {
      float long_ = drift_(vec2(vShip.x * 1.3, vShip.y * 26.0)) * 0.55 + drift_(vec2(vShip.x * 5.0, vShip.y * 90.0 + 7.0)) * 0.45, low = 1.0 - smoothstep(-0.02, 0.20, vShip.y + 0.10 * drift_(vShip.xz * 1.7));
      float bared = smoothstep(0.70, 0.78, long_ + 0.24 * low);
      diffuseColor.rgb *= 0.88 + 0.24 * drift_(vShip.xy * vec2(2.1, 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.43, 0.42), 0.8 * bared);
      metal_ = 0.8 * bared;
      float mud = low * smoothstep(0.30, 0.72, drift_(vec2(vShip.x * 3.0, vShip.y * 9.0)) + 0.25 * low);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.082, 0.050), 0.55 * mud);
      gloss_ = 1.0 + 0.7 * mud;
      metal_ *= 1.0 - mud;
    }`,
  scraped: /* glsl */`
    {
      float long_ = drift_(vec2(vShip.x * 1.1, (vShip.z + vShip.y) * 70.0)) * 0.6 + drift_(vec2(vShip.x * 4.0, (vShip.z - vShip.y) * 190.0)) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.8 + 0.05, smoothstep(0.55, 0.85, long_));
      gloss_ = 0.9 + 0.4 * long_;
    }`,
  milled: /* glsl */`
    {
      float cloud = drift_(vShip.xz * 5.0 + vShip.y * 4.0) * 0.6 + drift_((vShip.xy + vShip.z) * 17.0) * 0.4;
      diffuseColor.rgb *= 0.80 + 0.30 * cloud;
      gloss_ = 0.82 + 0.5 * cloud;
    }`,
  treadplate: /* glsl */`
    {
      vec2 at = mat2(0.70711, 0.70711, -0.70711, 0.70711) * vShip.xz / 0.026, cell = floor(at), f = fract(at) - 0.5;
      float across = mod(cell.x + cell.y, 2.0), near_ = 1.0 - smoothstep(0.18, 0.55, length(fwidth(at))), level_ = smoothstep(0.75, 0.95, facing_.y);
      vec2 bar = across > 0.5 ? f : f.yx, soft = vec2(0.46, 0.13);
      float lens = 1.0 - smoothstep(0.55, 1.0, length(bar / soft));
      vec2 slope = lens * (1.0 - lens) * 4.0 * bar / soft;
      slope = mat2(0.70711, -0.70711, 0.70711, 0.70711) * (across > 0.5 ? slope : slope.yx);
      bump_.xz += 0.55 * slope * near_ * level_;
      float trodden = drift_(vShip.xz * 2.6) * 0.55 + drift_(vShip.xz * 9.0) * 0.45, grime = smoothstep(0.25, 0.85, trodden);
      diffuseColor.rgb *= mix(1.0, 0.66 + 0.16 * lens * near_, 0.6 * grime) * (0.92 + 0.22 * lens * near_ * level_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.135, 0.105), 0.22 * grime * (1.0 - 0.7 * lens * near_));
      metal_ = -0.25 * grime;
      gloss_ = 0.85 + 0.55 * grime;
    }`,
  oily: /* glsl */`
    {
      float film = drift_((vShip.xy + vShip.z) * 11.0) * 0.6 + drift_((vShip.zy - vShip.x) * 31.0) * 0.4;
      diffuseColor.rgb *= 0.68 + 0.5 * film;
      gloss_ = 0.72 + 0.6 * film;
    }`,
  heated: /* glsl */`
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.22, 0.30), 0.75 * smoothstep(0.35, 0.7, drift_(vShip.xy * 9.0 + vShip.z * 7.0)));`,
  grained: /* glsl */`
    {
      vec2 at = (vShip.xy + vShip.z) * 420.0;
      diffuseColor.rgb *= 1.0 + 0.5 * (drift_(at) - 0.5) * (1.0 - smoothstep(0.3, 1.0, length(fwidth(at)))) + 0.25 * (drift_(vShip.xz * 7.0) - 0.5);
    }`,
  timber: /* glsl */`
    diffuseColor.rgb *= 0.72 + 0.56 * drift_(vec2(vShip.x * 4.0, (vShip.y + vShip.z) * 130.0));`,
}

export const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  vec3 warm_ = vec3(1.0, 0.86, 0.66) * lamps_ * uLit * 62.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;`

const WHIP = { above: 2.25, abaft: -2.1, port: -0.6, radius: 0.005 }
const NEVER_THINNER_THAN_A_POINT = /* glsl */`
  if (vShip.y > ${WHIP.above.toFixed(2)} && vShip.x < ${WHIP.abaft.toFixed(2)} && vShip.z < ${WHIP.port.toFixed(2)}) {
    mvPosition.xyz += normalize(normalMatrix * normal) * max(-mvPosition.z / (projectionMatrix[1][1] * 900.0) - ${WHIP.radius.toFixed(3)}, 0.0);
    gl_Position = projectionMatrix * mvPosition;
    vNormal = normalize(mix(vNormal, vec3(0.0, 0.0, 1.0), smoothstep(0.0, 0.5, -mvPosition.z / (projectionMatrix[1][1] * 900.0 * ${WHIP.radius.toFixed(3)}))));
    vFace = mat3(toShip) * (inverse(normalMatrix) * vNormal);
  }`

export function skin(name, looks = LOOKS, lights = worn, faces = FACES) {
  const { tone, face, glow = 0, glows = [0, 0, 0], clear, fades, ...look } = looks[name] ?? LOOKS.tube
  const material = new THREE.MeshStandardMaterial({ ...look, color: new THREE.Color(...tone), emissive: new THREE.Color(...glows), emissiveIntensity: glow, transparent: Boolean(clear || fades), depthWrite: !clear })
  material.name = name
  material.customProgramCacheKey = () => `airboat ${face ?? ''}${glow ? 'glow' : ''}${name === 'white' ? 'whip' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${name === 'white' ? NEVER_THINNER_THAN_A_POINT : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace), bump_ = vec3(0.0);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.6, 0.5, facing_.y), gloss_ = 1.0, metal_ = 0.0;\n${faces[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * gloss_, 0.03, 1.0), min(roughness, 0.24), 0.8 * soaked_);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metalness + metal_, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
