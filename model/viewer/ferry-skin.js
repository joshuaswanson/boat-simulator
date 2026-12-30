import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { WHEELHOUSE } from './ferry-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 },
}

export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const GREEN = 0x0b6a48, WHITE = 0xe6e6e0, CABIN_LIGHT = { color: 0x5b4a33, roughness: 0.08, emissive: 0xffd9a0, glow: 0.75 }
const LOOKS = {
  side: { color: WHITE, roughness: 0.40, face: 'plated', open: true }, band: { color: GREEN, roughness: 0.38, face: 'plated', open: true }, bottom: { color: 0x17191b, roughness: 0.6, face: 'plated', unlamped: true }, rub: { color: 0x1b1a19, roughness: 0.85, face: 'scuffed', unlamped: true },
  white: { color: WHITE, roughness: 0.42, face: 'painted' }, inner: { color: 0xd3d3cb, roughness: 0.62, face: 'ribbed' }, green: { color: GREEN, roughness: 0.42, face: 'painted' }, rail: { color: GREEN, roughness: 0.42, thread: true, open: true },
  cardeck: { color: 0x3a3c3f, roughness: 0.62, face: 'laned' }, sundeck: { color: 0xa3a5a5, roughness: 0.78, face: 'trodden' }, greendeck: { color: 0x1d6b50, roughness: 0.72, face: 'trodden' }, yellow: { color: 0xdca416, roughness: 0.45, face: 'painted' }, hazard: { color: 0xe0a818, roughness: 0.5, face: 'striped' }, grey: { color: 0x85888a, roughness: 0.55, face: 'painted' },
  steel: { color: 0xb2b4b4, roughness: 0.45 }, iron: { color: 0x2c2d2f, roughness: 0.5 }, glass: { color: 0x0a0d10, roughness: 0.04 }, litglass: CABIN_LIGHT, clear: { color: 0xa6c0bb, roughness: 0.05, opacity: 0.22, clear: true, both: true }, windscreen: { color: 0x7f9696, roughness: 0.03, opacity: 0.14, clear: true, both: true },
  solar: { color: 0x10182c, roughness: 0.10, face: 'cells' }, soot: { color: 0x191919, roughness: 0.7 }, orange: { color: 0xe0641a, roughness: 0.38, face: 'painted' }, bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, sign: { color: GREEN, roughness: 0.5 }, letters: { color: WHITE, roughness: 0.42 }, name: { color: WHITE, roughness: 0.42, open: true }, gilt: { color: 0xd9b248, roughness: 0.4 }, tee: { color: GREEN, roughness: 0.4 },
  rope: { color: 0xa9a28a, roughness: 0.9, thread: true }, canvas: { color: 0x262628, roughness: 0.85 }, navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf0f0ea, roughness: 0.5, emissive: 0xfff0d8, glow: 2.4 },
  liner: { color: 0xcdccc2, roughness: 0.55 }, ceiling: { color: 0xcccdca, roughness: 0.6 }, floor: { color: 0x40545f, roughness: 0.7, face: 'speckled' }, frame: { color: 0x31393d, roughness: 0.5 }, cream: { color: 0xcdc5a9, roughness: 0.45 }, marks: { color: 0x2a2a28, roughness: 0.5, emissive: 0xfff1d6, glow: 0.42, always: true }, desk: { color: 0x66696c, roughness: 0.45 }, bench: { color: 0x77797b, roughness: 0.5 }, dark: { color: 0x26282a, roughness: 0.5 }, keys: { color: 0x35373a, roughness: 0.6 }, plastic: { color: 0x141516, roughness: 0.42 }, rubber: { color: 0x17181a, roughness: 0.8 }, leather: { color: 0x1f2e2a, roughness: 0.42 },
  wood: { color: 0x8a4f2a, roughness: 0.36, face: 'grained' }, ball: { color: 0x0d5b38, roughness: 0.3 }, chrome: { color: 0xd0d0d0, roughness: 0.14, metalness: 1 }, sheetpaper: { color: 0xe0e0d8, roughness: 0.8 }, wheel: { color: 0x18181a, roughness: 0.55 }, wheelsteel: { color: 0xb9bbb9, roughness: 0.3, metalness: 1 }, red: { color: 0xb02318, roughness: 0.35 },
  litGreen: { color: 0x0c4a1c, roughness: 0.4, emissive: 0x28ff60, glow: 0.8, always: true }, litRed: { color: 0x5a0f0a, roughness: 0.4, emissive: 0xff3018, glow: 0.9, always: true }, litAmber: { color: 0x5a3a08, roughness: 0.4, emissive: 0xffa020, glow: 0.8, always: true },
  facing: { color: 0x050606, roughness: 0.16, emissive: 0xffffff, glow: 0.62, always: true, pictured: true }, paper: { color: 0xffffff, roughness: 0.85, printed: true },
}

const PLATED = /* glsl */`
      float strake = vShip.y / 2.7, row = floor(strake), butt = vShip.x / 12.0 + 0.5 * mod(row, 2.0) + 0.37 * chance(vec2(row, 5.0));
      float near_ = 1.0 - smoothstep(0.10, 0.55, fwidth(strake)), lap = fract(strake);
      bump_.y -= 0.05 * (smoothstep(0.0, 0.020, lap) - smoothstep(0.02, 0.10, lap)) * near_;
      diffuseColor.rgb *= 1.0 - 0.09 * seam(butt, 0.0016) * near_ - 0.05 * drift_(vec2(vShip.x * 1.7, vShip.y * 0.12)) * drift_(vec2(vShip.x * 0.23 + 9.0, 3.0));
      gloss_ = 0.85 + 0.35 * drift_(vShip.xy * vec2(0.16, 0.5));`
const LINE = (at, half_) => `(1.0 - smoothstep(${half_} - 0.5 * soft_, ${half_} + 0.5 * soft_, abs(across_ - ${at}))) * min(${2 * half_} / soft_, 1.0)`
const FACES = {
  plated: `{${PLATED}
      float run_ = drift_(vec2(vShip.x * 1.6, vShip.y * 0.14)) * drift_(vec2(vShip.x * 0.19 + 5.0, 2.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.095, 0.045), 0.035 * smoothstep(0.34, 0.62, run_));
    }`,
  painted: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 2.3, vShip.y * 0.22)) * drift_(vec2((vShip.x + vShip.z) * 0.33, vShip.y * 0.5 + 4.0));
      diffuseColor.rgb *= 1.0 - 0.07 * smoothstep(0.30, 0.70, streak) - 0.03 * drift_(vShip.xz * 0.45);
    }`,
  scuffed: /* glsl */`
    diffuseColor.rgb *= 0.75 + 0.7 * drift_(vec2((vShip.x + vShip.z) * 0.9, vShip.y * 6.0)) * drift_(vShip.xz * 2.3);`,
  ribbed: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 1.9, vShip.y * 0.30)) * drift_(vec2((vShip.x + vShip.z) * 0.27, vShip.y * 0.6 + 4.0)), low_ = 1.0 - smoothstep(2.3, 3.6, vShip.y);
      diffuseColor.rgb *= 1.0 - 0.04 * smoothstep(0.25, 0.70, streak);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.115, 0.065), 0.05 * smoothstep(0.48, 0.80, streak) + 0.05 * low_ * drift_(vShip.xz * 1.7 + vShip.y));
    }`,
  trodden: /* glsl */`
    {
      float worn_ = drift_(vShip.xz * 0.35) * 0.5 + drift_(vShip.xz * 1.7 + 4.0) * 0.3 + drift_(vShip.xz * 6.0) * 0.2;
      diffuseColor.rgb *= 0.86 + 0.24 * worn_;
      gloss_ = 0.85 + 0.3 * worn_;
    }`,
  laned: /* glsl */`
    if (facing_.y > 0.5) {
      float across_ = abs(vShip.z), soft_ = max(fwidth(vShip.z), 0.012), run_ = 1.0 - smoothstep(56.6, 57.0, abs(vShip.x)), wear_ = drift_(vShip.xz * vec2(1.4, 5.0)) * 0.6 + drift_(vShip.xz * vec2(6.0, 17.0)) * 0.4;
      float beside_ = min(min(abs(across_ - 0.75), abs(across_ - 2.25)), min(min(abs(across_ - 3.70), abs(across_ - 5.20)), min(min(abs(across_ - 8.50), abs(across_ - 10.0)), min(abs(across_ - 11.2), abs(across_ - 12.7)))));
      diffuseColor.rgb *= 0.78 + 0.40 * drift_(vShip.xz * vec2(0.22, 0.6)) + 0.16 * drift_(vShip.xz * 3.1);
      diffuseColor.rgb *= 1.0 - 0.30 * exp(-beside_ * beside_ * 22.0) * drift_(vec2(vShip.x * 0.13, vShip.z * 2.0));
      vec2 leak_ = vec2(vShip.x / 5.4, vShip.z / 2.96);
      float drip_ = chance(floor(leak_) + 17.0), spot_ = length((fract(leak_) - 0.5 - 0.3 * (vec2(chance(floor(leak_) + 3.0), chance(floor(leak_) + 9.0)) - 0.5)) * vec2(5.4, 2.96));
      diffuseColor.rgb *= 1.0 - 0.45 * step(0.45, drip_) * smoothstep(0.42 * drip_ + 0.10, 0.02, spot_ + 0.14 * drift_(vShip.xz * 7.0));
      float line_ = max(max(${LINE('0.0', 0.06)}, ${LINE('2.97', 0.06)}), ${LINE('10.6', 0.06)} * step(abs(vShip.x), 50.0)) * run_;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.42, 0.030), line_ * (0.92 - 0.55 * smoothstep(0.40, 0.72, wear_)));
      gloss_ = 0.80 + 0.35 * wear_;
    }`,
  striped: /* glsl */`
    {
      float at_ = (vShip.z + vShip.y) / 0.62, soft_ = fwidth(at_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), smoothstep(0.25 - soft_, 0.25 + soft_, abs(fract(at_) - 0.5)));
    }`,
  cells: /* glsl */`
    {
      vec2 at_ = vShip.xz / 0.166;
      float fine = 1.0 - smoothstep(0.15, 0.6, max(fwidth(at_.x), fwidth(at_.y)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.18, 0.22), 0.5 * fine * max(seam(at_.x, 0.02), seam(at_.y, 0.02)));
      diffuseColor.rgb *= 0.85 + 0.3 * chance(floor(at_ / 6.0));
    }`,
  grained: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2((vShip.x + vShip.z) * 34.0, vShip.y * 3.0));`,
  speckled: /* glsl */`
    diffuseColor.rgb *= 0.88 + 0.24 * drift_(vShip.xz * 90.0) * (1.0 - smoothstep(0.004, 0.02, fwidth(vShip.x))) + 0.08 * drift_(vShip.xz * 0.9);`,
}

const n = v => v.toFixed(3)
const STRIPS = /* glsl */`
float fromStrip_(float z, vec3 at, vec3 n) { vec2 to_ = vec2(8.05 - at.y, z - at.z); float d_ = max(length(to_), 0.7); return max(dot(n.yz, to_) / d_ + 0.12, 0.0) / d_; }
float strips_(vec3 at, vec3 n) {
  float lit_ = abs(at.z) < 6.9 ? fromStrip_(2.95, at, n) + fromStrip_(-2.95, at, n) : 1.3 * fromStrip_(10.4 * sign(at.z), at, n);
  return 0.0048 + 0.0010 * n.y + 0.042 * lit_;
}
`
const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  float parked_ = step(2.2, vShip.y) * step(vShip.y, 8.45) * step(abs(vShip.x), 62.0) * step(abs(vShip.z), 13.6), glowing_ = max(uLit, 0.75 * parked_);
  float strung_ = parked_ * (1.0 - smoothstep(56.0, 62.0, abs(vShip.x))), evenly_ = strips_(vShip, normalize(vFace));
  lamps_ = mix(lamps_, evenly_ * mix(0.80, 1.0, smoothstep(0.1, 0.8, lamps_ / evenly_)), strung_);
  vec3 warm_ = mix(vec3(1.0, 0.76, 0.48), vec3(1.0, 0.86, 0.66), parked_) * lamps_ * glowing_ * 62.0;
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.5, 0.2))) * vec3(1.02, 1.0, 0.96), 0.75 * parked_);
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;`

const INDOORS = /* glsl */`
  {
    vec3 low = vec3(${WHEELHOUSE.low.map(n)}), high = vec3(${WHEELHOUSE.high.map(n)});
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 turned_ = vec3(sign(vShip.x), 1.0, sign(vShip.x)), way = turned_ * normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip * turned_, low + 0.02, high - 0.02);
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
    reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb) * 6.0 + warm_ * vec3(0.33, 0.43, 0.66) * diffuseColor.rgb;
    float shaded_ = 1.0 - smoothstep(2.30, 2.45, vShip.y - low.y);
    reflectedLight.directDiffuse *= shaded_;
    reflectedLight.directSpecular *= shaded_;
  }`

const THREAD = 'transformed += normal * max(0.0008 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.02, 0.0) / length(modelMatrix[0].xyz);\n'

export function skin(name, { lights = worn, inside = false, print } = {}) {
  const { face, glow = 0, clear, both, thread, printed, pictured, always, open, unlamped, emissive = 0, ...look } = LOOKS[inside && name === 'letters' ? 'marks' : name] ?? LOOKS.white
  const daylit = open ? LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', OPEN_SKY.toFixed(2)) : LIGHTING, lighting = open || unlamped ? daylit.replace('* glowing_ * 62.0', '* 0.0').replace('0.75 * parked_);\n  reflected', '0.0);\n  reflected') : daylit
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  if (pictured) material.emissiveMap = print
  material.name = name
  material.customProgramCacheKey = () => `ferry ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${pictured ? 'pictured' : ''}${thread ? 'thread' : ''}${open ? 'open' : ''}${unlamped ? 'unlamped' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}float square_(float v) { return v * v; }\n${STRIPS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.36), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', lighting + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', `${pictured ? '#include <emissivemap_fragment>\n' : ''}totalEmissiveRadiance *= ${always ? '1.0' : glow ? 'mix(uLit * uLit, max(uLit * uLit, 0.6), step(vShip.y, 8.45))' : '0.0'};`)
  }
  return material
}
