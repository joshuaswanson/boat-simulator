import * as THREE from 'three'
import { dresser } from './longship-skin.js'

export const worn = { uDay: { value: null }, uToShip: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() }, uFires: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } }

const KOA = { wood: 'oak', tint: [1.75, 1.16, 0.80], across: 0.70, along: 2.1 }, PALE = { wood: 'pine', tint: [0.92, 0.78, 0.60], across: 0.42, along: 1.6, relief: 0.8 }, PLAITED = { color: 0xb08c55, roughness: 0.92, face: 'plaited' }
const LOOKS = {
  oak: KOA, hull: { ...KOA, face: 'adzed' }, strake: { ...KOA, face: 'incised' }, cap: { ...KOA, tint: [0.92, 0.62, 0.45], gloss: 0.8 }, cover: { ...PALE, face: 'boarded' }, manu: { ...KOA, tint: [1.05, 0.70, 0.50], gloss: 0.8, face: 'notched' }, carved: { ...KOA, along: 1.2, across: 0.4 },
  beam: { ...PALE, gloss: 0.9 }, deck: { ...PALE, tint: [0.98, 0.88, 0.72], face: 'trodden' }, pole: { ...PALE, tint: [0.88, 0.72, 0.52], across: 0.3 }, mast: { ...PALE, tint: [0.98, 0.80, 0.58], gloss: 0.8, relief: 0.5 }, spar: { ...PALE, tint: [0.80, 0.60, 0.40], gloss: 0.85, relief: 0.5 }, steer: { ...PALE, tint: [0.98, 0.78, 0.55], gloss: 0.85 }, paddle: { ...KOA, along: 1.1, across: 0.3, gloss: 0.7 }, drum: { ...KOA, along: 1.1, across: 0.35, gloss: 0.75, face: 'banded' },
  cord: { color: 0x9a7444, roughness: 0.95, face: 'sennit' }, steercord: { color: 0x9a7444, roughness: 0.95, face: 'sennit' }, thatch: { color: 0xa8874f, roughness: 1, side: THREE.DoubleSide, face: 'strawy' }, eaves: { color: 0xa88a54, roughness: 1, side: THREE.DoubleSide },
  woven: { ...PLAITED, color: 0x94794f }, floormat: { ...PLAITED, color: 0x8f7a55 }, mat: PLAITED, basket: { ...PLAITED, color: 0x9c7843 }, drumskin: { color: 0xc9b48c, roughness: 0.6, face: 'mottled' }, stone: { color: 0x565553, roughness: 0.9, face: 'mottled' }, shell: { color: 0xe6c6a4, roughness: 0.28, face: 'mottled' },
  feather: { color: 0xa31410, roughness: 0.9, face: 'plumed' }, husk: { color: 0x7a5230, roughness: 0.95, face: 'husky' }, green: { color: 0x6f8f35, roughness: 0.42, face: 'mottled' }, taro: { color: 0x5f4430, roughness: 0.95, face: 'husky' }, gourd: { color: 0xb0702c, roughness: 0.34, face: 'mottled' }, banana: { color: 0xd8b325, roughness: 0.5, face: 'mottled' },
  cockbody: { color: 0x8e4415, roughness: 0.75, face: 'plumed' }, cockwing: { color: 0x5a2410, roughness: 0.55, face: 'plumed' }, cocktail: { color: 0x0c3a34, roughness: 0.30, metalness: 0.35, face: 'plumed' }, cockhead: { color: 0xd07a1e, roughness: 0.7, face: 'plumed' }, cocklegs: { color: 0xc9942c, roughness: 0.6 }, cockcomb: { color: 0xc4160f, roughness: 0.45 }, cockbeak: { color: 0xcf9a35, roughness: 0.4 }, cockeye: { color: 0x120804, roughness: 0.08 },
}

const RUBBED = 'vec3(0.70, 0.62, 0.48)'
export const FACES = {
  adzed: /* glsl */`{
    vec2 cut_ = metres_ / vec2(0.16, 0.085) + 0.6 * vec2(drift_(metres_ * 4.0), drift_(metres_ * 4.0 + 9.0)), cell_ = floor(cut_), nearest_ = vec2(0.0);
    float least_ = 9.0;
    for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) {
      vec2 c = cell_ + vec2(i, j), d = cut_ - c - 0.2 - 0.6 * vec2(chance_(c), chance_(c + 17.0));
      if (dot(d, d) < least_) { least_ = dot(d, d); nearest_ = d; }
    }
    leans_ += nearest_ * vec2(0.05, 0.13) * (1.0 - smoothstep(0.2, 0.8, fwidth(cut_.y)));
    diffuseColor.rgb *= 0.72 + 0.34 * drift_(vShip.xy * vec2(0.7, 2.4) + vShip.z) + 0.16 * drift_(vShip.xy * 5.0);
    vec2 sea_ = vShip.y - soaking_(vShip);
    float low = smoothstep(0.30, -0.05, sea_.y + 0.25 * (drift_(vShip.xy * 3.0) - 0.5));
    wetted_ = max(wetted_, low);
    float growth = smoothstep(0.16, -0.10, vShip.y + 0.16 * (drift_(vShip.xy * vec2(2.0, 9.0)) - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.046, 0.024) * (0.7 + 0.7 * drift_(vShip.xy * 11.0)), 0.62 * growth);
  }`,
  incised: /* glsl */`{
    float y_ = metres_.y, soft_ = fwidth(y_) + 0.0015, softx_ = fwidth(metres_.x);
    float tri_ = abs(fract(metres_.x / 0.11) - 0.5) * 2.0, wide_ = abs(fract(metres_.x / 0.22) - 0.5) * 2.0;
    float top_ = smoothstep(soft_, -soft_, y_ - 0.055 - 0.075 * tri_) * step(0.052, y_);
    float mid_ = abs(y_ - 0.215 - 0.040 * (wide_ - 0.5) * 2.0), zig_ = smoothstep(0.013 + soft_, 0.013, mid_), dia_ = smoothstep(0.016 + soft_, 0.016, abs(y_ - 0.215) + 0.055 * abs(fract(metres_.x / 0.22 + 0.5) - 0.5) * 2.0 - 0.012) ;
    float lines_ = max(smoothstep(0.005 + soft_, 0.005, abs(y_ - 0.044)), max(smoothstep(0.005 + soft_, 0.005, abs(y_ - 0.152)), smoothstep(0.005 + soft_, 0.005, abs(y_ - 0.282))));
    float cut_ = max(max(top_, zig_), max(lines_, dia_)) * step(abs(vShip.x), 9.3), kept_ = smoothstep(0.30, 0.55, drift_(metres_ * vec2(5.0, 9.0)) * 0.55 + drift_(metres_ * vec2(26.0, 40.0)) * 0.45);
    vec3 filled_ = mix(diffuseColor.rgb * 0.22, ${RUBBED} * (0.75 + 0.35 * drift_(metres_ * 30.0)), 0.80 * kept_);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.80 + 0.30 * drift_(metres_ * vec2(1.0, 6.0))), filled_, cut_ * (1.0 - 0.4 * smoothstep(0.02, 0.10, softx_)));
    leans_ += vec2(dFdx(cut_), dFdy(cut_)) * 0.25 * (1.0 - smoothstep(0.004, 0.02, softx_));
    wetted_ = max(wetted_, smoothstep(0.30, -0.05, vShip.y - soaking_(vShip).y));
  }`,
  notched: /* glsl */`{ float ring_ = abs(fract(metres_.x / 0.09) - 0.5), soft_ = fwidth(metres_.x / 0.09); float cut_ = smoothstep(0.10 + soft_, 0.10, ring_) * smoothstep(0.35, 0.6, drift_(vec2(floor(metres_.x / 0.72), 3.0)) + 0.12) * (1.0 - smoothstep(0.2, 0.9, soft_)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.3, ${RUBBED}, 0.45 * drift_(metres_ * 14.0)), cut_); }`,
  banded: /* glsl */`{ float y_ = vShip.y - 1.40, tooth = abs(fract(atan(vShip.z - 1.25, vShip.x - 1.15) * 2.5465) - 0.5) * 2.0, cut_ = step(0.03, y_) * smoothstep(0.004, -0.004, y_ - 0.035 - 0.055 * tooth); diffuseColor.rgb = mix(diffuseColor.rgb, ${RUBBED} * 0.8, 0.8 * cut_); }`,
  boarded: /* glsl */`{ float at_ = (metres_.y - floor(metres_.y)) / 0.17, gap_ = abs(fract(at_) - 0.5), soft_ = fwidth(at_); diffuseColor.rgb *= 1.0 - 0.75 * smoothstep(0.475 - soft_, 0.49, gap_); diffuseColor.rgb *= 0.78 + 0.30 * chance_(vec2(floor(at_), 3.0)) ; diffuseColor.rgb *= 0.8 + 0.3 * drift_(vShip.xz * 2.0); }`,
  trodden: '{ diffuseColor.rgb *= 0.74 + 0.36 * drift_(vShip.xz * vec2(0.8, 2.0)) + 0.12 * chance_(floor(vec2(vShip.z / 0.192, vShip.x / 3.4))); }',
  sennit: '{ float at_ = (vShip.x + vShip.y * 1.3 + vShip.z * 0.9) * 55.0, fine_ = 1.0 - smoothstep(0.2, 0.9, fwidth(at_)); diffuseColor.rgb *= (0.72 + 0.4 * drift_(vShip.xz * 7.0 + vShip.y * 5.0)) * mix(0.85, 0.60 + 0.55 * abs(sin(at_ * 3.1416)), fine_); }',
  strawy: /* glsl */`{
    float x_ = metres_.x, soft_ = fwidth(x_ * 120.0), fine_ = 1.0 - smoothstep(0.4, 1.6, soft_), course_ = floor(metres_.y / 3.0 + 0.001);
    float blade_ = drift_(vec2(x_ * 95.0 + 4.0 * drift_(metres_ * vec2(3.0, 6.0)), metres_.y * 5.0)), big_ = drift_(vec2(x_ * 17.0, metres_.y * 3.0 + course_)), old_ = drift_(vShip.xz * 1.1 + 3.0);
    diffuseColor.rgb *= mix(0.72, 0.30 + 1.05 * blade_, fine_) * (0.62 + 0.70 * big_);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.36))) * vec3(1.0, 0.95, 0.86), 0.55 * old_);
    if (!gl_FrontFacing) diffuseColor.rgb *= 0.45;
  }`,
  plaited: /* glsl */`{
    vec3 n_ = abs(normalize(cross(dFdx(vShip), dFdy(vShip))));
    vec2 p_ = (n_.y > 0.6 ? vShip.xz : n_.x > n_.z ? vShip.zy : vShip.xy) / 0.022, c_ = floor(p_), f_ = fract(p_) - 0.5;
    float fine_ = 1.0 - smoothstep(0.25, 0.8, length(fwidth(p_))), over_ = mod(c_.x + c_.y, 2.0), own_ = chance_(over_ > 0.5 ? vec2(c_.y, 3.0) : vec2(c_.x, 41.0));
    float round_ = over_ > 0.5 ? f_.y : f_.x, along_ = over_ > 0.5 ? f_.x : f_.y;
    diffuseColor.rgb *= mix(0.80, (0.66 + 0.40 * own_) * (1.0 - 0.75 * smoothstep(0.36, 0.5, abs(round_))) * (1.0 - 0.35 * smoothstep(0.3, 0.5, abs(along_))), fine_) * (0.70 + 0.45 * drift_(p_ * 0.045));
  }`,
  husky: 'diffuseColor.rgb *= 0.45 + 0.95 * drift_(vec2(vHere.x * 25.0 + vHere.z * 60.0, vHere.y * 160.0 + vHere.z * 40.0)) * (0.7 + 0.5 * drift_(vHere.xz * 17.0));',
  mottled: 'diffuseColor.rgb *= 0.62 + 0.42 * drift_(vHere.xz * 13.0 + vHere.y * 9.0) + 0.24 * drift_(vHere.zy * 60.0 + vHere.x * 50.0);',
  plumed: /* glsl */`{ vec2 p_ = vec2(vHere.x * 1.0 - vHere.y * 0.55, vHere.y * 0.8 + vHere.z * 1.2) / vec2(0.028, 0.017); float row_ = floor(p_.x), at_ = fract(p_.x), off_ = fract(p_.y + 0.5 * mod(row_, 2.0)) - 0.5, near_ = 1.0 - smoothstep(0.3, 1.0, length(fwidth(p_))); float scale_ = smoothstep(0.0, 0.55, at_ + 1.4 * off_ * off_); diffuseColor.rgb *= mix(0.85, 0.50 + 0.62 * scale_, near_) * (0.7 + 0.55 * chance_(vec2(row_, floor(p_.y + 0.5 * mod(row_, 2.0))))); }`,
}

export const createSkins = dresser('vaka', LOOKS, FACES, worn)
