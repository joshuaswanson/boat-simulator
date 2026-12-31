import * as THREE from 'three'
import { LIGHTING, NOISE } from './dreadnought-skin.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { SOAKING_GLSL } from './soaking.js'
import { AXLE, HELM, PILOTHOUSE } from './steamboat-plan.js'

export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uTurned: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() }, uBared: { value: new THREE.Vector4() },
}
/** the pilothouse has light maps of its own */
export const indoors = { ...worn, uDay: { value: null }, uLamps: { value: null } }

const WHITE = 0xe9e6dc, IRON = { color: 0x2a2a2b, roughness: 0.55, metalness: 0.4, face: 'forged' }, GOLD = { color: 0xe0a83c, roughness: 0.28, metalness: 1, face: 'gilded' }, RED = 0xa3170e, WARM = 0xffb45c
const LOOKS = {
  white: { color: WHITE, roughness: 0.55, face: 'painted' }, ceiling: { color: 0xc3d2d0, roughness: 0.62, face: 'aged' }, hull: { color: 0xd9d4c6, roughness: 0.6, face: 'strakes' }, wetwood: { color: 0x54271a, roughness: 0.7, face: 'strakes' },
  deckboards: { color: 0xffffff, roughness: 0.84, face: 'planked' }, tread: { color: 0x7c5b3d, roughness: 0.75, face: 'grained' }, roofing: { color: 0x7b7770, roughness: 0.92, face: 'tarred' }, rail: { color: 0x6e2f17, roughness: 0.32, face: 'grained' },
  green: { color: 0x1f4a34, roughness: 0.5, face: 'painted' }, shade: { color: 0x0a100d, roughness: 0.85 }, red: { color: RED, roughness: 0.45, face: 'painted' }, letters: { color: 0x9c150e, roughness: 0.42 }, walnut: { color: 0x5a3320, roughness: 0.36, face: 'grained' }, moulding: { color: 0x3d2114, roughness: 0.30, face: 'grained' }, cord: { color: 0xb09a72, roughness: 0.95, face: 'fibrous' }, leather: { color: 0x4d1f14, roughness: 0.42, face: 'creased' },
  glass: { color: 0x1c2226, roughness: 0.05, emissive: WARM, glow: 0.85, face: 'curtained' }, stained: { color: 0x8a1c10, roughness: 0.16, emissive: 0xff4a20, glow: 0.9 }, stainedblue: { color: 0x1d3f7d, roughness: 0.16, emissive: 0x3a78ff, glow: 0.8 },
  pane: { color: 0xffffff, roughness: 0.02, clear: 0.10 }, gold: GOLD, brass: { color: 0xeab56e, roughness: 0.2, metalness: 1, face: 'gilded' }, iron: IRON, guy: { ...IRON, thread: true }, boiler: { color: 0x3a3836, roughness: 0.6, metalness: 0.3, face: 'forged' },
  brick: { color: 0x8a4632, roughness: 0.92, face: 'bricked' }, fire: { color: 0x5a1606, roughness: 0.8, emissive: 0xff5a12, glow: 2.4, always: true, face: 'burning' }, void: { color: 0x050505, roughness: 0.95 },
  cotton: { color: 0xf6f2ea, roughness: 0.98, face: 'fluffy' }, burlap: { color: 0xb39c7c, roughness: 0.96, face: 'woven' }, strap: { color: 0x34302b, roughness: 0.6 }, barrel: { color: 0x7a4c2c, roughness: 0.68, face: 'grained' }, crate: { color: 0xa88860, roughness: 0.85, face: 'grained' }, cordwood: { color: 0x67503a, roughness: 0.95, face: 'barked' }, logend: { color: 0xb0926e, roughness: 0.92 },
  rope: { color: 0xa9966e, roughness: 0.95, thread: true, face: 'laid' }, lamp: { color: 0xf2dcae, roughness: 0.35, emissive: 0xffc070, glow: 3.2 }, navRed: { color: 0x9c1610, roughness: 0.3, emissive: 0xff2010, glow: 2.4 }, navGreen: { color: 0x0f7a34, roughness: 0.3, emissive: 0x10ff50, glow: 1.8 },
  coal: { color: 0x131314, roughness: 0.38, face: 'broken' }, dial: { color: 0xe6e2d3, roughness: 0.4 }, ink: { color: 0x0b0b0b, roughness: 0.6 }, stackblack: { color: 0x1f1f20, roughness: 0.55, metalness: 0.35, face: 'sooty' }, stackgold: GOLD, stackred: { color: RED, roughness: 0.45, face: 'painted' },
  paddlered: { color: 0x96160d, roughness: 0.55, face: 'soaked', spins: AXLE }, paddleiron: { ...IRON, spins: AXLE }, helmwood: { color: 0x74401f, roughness: 0.24, face: 'grained', steers: true }, helmbrass: { color: 0xf0cf90, roughness: 0.18, metalness: 1 },
}
for (const side of ['port', 'star']) Object.assign(LOOKS, { [`${side}white`]: { color: WHITE, roughness: 0.5 }, [`${side}iron`]: { color: 0x8d8f91, roughness: 0.32, metalness: 1 } })

const WEATHERED = /* glsl */`
  float upright_ = 1.0 - smoothstep(0.5, 0.95, abs(facing_.y)), broad = lump(vShip * 0.4 + 3.0), run_ = lump(vShip * vec3(4.0, 0.22, 4.0)) * 0.6 + lump(vShip * vec3(11.0, 0.5, 11.0) + 9.0) * 0.4;
  diffuseColor.rgb *= (0.86 + 0.16 * broad) * (1.0 - 0.20 * smoothstep(0.50, 0.80, run_) * upright_);`
const FACES = {
  aged: /* glsl */`
    {
      ${WEATHERED}
      float board_ = vShip.z / 0.11, tone_ = chance(vec2(floor(board_), 5.0));
      diffuseColor.rgb *= (0.955 + 0.07 * mix(0.5, tone_, seen_(0.05))) * (1.0 - 0.42 * seam(board_, 0.028) * step(facing_.y, -0.6));
    }`,
  fibrous: 'diffuseColor.rgb *= 0.74 + 0.5 * lump(vShip * vec3(420.0, 160.0, 420.0)) * seen_(0.004) + 0.2 * lump(vShip * 24.0);',
  broken: 'diffuseColor.rgb *= 0.6 + 0.9 * lump(vShip * 60.0); gloss_ = 0.6 + 1.1 * lump(vShip * 45.0 + 8.0);',
  painted: /* glsl */`
    {
      ${WEATHERED}
      float fine = lump(vShip * vec3(5.0, 26.0, 5.0)), chipped = smoothstep(0.735, 0.765, lump(vShip * 38.0 + 70.0) * 0.42 + lump(vShip * 90.0 + 11.0) * 0.22 + lump(vShip * 2.3 + 30.0) * 0.36) * seen_(0.02);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.215, 0.16), 0.8 * chipped);
      gloss_ = 0.9 + 0.25 * fine;
      bump_ += (vec3(lump(vShip * vec3(3.0, 40.0, 3.0)), lump(vShip * vec3(3.0, 40.0, 3.0) + 20.0), lump(vShip * vec3(3.0, 40.0, 3.0) + 40.0)) - 0.5) * 0.07 * seen_(0.04);
    }`,
  strakes: /* glsl */`
    {
      float across = vShip.y / 0.23, strake = floor(across), butt = vShip.x / 5.0 + chance(vec2(strake, vShip.z > 0.0 ? 3.0 : 8.0)) * 7.0, own = chance(vec2(strake, floor(butt)) + 7.0), near_ = seen_(0.10);
      diffuseColor.rgb *= 0.90 + 0.18 * own;
      ${WEATHERED}
      float edge_ = min(fract(across), 1.0 - fract(across)) * 0.23, stand = min(fract(butt), 1.0 - fract(butt)) * 5.0;
      diffuseColor.rgb *= 1.0 - 0.5 * max(1.0 - smoothstep(0.004, 0.013, edge_), 1.0 - smoothstep(0.004, 0.012, stand)) * near_;
      float jagged = 0.5 * lump(vShip * vec3(1.6, 0.8, 1.6)) + 0.25 * lump(vShip * vec3(7.0, 2.0, 7.0));
      vec2 sea_ = soaking_(vShip);
      float drenched_ = smoothstep(0.35, -0.08, vShip.y - sea_.y + 0.5 * jagged), silt = smoothstep(0.75, 0.0, vShip.y + 0.5 * jagged) * (0.55 + 0.45 * broad);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.145, 0.085) * (0.7 + 0.6 * broad), 0.62 * silt);
      diffuseColor.rgb *= 1.0 - 0.34 * drenched_;
      gloss_ = mix(1.0, 0.45, drenched_);
    }`,
  planked: /* glsl */`
    {
      float across = vShip.z / 0.145, plank = floor(across), butt = vShip.x / 4.4 + chance(vec2(plank, 3.0)) * 5.0, fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(vec2(plank, floor(butt)) + 7.0);
      float grain = drift_(vec2(vShip.x * 3.0 + tone * 40.0, vShip.z * 90.0)) * 0.6 + drift_(vec2(vShip.x * 12.0 + tone * 90.0, vShip.z * 260.0)) * 0.4, trodden = drift_(vShip.xz * 0.6) * 0.6 + drift_(vShip.xz * 1.9 + 7.0) * 0.4;
      vec3 wood = mix(vec3(0.225, 0.158, 0.098), vec3(0.365, 0.275, 0.185), mix(0.5, tone, 0.8 * fine)) * mix(1.0, 0.70 + 0.56 * grain, fine);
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
  tarred: /* glsl */`
    {
      float lap = vShip.x / 0.92, row = floor(lap), tone = chance(vec2(row, 4.0)), stain = drift_(vShip.xz * 0.5) * 0.6 + drift_(vShip.xz * 1.8 + 5.0) * 0.4;
      diffuseColor.rgb *= (0.80 + 0.16 * tone + 0.24 * stain) * (1.0 - 0.28 * seam(lap, 0.012)) * (0.90 + 0.20 * mix(0.5, lump(vShip * 55.0), seen_(0.02)));
      diffuseColor.rgb *= 1.0 - 0.38 * soaked_;
      bump_.x += 0.10 * (smoothstep(0.0, 0.04, fract(lap)) - smoothstep(0.04, 0.10, fract(lap))) * seen_(0.05);
    }`,
  forged: /* glsl */`
    {
      float rust = smoothstep(0.45, 0.85, lump(vShip * 3.1) * 0.35 + lump(vShip * 19.0) * 0.35 + lump(vShip * 47.0) * 0.30);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * lump(vShip * 9.0)), vec3(0.085, 0.045, 0.026), 0.5 * rust);
      gloss_ = 0.8 + 0.7 * rust;
    }`,
  sooty: /* glsl */`
    {
      float streak = lump(vShip * vec3(3.4, 0.16, 3.4)) * 0.6 + lump(vShip * vec3(9.0, 0.4, 9.0) + 8.0) * 0.4, rust = smoothstep(0.55, 0.80, streak) * (0.4 + 0.6 * lump(vShip * 1.3));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.72 + 0.5 * lump(vShip * 2.7)), vec3(0.085, 0.045, 0.027), 0.5 * rust);
      gloss_ = 0.85 + 0.5 * streak;
    }`,
  gilded: /* glsl */`
    {
      float tarnish = smoothstep(0.35, 0.95, lump(vShip * 7.0) * 0.5 + lump(vShip * 23.0) * 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.125, 0.045), 0.35 * tarnish);
      gloss_ = 0.85 + 0.8 * tarnish;
    }`,
  creased: /* glsl */`
    diffuseColor.rgb *= 0.72 + 0.5 * lump(vShip * vec3(16.0, 9.0, 13.0)); bump_ += (vec3(lump(vShip * 22.0), lump(vShip * 22.0 + 20.0), lump(vShip * 22.0 + 40.0)) - 0.5) * 0.25 * seen_(0.05);`,
  curtained: /* glsl */`
    {
      float fold = sin((vShip.x + vShip.z) * 62.0) * 0.5 + 0.5, cabin = chance(floor(vec2(vShip.x / 2.6, vShip.y / 3.0)) + step(0.0, vShip.z) * 9.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.14, 0.115) * (0.75 + 0.35 * mix(0.5, fold, seen_(0.05))), 0.5 * step(0.35, cabin));
      lively_ = 0.25 + 0.75 * step(0.42, cabin) * (0.75 + 0.25 * fold);
    }`,
  burning: 'lively_ = 0.65 + 0.35 * sin(uTime * 7.0 + vShip.z * 4.0) * sin(uTime * 11.3 + vShip.z * 9.0) + 0.35 * lump(vec3(vShip.z * 6.0, vShip.y * 6.0 - uTime * 2.6, uTime));',
  bricked: /* glsl */`
    {
      vec2 q_ = abs(facing_.x) > 0.5 ? vShip.zy : abs(facing_.z) > 0.5 ? vShip.xy : vShip.xz, laid = q_ / vec2(0.215, 0.072);
      laid.x += 0.5 * mod(floor(laid.y), 2.0);
      float mortar = max(seam(laid.x, 0.035), seam(laid.y, 0.08));
      diffuseColor.rgb *= 0.62 + 0.62 * mix(0.5, chance(floor(laid) + 3.0), seen_(0.14));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.225, 0.19), 0.8 * mortar) * (0.72 + 0.4 * lump(vShip * 1.6));
    }`,
  fluffy: /* glsl */`
    {
      float tuft = lump(vShip * 6.0) * 0.45 + lump(vShip * 15.0) * 0.33 + lump(vShip * 38.0) * 0.22;
      diffuseColor.rgb *= 0.80 + 0.34 * smoothstep(0.25, 0.65, tuft);
      bump_ += (vec3(lump(vShip * 7.0), lump(vShip * 7.0 + 20.0), lump(vShip * 7.0 + 40.0)) - 0.5) * 1.3 * seen_(0.2) + (vec3(lump(vShip * 24.0), lump(vShip * 24.0 + 20.0), lump(vShip * 24.0 + 40.0)) - 0.5) * 0.8 * seen_(0.06);
    }`,
  woven: /* glsl */`
    {
      float weave = (0.5 + 0.5 * sin(vShip.x * 420.0)) * (0.5 + 0.5 * sin((vShip.y + vShip.z) * 420.0)), sagged = lump(vShip * vec3(6.0, 3.0, 6.0)), torn = smoothstep(0.70, 0.84, lump(vShip * vec3(5.0, 7.0, 5.0) + 15.0) * 0.55 + lump(vShip * 21.0) * 0.45);
      diffuseColor.rgb *= (0.74 + 0.42 * sagged) * mix(1.0, 0.75 + 0.6 * weave, seen_(0.012));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.83, 0.77) * (0.8 + 0.3 * lump(vShip * 22.0)), 0.92 * torn);
      bump_ += (vec3(lump(vShip * 5.0), lump(vShip * 5.0 + 20.0), lump(vShip * 5.0 + 40.0)) - 0.5) * 0.8 * seen_(0.25) + 0.5 * torn * (vec3(lump(vShip * 24.0), lump(vShip * 24.0 + 20.0), lump(vShip * 24.0 + 40.0)) - 0.5);
    }`,
  laid: 'diffuseColor.rgb *= mix(0.9, 0.55 + 0.7 * smoothstep(0.2, 0.8, abs(fract((vShip.x + vShip.y + vShip.z) * 11.0) - 0.5) * 2.0), seen_(0.09));',
  barked: 'diffuseColor.rgb *= 0.50 + 0.9 * (lump(vShip * vec3(30.0, 30.0, 4.0)) * 0.6 + lump(vShip * vec3(7.0, 7.0, 2.0)) * 0.4); bump_ += (vec3(lump(vShip * vec3(34.0, 34.0, 5.0)), lump(vShip * vec3(34.0, 34.0, 5.0) + 20.0), 0.5) - 0.5) * 0.9 * seen_(0.05);',
  soaked: /* glsl */`
    {
      float grain = drift_(vec2(vShip.z * 2.0, (vShip.x + vShip.y) * 44.0)), out_ = length(vShip.xy - vec2(${AXLE.x.toFixed(3)}, ${AXLE.y.toFixed(3)})), worn_ = smoothstep(0.60, 0.80, lump(vShip * vec3(5.0, 5.0, 1.6)) * 0.6 + grain * 0.4);
      diffuseColor.rgb *= 0.76 + 0.36 * grain;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.125, 0.075, 0.050), (0.18 + 0.5 * smoothstep(2.2, 3.0, out_)) * worn_);
      float wet_ = smoothstep(1.9, 2.7, out_);
      diffuseColor.rgb *= 1.0 - 0.34 * wet_;
      gloss_ = mix(1.0, 0.34 + 0.3 * grain, wet_);
    }`,
}
const THREAD = 'transformed += normal * max(0.0007 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.012, 0.0) / length(modelMatrix[0].xyz);\n'
const v = value => value.toFixed(4)
const OUT_IN_THE_OPEN = 'float day_() { return 0.97; }\nfloat lamp_() { return 0.0; }\n'
/** the baked light has the cargo's shadow in it, which lifts as the cargo goes: uBared is how much of the cotton and the wood has gone from each side */
const WHERE_CARGO_STOOD = /* glsl */`
  uniform vec4 uBared;
  float bared_() {
    vec3 p = vec3(vShip.xy, abs(vShip.z)), cotton = smoothstep(vec3(-7.4, 0.9, 1.7), vec3(-6.9, 1.0, 1.85), p) * (1.0 - smoothstep(vec3(1.2, 3.5, 4.7), vec3(1.9, 4.3, 5.5), p)), wood = smoothstep(vec3(4.3, 0.9, 2.0), vec3(4.9, 1.0, 2.2), p) * (1.0 - smoothstep(vec3(6.7, 1.9, 3.9), vec3(7.3, 2.6, 4.5), p));
    vec2 gone = vShip.z < 0.0 ? uBared.xz : uBared.yw;
    return max(cotton.x * cotton.y * cotton.z * gone.x, wood.x * wood.y * wood.z * gone.y);
  }
  float day_() { return max(texture2D(uDay, vLight).r, bared_() * mix(0.62, 0.76, smoothstep(1.8, 4.6, abs(vShip.z)))); }
  float lamp_() { return max(texture2D(uLamps, vLight).r, bared_() * 0.42); }
`
const unturned = ({ spins, steers }) => spins ? /* glsl */`{ vec2 off = vShip.xy - vec2(${v(spins.x)}, ${v(spins.y)}); float c = cos(uTurned), s = sin(uTurned); vShip.xy = vec2(${v(spins.x)}, ${v(spins.y)}) + vec2(c * off.x - s * off.y, s * off.x + c * off.y); }`
  : steers ? /* glsl */`{ vec2 off = vShip.yz - vec2(${v(HELM.y)}, 0.0); float c = cos(uSteered), s = sin(uSteered); vShip.yz = vec2(${v(HELM.y)}, 0.0) + vec2(c * off.x + s * off.y, c * off.y - s * off.x); }` : ''
export const steered = { value: 0 }

const CARGO_NEVER_STOOD = 'float day_() { return texture2D(uDay, vLight).r; }\nfloat lamp_() { return texture2D(uLamps, vLight).r; }\n'
const { low, high } = PILOTHOUSE, vec3 = ([x, y, z]) => `vec3(${v(x)}, ${v(y)}, ${v(z)})`
/** outdoors the polish shows a dark deck, the line of the sea and a sky that brightens upward */
const MIRRORS_THE_SKY = /* glsl */`
  {
    vec3 way = transpose(mat3(viewMatrix)) * reflect(-normalize(vViewPosition), normal);
    float soft = 0.05 + 0.5 * material.roughness, sky_ = smoothstep(-soft, soft, way.y), round_ = atan(way.z, way.x);
    sky_ *= 0.50 + 0.65 * smoothstep(-0.5, 0.9, sin(2.0 * round_ + 0.7)) + 0.35 * smoothstep(0.7, 1.0, sin(5.0 * round_));
    reflectedLight.indirectSpecular *= mix(1.0, mix(0.22, 0.95 + 0.75 * smoothstep(0.1, 0.9, way.y), sky_), metalnessFactor);
  }`
/** the polish shows the room itself: dark panelling below the sills, sea and sky between the window posts, the pale ceiling above */
const MIRRORS_THE_ROOM = /* glsl */`
  {
    vec3 low = ${vec3(low)}, high = ${vec3(high)};
    float within_ = step(low.x - 0.1, vShip.x) * step(vShip.x, high.x + 0.1) * step(abs(vShip.z), high.z + 0.1) * step(low.y - 0.1, vShip.y) * step(vShip.y, high.y + 0.02);
    mat3 aboard = mat3(uToShip) * mat3(inverse(viewMatrix));
    aboard = mat3(normalize(aboard[0]), normalize(aboard[1]), normalize(aboard[2]));
    vec3 way = normalize(aboard * reflect(-normalize(vViewPosition), normal)), from = clamp(vShip, low + 0.02, high - 0.02);
    way = mix(way, sign(way + 1e-5) * 1e-4, lessThan(abs(way), vec3(1e-4)));
    vec3 far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z)), soft = 0.02 + 0.60 * material.roughness * (0.3 + 0.5 * reach);
    vec3 hit = from + way * reach, open_sky = vec3(0.96, 1.0, 1.04) * dot(getIBLIrradiance(normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))), vec3(0.2126, 0.7152, 0.0722)) / PI;
    vec3 outside_ = mix(vec3(0.16, 0.25, 0.30), vec3(1.10), smoothstep(-0.03 - 0.5 * soft, 0.03 + 0.5 * soft, way.y));
    vec3 panelled = vec3(0.150, 0.082, 0.046), seen = way.y > 0.0 ? vec3(0.62, 0.66, 0.66) : vec3(0.20, 0.145, 0.10);
    float along_ = (reach == far.x ? (hit.z - low.z) / (high.z - low.z) : (hit.x - low.x) / (high.x - low.x)) * 4.0, post = abs(fract(along_ + 0.5) - 0.5);
    vec3 wall_ = mix(panelled, mix(vec3(0.42), outside_, smoothstep(0.02 - 0.1 * soft, 0.045 + 0.3 * soft, post)), smoothstep(10.97 - soft, 10.97 + soft, hit.y));
    seen = mix(seen, wall_, reach == far.y ? smoothstep(0.35 * soft + 0.01, 0.0, min(far.x, far.z) - reach) * 0.5 : 1.0);
    vec3 stands = normalize(aboard * normal);
    float from_the_windows = clamp(1.0 + 1.9 * stands.y * (1.0 - 0.9 * abs(stands.y)) + mix(0.45, 2.2, smoothstep(0.6, 0.95, stands.y)) * dot(stands.xz, vec2(-0.6, 0.8)) * (1.0 - 0.6 * abs(stands.z)), 0.25, 2.0);
    float grazing = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
    vec3 polished = seen * open_sky * mix(0.6, 1.25, clamp(open_ * 3.0, 0.0, 1.0)) * mix(material.specularColor, vec3(1.0), grazing * pow(1.0 - material.roughness, 2.0)) * mix(1.0, 0.5, material.roughness) + warm_ * 0.55 * metalnessFactor * diffuseColor.rgb;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, polished, within_);
    reflectedLight.indirectDiffuse *= mix(1.0, mix(2.9, 1.0, smoothstep(0.02, 0.55, shade_)) * from_the_windows, within_);
  }`

/** a skin for the ship, or for a piece cut from her when given the matrix that placed it aboard */
export function skin(name, home, inside = false) {
  const { face, glow = 0, thread, always, clear, spins, steers, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.white
  const material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow, transparent: Boolean(clear), opacity: clear ?? 1, depthWrite: !clear })
  material.name = name
  material.customProgramCacheKey = () => `steamboat ${face ?? ''}${glow ? 'glow' : ''}${always ? 'always' : ''}${thread ? 'thread' : ''}${spins ? 'spins' : ''}${steers ? 'steers' : ''}${home ? 'adrift' : ''}${inside ? 'inside' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, inside ? indoors : worn, { uSteered: steered, uHome: { value: home } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip, uHome;\nuniform float uTurned, uSteered;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${thread ? THREAD : ''}vLight = uv1;\nmat4 toShip = ${home ? 'uHome' : 'uToShip * modelMatrix'};\nvShip = (toShip * vec4(position, 1.0)).xyz;\n${unturned({ spins, steers })}\nvFace = mat3(toShip) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${home ? OUT_IN_THE_OPEN : inside ? CARGO_NEVER_STOOD : WHERE_CARGO_STOOD}${FACES_GLSL.shared}${NOISE}${face === 'strakes' ? SOAKING_GLSL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * smoothstep(0.25, 0.75, pow(day_(), 3.0)) * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0, lively_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, min(roughness, 0.30), 0.85 * soaked_), 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING.replace('texture2D(uDay, vLight).r', 'day_()').replace('texture2D(uLamps, vLight).r', 'lamp_()') + (inside ? MIRRORS_THE_ROOM : face === 'gilded' ? MIRRORS_THE_SKY : ''))
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= lively_ * ${always ? '(0.25 + 0.75 * uLit)' : glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
