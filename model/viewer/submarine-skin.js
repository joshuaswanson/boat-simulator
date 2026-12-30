import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'
import { submerged } from './sea.js'
import { AXIS, GIRTH, ROOM } from './submarine-plan.js'

const OPEN_SKY = 0.91, LAMPS_BRIGHTEST = 0.03, INDOOR_LAMPS_BRIGHTEST = 0.12, SHARPER = -2, n = v => v.toFixed(3)
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uFlashing: { value: 0 }, uDived: submerged }
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }
export const wayLight = { uDay: { value: null }, uLamps: { value: null }, uAjar: { value: 0 } }

const BLACK = [0.026, 0.027, 0.029]
const LOOKS = {
  hull: { tone: BLACK, roughness: 0.62, face: 'tiled' }, sail: { tone: BLACK, roughness: 0.62, face: 'tiledsail' }, dome: { tone: [0.024, 0.025, 0.027], roughness: 0.40, face: 'coated' }, hatch: { tone: [0.030, 0.031, 0.032], roughness: 0.70, face: 'coated' },
  fin: { tone: BLACK, roughness: 0.55, face: 'coated' }, rudders: { tone: BLACK, roughness: 0.55, face: 'coated' }, planes: { tone: BLACK, roughness: 0.55, face: 'coated' }, sailplanes: { tone: BLACK, roughness: 0.55, face: 'coated' },
  gap: { tone: [0.005, 0.005, 0.005], roughness: 0.9 }, grating: { tone: [0.040, 0.040, 0.040], roughness: 0.65 }, steel: { tone: [0.34, 0.34, 0.33], roughness: 0.38, metalness: 0.85 }, iron: { tone: [0.032, 0.033, 0.035], roughness: 0.5 }, white: { tone: [0.50, 0.50, 0.47], roughness: 0.65, face: 'chalky' },
  tub: { tone: [0.20, 0.22, 0.23], roughness: 0.5, face: 'chalky' }, matting: { tone: [0.030, 0.030, 0.030], roughness: 0.85 }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.75 }, brass: { tone: [0.52, 0.36, 0.15], roughness: 0.32, metalness: 0.9 }, cable: { tone: [0.026, 0.026, 0.028], roughness: 0.55 }, red: { tone: [0.46, 0.030, 0.018], roughness: 0.4 },
  zinc: { tone: [0.30, 0.31, 0.32], roughness: 0.75, face: 'chalky' }, screw: { tone: [0.36, 0.25, 0.12], roughness: 0.36, metalness: 0.75, face: 'bronze' }, scope: { tone: [0.20, 0.215, 0.215], roughness: 0.45, face: 'chalky' }, mast: { tone: [0.20, 0.215, 0.215], roughness: 0.45, face: 'chalky' }, radar: { tone: [0.22, 0.235, 0.235], roughness: 0.45, face: 'chalky' },
  snorkel: { tone: [0.040, 0.041, 0.043], roughness: 0.55, face: 'coated' }, scopeglass: { tone: [0.008, 0.010, 0.020], roughness: 0.04 }, dial: { tone: [0.6, 0.6, 0.6], roughness: 0.2 }, perspex: { tone: [0.30, 0.34, 0.34], roughness: 0.03, opacity: 0.14, clear: true, both: true },
  lamp: { tone: [0.9, 0.86, 0.74], roughness: 0.3, glows: [1, 0.86, 0.64], glow: 2.6 }, navRed: { tone: [0.5, 0.02, 0.01], roughness: 0.3, glows: [1, 0.03, 0.01], glow: 2.4 }, navGreen: { tone: [0.02, 0.40, 0.10], roughness: 0.3, glows: [0.01, 1, 0.2], glow: 1.8 }, beacon: { tone: [0.6, 0.32, 0.03], roughness: 0.3, glows: [1, 0.52, 0.05], glow: 5, flashes: true },

  liner: { tone: [0.46, 0.44, 0.36], roughness: 0.5, face: 'handled' }, frame: { tone: [0.42, 0.40, 0.33], roughness: 0.5, face: 'handled' }, ceiling: { tone: [0.20, 0.205, 0.20], roughness: 0.8 }, floor: { tone: [0.040, 0.050, 0.060], roughness: 0.36, face: 'lino' }, desk: { tone: [0.20, 0.235, 0.24], roughness: 0.42, face: 'handled' }, bench: { tone: [0.105, 0.115, 0.12], roughness: 0.46, face: 'handled' }, keys: { tone: [0.050, 0.052, 0.055], roughness: 0.5 },
  pipe: { tone: [0.42, 0.42, 0.39], roughness: 0.4, face: 'handled' }, lagging: { tone: [0.44, 0.43, 0.38], roughness: 0.85, face: 'wrapped' }, duct: { tone: [0.33, 0.35, 0.35], roughness: 0.42, face: 'handled' }, blue: { tone: [0.040, 0.085, 0.17], roughness: 0.4 }, green: { tone: [0.040, 0.125, 0.075], roughness: 0.42 }, orange: { tone: [0.38, 0.13, 0.035], roughness: 0.42 }, yellow: { tone: [0.64, 0.40, 0.025], roughness: 0.4 },
  barrel: { tone: [0.60, 0.60, 0.585], roughness: 0.30, metalness: 1 }, timber: { tone: [0.30, 0.16, 0.075], roughness: 0.34, face: 'timber' }, paper: { tone: [0.78, 0.77, 0.72], roughness: 0.85, printed: true }, plastic: { tone: [0.028, 0.029, 0.031], roughness: 0.42 }, dark: { tone: [0.060, 0.063, 0.067], roughness: 0.45 }, grey: { tone: [0.13, 0.14, 0.15], roughness: 0.42 }, bone: { tone: [0.58, 0.54, 0.43], roughness: 0.45 },
  laminate: { tone: [0.43, 0.44, 0.40], roughness: 0.42, face: 'handled' }, stainless: { tone: [0.56, 0.56, 0.55], roughness: 0.27, metalness: 1 }, tread: { tone: [0.075, 0.078, 0.082], roughness: 0.75 },
  coaming: { tone: [0.034, 0.035, 0.037], roughness: 0.5 }, lid: { tone: [0.034, 0.035, 0.037], roughness: 0.5 }, lidsteel: { tone: [0.21, 0.21, 0.205], roughness: 0.48, metalness: 0.15 }, lidbrass: { tone: [0.33, 0.22, 0.085], roughness: 0.42, metalness: 0.2 }, lidrubber: { tone: [0.018, 0.018, 0.018], roughness: 0.75 },
  leather: { tone: [0.020, 0.024, 0.031], roughness: 0.42, face: 'hide' }, yokeport: { tone: [0.024, 0.025, 0.027], roughness: 0.38 }, yokestar: { tone: [0.024, 0.025, 0.027], roughness: 0.38 }, glass: { tone: [0.02, 0.02, 0.02], roughness: 0.05 },
  litGreen: { tone: [0.02, 0.10, 0.035], roughness: 0.35, glows: [0.10, 1, 0.28], glow: 0.75, always: true }, litRed: { tone: [0.14, 0.012, 0.010], roughness: 0.35, glows: [1, 0.10, 0.04], glow: 0.85, always: true }, litAmber: { tone: [0.15, 0.075, 0.010], roughness: 0.35, glows: [1, 0.52, 0.06], glow: 0.80, always: true }, litWhite: { tone: [0.16, 0.16, 0.145], roughness: 0.35, glows: [1, 0.96, 0.82], glow: 0.62, always: true },
  facing: { tone: [0.006, 0.007, 0.008], roughness: 0.14, glows: [1, 1, 1], glow: 0.80, always: true, pictured: true }, plate: { tone: [1, 1, 1], roughness: 0.4, printed: true },
}

const TILES = (along, up, turned) => /* glsl */`
  {
    float row = ${up} / 0.62, course = floor(row), butt = ${along} / 0.94 + 0.5 * mod(course, 2.0), near_ = 1.0 - smoothstep(0.05, 0.42, max(fwidth(row), fwidth(butt)));
    vec2 tile = vec2(floor(butt), course), within = vec2(fract(butt), fract(row));
    float own = chance(tile + 3.0), other = chance(tile + 41.0), joint = max(seam(row + 0.5, 0.010), seam(butt + 0.5, 0.007));
    float lost = step(0.9955, chance(tile + 77.0)), edge_ = smoothstep(0.0, 0.05, min(min(within.x, 1.0 - within.x), min(within.y, 1.0 - within.y)));
    float weathered = drift_(vec2(${along} * 0.10, ${up} * 0.16)) * 0.55 + drift_(vec2(${along} * 0.42, ${up} * 0.60)) * 0.30 + drift_(vec2(${along} * 2.1, ${up} * 2.6)) * 0.15;
    diffuseColor.rgb *= (0.62 + 0.80 * weathered) * (1.0 + 0.34 * (own - 0.5) * near_) * (1.0 - 0.62 * joint * near_);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.072, 0.058, 0.044) * (0.6 + 0.6 * weathered), lost * edge_);
    vec3 along_ = vec3(1.0, 0.0, 0.0), over_ = ${turned};
    bump_ = (along_ * (own - 0.5) + over_ * (other - 0.5)) * 0.050 * near_ + (along_ * (0.5 - within.x) + over_ * (0.5 - within.y)) * 0.020 * near_;
    gloss_ = 0.82 + 0.30 * own * near_ + 0.25 * weathered;
  }`
const SALT = /* glsl */`
  {
    float side_ = 1.0 - smoothstep(0.55, 0.9, abs(facing_.y)), run_ = drift_(vec2(vShip.x * 1.7, vShip.y * 0.16)) * 0.6 + drift_(vec2(vShip.x * 6.1, vShip.y * 0.45 + 7.0)) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.145, 0.150, 0.150), (0.22 * side_ * smoothstep(0.52, 0.80, run_) + 0.10 * smoothstep(0.55, 0.85, drift_(vShip.xz * 0.6))) * (1.0 - soaked_) * smoothstep(-0.8, 0.8, vShip.y));
  }`
const ANTIFOUL = /* glsl */`
  {
    float below = smoothstep(-1.52, -1.58, vShip.y), blotch = drift_(vShip.xy * vec2(0.22, 0.5)) * 0.5 + drift_(vShip.xy * vec2(0.9, 1.6) + vShip.z) * 0.3 + drift_(vShip.xz * 3.1) * 0.2;
    vec3 oxide = vec3(0.112, 0.026, 0.017) * (0.55 + 0.95 * blotch);
    oxide = mix(oxide, vec3(0.040, 0.046, 0.026), 0.55 * smoothstep(0.30, 0.95, drift_(vShip.xy * vec2(0.13, 0.30)) * 0.5 + drift_(vShip.xy * vec2(0.7, 0.9) + 5.0) * 0.3 + drift_(vShip.xy * vec2(3.1, 2.3)) * 0.2 + 0.18 * smoothstep(-4.6, -1.6, vShip.y)));
    diffuseColor.rgb = mix(diffuseColor.rgb, oxide * (1.0 - 0.5 * clamp(1.0 - diffuseColor.r / 0.018, 0.0, 1.0)), below);
    float scum = smoothstep(-1.5, -0.8, vShip.y) * (1.0 - smoothstep(-0.2, 0.7, vShip.y + 0.5 * drift_(vec2(vShip.x * 1.3, 2.0))));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.040, 0.021), 0.6 * scum);
  }`
const FACES = {
  tiled: `float round_ = atan(vShip.z, vShip.y - ${n(AXIS)}) * ${n(GIRTH)};\n${TILES('vShip.x', 'round_', `vec3(0.0, -sin(round_ / ${n(GIRTH)}), cos(round_ / ${n(GIRTH)}))`)}${SALT}${ANTIFOUL}`,
  tiledsail: `${TILES('(vShip.x + 0.47)', 'vShip.y', 'vec3(0.0, 1.0, 0.0)')}${SALT}`,
  coated: /* glsl */`
    {
      float cloud = drift_(vShip.xy * 0.7 + vShip.z * 0.5) * 0.6 + drift_((vShip.xz + vShip.y) * 3.3) * 0.4;
      diffuseColor.rgb *= 0.70 + 0.62 * cloud;
      gloss_ = 0.85 + 0.35 * cloud;
    }${SALT}${ANTIFOUL}`,
  chalky: /* glsl */`
    {
      float cloud = drift_((vShip.xy + vShip.z) * 2.3) * 0.6 + drift_((vShip.xz + vShip.y) * 11.0) * 0.4;
      diffuseColor.rgb *= 0.66 + 0.5 * cloud;
      gloss_ = 0.85 + 0.4 * cloud;
    }`,
  bronze: /* glsl */`
    {
      float cloud = drift_(vShip.xy * 1.9 + vShip.z) * 0.6 + drift_(vShip.zy * 7.0 + vShip.x) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.085, 0.052), 0.70 * smoothstep(0.35, 0.72, cloud));
      gloss_ = 0.8 + 0.9 * cloud;
    }`,
  handled: /* glsl */`
    {
      float cloud = drift_((vShip.xy + vShip.z) * 1.7) * 0.6 + drift_((vShip.xz + vShip.y) * 9.0) * 0.4;
      diffuseColor.rgb *= 0.90 + 0.18 * cloud;
      gloss_ = 0.88 + 0.28 * cloud;
    }`,
  wrapped: /* glsl */`
    {
      float turn_ = seam(vShip.x / 0.14 + 0.2 * vShip.y, 0.04);
      diffuseColor.rgb *= 0.88 + 0.16 * drift_(vShip.xz * 13.0) - 0.16 * turn_;
    }`,
  lino: /* glsl */`
    {
      vec2 tile = vShip.xz / 0.305;
      float near_ = 1.0 - smoothstep(0.05, 0.5, length(fwidth(tile)));
      diffuseColor.rgb *= 0.86 + 0.16 * (chance(floor(tile)) - 0.5) + 0.30 * drift_(vShip.xz * 75.0) * near_;
      diffuseColor.rgb *= 1.0 - 0.45 * max(seam(tile.x + 0.5, 0.006), seam(tile.y + 0.5, 0.006)) * near_;
      gloss_ = 0.72 + 0.75 * (drift_(vShip.xz * 1.3) * 0.6 + drift_(vShip.xz * 5.0) * 0.4);
    }`,
  hide: /* glsl */`
    {
      vec2 at = (vShip.xy + vShip.z) * 330.0;
      diffuseColor.rgb *= 1.0 + 0.4 * (drift_(at) - 0.5) * (1.0 - smoothstep(0.3, 1.0, length(fwidth(at)))) + 0.30 * (drift_(vShip.xz * 6.0) - 0.5);
    }`,
  timber: /* glsl */`
    diffuseColor.rgb *= 0.74 + 0.52 * drift_(vec2(vShip.x * 3.0, vShip.z * 90.0));`,
}

const SEA_COLOURED = 'mix(vec3(0.30, 1.06, 1.0), waterHues[1] / (0.5 * (waterHues[1].g + waterHues[1].b)), 0.68)'
const outsideWith = (tint, absorbs) => /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal), lamps_ = pow(texture2D(uLamps, vLight).r, 3.0) * ${n(LAMPS_BRIGHTEST)};
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_;
  reflectedLight.indirectSpecular *= mix(0.12 + 0.30 * metalnessFactor, 1.0, shine_);
  float sunk_ = max(-vHigh, 0.0), under_ = smoothstep(0.0, 0.7, sunk_) * uDived;
  if (under_ > 0.0) {
    vec3 passed_ = exp(-sunk_ * vec3(${absorbs.map(v => v.toFixed(4))}))${tint ? '' : ` * mix(vec3(1.0), ${SEA_COLOURED}, 1.0 - exp(-sunk_ / 9.0))`};
    vec2 at_ = vWide + 0.6 * vHigh;
    float ripple_ = 0.0, turn_ = 0.0;
    for (int i = 0; i < 3; i++) {
      float a = 0.9 * float(i) + 0.3;
      vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * at_ / (3.1 + 1.7 * float(i));
      q += 0.55 * vec2(sin(q.y * 1.9 + uTime * 0.71), cos(q.x * 2.3 - uTime * 0.63));
      ripple_ += abs(sin(q.x * 3.1 + uTime * 0.5) + cos(q.y * 2.7 - uTime * 0.6)) * 0.5;
    }
    float caustic_ = pow(max(1.0 - ripple_ / 2.1, 0.0), 2.6) * 3.4 + 0.55, lost_ = exp(-sunk_ * 0.12);
    reflectedLight.directDiffuse *= mix(vec3(1.0), passed_ * mix(0.8, caustic_, lost_ * clamp(upward * 1.6 - 0.1, 0.0, 1.0)), under_);
    reflectedLight.directSpecular *= mix(vec3(1.0), passed_ * 0.25 * lost_, under_);
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), passed_ * ${tint ? `vec3(${tint.map(n)})` : SEA_COLOURED} * (0.6 + 2.6 * max(upward, 0.0)), under_);
    reflectedLight.indirectSpecular *= mix(vec3(1.0), passed_ * ${tint ? 'vec3(0.14, 0.24, 0.25)' : `0.25 * ${SEA_COLOURED}`}, under_);
  }
  vec3 warm_ = vec3(1.0, 0.86, 0.66) * lamps_ * uLit * 40.0;
  reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;`

const CONTROL_ROOM = {
  room: `vec3 low = vec3(${ROOM.low.map(n)}), high = vec3(${ROOM.high.map(n)});`,
  lamps: /* glsl */`
    for (int i = -1; i < 2; i++) {
      float level = i == 0 ? 2.28 : 1.97, row = i == 0 ? -0.06 : 2.75 * float(i), t = (low.y + level - from.y) / way.y;
      if (t <= 0.0) continue;
      vec2 at = (from + way * t).xz;
      float column = 30.0 + 2.233 * clamp(floor((at.x - 30.0) / 2.233 + 0.5), 0.0, 3.0);
      glare += glareOf(at - vec2(column, row), vec2(0.35, 0.07), t, way.y, material.roughness);
    }`,
}
const CEILING_LAMPS = [[41.45, -0.70, 0, 0.31, 0.07], [43.35, -0.70, 0, 0.31, 0.07], [45.25, -0.70, 0, 0.31, 0.07], [39.24, -0.70, 0.95, 0.07, 0.27], [39.24, -0.70, 2.15, 0.07, 0.27], [39.24, -0.70, 3.05, 0.07, 0.27], [39.6, -0.70, -0.93, 0.31, 0.07], [40.75, 1.30, 0, 0.35, 0.07], [42.55, 1.30, 0, 0.35, 0.07], [39.32, 0.95, -0.98, 0.25, 0.07]]
const LADDER_WAY = {
  daylight: `pow(texture2D(uDay, vLight).r, 3.0) * uAjar / ${OPEN_SKY.toFixed(2)}`,
  room: /* glsl */`
    bool aloft = vShip.y > 1.5, upstairs = !aloft && vShip.y > -0.53, passage = !aloft && !upstairs && vShip.x > 40.52;
    vec3 low = aloft ? vec3(38.74, 1.62, -0.46) : upstairs ? vec3(38.68, -0.50, -1.70) : passage ? vec3(40.5, -3.0, -0.62) : vec3(38.68, -3.0, -1.3);
    vec3 high = aloft ? vec3(39.66, 9.50, 0.46) : upstairs ? vec3(43.6, 1.42, 1.70) : passage ? vec3(46.5, -0.58, 0.62) : vec3(40.5, -0.58, 3.45);`,
  lamps: CEILING_LAMPS.map(([x, y, z, wide, deep]) => /* glsl */`
    {
      float t = (${n(y)} - from.y) / way.y;
      if (t > 0.0 && t < reach + 0.4 && ${n(y)} > low.y && ${n(y)} < high.y) glare += glareOf((from + way * t).xz - vec2(${n(x)}, ${n(z)}), vec2(${n(wide)}, ${n(deep)}), t, way.y, material.roughness);
    }`).join(''),
}
export const GLARE_GLSL = /* glsl */`
  float glareOf(vec2 off, vec2 size, float t, float rising, float rough) {
    float wide = 0.05 + 1.3 * rough * rough * (0.25 + t);
    off = abs(off) - size;
    return (1.0 - smoothstep(-wide, wide, off.x)) * (1.0 - smoothstep(-wide, wide, off.y)) * clamp(0.14 / wide, 0.05, 1.0) * (1.0 - smoothstep(0.25, 0.75, off.x)) * smoothstep(0.03, 0.25, rising);
  }`
export const litBelow = ({ room, lamps, daylight = 'vec3(0.0)' }) => /* glsl */`
  float lamps_ = pow(texture2D(uLamps, vLight, ${n(SHARPER)}).r, 3.0) * ${n(INDOOR_LAMPS_BRIGHTEST)};
  vec3 warm_ = vec3(1.0, 0.94, 0.84) * lamps_ * 32.0 / (1.0 + 9.0 * lamps_);
  reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0);
  vec3 day_ = reflectedLight.indirectDiffuse * ${daylight};
  reflectedLight.indirectDiffuse = warm_ * material.diffuseColor + day_;
  {
    ${room}
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.02 + 0.8 * material.roughness * material.roughness * (0.3 + reach);
    vec3 hit = from + way * reach, seen = reach == far.y ? (way.y > 0.0 ? vec3(0.10) : vec3(0.05, 0.06, 0.07)) : mix(vec3(0.13), vec3(0.34, 0.32, 0.27), smoothstep(1.3, 1.9, hit.y - low.y));
    seen += 0.10 * (drift_(hit.xz * 7.0) - 0.5) * smoothstep(0.0, 0.5, way.y);
    float glare = 0.0;
    ${lamps}
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0), steady = 0.25 + 0.75 * smoothstep(0.0, 0.004, lamps_);
    vec3 shine = mix(material.specularColor, vec3(1.0), grazing * (1.0 - material.roughness));
    vec3 painted = (seen * 0.45 + 4.0 * glare) * mix(1.0, 0.45, material.roughness) * steady;
    float high_ = hit.y - low.y, turn = atan(way.z, way.x), fixtures = drift_(vec2(turn * 3.2, 0.4 * high_)) * 0.6 + drift_(vec2(turn * 9.0 + 4.0, 0.8 * high_)) * 0.4;
    float walls = mix(0.10, 0.62, smoothstep(0.1, 2.0, high_)) * (0.45 + 1.1 * fixtures), above = mix(0.34, 0.14, smoothstep(0.3, 0.9, way.y));
    float underfoot = smoothstep(0.15, 0.75, -way.y);
    vec3 polished = mix(mix(vec3(walls), vec3(above), smoothstep(0.05, 0.45, way.y)), vec3(0.075, 0.085, 0.095), underfoot) * 1.25 + 0.55 * min(glare, 1.0);
    reflectedLight.indirectSpecular = mix(painted, polished, smoothstep(0.2, 0.8, metalnessFactor)) * vec3(1.0, 0.95, 0.86) * shine;
  }`

export const tailor = ({ key, looks, faces, below, worn, indoors, soaks, tint, absorbs = [0.042, 0.006, 0.005], extra = '', ending = '#include <fog_fragment>', sealed = true }) => function skin(name, { inside = false, print } = {}) {
  const { tone, face, glow = 0, glows = [0, 0, 0], clear, both, always, flashes, pictured, printed, ...look } = looks[name] ?? looks.iron
  const material = new THREE.MeshStandardMaterial({ ...look, color: new THREE.Color(...tone), emissive: new THREE.Color(...glows), emissiveIntensity: glow, transparent: Boolean(clear), depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  if (printed) material.map = print
  if (pictured) material.emissiveMap = print
  if (inside && name === 'lamp') Object.assign(material, { emissiveIntensity: 1.6 })
  material.name = name
  if (inside && sealed) material.defines = { ...material.defines, DRY_INSIDE: 1 }
  material.customProgramCacheKey = () => `${key} ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${flashes ? 'flashes' : ''}${pictured ? 'pictured' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, inside ? indoors : worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight, vWide;\nvarying float vHigh;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nmat4 toShip = uToShip * modelMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);\nvec3 around_ = (modelMatrix * vec4(position, 1.0)).xyz;\nvHigh = around_.y;\nvWide = around_.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime, uFlashing, uDived;\nvarying vec2 vLight, vWide;\nvarying float vHigh;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}\n${inside ? extra : ''}`)
      .replace('#include <fog_fragment>', inside ? ending : '#include <fog_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace), bump_ = vec3(0.0);\nfloat soaked_ = ${inside ? '0.0' : `max(uWet * smoothstep(0.2, 0.7, pow(texture2D(uDay, vLight).r, 3.0)), smoothstep(${soaks.map(n)}, vShip.y + 0.7 * drift_(vec2(vShip.x * 0.4, uTime * 0.2)))) * smoothstep(0.6, -0.2, -vHigh)`}, gloss_ = 1.0;\n${faces[face] ?? ''}\ndiffuseColor.rgb *= 1.0 - 0.35 * soaked_;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, min(roughness, 0.20 + 0.10 * gloss_), 0.85 * soaked_), 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', inside ? below : outsideWith(tint, absorbs))
      .replace('#include <emissivemap_fragment>', `${pictured ? '#include <emissivemap_fragment>\n' : ''}totalEmissiveRadiance *= ${always || inside ? '1.0' : flashes ? 'uFlashing' : glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}

const cut = { looks: LOOKS, faces: FACES, soaks: [2.6, 0.9] }
export const skin = tailor({ ...cut, key: 'submarine', below: litBelow(CONTROL_ROOM), extra: GLARE_GLSL, worn, indoors })
export const waySkin = tailor({
  ...cut, key: 'submarine-way', below: litBelow(LADDER_WAY), extra: `uniform float uAjar;${GLARE_GLSL}`,
  worn: { ...worn, uDay: wayLight.uDay, uLamps: wayLight.uLamps }, indoors: { ...worn, ...wayLight },
})
