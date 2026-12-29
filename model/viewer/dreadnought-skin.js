import * as THREE from 'three'
import { BRIDGE_FLOOR, CEILING, HEAD, ROOM, SILL, TOWER_X } from './dreadnought-plan.js'
import { FACES_GLSL } from './motoryacht-faces.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uBreeze: { value: 0.4 },
}
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const LOOKS = {
  light: { color: 0x7f7e74, roughness: 0.56, face: 'armour' }, mid: { color: 0x515151, roughness: 0.56, face: 'armour' }, dark: { color: 0x33352a, roughness: 0.58, face: 'armour' }, plate: { color: 0x68675f, roughness: 0.52, face: 'armour' },
  hullLight: { color: 0x7f7e74, roughness: 0.58, face: 'plated' }, hullMid: { color: 0x515151, roughness: 0.58, face: 'plated' }, hullDark: { color: 0x33352a, roughness: 0.60, face: 'plated' }, bottom: { color: 0x5a221a, roughness: 0.75, face: 'plated' },
  barrel: { color: 0xa3a29c, roughness: 0.46, metalness: 0.25, face: 'gunmetal' }, bore: { color: 0x050505, roughness: 0.9 }, iron: { color: 0x3b3b39, roughness: 0.55, face: 'gunmetal' }, pipe: { color: 0x74736b, roughness: 0.46, face: 'gunmetal', thread: true },
  deck: { color: 0xffffff, roughness: 0.8, face: 'planked' }, redpaint: { color: 0xb8240f, roughness: 0.5, face: 'gunmetal' }, whitepaint: { color: 0xd8d5cb, roughness: 0.5, face: 'gunmetal' },
  banner: { color: new THREE.Color(1.9, 1.9, 1.9), roughness: 0.9, printed: 'banner', cloth: true, both: true }, rope: { color: 0x77746a, roughness: 0.95, face: 'laid', thread: true }, chain: { color: 0x676660, roughness: 0.48, metalness: 0.5 }, bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, brass: { color: 0xc9a468, roughness: 0.24, metalness: 1 },
  visor: { color: 0x9c0f06, roughness: 0.08, emissive: 0xff1c08, glow: 0.8, clear: true, both: true, visor: true }, lamp: { color: 0xf3ead8, roughness: 0.5, emissive: 0xffd9a0, glow: 2.6 },
  navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 },
  steel: { color: 0x3c3a39, roughness: 0.44, face: 'cabin' }, ribs: { color: 0x2c2b2b, roughness: 0.40, face: 'cabin' }, overhead: { color: 0x343232, roughness: 0.55, face: 'cabin' }, floor: { color: 0x302e2d, roughness: 0.6, face: 'chequered' }, leather: { color: 0x211c19, roughness: 0.42 },
  wheel: { color: 0x34373a, roughness: 0.38, metalness: 0.75, face: 'cabin' }, wheelworn: { color: 0x9c9c98, roughness: 0.3, metalness: 1 }, wheelgrip: { color: 0x1c1916, roughness: 0.62 }, bezel: { color: 0x2b2c2c, roughness: 0.32, metalness: 0.7 },
  gun: { color: 0x2f3233, roughness: 0.4, metalness: 0.7, face: 'cabin' }, worn: { color: 0x9c9c98, roughness: 0.3, metalness: 1 }, warning: { color: 0xb51f0e, roughness: 0.42, face: 'cabin' }, ember: { color: 0x1a0805, roughness: 0.95, emissive: 0xff4a0c, glow: 1.7, face: 'coals' }, wheeleye: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.6 }, standard: { color: new THREE.Color(1.5, 1.5, 1.5), roughness: 0.9, printed: 'banner', both: true }, casing: { color: 0xc79a4a, roughness: 0.28, metalness: 1 }, facing: { color: 0xffffff, roughness: 0.32, printed: 'dials' },
}

export const NOISE = /* glsl */`
  float lump(vec3 p) {
    vec3 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    vec2 a = i.xy + i.z * vec2(37.0, 17.0), b = a + vec2(37.0, 17.0);
    vec4 low = vec4(chance(a), chance(a + vec2(1.0, 0.0)), chance(a + vec2(0.0, 1.0)), chance(a + 1.0)), high = vec4(chance(b), chance(b + vec2(1.0, 0.0)), chance(b + vec2(0.0, 1.0)), chance(b + 1.0));
    vec4 m = mix(low, high, f.z);
    return mix(mix(m.x, m.y, f.x), mix(m.z, m.w, f.x), f.y);
  }
  float seen_(float size) { return 1.0 - smoothstep(0.25 * size, 0.9 * size, length(fwidth(vShip))); }`

const WEATHERED = /* glsl */`
  float steep = 1.0 - smoothstep(0.55, 0.95, abs(facing_.y)), broad = lump(vShip * 0.33 + 3.0), mottled = lump(vShip * 1.9);
  diffuseColor.rgb *= 0.80 + 0.26 * broad + 0.14 * mottled;
  float streak = lump(vShip * vec3(2.4, 0.17, 2.4)) * 0.65 + lump(vShip * vec3(6.1, 0.42, 6.1) + 9.0) * 0.35;
  diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.50, 0.78, streak) * steep;
  float rusty = lump(vShip * vec3(3.3, 0.30, 3.3) + 31.0) * steep * smoothstep(0.35, 0.75, lump(vShip * 0.6 + 12.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.066, 0.030), 0.42 * smoothstep(0.48, 0.74, rusty));
  float flaked = lump(vShip * 5.3 + 5.0) * 0.62 + lump(vShip * 17.0) * 0.38, bare = smoothstep(0.735, 0.765, flaked - 0.16 * (1.0 - smoothstep(0.52, 0.80, lump(vShip * 0.85 + 21.0)))) * seen_(0.20);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.045, 0.026), vec3(0.17, 0.165, 0.155), smoothstep(0.79, 0.83, flaked)), 0.85 * bare);
  float pit = lump(vShip * 11.0) * 0.6 + lump(vShip * 26.0) * 0.4;
  bump_ += (vec3(lump(vShip * 2.3 + 40.0), lump(vShip * 2.3 + 60.0), lump(vShip * 2.3 + 80.0)) - 0.5) * 0.085 * seen_(0.6);
  gloss_ = 0.80 + 0.42 * pit + 0.35 * bare;`

const FACES = {
  armour: `{${WEATHERED}}`,
  plated: /* glsl */`
    {
      float along = clamp(vShip.x, -16.0, 18.0), off = vShip.x - along, girth = along + sign(off) * 11.5 * (1.5708 - atan(abs(vShip.z), max(abs(off), 1e-4))), row = floor(vShip.y / 1.36), up = fract(vShip.y / 1.36);
      float butt = girth / 4.7 + 0.5 * mod(row, 2.0) + (vShip.z > 0.0 ? 0.31 : 0.0), plate_ = floor(butt), across = fract(butt) * 4.7, near_ = seen_(0.16);
      diffuseColor.rgb *= 1.0 + 0.17 * (chance(vec2(plate_, row + 3.0)) - 0.5);
      ${WEATHERED}
      float level_ = min(up, 1.0 - up) * 1.36, stand = min(across, 4.7 - across), groove = max(1.0 - smoothstep(0.012, 0.030, level_), 1.0 - smoothstep(0.012, 0.030, stand)) * near_;
      diffuseColor.rgb *= 1.0 - 0.55 * groove;
      bump_.y -= 0.35 * (smoothstep(0.0, 0.02, up) - smoothstep(0.02, 0.07, up)) * near_;
      vec2 rivet = vec2(fract(girth / 0.42) - 0.5, (up - 0.085) * 1.36 / 0.42), upright = vec2((across - 0.13) / 0.42, fract(vShip.y / 0.42) - 0.5);
      if (dot(upright, upright) < dot(rivet, rivet)) rivet = upright;
      float head_ = 1.0 - smoothstep(0.075, 0.10, length(rivet));
      bump_ += (vec3(1.0, 0.0, 0.0) * rivet.x * (abs(off) > 0.01 ? 0.5 : 1.0) + vec3(0.0, 1.0, 0.0) * rivet.y) * 9.0 * head_ * seen_(0.05);
      diffuseColor.rgb *= 1.0 - 0.30 * (smoothstep(0.16, 0.10, length(rivet)) - head_) * near_;
      float wash = smoothstep(1.7, 0.2, vShip.y + 0.7 * lump(vShip * vec3(1.1, 0.6, 1.1)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.040, 0.026), 0.6 * wash);
    }`,
  gunmetal: /* glsl */`
    {
      float mottled = lump(vShip * 2.1), fine = lump(vShip * 15.0);
      diffuseColor.rgb *= 0.78 + 0.30 * mottled + 0.12 * fine;
      float stain = smoothstep(0.66, 0.84, lump(vShip * 3.7 + 7.0) * 0.7 + 0.3 * fine);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.058, 0.030), 0.45 * stain);
      gloss_ = 0.85 + 0.35 * mottled + 0.5 * stain;
    }`,
  laid: /* glsl */`
    diffuseColor.rgb *= 0.70 + 0.55 * smoothstep(0.2, 0.8, abs(fract((vShip.x + vShip.y + vShip.z) * 6.5) - 0.5) * 2.0) * seen_(0.14) + 0.28 * (1.0 - seen_(0.14));`,
  planked: /* glsl */`
    {
      float across = vShip.z / 0.24, plank = floor(across), butt = vShip.x / 4.6 + chance(vec2(plank, 3.0)) * 5.0, fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(vec2(plank, floor(butt)) + 7.0);
      float grain = drift_(vec2(vShip.x * 3.6 + tone * 40.0, vShip.z * 90.0)) * 0.6 + drift_(vec2(vShip.x * 13.0 + tone * 90.0, vShip.z * 240.0)) * 0.4;
      vec3 wood = mix(vec3(0.225, 0.086, 0.036), vec3(0.345, 0.150, 0.066), mix(0.5, tone, 0.75 * fine)) * mix(1.0, 0.74 + 0.48 * grain, fine);
      wood = mix(wood, vec3(dot(wood, vec3(0.4))) * vec3(1.25, 1.05, 0.9), 0.42 * smoothstep(0.35, 0.75, drift_(vShip.xz * 0.55)));
      diffuseColor.rgb = mix(wood, vec3(0.018), max(seam(across, 0.045), seam(butt, 0.0022) * fine) * smoothstep(0.6, 0.8, facing_.y));
      diffuseColor.rgb *= 1.0 - 0.42 * soaked_;
    }`,
  cabin: /* glsl */`
    {
      diffuseColor.rgb *= 0.86 + 0.16 * lump(vShip * 1.4) + 0.10 * lump(vShip * 7.0);
      float chipped = smoothstep(0.84, 0.87, lump(vShip * 9.0) * 0.6 + lump(vShip * 31.0) * 0.4) * seen_(0.05);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.075, 0.05), 0.7 * chipped);
      bump_ += (vec3(lump(vShip * 60.0), lump(vShip * 60.0 + 20.0), lump(vShip * 60.0 + 40.0)) - 0.5) * 0.05 * seen_(0.02);
      gloss_ = 0.88 + 0.3 * lump(vShip * 5.0);
    }`,
  coals: /* glsl */`
    {
      vec3 at_ = vShip * 13.0;
      float lumps = lump(at_) * 0.6 + lump(at_ * 2.7) * 0.4, breath = 0.72 + 0.28 * sin(uTime * 1.7 + 6.0 * lump(vShip * 3.0 + uTime * 0.25));
      heat_ = pow(smoothstep(0.62, 0.30, lumps), 1.6) * breath * (0.6 + 0.6 * lump(vShip * 5.0 + vec3(0.0, -uTime * 0.6, 0.0)));
      diffuseColor.rgb *= 0.6 + 0.8 * lumps;
    }`,
  chequered: /* glsl */`
    {
      vec2 q = mat2(0.7071, 0.7071, -0.7071, 0.7071) * vShip.xz / 0.058, cell = floor(q);
      vec2 f_ = fract(q) - 0.5;
      if (mod(cell.x + cell.y, 2.0) > 0.5) f_ = f_.yx;
      float raised = 1.0 - smoothstep(0.80, 1.0, length(f_ / vec2(0.44, 0.13))), near_ = seen_(0.03);
      diffuseColor.rgb *= 0.82 + 0.30 * lump(vShip * 2.6) + 0.55 * raised * near_ + 0.14 * (1.0 - near_);
      gloss_ = mix(1.05, 0.62, raised * near_);
    }`,
}

export const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${LAMPS_BRIGHTEST.toFixed(3)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  vec3 warm_ = vec3(1.0, 0.76, 0.48) * lamps_ * uLit * 62.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
  reflectedLight.indirectSpecular += warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;`

const n = v => v.toFixed(3)
const INDOORS = /* glsl */`
  {
    vec3 low = vec3(${n(TOWER_X - ROOM)}, ${n(BRIDGE_FLOOR)}, ${n(-ROOM)}), high = vec3(${n(TOWER_X + ROOM)}, ${n(CEILING)}, ${n(ROOM)});
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.02 + 0.55 * material.roughness * material.roughness * (0.4 + reach);
    vec3 hit = from + way * reach, open_sky = getIBLIrradiance(normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))) / PI;
    vec3 seen = vec3(0.09, 0.085, 0.085);
    if (reach == far.y) seen = way.y > 0.0 ? vec3(0.09, 0.085, 0.085) : vec3(0.05);
    else {
      float glazed = smoothstep(${n(SILL)} - soft, ${n(SILL)} + soft, hit.y) * (1.0 - smoothstep(${n(HEAD)} - soft, ${n(HEAD)} + soft, hit.y)), post = abs(fract(atan(hit.z, hit.x - ${n(TOWER_X)}) / 0.7854) - 0.5);
      seen = mix(seen, mix(vec3(0.34, 0.36, 0.38), vec3(1.8, 1.55, 1.5), smoothstep(-0.05, 0.10, way.y)), glazed * (1.0 - smoothstep(0.44 - 0.2 * soft, 0.46 + 0.2 * soft, post)));
    }
    vec3 bounced = seen * open_sky + vec3(1.0, 0.24, 0.12) * uLit * (0.05 + 1.6 * exp(-14.0 * abs(1.0 - way.y)) * step(0.0, way.y));
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
    reflectedLight.indirectSpecular = bounced * mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness)) * mix(1.0, 0.45, material.roughness);
    reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb) * vec3(6.4, 6.1, 5.7) + warm_ * vec3(1.9, 0.56, 0.34) * diffuseColor.rgb;
    float shaded_ = 1.0 - smoothstep(${n(HEAD - 0.1)}, ${n(HEAD + 0.1)}, vShip.y);
    reflectedLight.directDiffuse *= shaded_;
    reflectedLight.directSpecular *= shaded_;
  }`

const THREAD = 'transformed += normal * max(0.0008 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.03, 0.0) / length(modelMatrix[0].xyz);\n'
const HUNG = /* glsl */`
  float slack = uv.y, sway_ = uTime * (1.1 + 2.6 * uBreeze);
  transformed += normal * slack * slack * (0.10 + 0.42 * uBreeze) * (0.6 + sin(sway_ + uv.x * 2.6 - slack * 4.0)) * 0.5 / length(modelMatrix[0].xyz);`
const VISOR = 'diffuseColor.a = gl_FrontFacing ? 0.90 : 0.07;\n'

export function skin(name, { lights = worn, inside = false, prints = {} } = {}) {
  const { face, glow = 0, clear, both, thread, printed, cloth, visor, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.light
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide, forceSinglePass: true })
  if (printed) material.map = prints[printed]
  material.name = name
  material.customProgramCacheKey = () => `dreadnought ${face ?? ''}${glow ? 'glow' : ''}${thread ? 'thread' : ''}${cloth ? 'cloth' : ''}${visor ? 'visor' : ''}${inside ? 'inside' : ''}${inside && name === 'lamp' ? 'red' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nuniform float uTime, uBreeze;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}${cloth ? HUNG : ''}vLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0, heat_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${visor ? VISOR : ''}${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, min(roughness, 0.30), 0.85 * soaked_), 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', visor ? 'totalEmissiveRadiance *= gl_FrontFacing ? 0.10 + 0.9 * uLit * uLit : 0.0;' : `totalEmissiveRadiance *= ${!glow ? '0.0' : inside && name !== 'lamp' ? '(0.45 + 0.55 * uLit) * heat_' : inside && name === 'lamp' ? 'uLit * uLit * vec3(1.0, 0.13, 0.05)' : 'uLit * uLit'};`)
  }
  return material
}
