import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { BRIDGE_FLOOR, STEERING } from './titanic-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03
export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 },
}

export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null }, uTurned: { value: 0 } }

const LOOKS = {
  cowl: { color: 0xe4e3dc, roughness: 0.42, piped: true }, throat: { color: 0xcfcdc2, roughness: 0.75, piped: true },
  hull: { color: 0x0f0f10, roughness: 0.42, face: 'plated' }, red: { color: 0x6e2a20, roughness: 0.62, face: 'plated' }, gold: { color: 0xb98a2c, roughness: 0.4 }, white: { color: 0xe4e3dc, roughness: 0.42, face: 'painted' },
  pine: { color: 0xffffff, roughness: 0.78, face: 'planked' }, roof: { color: 0x9aa0a2, roughness: 0.75, face: 'painted' }, teak: { color: 0x6d3f22, roughness: 0.42, face: 'grained' }, wheel: { color: 0x74401f, roughness: 0.2, face: 'turned' }, spar: { color: 0x9a6536, roughness: 0.5, face: 'grained' },
  buff: { color: 0xb98c58, roughness: 0.5, face: 'funnel' }, soot: { color: 0x101010, roughness: 0.6, face: 'funnel' }, iron: { color: 0x17181a, roughness: 0.5 }, wire: { color: 0x474745, roughness: 0.6, thread: true }, steel: { color: 0x8d9092, roughness: 0.5 },
  bronze: { color: 0xb07d3c, roughness: 0.3, metalness: 1 }, brass: { color: 0xc9a468, roughness: 0.24, metalness: 1 }, canvas: { color: 0xc2bcad, roughness: 0.92 }, rope: { color: 0x9d8a66, roughness: 0.95 }, dial: { color: 0xe6e0cd, roughness: 0.4 },
  glass: { color: 0x07090b, roughness: 0.05 }, litglass: { color: 0x0b0a08, roughness: 0.06, emissive: 0xffb45c, glow: 1.15 }, dome: { color: 0x9fa9a8, roughness: 0.16, emissive: 0xffc070, glow: 0.35 },
  navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.2 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.6 }, lamp: { color: 0xf3ead8, roughness: 0.5, emissive: 0xffd9a0, glow: 2.6 },
  boards: { color: 0xe3dfd2, roughness: 0.46, face: 'boarded' }, ceiling: { color: 0xe6e3d8, roughness: 0.5, face: 'ceiled' }, enamel: { color: 0xe8e5da, roughness: 0.3 }, indoors: { color: 0xffffff, roughness: 0.55, face: 'planked' },
  mahogany: { color: 0x3a1a10, roughness: 0.2, face: 'polished' }, grating: { color: 0x7a5534, roughness: 0.65, face: 'grained' }, bezel: { color: 0xf3d6a0, roughness: 0.15, metalness: 1 }, facing: { color: 0xffffff, roughness: 0.32, printed: true },
  wheelbrass: { color: 0xf3d6a0, roughness: 0.15, metalness: 1 }, wheelrope: { color: 0xb9a684, roughness: 0.95 },
  windscreen: { color: 0x9fb0b0, roughness: 0.03, opacity: 0.12, clear: true, both: true },
}

const FACES = {
  plated: /* glsl */`
    {
      float strake = vShip.y / 1.72, row = floor(strake), butt = vShip.x / 8.6 + 0.5 * mod(row, 2.0) + 0.37 * chance(vec2(row, 5.0));
      float near_ = 1.0 - smoothstep(0.10, 0.55, fwidth(strake)), lap = fract(strake);
      float lapped = (smoothstep(0.0, 0.020, lap) - smoothstep(0.02, 0.16, lap)) * near_, jointed = seam(butt, 0.0022) * near_;
      bump_.y -= 0.16 * lapped;
      diffuseColor.rgb *= 1.0 + 0.10 * (chance(vec2(row, floor(butt))) - 0.5) * near_ - 0.22 * jointed;
      float run_ = drift_(vec2(vShip.x * 1.9, vShip.y * 0.10)) * drift_(vec2(vShip.x * 0.21 + 9.0, 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.050, 0.045), 0.30 * smoothstep(0.30, 0.62, run_));
      gloss_ = 0.82 + 0.45 * drift_(vShip.xy * vec2(0.16, 0.5));
    }`,
  painted: /* glsl */`
    {
      float streak = drift_(vec2((vShip.x + vShip.z) * 2.3, vShip.y * 0.22)) * drift_(vec2((vShip.x + vShip.z) * 0.33, vShip.y * 0.5 + 4.0));
      diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.30, 0.70, streak) - 0.05 * drift_(vShip.xz * 0.45);
    }`,
  funnel: /* glsl */`
    {
      float belt = (vShip.y - 20.0) / 2.45, near_ = 1.0 - smoothstep(0.08, 0.5, fwidth(belt)), lap = fract(belt);
      bump_.y -= 0.14 * (smoothstep(0.0, 0.015, lap) - smoothstep(0.015, 0.10, lap)) * near_;
      float streak = drift_(vec2((vShip.x + vShip.y * 0.174) * 2.1 + vShip.z * 2.7, vShip.y * 0.12));
      diffuseColor.rgb *= 0.90 + 0.20 * streak;
    }`,
  grained: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2((vShip.x + vShip.z) * 34.0, vShip.y * 3.0));`,
  boarded: /* glsl */`
    {
      float along = (abs(facing_.x) > abs(facing_.z) ? vShip.z : vShip.x) / 0.115, near_ = 1.0 - smoothstep(0.03, 0.12, fwidth(along)), at_ = fract(along) - 0.5, bead = (smoothstep(0.415, 0.455, abs(at_)) - smoothstep(0.475, 0.5, abs(at_))) * step(abs(facing_.y), 0.5) * near_;
      bump_ += (abs(facing_.x) > abs(facing_.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) * sign(at_) * bead * 0.55;
      diffuseColor.rgb *= 1.0 - 0.34 * seam(along, 0.018) * step(abs(facing_.y), 0.5);
      diffuseColor.rgb *= 0.95 + 0.07 * drift_(vec2(along * 0.3, vShip.y * 1.3));
      gloss_ = 0.85 + 0.4 * drift_(vec2(along * 1.7, vShip.y * 7.0));
    }`,
  ceiled: /* glsl */`
    {
      float along = vShip.z / 0.14;
      diffuseColor.rgb *= 1.0 - 0.34 * seam(along, 0.016);
      diffuseColor.rgb *= 0.96 + 0.06 * drift_(vShip.xz * 1.1);
    }`,
  turned: /* glsl */`
    {
      vec2 off = vShip.yz - vec2(${STEERING.y.toFixed(4)}, ${STEERING.z.toFixed(4)});
      off = mat2(cos(uTurned), -sin(uTurned), sin(uTurned), cos(uTurned)) * off;
      float far_ = length(off), around = atan(off.y, off.x), spoke = around * 1.2732395, across = (fract(spoke + 0.5) - 0.5) * 0.7854 * far_, rim = step(0.436, far_) * step(far_, 0.512), felloe = around * 1.2732395 + 0.5;
      vec2 run_ = rim > 0.5 ? vec2(around * 1.6, (far_ + vShip.x * 0.6) * 90.0) : vec2(far_ * 5.0 + floor(spoke + 0.5) * 7.0, (across + vShip.x * 0.7) * 130.0);
      float figure = drift_(run_) * 0.6 + drift_(run_ * vec2(3.1, 3.7)) * 0.4;
      diffuseColor.rgb *= (0.62 + 0.78 * figure) * mix(1.0, 0.86 + 0.28 * chance(vec2(floor(felloe), 3.0)), rim);
      diffuseColor.rgb *= 1.0 - 0.6 * rim * seam(felloe + 0.5, 0.0016);
    }`,
  polished: /* glsl */`
    {
      vec3 way = abs(facing_.y) > 0.6 ? vShip.zxy : vShip.yzx;
      float figure = drift_(vec2(way.x * 3.0, (way.y + vShip.x) * 46.0)) * 0.6 + drift_(vec2(way.x * 9.0, (way.y + vShip.x) * 170.0)) * 0.4;
      diffuseColor.rgb *= 0.62 + 0.80 * figure;
    }`,
  planked: /* glsl */`
    {
      float across = vShip.z / 0.127, plank = floor(across), butt = vShip.x / 7.3 + chance(vec2(plank, 3.0)) * 5.0;
      float fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(vec2(plank, floor(butt)) + 7.0);
      float grain = drift_(vec2(vShip.x * 5.0 + tone * 40.0, vShip.z * 150.0)) * 0.6 + drift_(vec2(vShip.x * 17.0 + tone * 90.0, vShip.z * 380.0)) * 0.4;
      vec3 wood = mix(vec3(0.44, 0.335, 0.215), vec3(0.56, 0.44, 0.295), mix(0.5, tone, 0.7 * fine)) * mix(1.0, 0.84 + 0.30 * grain, fine);
      wood *= 0.88 + 0.22 * drift_(vShip.xz * 0.35);
      diffuseColor.rgb = mix(wood, vec3(0.03), max(seam(across, 0.035), seam(butt, 0.0006) * fine) * smoothstep(0.6, 0.8, facing_.y));
      diffuseColor.rgb *= 1.0 - 0.42 * soaked_;
    }`,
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

const PIPED = LIGHTING.replace('pow(texture2D(uDay, vLight).r, 3.0)', `${OPEN_SKY.toFixed(2)} * 0.92 * pow(smoothstep(0.30, 1.04, vReach), 1.7)`).replace('* uLit * 62.0', '* 0.0') + /* glsl */`
  reflectedLight.directDiffuse *= smoothstep(0.10, 0.55, shade_);
  reflectedLight.directSpecular *= smoothstep(0.10, 0.55, shade_);`

const INDOORS = /* glsl */`
  {
    vec3 low = vec3(66.6, ${BRIDGE_FLOOR.toFixed(3)}, -7.2), high = vec3(77.2, ${(BRIDGE_FLOOR + 2.55).toFixed(3)}, 7.2);
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.015 + 0.55 * material.roughness * material.roughness * (0.4 + reach);
    vec3 hit = from + way * reach, open_sky = getIBLIrradiance(normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))) / PI;
    open_sky = mix(open_sky, vec3(dot(open_sky, vec3(0.3, 0.55, 0.15))) * vec3(1.06, 1.0, 0.92), 0.75);
    float tall = hit.y - low.y, paint = 0.42;
    vec3 seen = vec3(paint) * vec3(1.0, 0.97, 0.90);
    if (reach == far.y) seen = way.y > 0.0 ? vec3(0.30, 0.29, 0.27) : vec3(0.20, 0.145, 0.095);
    else if (reach == far.x && way.x > 0.0) {
      float bay = abs(fract(hit.z / 1.56 + 0.5) - 0.5) * 1.56, up_ = abs(tall - 1.68);
      float frame_ = (1.0 - smoothstep(0.655 - soft, 0.655 + soft, bay)) * (1.0 - smoothstep(0.605 - soft, 0.605 + soft, up_)), pane = (1.0 - smoothstep(0.52 - soft, 0.52 + soft, bay)) * (1.0 - smoothstep(0.47 - soft, 0.47 + soft, up_));
      float panel_ = (1.0 - smoothstep(0.62 - soft, 0.62 + soft, bay)) * (1.0 - smoothstep(0.40 - soft, 0.40 + soft, abs(tall - 0.60)));
      seen = mix(seen, vec3(0.075, 0.034, 0.022), max(frame_, panel_));
      seen = mix(seen, mix(vec3(0.30, 0.36, 0.40), vec3(1.9), smoothstep(-0.05, 0.10, way.y)), pane);
    } else if (reach == far.z) seen = mix(seen, vec3(0.85, 0.92, 1.0), 1.0 - smoothstep(73.4 - soft, 73.4 + soft, hit.x));
    vec3 bounced = seen * open_sky + vec3(1.0, 0.84, 0.62) * uLit * (0.07 + 1.6 * exp(-14.0 * abs(1.0 - way.y)) * step(0.0, way.y));
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
    vec3 shine = mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness));
    reflectedLight.indirectSpecular = bounced * shine * mix(1.0, 0.45, material.roughness);
    reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse - warm_ * diffuseColor.rgb) * vec3(4.6, 4.3, 3.9) + warm_ * vec3(0.80, 0.94, 1.12) * diffuseColor.rgb;
    float shaded_ = (1.0 - smoothstep(1.95, 2.25, vShip.y - low.y)) * (1.0 - step(vShip.x, 71.44) * step(abs(vShip.z), 4.14));
    reflectedLight.directDiffuse *= shaded_;
    reflectedLight.directSpecular *= shaded_;
  }`

const THREAD = 'transformed += normal * max(0.0008 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.02, 0.0) / length(modelMatrix[0].xyz);\n'

export function skin(name, { lights = worn, inside = false, print } = {}) {
  const { face, glow = 0, piped, clear, both, thread, printed, emissive = 0, ...look } = LOOKS[inside && name === 'brass' ? 'bezel' : name] ?? LOOKS.white
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  material.name = name
  material.customProgramCacheKey = () => `titanic ${face ?? ''}${glow ? 'glow' : ''}${thread ? 'thread' : ''}${piped ? 'piped' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lights)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying float vReach;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nvReach = 1.0 - uv.y;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime, uTurned;\nvarying float vReach;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * ${piped ? '0.6 * vReach' : 'smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0))'} * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * gloss_, min(roughness, 0.36), 0.85 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', (piped ? PIPED : LIGHTING) + (inside ? INDOORS : ''))
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
