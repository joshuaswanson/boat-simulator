import * as THREE from 'three'
import { LIGHTING, NOISE } from './dreadnought-skin.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { SOAKING_GLSL } from './soaking.js'
import { FISH_GLSL } from './trawler-fish.js'
import { BAG } from './trawler-plan.js'

export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uSwung: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() },
}

const WHITE = 0xe6e6df, OCHRE = 0xd98f1c, STEEL = { color: 0xb4b7b8, roughness: 0.38, metalness: 0.85, face: 'galled' }, IRON = { color: 0x343536, roughness: 0.62, metalness: 0.3, face: 'forged' }, TWINE = { roughness: 0.95, face: 'laid', thread: true }, PLASTIC = { roughness: 0.48 }
const LOOKS = {
  hull: { color: 0x1f4f94, roughness: 0.42, face: 'plated' }, white: { color: WHITE, roughness: 0.42, face: 'painted' }, inner: { color: 0xdcdcd4, roughness: 0.5, face: 'painted' }, timber: { color: 0xffffff, roughness: 0.86, face: 'planked' }, green: { color: 0x2f6a55, roughness: 0.72, face: 'trodden' }, ochre: { color: OCHRE, roughness: 0.45, face: 'painted' },
  railing: { color: WHITE, roughness: 0.4, face: 'chipped', thread: true }, steel: STEEL, iron: IRON, chain: { ...IRON, color: 0x5c5650 }, wire: { color: 0x77787a, roughness: 0.45, metalness: 0.6, thread: true, face: 'laid' }, black: { color: 0x18191a, roughness: 0.72 }, void: { color: 0x050505, roughness: 0.95 },
  netting: { color: 0x1d7a5c, roughness: 0.97, face: 'meshed' }, twine: { ...TWINE, color: 0x2b9470 }, twineblue: { ...TWINE, color: 0x2e63a8 }, twineorange: { ...TWINE, color: 0xe07a1e }, rope: { ...TWINE, color: 0xb9a981 }, ropeblue: { ...TWINE, color: 0x2f6cb4 }, canvas: { color: 0xd4d5cd, roughness: 0.9 },
  float: { color: 0xe89a1c, roughness: 0.42, face: 'scuffed' }, bobbin: { color: 0x1d1d1e, roughness: 0.75 }, otter: { color: 0xa32c1c, roughness: 0.6, face: 'scoured' }, orange: { color: 0xe2641c, roughness: 0.5 }, red: { color: 0xb01e14, roughness: 0.4 }, letters: { color: 0xe9e9e4, roughness: 0.42 }, lettersdark: { color: 0x17335c, roughness: 0.42 },
  fish: { color: 0xffffff, roughness: 0.27, metalness: 0.12, face: 'fishy', swings: true }, icedfish: { color: 0xffffff, roughness: 0.27, metalness: 0.12, face: 'fishy' }, laidrope: { color: 0xff7414, roughness: 0.46, face: 'laidup', swings: true },
  bagfish: { color: 0xbcc4c8, roughness: 0.24, metalness: 0.25, face: 'scaled', swings: true }, catch: { color: 0xbcc4c8, roughness: 0.24, metalness: 0.25, face: 'scaled' }, bagcore: { color: 0x2e2622, roughness: 0.4, face: 'scaled', swings: true }, bagnet: { ...TWINE, color: 0x2b9470, swings: true }, bagrope: { ...TWINE, color: 0xe07a1e, swings: true }, bagwire: { color: 0x77787a, roughness: 0.45, metalness: 0.6 }, bagiron: { ...STEEL, face: undefined },
  boxblue: { ...PLASTIC, color: 0x2458b0 }, boxorange: { ...PLASTIC, color: 0xe06a1c }, boxwhite: { ...PLASTIC, color: 0xd4d6d0 },
  glass: { color: 0x1c2226, roughness: 0.05, emissive: 0xffd9a0, glow: 0.7 }, pane: { color: 0xffffff, roughness: 0.02, clear: 0.10 }, lamp: { color: 0xf5ecd6, roughness: 0.35, emissive: 0xffe2b8, glow: 2.6 }, flood: { color: 0xf3f3ee, roughness: 0.25, emissive: 0xfff3dc, glow: 5 }, navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.4 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.8 },
  scanone: { color: WHITE, roughness: 0.35 }, scantwo: { color: WHITE, roughness: 0.35 }, propeller: { color: 0xb88a48, roughness: 0.35, metalness: 1 }, rudder: { color: 0x74261c, roughness: 0.6 },
  lining: { color: 0xf0ece0, roughness: 0.62 }, wood: { color: 0x8a552e, roughness: 0.42, face: 'grained' }, floor: { color: 0x3c3d40, roughness: 0.85, face: 'studded' }, console: { color: 0x34363a, roughness: 0.55, face: 'moulded' }, vinyl: { color: 0x202225, roughness: 0.5, face: 'creased' }, knob: { color: 0x17181a, roughness: 0.4 }, helmwood: { color: 0x8a4e26, roughness: 0.26 }, helmbrass: { color: 0xe6c27c, roughness: 0.2, metalness: 1 }, paper: { color: 0xd9dccb, roughness: 0.85, face: 'charted' }, mug: { color: 0xb8331f, roughness: 0.22 },
}

const RUSTED = /* glsl */`
  float upright_ = 1.0 - smoothstep(0.5, 0.95, abs(facing_.y)), broad = lump(vShip * 0.45 + 3.0), run_ = lump(vShip * vec3(3.2, 0.20, 3.2)) * 0.55 + lump(vShip * vec3(10.0, 0.45, 10.0) + 9.0) * 0.45;
  float bitten_ = lump(vShip * 2.3 + 40.0) * 0.45 + lump(vShip * 9.0 + 11.0) * 0.33 + lump(vShip * 31.0) * 0.22;
  vec3 rust_ = mix(vec3(0.22, 0.075, 0.022), vec3(0.085, 0.036, 0.018), lump(vShip * 14.0));`
const FACES = {
  plated: /* glsl */`
    {
      ${RUSTED}
      vec2 sea_ = soaking_(vShip);
      float soft_ = max(fwidth(vShip.y), 0.003), wavy = 0.5 * lump(vShip * vec3(1.6, 0.8, 1.6)) + 0.25 * lump(vShip * vec3(7.0, 2.0, 7.0));
      float below_ = 1.0 - smoothstep(-soft_, soft_, vShip.y - 0.12), band_ = smoothstep(-soft_, soft_, vShip.y - 0.12) * (1.0 - smoothstep(-soft_, soft_, vShip.y - 0.26));
      vec3 coat = mix(mix(diffuseColor.rgb, vec3(0.70, 0.71, 0.69), band_), vec3(0.235, 0.045, 0.030), below_);
      coat *= (0.84 + 0.20 * broad) * (0.93 + 0.12 * lump(vShip * 4.0));
      coat = mix(coat, vec3(dot(coat, vec3(0.33))) * 1.35 + 0.02, 0.16 * smoothstep(0.45, 0.8, run_) * upright_);
      float strake = abs(fract((vShip.y + 0.3) / 1.15) - 0.5) * 1.15, butt = abs(fract(vShip.x / 3.4 + 0.5 * mod(floor((vShip.y + 0.3) / 1.15), 2.0)) - 0.5) * 3.4, near_ = seen_(0.05);
      float weld = max(1.0 - smoothstep(0.004, 0.014, 0.575 - strake), 1.0 - smoothstep(0.004, 0.014, 1.7 - butt)) * near_ * step(0.15, abs(facing_.z));
      bump_ += vec3(0.0, 0.10, 0.0) * weld + (vec3(lump(vShip * vec3(1.1, 1.3, 1.1)), lump(vShip * vec3(1.1, 1.3, 1.1) + 20.0), 0.5) - 0.5) * 0.045;
      float at_ = vShip.x < -4.0 && vShip.x > -11.6 ? abs(fract((vShip.x + 11.3) / 2.0) * 2.0 - 0.4) : 9.0, weeps = smoothstep(0.55, 0.15, at_) * smoothstep(1.15, 1.05, vShip.y) * smoothstep(-0.6, 0.9, vShip.y);
      float hawse = smoothstep(0.42, 0.05, abs(vShip.x - 10.95 + 0.05 * vShip.y)) * smoothstep(3.3, 3.0, vShip.y) * smoothstep(-0.2, 2.8, vShip.y);
      float rusty = smoothstep(0.42, 0.72, run_ * (0.55 + 0.75 * max(weeps, hawse)) + 0.10 * bitten_) * max(weeps, hawse) * 0.75 + smoothstep(0.62, 0.78, bitten_) * 0.42 * smoothstep(0.35, 0.7, broad) + 0.18 * weld * step(0.5, run_);
      coat = mix(coat, rust_, clamp(rusty, 0.0, 0.85) * (1.0 - 0.6 * below_));
      float drenched_ = smoothstep(0.30, -0.06, vShip.y - sea_.y + 0.4 * wavy), slime = smoothstep(0.55, 0.05, vShip.y + 0.35 * wavy) * (1.0 - 0.5 * below_);
      coat = mix(coat, vec3(0.045, 0.060, 0.030), 0.45 * slime);
      float grown_ = below_ * smoothstep(0.40, 0.68, broad * 0.45 + lump(vShip * vec3(1.4, 5.0, 3.0) + 60.0) * 0.55), barnacled = below_ * smoothstep(0.62, 0.72, bitten_);
      coat = mix(coat, vec3(0.070, 0.062, 0.036), 0.65 * grown_);
      coat = mix(coat, vec3(0.30, 0.27, 0.22), 0.5 * barnacled);
      bump_ += (vec3(lump(vShip * 24.0), lump(vShip * 24.0 + 20.0), lump(vShip * 24.0 + 40.0)) - 0.5) * (0.12 + 0.35 * barnacled) * below_ * seen_(0.06);
      diffuseColor.rgb = coat * (1.0 - 0.30 * drenched_);
      gloss_ = mix(mix(0.85 + 0.35 * broad + 0.8 * rusty, 0.45, drenched_), 1.15 + 0.5 * broad, below_);
    }`,
  painted: /* glsl */`
    {
      ${RUSTED}
      diffuseColor.rgb *= (0.86 + 0.16 * broad) * (1.0 - 0.13 * smoothstep(0.50, 0.80, run_) * upright_);
      float speck_ = lump(vShip * 5.0 + 40.0) * 0.30 + lump(vShip * 17.0 + 11.0) * 0.36 + lump(vShip * 52.0) * 0.34, worn_ = smoothstep(0.52, 0.80, lump(vShip * 1.3 + 70.0)), chip = smoothstep(0.67, 0.78, speck_ + 0.16 * worn_ - 0.05) * seen_(0.3), weep = smoothstep(0.66, 0.84, run_) * upright_ * smoothstep(0.42, 0.62, lump(vShip * vec3(0.9, 0.35, 0.9) + 50.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, rust_ * 1.3, 0.72 * chip);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.155, 0.070), 0.42 * weep);
      gloss_ = 0.9 + 0.3 * lump(vShip * 6.0) + 0.7 * chip;
      bump_ += (vec3(lump(vShip * vec3(2.0, 2.4, 2.0)), lump(vShip * vec3(2.0, 2.4, 2.0) + 20.0), lump(vShip * vec3(2.0, 2.4, 2.0) + 40.0)) - 0.5) * 0.035;
    }`,
  chipped: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.09, 0.035), 0.65 * smoothstep(0.66, 0.74, lump(vShip * 6.0) * 0.5 + lump(vShip * 27.0) * 0.5) * seen_(0.2));',
  planked: /* glsl */`
    {
      float across = vShip.z / 0.145, plank = floor(across), butt = vShip.x / 4.4 + chance(vec2(plank, 3.0)) * 5.0, fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(vec2(plank, floor(butt)) + 7.0);
      float grain = drift_(vec2(vShip.x * 3.0 + tone * 40.0, vShip.z * 90.0)) * 0.6 + drift_(vec2(vShip.x * 12.0 + tone * 90.0, vShip.z * 260.0)) * 0.4, trodden = drift_(vShip.xz * 0.6) * 0.6 + drift_(vShip.xz * 1.9 + 7.0) * 0.4;
      vec3 wood = mix(vec3(0.175, 0.145, 0.112), vec3(0.300, 0.255, 0.205), mix(0.5, tone, 0.8 * fine)) * mix(1.0, 0.70 + 0.56 * grain, fine);
      wood = mix(wood, vec3(dot(wood, vec3(0.36))) * vec3(1.16, 1.06, 0.95), 0.6 * smoothstep(0.3, 0.7, trodden)) * (1.0 - 0.28 * smoothstep(0.58, 0.82, drift_(vShip.xz * 1.2 + 31.0)));
      diffuseColor.rgb = facing_.y > 0.6 ? mix(wood, vec3(0.018, 0.014, 0.011), max(seam(across, 0.030), seam(butt, 0.0014) * fine)) : wood * 0.75;
      diffuseColor.rgb *= 1.0 - 0.42 * soaked_;
      gloss_ = 0.9 + 0.2 * grain;
    }`,
  grained: /* glsl */`
    {
      vec3 a_ = abs(facing_);
      vec2 q_ = a_.y > max(a_.x, a_.z) ? vShip.xz : a_.z > a_.x ? vShip.xy : vShip.zy;
      float grain = drift_(q_ * vec2(3.0, 70.0)) * 0.6 + drift_(q_ * vec2(11.0, 210.0)) * 0.4;
      diffuseColor.rgb *= mix(0.95, 0.60 + 0.72 * grain, seen_(0.05)) * (0.82 + 0.34 * lump(vShip * 1.7));
      gloss_ = 0.85 + 0.3 * grain;
    }`,
  trodden: /* glsl */`
    {
      ${RUSTED}
      float worn_ = drift_(vShip.xz * 0.7) * 0.6 + drift_(vShip.xz * 2.6 + 7.0) * 0.4;
      diffuseColor.rgb *= (0.78 + 0.36 * worn_) * (0.88 + 0.24 * mix(0.5, lump(vShip * 90.0), seen_(0.012)));
      diffuseColor.rgb = mix(diffuseColor.rgb, rust_ * 1.2, 0.7 * smoothstep(0.64, 0.72, bitten_) * smoothstep(0.35, 0.65, broad));
      diffuseColor.rgb *= 1.0 - 0.35 * soaked_;
      bump_ += (vec3(lump(vShip * 85.0), 0.5, lump(vShip * 85.0 + 20.0)) - 0.5) * 0.30 * seen_(0.012);
    }`,
  galled: 'float rub_ = lump(vShip * vec3(7.0, 40.0, 7.0)) * 0.5 + lump(vShip * 5.0) * 0.5; diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.4 * rub_), vec3(0.20, 0.10, 0.05), 0.55 * smoothstep(0.58, 0.78, lump(vShip * 4.0 + 8.0) * 0.6 + lump(vShip * 21.0) * 0.4)); gloss_ = 0.75 + 0.8 * rub_;',
  forged: /* glsl */`
    {
      float rust = smoothstep(0.42, 0.80, lump(vShip * 3.1) * 0.35 + lump(vShip * 19.0) * 0.35 + lump(vShip * 47.0) * 0.30);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * lump(vShip * 9.0)), vec3(0.135, 0.058, 0.026), 0.65 * rust);
      gloss_ = 0.8 + 0.7 * rust;
    }`,
  scoured: /* glsl */`
    {
      ${RUSTED}
      float low_ = smoothstep(2.6, 1.45, vShip.y), scraped = smoothstep(0.50, 0.68, drift_(vec2(vShip.x * 2.0 + vShip.y, vShip.y * 16.0)) * 0.6 + bitten_ * 0.4 + 0.18 * low_);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.78 + 0.35 * broad), rust_ * 1.3, 0.75 * scraped);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.28), 0.6 * low_ * smoothstep(0.6, 0.75, lump(vShip * vec3(3.0, 24.0, 3.0))));
      gloss_ = 0.9 + 0.6 * scraped - 0.4 * low_;
    }`,
  scuffed: 'diffuseColor.rgb *= 0.70 + 0.45 * lump(vShip * 9.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.24, 0.15), 0.5 * smoothstep(0.6, 0.8, lump(vShip * 26.0)));',
  meshed: /* glsl */`
    {
      float turned_ = atan(vShip.y - 2.62, vShip.x + 6.0) * 1.05, near_ = seen_(0.05);
      vec2 q_ = mat2(0.7071, 0.7071, -0.7071, 0.7071) * (vec2(turned_, vShip.z) + 0.10 * vec2(lump(vShip * 2.2), lump(vShip * 2.2 + 20.0))) / 0.055;
      vec2 to_ = min(fract(q_), 1.0 - fract(q_));
      float strand = 1.0 - smoothstep(0.10, 0.24, min(to_.x, to_.y)), fold = lump(vShip * vec3(3.0, 3.0, 9.0)) * 0.6 + lump(vShip * vec3(9.0, 9.0, 24.0)) * 0.4;
      diffuseColor.rgb *= mix(0.62, 0.26 + 0.95 * strand, near_) * (0.45 + 1.0 * fold);
      bump_ += (vec3(lump(vShip * vec3(5.0, 5.0, 16.0)), lump(vShip * vec3(5.0, 5.0, 16.0) + 20.0), lump(vShip * vec3(5.0, 5.0, 16.0) + 40.0)) - 0.5) * 1.1;
    }`,
  laid: 'diffuseColor.rgb *= mix(0.9, 0.55 + 0.7 * smoothstep(0.2, 0.8, abs(fract((vShip.x + vShip.y + vShip.z) * 14.0) - 0.5) * 2.0), seen_(0.07)) * (0.82 + 0.3 * lump(vShip * 3.0));',
  fishy: FISH_GLSL.painted,
  laidup: /* glsl */`
    {
      float round_ = fract(vLay.x) - 0.5, wide_ = fwidth(vLay.x), near_ = 1.0 - smoothstep(0.12, 0.5, wide_), over_ = sqrt(max(1.0 - 3.6 * round_ * round_, 0.0));
      vec2 yarn_ = vec2(round_ * 7.0 + vLay.y * 0.42, vLay.y);
      float thread_ = abs(fract(yarn_.x) - 0.5) * 2.0, fine_ = 1.0 - smoothstep(0.15, 0.6, fwidth(yarn_.x)), hairs_ = lump(vec3(yarn_.x * 6.0, vLay.y * 0.35, 3.0)) * (1.0 - smoothstep(0.02, 0.08, wide_));
      float sunned_ = lump(vShip * 2.6 + 12.0), soiled_ = lump(vShip * vec3(7.0, 4.0, 7.0) + 31.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.42, 0.19), 0.45 * smoothstep(0.35, 0.75, sunned_));
      diffuseColor.rgb *= mix(0.86, 0.16 + 1.0 * over_, near_) * mix(1.0, 0.66 + 0.42 * thread_, fine_) * (0.92 + 0.36 * (hairs_ - 0.35) * fine_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.085, 0.060), 0.38 * smoothstep(0.56, 0.82, soiled_));
      height_ = (0.0048 * over_ * near_ + 0.0005 * thread_ * fine_);
      gloss_ = 0.75 + 0.7 * soiled_;
    }`,
  scaled: /* glsl */`
    {
      float own = lump(vShip * 9.0), sheen = lump(vShip * vec3(40.0, 40.0, 40.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.095, 0.105), 0.75 * smoothstep(0.50, 0.68, own)) * (0.75 + 0.45 * sheen);
      gloss_ = 0.7 + 0.8 * own;
    }`,
  creased: 'diffuseColor.rgb *= 0.72 + 0.5 * lump(vShip * vec3(16.0, 9.0, 13.0)); bump_ += (vec3(lump(vShip * 22.0), lump(vShip * 22.0 + 20.0), lump(vShip * 22.0 + 40.0)) - 0.5) * 0.16 * seen_(0.05);',
  studded: 'vec2 q_ = fract(vShip.xz / 0.03) - 0.5; diffuseColor.rgb *= (0.8 + 0.35 * drift_(vShip.xz * 2.2)) * mix(1.0, 0.85 + 0.35 * smoothstep(0.30, 0.22, length(q_)), seen_(0.015));',
  moulded: 'diffuseColor.rgb *= 0.88 + 0.24 * mix(0.5, lump(vShip * 260.0), seen_(0.004)); bump_ += (vec3(lump(vShip * 240.0), 0.5, lump(vShip * 240.0 + 20.0)) - 0.5) * 0.22 * seen_(0.004);',
  charted: /* glsl */`
    {
      float deep = drift_(vShip.xz * 2.1 + 5.0) * 0.7 + drift_(vShip.xz * 6.0) * 0.3, line = abs(fract(deep * 9.0) - 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.62, 0.72), 0.55 * smoothstep(0.52, 0.42, deep));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.58, 0.32), 0.8 * smoothstep(0.66, 0.67, deep));
      diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.06, line)) * seen_(0.02);
    }`,
}
const THREAD = 'transformed += normal * max(0.0007 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.007, 0.0) / length(modelMatrix[0].xyz);\n'

const RAISED = /* glsl */`
  {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), r0 = cross(q1, normal), r1 = cross(normal, q0);
    float det = dot(q0, r0) * faceDirection;
    normal = normalize(abs(det) * normal - sign(det) * clamp(dFdx(height_) * r0 + dFdy(height_) * r1, -1.6 * abs(det), 1.6 * abs(det)));
  }`

export function skin(name, print) {
  if (name === 'display') return new THREE.MeshStandardMaterial({ name, color: 0x020304, roughness: 0.16, emissive: 0xffffff, emissiveMap: print, emissiveIntensity: 1 })
  const { face, glow = 0, thread, clear, swings, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.white
  const fishy = face === 'fishy', laidUp = face === 'laidup'
  const material = new THREE.MeshStandardMaterial({ ...look, side: fishy ? THREE.DoubleSide : THREE.FrontSide, emissive, emissiveIntensity: glow, transparent: Boolean(clear), opacity: clear ?? 1, depthWrite: !clear })
  material.name = name
  material.customProgramCacheKey = () => `trawler ${face ?? ''}${glow ? 'glow' : ''}${thread ? 'thread' : ''}${swings ? 'swings' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip, uSwung;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;' + (fishy ? `\n${FISH_GLSL.declared}` : laidUp ? '\nvarying vec2 vLay;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}${fishy ? FISH_GLSL.bent : laidUp ? 'vLay = uv;\n' : ''}vLight = uv1;\nmat4 toShip = ${swings ? 'uSwung * ' : ''}uToShip * modelMatrix;\n${fishy ? 'toShip *= instanceMatrix;\n' : ''}vShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${FACES_GLSL.shared}${NOISE}${face === 'plated' ? SOAKING_GLSL : ''}${fishy ? FISH_GLSL.varied : laidUp ? 'varying vec2 vLay;\nfloat height_;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, min(roughness, 0.30), 0.85 * soaked_), 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);' + (laidUp ? RAISED : ''))
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}

const there = new THREE.Matrix4().makeTranslation(BAG), back = there.clone().invert()
export const unswing = bag => worn.uSwung.value.makeRotationFromQuaternion(bag.quaternion).invert().premultiply(there).multiply(back)
