import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { COVER_GLSL } from './freighter-containers.js'
import { WHEELHOUSE } from './freighter-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uStowed: { value: null },
}

export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const LOOKS = {
  hull: { color: 0x122c50, roughness: 0.42, face: 'plated' }, boot: { color: 0x7d2a20, roughness: 0.6, face: 'plated' }, white: { color: 0xe4e4de, roughness: 0.42, face: 'painted' }, deck: { color: 0x5e372c, roughness: 0.72, face: 'trodden' }, hatch: { color: 0x653b30, roughness: 0.7, face: 'trodden' }, coaming: { color: 0x68342a, roughness: 0.62, face: 'painted' },
  rail: { color: 0xdedfda, roughness: 0.45, thread: true }, steel: { color: 0x8d9092, roughness: 0.5 }, iron: { color: 0x1c1d1f, roughness: 0.55 }, yellow: { color: 0xd49a1c, roughness: 0.45 }, orange: { color: 0xd8541a, roughness: 0.36, face: 'painted' },
  funnel: { color: 0x122c50, roughness: 0.42, face: 'painted' }, band: { color: 0xc8611f, roughness: 0.42, face: 'painted' }, soot: { color: 0x101010, roughness: 0.7 }, bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, wire: { color: 0x474745, roughness: 0.6, thread: true }, rope: { color: 0x9aa08c, roughness: 0.95 }, grating: { color: 0x7d8284, roughness: 0.6 }, roof: { color: 0x5c7466, roughness: 0.75, face: 'trodden' },
  glass: { color: 0x07090b, roughness: 0.05 }, litglass: { color: 0x0b0a08, roughness: 0.06, emissive: 0xffcf94, glow: 1.1 }, navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf0f0ea, roughness: 0.5, emissive: 0xfff0d8, glow: 2.6 },
  liner: { color: 0xc4c6c0, roughness: 0.55 }, ceiling: { color: 0xcfd0ca, roughness: 0.7 }, floor: { color: 0x33404c, roughness: 0.62, face: 'speckled' }, desk: { color: 0x8f9698, roughness: 0.45 }, bench: { color: 0x5a5f61, roughness: 0.5 }, dark: { color: 0x26282a, roughness: 0.5 }, keys: { color: 0x35373a, roughness: 0.6 }, plastic: { color: 0x141516, roughness: 0.42 }, rubber: { color: 0x17181a, roughness: 0.8 }, leather: { color: 0x1d2a3a, roughness: 0.55 },
  wood: { color: 0x7d5532, roughness: 0.38, face: 'grained' }, wheel: { color: 0x18181a, roughness: 0.55 }, wheelsteel: { color: 0xb9bbb9, roughness: 0.3, metalness: 1 }, red: { color: 0xb02318, roughness: 0.35 }, grey: { color: 0x8a8d8e, roughness: 0.5 },
  litGreen: { color: 0x0c4a1c, roughness: 0.4, emissive: 0x28ff60, glow: 0.8, always: true }, litRed: { color: 0x5a0f0a, roughness: 0.4, emissive: 0xff3018, glow: 0.9, always: true }, litAmber: { color: 0x5a3a08, roughness: 0.4, emissive: 0xffa020, glow: 0.8, always: true },
  facing: { color: 0x050606, roughness: 0.16, emissive: 0xffffff, glow: 0.62, always: true, pictured: true }, paper: { color: 0xffffff, roughness: 0.85, printed: true },
  windscreen: { color: 0x7f9696, roughness: 0.03, opacity: 0.14, clear: true, both: true },
}

const FACES = {
  plated: /* glsl */`
    {
      float strake = vShip.y / 2.4, row = floor(strake), butt = vShip.x / 11.0 + 0.5 * mod(row, 2.0) + 0.37 * chance(vec2(row, 5.0));
      float near_ = 1.0 - smoothstep(0.10, 0.55, fwidth(strake)), lap = fract(strake);
      float lapped = (smoothstep(0.0, 0.020, lap) - smoothstep(0.02, 0.16, lap)) * near_, jointed = seam(butt, 0.0022) * near_;
      bump_.y -= 0.16 * lapped;
      diffuseColor.rgb *= 1.0 + 0.10 * (chance(vec2(row, floor(butt))) - 0.5) * near_ - 0.22 * jointed;
      float run_ = drift_(vec2(vShip.x * 1.9, vShip.y * 0.10)) * drift_(vec2(vShip.x * 0.21 + 9.0, 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.062, 0.030), 0.13 * smoothstep(0.30, 0.62, run_));
      gloss_ = 0.82 + 0.45 * drift_(vShip.xy * vec2(0.16, 0.5));
    }`,
  painted: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 2.3, vShip.y * 0.22)) * drift_(vec2((vShip.x + vShip.z) * 0.33, vShip.y * 0.5 + 4.0));
      diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.30, 0.70, streak) - 0.05 * drift_(vShip.xz * 0.45);
    }`,
  trodden: /* glsl */`
    {
      float worn_ = drift_(vShip.xz * 0.35) * 0.5 + drift_(vShip.xz * 1.7 + 4.0) * 0.3 + drift_(vShip.xz * 6.0) * 0.2;
      diffuseColor.rgb *= 0.78 + 0.42 * worn_;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.055, 0.028), 0.45 * smoothstep(0.62, 0.80, worn_));
      gloss_ = 0.8 + 0.4 * worn_;
    }`,
  grained: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2((vShip.x + vShip.z) * 34.0, vShip.y * 3.0));`,
  speckled: /* glsl */`
    diffuseColor.rgb *= 0.88 + 0.24 * drift_(vShip.xz * 90.0) * (1.0 - smoothstep(0.004, 0.02, fwidth(vShip.x))) + 0.08 * drift_(vShip.xz * 0.9);`,
}

const n = v => v.toFixed(3)
const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0) COVERED, upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  vec3 warm_ = vec3(1.0, 0.76, 0.48) * lamps_ * uLit * 62.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;`

const INDOORS = /* glsl */`
  {
    vec3 low = vec3(${WHEELHOUSE.low.map(n)}), high = vec3(${WHEELHOUSE.high.map(n)});
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.015 + 0.55 * material.roughness * material.roughness * (0.4 + reach);
    vec3 hit = from + way * reach, open_sky = getIBLIrradiance(normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))) / PI, seen = vec3(0.36);
    float tall = hit.y - low.y;
    if (reach == far.y) seen = way.y > 0.0 ? vec3(0.40) : vec3(0.05, 0.07, 0.09);
    else if (way.x > 0.0 || reach == far.z) {
      float pane = smoothstep(1.05 - soft, 1.05 + soft, tall) * (1.0 - smoothstep(2.35 - soft, 2.35 + soft, tall));
      seen = mix(seen, mix(vec3(0.30, 0.36, 0.40), vec3(1.7), smoothstep(-0.05, 0.10, way.y)), pane);
    }
    vec3 bounced = seen * open_sky + vec3(0.95, 0.97, 1.0) * uLit * (0.03 + 0.25 * exp(-14.0 * abs(1.0 - way.y)) * step(0.0, way.y));
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
    vec3 shine = mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness));
    reflectedLight.indirectSpecular = bounced * shine * mix(1.0, 0.45, material.roughness);
    reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb) * 3.4 + warm_ * vec3(0.33, 0.43, 0.66) * diffuseColor.rgb;
    float shaded_ = 1.0 - smoothstep(2.30, 2.45, vShip.y - low.y);
    reflectedLight.directDiffuse *= shaded_;
    reflectedLight.directSpecular *= shaded_;
  }`

const THREAD = 'transformed += normal * max(0.0008 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.02, 0.0) / length(modelMatrix[0].xyz);\n'

export function skin(name, { lights = worn, inside = false, print } = {}) {
  const { face, glow = 0, clear, both, thread, printed, pictured, always, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.white
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  if (pictured) material.emissiveMap = print
  material.name = name
  material.customProgramCacheKey = () => `freighter ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${pictured ? 'pictured' : ''}${thread ? 'thread' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}${COVER_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.36), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING.replace('COVERED', inside ? '' : '* mix(0.10, 1.0, openSky(vShip + facing_ * 0.05, facing_, vec2(1.0, 0.0)))') + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', `${pictured ? '#include <emissivemap_fragment>\n' : ''}totalEmissiveRadiance *= ${always ? '1.0' : glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
