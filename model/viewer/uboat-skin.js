import * as THREE from 'three'
import { submerged } from './sea.js'
import { GLARE_GLSL, litBelow, tailor } from './submarine-skin.js'
import { ROOM, TOWER } from './uboat-plan.js'

const n = v => v.toFixed(3)
export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uFlashing: { value: 0 }, uDived: submerged }
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const PAINT = [0.205, 0.220, 0.216], painted = { tone: PAINT, roughness: 0.58, face: 'seagoing' }, metal = { tone: [0.38, 0.38, 0.37], roughness: 0.34, metalness: 0.9 }, bronze = { tone: [0.40, 0.27, 0.11], roughness: 0.36, metalness: 0.8, face: 'bronze' }
const WHITE = [0.50, 0.48, 0.395], enamel = { tone: WHITE, roughness: 0.42, face: 'handled' }
const LOOKS = {
  hull: { ...painted, face: 'plated' }, tank: { ...painted, face: 'plated' }, tower: painted, fitting: painted, gun: { ...painted, roughness: 0.48 }, loop: painted, lid: painted, keel: painted, dark: painted, planes: painted, bowplanes: painted, rudderport: painted, rudderstar: painted,
  attack: { tone: [0.19, 0.205, 0.20], roughness: 0.40 }, sky: { tone: [0.19, 0.205, 0.20], roughness: 0.40 }, attacklens: { tone: [0.008, 0.010, 0.020], roughness: 0.04 }, skylens: { tone: [0.008, 0.010, 0.020], roughness: 0.04 }, lens: { tone: [0.008, 0.010, 0.020], roughness: 0.04 },
  slats: { tone: [0.048, 0.043, 0.038], roughness: 0.82, face: 'planked' }, lining: { tone: [0.135, 0.092, 0.056], roughness: 0.75, face: 'planked' }, gap: { tone: [0.004, 0.004, 0.004], roughness: 0.95 }, grid: { tone: [0.05, 0.052, 0.054], roughness: 0.6 }, bore: { tone: [0.088, 0.091, 0.096], roughness: 0.38, metalness: 0.62, face: 'blued' }, optic: { tone: [0.235, 0.250, 0.243], roughness: 0.50, face: 'chipped' },
  steel: metal, brass: { tone: [0.56, 0.38, 0.14], roughness: 0.30, metalness: 0.9 }, wire: { tone: [0.05, 0.05, 0.05], roughness: 0.5 }, ceramic: { tone: [0.24, 0.135, 0.075], roughness: 0.22 }, leather: { tone: [0.115, 0.050, 0.024], roughness: 0.48, face: 'hide' }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.75 },
  red: { tone: [0.40, 0.028, 0.016], roughness: 0.4 }, black: { tone: [0.018, 0.018, 0.019], roughness: 0.5 }, dial: { tone: [0.85, 0.85, 0.85], roughness: 0.2, printed: true }, screwport: bronze, screwstar: bronze,
  lamp: { tone: [0.9, 0.86, 0.74], roughness: 0.3, glows: [1, 0.86, 0.64], glow: 2.4 }, navRed: { tone: [0.5, 0.02, 0.01], roughness: 0.3, glows: [1, 0.03, 0.01], glow: 2.0 }, navGreen: { tone: [0.02, 0.40, 0.10], roughness: 0.3, glows: [0.01, 1, 0.2], glow: 1.6 },
}
const BELOW = {
  wall: { ...enamel, face: 'enamelled' }, rib: enamel, pipe: { ...enamel, roughness: 0.38 }, innerlid: { tone: [0.20, 0.215, 0.21], roughness: 0.42, face: 'handled' }, bore: enamel, grey: { tone: [0.185, 0.205, 0.205], roughness: 0.44, face: 'handled' }, dark: { tone: [0.030, 0.031, 0.033], roughness: 0.42 }, plates: { tone: [0.085, 0.087, 0.088], roughness: 0.46, face: 'chequered' },
  steel: { ...metal, face: 'turned' }, brass: { tone: [0.56, 0.38, 0.145], roughness: 0.28, metalness: 0.95, face: 'tarnished' }, copper: { tone: [0.50, 0.215, 0.115], roughness: 0.34, metalness: 0.9, face: 'tarnished' }, red: { tone: [0.300, 0.030, 0.018], roughness: 0.40, face: 'glossed' }, blue: { tone: [0.030, 0.066, 0.155], roughness: 0.40, face: 'glossed' }, green: { tone: [0.034, 0.110, 0.055], roughness: 0.40, face: 'glossed' }, yellow: { tone: [0.42, 0.270, 0.032], roughness: 0.42, face: 'glossed' },
  machine: { tone: [0.115, 0.150, 0.128], roughness: 0.46, face: 'cast' }, paper: { tone: [0.56, 0.49, 0.36], roughness: 0.9, face: 'leaves' }, gilt: { tone: [0.52, 0.37, 0.14], roughness: 0.36, metalness: 0.85, face: 'tarnished' }, bookred: { tone: [0.150, 0.036, 0.026], roughness: 0.7, face: 'cloth' }, bookgreen: { tone: [0.044, 0.078, 0.052], roughness: 0.7, face: 'cloth' }, bookblue: { tone: [0.034, 0.050, 0.088], roughness: 0.7, face: 'cloth' }, shade: { tone: [0.014, 0.090, 0.042], roughness: 0.16 },
  salami: { tone: [0.180, 0.055, 0.035], roughness: 0.52, face: 'cured' }, string: { tone: [0.40, 0.32, 0.20], roughness: 0.9 }, bread: { tone: [0.32, 0.150, 0.050], roughness: 0.8, face: 'baked' },
  wood: { tone: [0.27, 0.125, 0.048], roughness: 0.36, face: 'timber' }, leather: { tone: [0.115, 0.048, 0.022], roughness: 0.46, face: 'hide' }, rubber: { tone: [0.018, 0.018, 0.018], roughness: 0.7 }, cable: { tone: [0.042, 0.042, 0.043], roughness: 0.6 }, bone: { tone: [0.60, 0.565, 0.45], roughness: 0.42 }, oilskin: { tone: [0.050, 0.054, 0.050], roughness: 0.34, face: 'waxed' }, water: { tone: [0.10, 0.34, 0.13], roughness: 0.08 },
  facing: { tone: [1, 1, 1], roughness: 0.18, printed: true }, chart: { tone: [1, 1, 1], roughness: 0.85, printed: true }, lamp: { tone: [0.95, 0.90, 0.78], roughness: 0.35, glows: [1, 0.86, 0.62], glow: 1.6 }, litGreen: { tone: [0.02, 0.10, 0.035], roughness: 0.35, glows: [0.10, 1, 0.28], glow: 0.75, always: true }, litRed: { tone: [0.14, 0.012, 0.010], roughness: 0.35, glows: [1, 0.10, 0.04], glow: 0.85, always: true },
  ...Object.fromEntries(['attack', 'sky'].flatMap(scope => [[`${scope}head`, { tone: [0.150, 0.165, 0.165], roughness: 0.40, face: 'handled' }], [`${scope}grip`, { tone: [0.020, 0.020, 0.021], roughness: 0.62 }], [`${scope}bright`, { ...metal, tone: [0.58, 0.58, 0.565], roughness: 0.22 }]])),
}

const SEA_WEAR = /* glsl */`
  {
    float side_ = 1.0 - smoothstep(0.55, 0.92, abs(facing_.y)), broad = drift_(vShip.xy * 0.42 + vShip.z * 0.6) * 0.6 + drift_((vShip.xz + vShip.y) * 2.1) * 0.4, fine = drift_((vShip.xy + vShip.z) * 11.0) * 0.6 + drift_((vShip.xz - vShip.y) * 31.0) * 0.4;
    vec3 paint = diffuseColor.rgb * (0.80 + 0.34 * broad + 0.08 * fine), dark_ = vec3(0.052, 0.058, 0.060) * (0.75 + 0.5 * broad);
    float line_ = 0.34 + 0.02 * drift_(vec2(vShip.x * 1.7, 4.0));
    paint = mix(dark_, paint, smoothstep(line_ - 0.012, line_ + 0.012, vShip.y));
    float runs = drift_(vec2(vShip.x * 3.6 + vShip.z * 3.6, vShip.y * 0.38 + 2.0)) * 0.55 + drift_(vec2(vShip.x * 13.0 + vShip.z * 13.0, vShip.y * 0.9)) * 0.45;
    float rust = side_ * smoothstep(0.60, 0.84, runs) * (0.45 + 0.55 * smoothstep(-1.2, 0.6, vShip.y)) + 0.55 * smoothstep(0.70, 0.86, drift_((vShip.xy + vShip.zx) * 1.9) * 0.6 + fine * 0.4);
    paint = mix(paint, vec3(0.120, 0.050, 0.022) * (0.6 + 0.8 * fine), 0.62 * clamp(rust, 0.0, 1.0));
    paint = mix(paint, vec3(0.30, 0.31, 0.30), 0.20 * side_ * smoothstep(0.62, 0.86, drift_(vec2(vShip.x * 5.0 + 9.0, vShip.y * 0.5)) ) * (1.0 - soaked_));
    float weed = smoothstep(-1.4, -0.1, vShip.y) * (1.0 - smoothstep(0.10, 0.62, vShip.y + 0.35 * runs));
    diffuseColor.rgb = mix(paint, vec3(0.034, 0.043, 0.020) * (0.6 + 0.9 * runs), 0.55 * weed);
    gloss_ = 0.86 + 0.40 * broad + 0.25 * clamp(rust, 0.0, 1.0);
  }`
const FACES = {
  seagoing: SEA_WEAR,
  plated: `${SEA_WEAR}\n${/* glsl */`
  {
    float strake = vShip.y / 1.05 + 0.35, course = floor(strake), butt = vShip.x / 5.6 + 0.37 * mod(course, 3.0), near_ = 1.0 - smoothstep(0.02, 0.25, max(fwidth(strake), fwidth(butt)));
    float weld = max(seam(strake + 0.5, 0.007), seam(butt + 0.5, 0.0014)) * near_, ribs = vShip.x / 0.58;
    diffuseColor.rgb *= 1.0 - 0.30 * weld;
    diffuseColor.rgb *= 0.95 + 0.10 * chance(vec2(floor(butt), course));
    bump_ = vec3(sin(6.2832 * ribs) * 0.018 * (1.0 - smoothstep(0.1, 0.5, fwidth(ribs))), 0.0, 0.0) + vec3(drift_(vShip.xy * 1.4) - 0.5, drift_(vShip.xy * 1.4 + 7.0) - 0.5, 0.0) * 0.05;
  }`}`,
  planked: /* glsl */`
    {
      vec2 own = vec2(floor(vShip.z / 0.108 + 0.5), floor(vShip.x / 3.3 + 0.41 * floor(vShip.z / 0.108 + 0.5)));
      float grain = drift_(vec2(vShip.x * 5.0, (vShip.z + vShip.y) * 190.0)) * 0.6 + drift_(vec2(vShip.x * 21.0, (vShip.z + vShip.y) * 420.0)) * 0.4, fine = 1.0 - smoothstep(0.002, 0.012, fwidth(vShip.z));
      diffuseColor.rgb *= (0.70 + 0.55 * chance(own)) * mix(1.0, 0.72 + 0.56 * grain, fine);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.13, 0.12), 0.22 * smoothstep(0.45, 0.8, drift_(vShip.xz * 1.3)) * (1.0 - soaked_));
    }`,
  blued: /* glsl */`
    {
      float sharp_ = length(fwidth(facing_)) / max(length(fwidth(vShip)), 1e-6), cloud = drift_((vShip.xy + vShip.z) * 7.0) * 0.6 + drift_((vShip.xz - vShip.y) * 41.0) * 0.4, near_ = 1.0 - smoothstep(0.002, 0.008, length(fwidth(vShip)));
      float rubbed = near_ * smoothstep(110.0, 260.0, sharp_) * smoothstep(0.30, 0.62, cloud);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.80 + 0.45 * cloud), vec3(0.30, 0.30, 0.29), 0.62 * rubbed);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.050, 0.026), 0.30 * smoothstep(0.60, 0.78, drift_((vShip.xy + vShip.zx) * 23.0)) * (1.0 - rubbed));
      gloss_ = 0.82 + 0.55 * cloud - 0.25 * rubbed;
    }`,
  chipped: /* glsl */`
    {
      float sharp_ = length(fwidth(facing_)) / max(length(fwidth(vShip)), 1e-6), near_ = 1.0 - smoothstep(0.0015, 0.007, length(fwidth(vShip)));
      vec2 along_ = vec2(vShip.x * 1.3 + vShip.z, vShip.y + vShip.z * 0.8);
      float cloud = drift_(along_ * 14.0), flakes = drift_(along_ * 95.0) * 0.55 + drift_(along_ * 210.0 + 5.0) * 0.45;
      float worn_ = near_ * smoothstep(0.63, 0.665, flakes * 0.62 + cloud * 0.36 + 0.13 * smoothstep(90.0, 320.0, sharp_));
      float primer = near_ * smoothstep(0.605, 0.635, flakes * 0.62 + cloud * 0.36 + 0.13 * smoothstep(90.0, 320.0, sharp_));
      diffuseColor.rgb *= 0.84 + 0.26 * cloud;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.052, 0.030), 0.75 * primer);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.24, 0.115), worn_);
      gloss_ = 0.90 + 0.30 * cloud - 0.35 * worn_;
    }`,
  bronze: /* glsl */`
    {
      float cloud = drift_(vShip.xy * 2.9 + vShip.z) * 0.6 + drift_(vShip.zy * 11.0 + vShip.x) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.085, 0.052), 0.55 * smoothstep(0.35, 0.72, cloud));
      gloss_ = 0.8 + 0.9 * cloud;
    }`,
  hide: 'diffuseColor.rgb *= 0.72 + 0.5 * drift_((vShip.xz + vShip.y) * 9.0) + 0.2 * (drift_((vShip.xy + vShip.z) * 240.0) - 0.5);',
  timber: 'diffuseColor.rgb *= 0.70 + 0.58 * drift_(vec2(vShip.x * 3.0, (vShip.z + vShip.y) * 80.0));',
  handled: /* glsl */`
    {
      float cloud = grime_(2.1) * 0.6 + grime_(13.0) * 0.4, flakes = grime_(38.0) * 0.55 + grime_(120.0) * 0.45, near_ = 1.0 - smoothstep(0.002, 0.009, length(fwidth(vShip)));
      float primer = near_ * smoothstep(0.660, 0.685, flakes * 0.62 + 0.38 * grime_(3.1)), iron_ = near_ * smoothstep(0.690, 0.715, flakes * 0.62 + 0.38 * grime_(3.1));
      diffuseColor.rgb *= 0.80 + 0.30 * cloud;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.155, 0.062, 0.030), 0.75 * primer);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.070, 0.058), 0.85 * iron_);
      gloss_ = 0.80 + 0.42 * cloud + 0.35 * primer;
      bump_ = near_ * 0.05 * (vec3(grime_(24.0), grime_(27.0), grime_(29.0)) - 0.5);
    }`,
  enamelled: /* glsl */`
    {
      float cloud = grime_(1.3) * 0.6 + grime_(7.0) * 0.4, sweat = drift_(vec2((vShip.x + vShip.z) * 9.0, vShip.y * 0.9)) * 0.6 + drift_(vec2((vShip.x + vShip.z) * 31.0, vShip.y * 2.0)) * 0.4;
      float flakes = grime_(33.0) * 0.6 + grime_(105.0) * 0.4, near_ = 1.0 - smoothstep(0.003, 0.012, length(fwidth(vShip))), low_ = vShip.y > 0.52 ? vShip.y - 0.62 : vShip.y + 2.23;
      float plate_ = vShip.x / 1.8 + 0.21, bead = max(seam(plate_, 0.0045), seam(atan(vShip.z, vShip.y + 1.87) / 0.62 + 0.27, 0.0070) * step(vShip.y, 0.52)) * (1.0 - smoothstep(0.004, 0.02, length(fwidth(vShip))));
      diffuseColor.rgb *= (0.78 + 0.34 * cloud) * (1.0 - 0.14 * bead);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.115, 0.050), 0.34 * smoothstep(0.60, 0.92, sweat) + 0.20 * bead * smoothstep(0.45, 0.7, grime_(5.0)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.090, 0.068), 0.42 * (1.0 - smoothstep(0.02, 0.42, low_ + 0.22 * (cloud - 0.5))));
      float bare_ = near_ * smoothstep(0.685, 0.715, flakes * 0.62 + 0.38 * grime_(2.2) + 0.03 * (1.0 - smoothstep(0.0, 0.6, low_)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.066, 0.032), 0.85 * bare_);
      gloss_ = 0.82 + 0.42 * cloud + 0.4 * bare_;
      bump_ = 0.055 * near_ * (vec3(grime_(19.0), grime_(22.0), grime_(25.0)) - 0.5) + 0.05 * (vec3(grime_(2.4), grime_(2.9), grime_(3.3)) - 0.5);
    }`,
  glossed: /* glsl */`
    {
      float cloud = grime_(9.0), flakes = grime_(60.0) * 0.55 + grime_(170.0) * 0.45, near_ = 1.0 - smoothstep(0.0015, 0.007, length(fwidth(vShip)));
      float bare_ = near_ * smoothstep(0.615, 0.650, flakes * 0.62 + cloud * 0.38);
      diffuseColor.rgb *= 0.66 + 0.46 * cloud;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.100, 0.086), 0.88 * bare_);
      gloss_ = 0.90 + 0.5 * cloud - 0.15 * bare_;
    }`,
  turned: /* glsl */`
    {
      float cloud = grime_(6.0) * 0.6 + grime_(31.0) * 0.4, near_ = 1.0 - smoothstep(0.0006, 0.003, length(fwidth(vShip)));
      float score = drift_(vec2(dot(vShip, vec3(1.0, 0.6, 0.8)) * 34.0, (vShip.y - vShip.x + vShip.z) * 720.0));
      diffuseColor.rgb *= (0.66 + 0.48 * cloud) * (1.0 + 0.22 * (score - 0.5) * near_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.055, 0.028), 0.55 * smoothstep(0.64, 0.82, grime_(17.0) * 0.6 + grime_(70.0) * 0.4));
      gloss_ = 0.75 + 0.75 * cloud + 0.25 * (score - 0.5) * near_;
    }`,
  tarnished: /* glsl */`
    {
      float cloud = grime_(7.0) * 0.55 + grime_(36.0) * 0.45, spots = grime_(85.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.30, 0.26), 0.80 * smoothstep(0.42, 0.72, cloud));
      diffuseColor.rgb *= 0.88 + 0.24 * spots;
      gloss_ = 0.75 + 1.15 * smoothstep(0.38, 0.75, cloud);
    }`,
  cast: /* glsl */`
    {
      float cloud = grime_(5.0), near_ = 1.0 - smoothstep(0.0012, 0.006, length(fwidth(vShip)));
      diffuseColor.rgb *= 0.70 + 0.42 * cloud;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.027, 0.022), 0.55 * smoothstep(0.52, 0.80, grime_(11.0) * 0.6 + grime_(43.0) * 0.4));
      gloss_ = 0.75 + 0.55 * cloud;
      bump_ = 0.28 * near_ * (vec3(grime_(210.0), grime_(230.0), grime_(250.0)) - 0.5);
    }`,
  cloth: /* glsl */`
    {
      float near_ = 1.0 - smoothstep(0.0004, 0.0016, length(fwidth(vShip))), weave = sin(vShip.x * 5200.0) * sin(vShip.y * 5200.0);
      diffuseColor.rgb *= (0.62 + 0.62 * grime_(23.0)) * (1.0 + 0.16 * weave * near_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.18, 0.12), 0.24 * smoothstep(0.55, 0.85, grime_(61.0)));
    }`,
  leaves: /* glsl */`
    diffuseColor.rgb *= (0.78 + 0.26 * grime_(8.0)) * (1.0 - 0.30 * drift_(vec2(vShip.x * 1900.0, vShip.z * 7.0)) * (1.0 - smoothstep(0.0004, 0.0016, length(fwidth(vShip)))) * step(0.5, facing_.y));`,
  baked: /* glsl */`
    {
      float cloud = grime_(16.0) * 0.6 + grime_(70.0) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.55 + 0.80 * cloud), vec3(0.50, 0.40, 0.27), 0.55 * smoothstep(0.52, 0.80, grime_(38.0)) * smoothstep(0.1, 0.9, facing_.y));
      bump_ = 0.55 * (vec3(grime_(95.0), grime_(104.0), grime_(113.0)) - 0.5);
    }`,
  cured: /* glsl */`
    {
      float fat = smoothstep(0.62, 0.74, grime_(240.0)), bloom = smoothstep(0.46, 0.76, grime_(26.0) * 0.6 + grime_(90.0) * 0.4);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.65 + 0.6 * grime_(18.0)), vec3(0.42, 0.24, 0.17), 0.35 * fat);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.40, 0.33), 0.55 * bloom);
      gloss_ = 0.9 + 0.7 * bloom;
      bump_ = 0.45 * (vec3(grime_(62.0), grime_(69.0), grime_(75.0)) - 0.5);
    }`,
  waxed: /* glsl */`
    {
      float cloud = grime_(5.0) * 0.6 + grime_(29.0) * 0.4;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.70 + 0.65 * cloud), vec3(0.20, 0.20, 0.18), 0.30 * smoothstep(0.62, 0.84, grime_(47.0)));
      gloss_ = 0.80 + 0.90 * cloud;
      bump_ = 0.30 * (vec3(grime_(17.0), grime_(19.0), grime_(22.0)) - 0.5);
    }`,
  chequered: /* glsl */`
    {
      vec2 at_ = vec2(vShip.x + vShip.z, vShip.x - vShip.z) / 0.034, cell = floor(at_), in_ = fract(at_) - 0.5;
      float turned = mod(cell.x + cell.y, 2.0), near_ = 1.0 - smoothstep(0.15, 0.7, length(fwidth(at_))), up_ = smoothstep(0.7, 0.9, facing_.y);
      vec2 q = turned > 0.5 ? in_ : in_.yx;
      float stud_ = 1.0 - smoothstep(0.8, 1.0, length(q / vec2(0.42, 0.14)));
      diffuseColor.rgb *= (0.80 + 0.45 * drift_(vShip.xz * 2.6)) * (1.0 + 0.55 * stud_ * near_ * up_);
      gloss_ = 1.05 - 0.40 * stud_ * near_ - 0.25 * drift_(vShip.xz * 1.1);
    }`,
}

const LAMPS = [...[-0.35, 1.45, 3.25, 5.05].flatMap(x => [-1.61, 1.61].map(z => [x, -0.48, z, 0.11, 0.06])), [3.02, 2.34, -0.70, 0.11, 0.05], [1.35, 2.40, 0.62, 0.11, 0.05]]
const QUARTERS = {
  room: `bool aloft = vShip.y > 0.52; vec3 low = aloft ? vec3(${TOWER.low.map(n)}) : vec3(${ROOM.low[0].toFixed(3)}, ${n(ROOM.low[1])}, -1.95), high = aloft ? vec3(${TOWER.high.map(n)}) : vec3(${n(ROOM.high[0])}, 0.250, 1.95);`,
  lamps: LAMPS.map(([x, y, z, wide, deep]) => /* glsl */`
    {
      float t = (${n(y)} - from.y) / way.y;
      if (t > 0.0 && t < reach + 0.4 && ${n(y)} > low.y && ${n(y)} < high.y) glare += glareOf((from + way * t).xz - vec2(${n(x)}, ${n(z)}), vec2(${n(wide)}, ${n(deep)}), t, way.y, material.roughness);
    }`).join(''),
}
const cut = { faces: FACES, soaks: [1.9, 0.5], below: litBelow(QUARTERS), extra: `${GLARE_GLSL}\n  float grime_(float scale) { vec3 at = vShip * scale; return 0.5 * drift_(at.xy + at.z * vec2(0.71, 0.37)) + 0.5 * drift_(at.zx + at.y * vec2(0.43, 0.83) + 5.3); }`, worn, indoors }
const outer = tailor({ ...cut, key: 'uboat', looks: { ...LOOKS, iron: LOOKS.fitting } }), inner = tailor({ ...cut, key: 'uboat below', looks: { ...BELOW, iron: BELOW.grey } })
export const skin = (name, how = {}) => (how.inside ? inner : outer)(name, how)
