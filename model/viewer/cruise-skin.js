import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { SUN, WHEELHOUSE } from './cruise-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 },
}

export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const CABIN_LIGHT = { color: 0x0b0a08, roughness: 0.05, emissive: 0xffffff, glow: 0.95, face: 'inhabited' }
const LOOKS = {
  paper_plain: { color: 0xe4e1d6, roughness: 0.85 }, tintedglass: { color: 0x1a1613, roughness: 0.08 },
  nameStar: { color: 0x10314f, roughness: 0.4, both: true }, namePort: { color: 0x10314f, roughness: 0.4, both: true }, rope: { color: 0xc9c2a8, roughness: 0.9, thread: true },
  hull: { color: 0xeceeee, roughness: 0.32, face: 'liveried', unlamped: true }, boot: { color: 0x12304e, roughness: 0.55, face: 'plated', unlamped: true }, white: { color: 0xecedec, roughness: 0.40, face: 'painted' }, cabin: { color: 0xd9d5cc, roughness: 0.6 }, divider: { color: 0xe4e6e6, roughness: 0.5 }, soffit: { color: 0xdfe0de, roughness: 0.65 },
  deck: { color: 0x9a7350, roughness: 0.66, face: 'planked' }, green: { color: 0x4d7768, roughness: 0.8, face: 'trodden' }, court: { color: 0x3d6890, roughness: 0.75, face: 'trodden' }, track: { color: 0x96432f, roughness: 0.8, face: 'trodden' }, roof: { color: 0xb4b8b9, roughness: 0.75, face: 'trodden' },
  trim: { color: 0xecedec, roughness: 0.40, open: true }, seam: { color: 0xa9adaf, roughness: 0.5, open: true }, pane: { color: 0x070a0c, roughness: 0.04, open: true }, litpane: { ...CABIN_LIGHT, open: true },
  glass: { color: 0x070a0c, roughness: 0.04 }, litglass: CABIN_LIGHT, tinted: { color: 0x0a1418, roughness: 0.04, emissive: 0xffc98a, glow: 0.10 },
  railglass: { color: 0xa9cfd6, roughness: 0.05, opacity: 0.30, clear: true, both: true }, dome: { color: 0x7fa3ad, roughness: 0.05, opacity: 0.46, clear: true, both: true }, windscreen: { color: 0x7f9696, roughness: 0.03, opacity: 0.14, clear: true, both: true }, clearfloor: { color: 0x7f9696, roughness: 0.05, opacity: 0.16, clear: true, both: true },
  rail: { color: 0xe6e8e8, roughness: 0.42, thread: true }, steel: { color: 0x9a9d9f, roughness: 0.42 }, iron: { color: 0x202224, roughness: 0.55 }, funnel: { color: 0x123a63, roughness: 0.34, face: 'painted' }, soot: { color: 0x101010, roughness: 0.7 }, bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, letters: { color: 0x10314f, roughness: 0.4 }, gold: { color: 0xd8a640, roughness: 0.35 },
  orange: { color: 0xe06a1f, roughness: 0.32, face: 'painted' }, yellow: { color: 0xe8b72c, roughness: 0.24 }, aqua: { color: 0x1ea9b4, roughness: 0.28 }, orangeflume: { color: 0xe06a1f, roughness: 0.27, piped: true }, yellowflume: { color: 0xe8b72c, roughness: 0.27, piped: true }, aquaflume: { color: 0x1ea9b4, roughness: 0.27, piped: true }, coral: { color: 0xdd5a45, roughness: 0.45 }, tile: { color: 0x9fd8de, roughness: 0.28, emissive: 0x2fd0e6, glow: 0.42, face: 'tiled' }, coping: { color: 0xd6d2c6, roughness: 0.6 }, chair: { color: 0x2f6188, roughness: 0.85 }, table: { color: 0xc9cbcb, roughness: 0.5 },
  paint: { color: 0xeeeeea, roughness: 0.6 }, plant: { color: 0x3c7034, roughness: 0.75 }, wire: { color: 0x3a3b3c, roughness: 0.6, thread: true }, grating: { color: 0x8f9496, roughness: 0.6 }, screen: { color: 0x040506, roughness: 0.25, emissive: 0xffffff, glow: 0.85, always: true, face: 'cinema' },
  navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf0f0ea, roughness: 0.5, emissive: 0xffe2b4, glow: 2.4 },
  liner: { color: 0xcfcfc8, roughness: 0.55 }, ceiling: { color: 0xd4d5cf, roughness: 0.7 }, floor: { color: 0x3a434c, roughness: 0.7, face: 'speckled' }, desk: { color: 0xc3c6c5, roughness: 0.42 }, bench: { color: 0x5a5f61, roughness: 0.5 }, dark: { color: 0x26282a, roughness: 0.5 }, keys: { color: 0x35373a, roughness: 0.6 }, plastic: { color: 0x141516, roughness: 0.42 }, rubber: { color: 0x17181a, roughness: 0.8 }, leather: { color: 0x1c2c40, roughness: 0.5 },
  wood: { color: 0x7d5532, roughness: 0.38, face: 'grained' }, wheel: { color: 0x18181a, roughness: 0.55 }, wheelsteel: { color: 0xb9bbb9, roughness: 0.3, metalness: 1 }, red: { color: 0xb02318, roughness: 0.35 }, grey: { color: 0x8a8d8e, roughness: 0.5 },
  litGreen: { color: 0x0c4a1c, roughness: 0.4, emissive: 0x28ff60, glow: 0.8, always: true }, litRed: { color: 0x5a0f0a, roughness: 0.4, emissive: 0xff3018, glow: 0.9, always: true }, litAmber: { color: 0x5a3a08, roughness: 0.4, emissive: 0xffa020, glow: 0.8, always: true },
  facing: { color: 0x050606, roughness: 0.16, emissive: 0xffffff, glow: 0.62, always: true, pictured: true }, paper: { color: 0xffffff, roughness: 0.85, printed: true },
}

const PLATED = /* glsl */`
      float strake = vShip.y / 2.7, row = floor(strake), butt = vShip.x / 12.0 + 0.5 * mod(row, 2.0) + 0.37 * chance(vec2(row, 5.0));
      float near_ = 1.0 - smoothstep(0.10, 0.55, fwidth(strake)), lap = fract(strake);
      bump_.y -= 0.05 * (smoothstep(0.0, 0.020, lap) - smoothstep(0.02, 0.10, lap)) * near_;
      diffuseColor.rgb *= 1.0 - 0.09 * seam(butt, 0.0016) * near_ - 0.05 * drift_(vec2(vShip.x * 1.7, vShip.y * 0.12)) * drift_(vec2(vShip.x * 0.23 + 9.0, 3.0));
      gloss_ = 0.85 + 0.35 * drift_(vShip.xy * vec2(0.16, 0.5));`
const FACES = {
  plated: `{${PLATED}}`,
  liveried: /* glsl */`
    {
      float along = vShip.x + 0.35 * vShip.y, sweep = smoothstep(-20.0, 132.0, along), soft = fwidth(vShip.y) + fwidth(along) * 0.1 + 0.02;
      float crest = 2.2 + 9.4 * sweep * sweep + 0.9 * sin(along * 0.052) * (1.0 - 0.5 * sweep), broad = 0.12 + 1.9 * smoothstep(-20.0, 120.0, along);
      #define RIBBON(at, wide) (smoothstep(-(wide) - soft, -(wide) + soft, vShip.y - (at)) * (1.0 - smoothstep((wide) - soft, (wide) + soft, vShip.y - (at))) * step(-19.0, along))
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.056, 0.135), RIBBON(crest - 1.6 * broad, 0.72 * broad));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.36, 0.42), RIBBON(crest - 0.45 * broad, 0.26 * broad));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.12, 0.065), RIBBON(crest + 0.10 * broad, 0.12 * broad));
      ${PLATED}
    }`,
  painted: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 2.3, vShip.y * 0.22)) * drift_(vec2((vShip.x + vShip.z) * 0.33, vShip.y * 0.5 + 4.0));
      diffuseColor.rgb *= 1.0 - 0.06 * smoothstep(0.30, 0.70, streak) - 0.03 * drift_(vShip.xz * 0.45);
    }`,
  trodden: /* glsl */`
    {
      float worn_ = drift_(vShip.xz * 0.35) * 0.5 + drift_(vShip.xz * 1.7 + 4.0) * 0.3 + drift_(vShip.xz * 6.0) * 0.2;
      diffuseColor.rgb *= 0.88 + 0.22 * worn_;
      gloss_ = 0.85 + 0.3 * worn_;
    }`,
  planked: /* glsl */`
    {
      float across = vShip.z / 0.14, plank = floor(across), butt = vShip.x / 3.2 + chance(vec2(plank, 3.0)) * 5.0, fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across));
      float tone = chance(vec2(plank, floor(butt)) + 7.0), grain = drift_(vec2(vShip.x * 6.0 + tone * 40.0, vShip.z * 90.0));
      diffuseColor.rgb *= mix(1.0, (0.86 + 0.24 * tone) * (0.90 + 0.18 * grain), fine) * (0.90 + 0.18 * drift_(vShip.xz * 0.35));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), max(seam(across, 0.028), seam(butt, 0.0012) * fine) * smoothstep(0.6, 0.8, facing_.y));
      diffuseColor.rgb *= 1.0 - 0.40 * soaked_;
    }`,
  tiled: /* glsl */`
    {
      vec2 at = (abs(facing_.y) > 0.5 ? vShip.xz : abs(facing_.x) > 0.5 ? vShip.zy : vShip.xy) / 0.22;
      float lines = max(seam(at.x, 0.030), seam(at.y, 0.030)) * (1.0 - smoothstep(0.3, 1.0, max(fwidth(at.x), fwidth(at.y))));
      diffuseColor.rgb *= (0.90 + 0.16 * chance(floor(at))) * (1.0 - 0.25 * lines);
      float lane = step(0.5, facing_.y) * smoothstep(0.16, 0.13, abs(abs(vShip.z) - 1.9)) * step(1.0, vShip.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015, 0.075, 0.16), lane);
      vec2 p = vShip.xz * 1.5 + 0.35 * vec2(sin(vShip.z * 1.3 + uTime * 0.7), sin(vShip.x * 1.1 - uTime * 0.6));
      float web = 1.0 - min(abs(drift_(p + uTime * 0.21) - drift_(p * 1.07 + 7.0 - uTime * 0.17)) * 4.0, 1.0);
      diffuseColor.rgb *= 0.86 + 0.50 * web * web * web;
    }`,
  inhabited: /* glsl */`
    {
      vec2 room_ = vec2(floor((vShip.x + vShip.z * 0.31) / 2.9), floor(vShip.y / 2.85));
      float own = chance(room_ + 3.0), tone = chance(room_ + 11.0), high_ = fract(vShip.y / 2.85);
      totalEmissiveRadiance *= mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.82, 0.58), tone) * (0.30 + 0.85 * own) * (0.72 + 0.4 * high_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.22), 0.55 * step(0.45, tone));
    }`,
  cinema: /* glsl */`
    {
      vec2 at = vec2(-vShip.z / 6.4, (vShip.y - ${(SUN + 6).toFixed(2)}) / 3.5);
      float level = -0.18;
      vec3 sky_ = mix(vec3(1.0, 0.42, 0.16), vec3(0.10, 0.22, 0.52), smoothstep(level, 0.95, at.y + 0.10 * drift_(vec2(at.x * 2.0 + uTime * 0.02, at.y * 7.0))));
      vec2 sun_ = vec2((at.x - 0.22) * 1.83, at.y + 0.02);
      sky_ += vec3(1.0, 0.72, 0.36) * (smoothstep(0.19, 0.17, length(sun_)) + 0.35 * exp(-3.0 * length(sun_)));
      float deep_ = max(level - at.y, 0.0), glitter = drift_(vec2(at.x * 9.0 / (0.12 + deep_), 2.2 / (0.05 + deep_) + uTime * 1.1));
      vec3 sea_ = mix(vec3(0.42, 0.20, 0.14), vec3(0.015, 0.09, 0.17), smoothstep(0.0, 0.6, deep_)) + vec3(1.0, 0.58, 0.26) * smoothstep(0.55, 0.85, glitter) * exp(-square_((at.x - 0.22) / (0.09 + 0.35 * deep_)));
      float inside_ = step(abs(at.x), 0.985) * step(abs(at.y), 0.975);
      totalEmissiveRadiance *= mix(sea_, sky_, step(level, at.y)) * inside_ * (0.55 + 0.45 * uLit);
    }`,
  grained: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2((vShip.x + vShip.z) * 34.0, vShip.y * 3.0));`,
  speckled: /* glsl */`
    diffuseColor.rgb *= 0.88 + 0.24 * drift_(vShip.xz * 90.0) * (1.0 - smoothstep(0.004, 0.02, fwidth(vShip.x))) + 0.08 * drift_(vShip.xz * 0.9);`,
}

const n = v => v.toFixed(3)
const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  vec3 warm_ = vec3(1.0, 0.76, 0.48) * lamps_ * uLit * 62.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;`

const PIPED = LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', `${OPEN_SKY.toFixed(2)} * pow(vReach, 3.6)`).replace('* uLit * 62.0', '* uLit * 62.0 * smoothstep(0.85, 1.0, vReach)') + /* glsl */`
  reflectedLight.directDiffuse *= smoothstep(0.10, 0.55, shade_);
  reflectedLight.directSpecular *= smoothstep(0.10, 0.55, shade_);`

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
    reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb) * 6.0 + warm_ * vec3(0.33, 0.43, 0.66) * diffuseColor.rgb;
    float shaded_ = 1.0 - smoothstep(2.30, 2.45, vShip.y - low.y);
    reflectedLight.directDiffuse *= shaded_;
    reflectedLight.directSpecular *= shaded_;
  }`

const THREAD = 'transformed += normal * max(0.0008 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.02, 0.0) / length(modelMatrix[0].xyz);\n'

export function skin(name, { lights = worn, inside = false, print } = {}) {
  const { face, glow = 0, piped, clear, both, thread, printed, pictured, always, open, unlamped, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.white
  const daylit = open ? LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', OPEN_SKY.toFixed(2)) : LIGHTING, lighting = piped ? PIPED : open || unlamped ? daylit.replace('* uLit * 62.0', '* 0.0') : daylit
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  if (pictured) material.emissiveMap = print
  material.name = name
  material.customProgramCacheKey = () => `cruise ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${pictured ? 'pictured' : ''}${thread ? 'thread' : ''}${piped ? 'piped' : ''}${open ? 'open' : ''}${unlamped ? 'unlamped' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying float vReach;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nvReach = 1.0 - uv.y;\nmat4 toShip = uToShip * modelMatrix;\n#ifdef USE_INSTANCING\ntoShip = toShip * instanceMatrix;\n#endif\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying float vReach;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}float square_(float v) { return v * v; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.36), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', lighting + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', `${pictured ? '#include <emissivemap_fragment>\n' : ''}totalEmissiveRadiance *= ${always ? '1.0' : glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
