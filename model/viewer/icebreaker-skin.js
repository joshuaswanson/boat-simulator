import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { WHEELHOUSE } from './icebreaker-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 },
}

export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const n = v => v.toFixed(3)
const RED = 0xa81f1a, WHITE = 0xe9eae6, BUFF = 0xc98f49, CABIN_LIGHT = { color: 0x5b4a33, roughness: 0.08, emissive: 0xffd9a0, glow: 0.75 }
const LOOKS = {
  hull: { color: RED, roughness: 0.42, face: 'plated', open: true }, bottom: { color: 0x1b1c1e, roughness: 0.6, face: 'scraped', open: true }, inner: { color: 0x8a231d, roughness: 0.62, face: 'painted' }, white: { color: WHITE, roughness: 0.42, face: 'painted' }, deck: { color: 0x4b5054, roughness: 0.80, face: 'trodden' }, sundeck: { color: 0x74797c, roughness: 0.75, face: 'trodden' }, roof: { color: 0x74797c, roughness: 0.75, face: 'trodden' }, coaming: { color: 0x4b5054, roughness: 0.7, face: 'painted' }, buff: { color: BUFF, roughness: 0.42, face: 'painted' }, black: { color: 0x1b1c1e, roughness: 0.55 },
  rail: { color: 0xdfe0dc, roughness: 0.45, thread: true, open: true }, steel: { color: 0x9b9ea0, roughness: 0.5 }, iron: { color: 0x26282a, roughness: 0.55 }, yellow: { color: 0xd8a01c, roughness: 0.45 }, orange: { color: 0xe0641a, roughness: 0.40, face: 'painted' }, grey: { color: 0x85888a, roughness: 0.55, face: 'painted' }, grating: { color: 0x808486, roughness: 0.6 }, dome: { color: 0xe6e7e4, roughness: 0.35 }, bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, wire: { color: 0x3c3d3e, roughness: 0.6, thread: true }, rope: { color: 0xa3a490, roughness: 0.95 }, net: { color: 0x55574f, roughness: 0.9, thread: true }, canvas: { color: 0x33353a, roughness: 0.85 },
  letters: { color: WHITE, roughness: 0.42, open: true }, marks: { color: 0x2a2a28, roughness: 0.5, emissive: 0xfff1d6, glow: 0.42, always: true }, blue: { color: 0x15315f, roughness: 0.42, open: true }, red: { color: 0xb02318, roughness: 0.38 }, glass: { color: 0x0a0d10, roughness: 0.04 }, litglass: CABIN_LIGHT, clear: { color: 0xa6c0bb, roughness: 0.05, opacity: 0.22, clear: true, both: true }, windscreen: { color: 0x7f9696, roughness: 0.03, opacity: 0.14, clear: true, both: true },
  navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf0f0ea, roughness: 0.5, emissive: 0xfff0d8, glow: 2.6 },
  liner: { color: 0xc8cac4, roughness: 0.55 }, ceiling: { color: 0xcfd0cc, roughness: 0.7 }, floor: { color: 0x3b4852, roughness: 0.62, face: 'speckled' }, frame: { color: 0xb4b7b2, roughness: 0.5 }, desk: { color: 0x949b99, roughness: 0.45 }, bench: { color: 0x5a5f61, roughness: 0.5 }, dark: { color: 0x2b2d2f, roughness: 0.5 }, keys: { color: 0x3b3d40, roughness: 0.6 }, plastic: { color: 0x1a1b1c, roughness: 0.42 }, rubber: { color: 0x1a1b1d, roughness: 0.8 }, leather: { color: 0x222426, roughness: 0.45 }, chrome: { color: 0xd0d0d0, roughness: 0.14, metalness: 1 }, brass: { color: 0xc79a4a, roughness: 0.25, metalness: 1 }, sheetpaper: { color: 0xe0e0d8, roughness: 0.8 },
  wood: { color: 0x7d4a28, roughness: 0.36, face: 'grained' }, wheel: { color: 0x18181a, roughness: 0.55 }, wheelsteel: { color: 0xb9bbb9, roughness: 0.3, metalness: 1 },
  litGreen: { color: 0x0c4a1c, roughness: 0.4, emissive: 0x28ff60, glow: 0.8, always: true }, litRed: { color: 0x5a0f0a, roughness: 0.4, emissive: 0xff3018, glow: 0.9, always: true }, litAmber: { color: 0x5a3a08, roughness: 0.4, emissive: 0xffa020, glow: 0.8, always: true },
  facing: { color: 0x050606, roughness: 0.16, emissive: 0xffffff, glow: 0.62, always: true, pictured: true }, paper: { color: 0xffffff, roughness: 0.85, printed: true },
}

const WEATHERED = /* glsl */`
      float strake = vShip.y / 2.4, row = floor(strake), butt = vShip.x / 9.0 + 0.5 * mod(row, 2.0) + 0.37 * chance(vec2(row, 5.0));
      float near_ = 1.0 - smoothstep(0.10, 0.55, fwidth(strake)), lap = fract(strake), frames_ = abs(fract(vShip.x / 0.81) - 0.5);
      bump_.y -= 0.06 * (smoothstep(0.0, 0.020, lap) - smoothstep(0.02, 0.10, lap)) * near_;
      bump_.x += 0.035 * (drift_(vec2(vShip.x * 0.62, vShip.y * 0.45)) - 0.5) * near_;
      diffuseColor.rgb *= 1.0 - 0.09 * seam(butt, 0.0018) * near_;
      float run_ = drift_(vec2(vShip.x * 1.9, vShip.y * 0.10)) * drift_(vec2(vShip.x * 0.21 + 9.0, 3.0)), rubbed_ = drift_(vec2(vShip.x * 0.4, vShip.y * 2.6)) * 0.6 + drift_(vec2(vShip.x * 2.1, vShip.y * 9.0)) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.080, 0.036), 0.10 * smoothstep(0.30, 0.62, run_));
      diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.45, 0.75, rubbed_) * smoothstep(3.6, 0.6, vShip.y);
      gloss_ = 0.82 + 0.45 * drift_(vShip.xy * vec2(0.16, 0.5));`
const PAD = { x: -44.5, r: 6.4 }
const FACES = {
  plated: /* glsl */`
    {
      float slant_ = vShip.x - 0.49 * (vShip.y - 5.4), soft_ = max(fwidth(slant_), 0.004), sharp_ = 1.0 / soft_;
      #define BAND(from, to) clamp((slant_ - (from)) * sharp_ + 0.5, 0.0, 1.0) * clamp(((to) - slant_) * sharp_ + 0.5, 0.0, 1.0)
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.81, 0.79), BAND(24.6, 36.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.060, 0.215), BAND(25.0, 26.3));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.045, 0.020), BAND(27.4, 35.7));
      ${WEATHERED}
    }`,
  scraped: /* glsl */`
    {
      ${WEATHERED}
      float bared_ = drift_(vec2(vShip.x * 0.5, vShip.y * 3.1)) * 0.6 + drift_(vec2(vShip.x * 1.9, vShip.y * 8.0)) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.20, 0.18), 0.55 * smoothstep(0.52, 0.74, bared_) * smoothstep(-3.0, 0.2, vShip.y));
    }`,
  painted: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 2.3, vShip.y * 0.22)) * drift_(vec2((vShip.x + vShip.z) * 0.33, vShip.y * 0.5 + 4.0));
      diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.30, 0.70, streak) - 0.05 * drift_(vShip.xz * 0.45);
    }`,
  trodden: /* glsl */`
    {
      float worn_ = drift_(vShip.xz * 0.35) * 0.5 + drift_(vShip.xz * 1.7 + 4.0) * 0.3 + drift_(vShip.xz * 6.0) * 0.2, soft_ = max(length(fwidth(vShip.xz)), 0.01);
      diffuseColor.rgb *= 0.80 + 0.40 * worn_;
      if (facing_.y > 0.8 && vShip.x < -31.6 && vShip.y > 7.0 && vShip.y < 8.2) {
        vec2 pad_ = vShip.xz - vec2(${n(PAD.x)}, 0.0);
        #define PAINTED(d, half_) (1.0 - smoothstep((half_) - 0.5 * soft_, (half_) + 0.5 * soft_, abs(d))) * min(2.0 * (half_) / soft_, 1.0)
        float line_ = max(PAINTED(length(pad_) - ${n(PAD.r)}, 0.15), PAINTED(length(pad_) - 1.5, 0.12));
        line_ = max(line_, PAINTED(pad_.y, 0.13) * step(1.5, abs(pad_.x)) * step(abs(pad_.x), 11.5));
        line_ = max(line_, PAINTED(pad_.x, 0.13) * step(1.5, abs(pad_.y)) * step(abs(pad_.y), 9.0));
        line_ = max(line_, PAINTED(abs(pad_.y) - 9.0, 0.13) * step(abs(pad_.x), 11.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.73, 0.71), line_ * (0.92 - 0.45 * smoothstep(0.55, 0.80, worn_)));
      }
      float lies_ = drift_(vShip.xz * vec2(0.17, 0.42) + 11.0) * 0.55 + drift_(vShip.xz * vec2(0.9, 2.1)) * 0.30 + drift_(vShip.xz * 7.0) * 0.15, snow_ = smoothstep(0.60, 0.74, lies_) * smoothstep(0.7, 0.95, facing_.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.86), 0.85 * snow_);
      gloss_ = 0.85 + 0.3 * worn_;
    }`,
  grained: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2((vShip.x + vShip.z) * 34.0, vShip.y * 3.0));`,
  speckled: /* glsl */`
    diffuseColor.rgb *= 0.88 + 0.24 * drift_(vShip.xz * 90.0) * (1.0 - smoothstep(0.004, 0.02, fwidth(vShip.x))) + 0.08 * drift_(vShip.xz * 0.9);`,
}

const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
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
  const { face, glow = 0, clear, both, thread, printed, pictured, always, open, emissive = 0, ...look } = LOOKS[inside && name === 'letters' ? 'marks' : name] ?? LOOKS.white, lighting = open ? LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', OPEN_SKY.toFixed(2)).replace('* uLit * 62.0', '* 0.0') : LIGHTING
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  if (pictured) material.emissiveMap = print
  material.name = name
  material.customProgramCacheKey = () => `icebreaker ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${pictured ? 'pictured' : ''}${thread ? 'thread' : ''}${open ? 'open' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.36), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', lighting + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', `${pictured ? '#include <emissivemap_fragment>\n' : ''}totalEmissiveRadiance *= ${always ? '1.0' : glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
