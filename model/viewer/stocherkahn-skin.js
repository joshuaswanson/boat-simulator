import * as THREE from 'three'
import { dresser } from './longship-skin.js'
import { FACES as WOVEN } from './vaka-skin.js'

export const worn = { uDay: { value: null }, uToShip: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() }, uFires: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } }

const LARCH = { wood: 'pine', tint: [0.86, 0.40, 0.22], across: 0.52, along: 2.0, relief: 0.8, gloss: 0.78 }, SPRUCE = { wood: 'pine', tint: [1.18, 0.60, 0.33], across: 0.40, along: 1.5, relief: 0.6, gloss: 0.72 }
const LOOKS = {
  oak: LARCH, side: { ...LARCH, face: 'afloat' }, bottom: { ...LARCH, face: 'afloat' }, strake: { ...LARCH, tint: [0.56, 0.27, 0.15], face: 'rubbed' }, block: { ...LARCH, tint: [0.60, 0.29, 0.16], face: 'rubbed' }, rib: { ...LARCH, tint: [0.80, 0.42, 0.24], face: 'oiled' }, rail: { ...LARCH, tint: [0.80, 0.42, 0.24], face: 'oiled' },
  slat: { ...LARCH, tint: [0.66, 0.37, 0.23], face: 'trodden' }, deck: { ...LARCH, tint: [0.70, 0.37, 0.22], face: 'trodden' }, riser: { ...LARCH, face: 'oiled' }, seat: { ...SPRUCE, face: 'oiled' }, back: { ...SPRUCE, face: 'oiled' }, scoop: { ...LARCH, tint: [0.95, 0.60, 0.36] },
  pole: { ...SPRUCE, tint: [1.75, 1.38, 0.98], across: 0.3, gloss: 0.85, face: 'handled' }, poleshoe: { color: 0x6f6c68, roughness: 0.42, metalness: 0.8, face: 'forged' }, iron: { color: 0x57524d, roughness: 0.5, metalness: 0.7, face: 'forged' }, caulk: { color: 0x14100c, roughness: 0.9 },
  rope: { color: 0xc9c4b6, roughness: 0.95, face: 'laid' }, paint: { color: 0xd8d4c6, roughness: 0.55, face: 'flaking' }, plate: { color: 0xdcdcd8, roughness: 0.32 }, digit: { color: 0x101010, roughness: 0.4 },
  crate: { color: 0xa8150f, roughness: 0.42, face: 'scuffed' }, bottle: { color: 0x2c1004, roughness: 0.07 }, crown: { color: 0xc39a3c, roughness: 0.30, metalness: 0.8 }, label: { color: 0xe8e0c8, roughness: 0.6 },
  wicker: { color: 0x9c6f38, roughness: 0.9, face: 'plaited' }, pretzel: { color: 0x7a3410, roughness: 0.34, face: 'baked' }, salt: { color: 0xf2f0ea, roughness: 0.5 }, napkin: { color: 0xe4e0d6, roughness: 0.96, side: THREE.DoubleSide, face: 'checked' },
}

const PINE_ON_AVERAGE = 'vec3(0.242, 0.161, 0.091)', soften = kept => `diffuseColor.rgb = mix(diffuse * ${PINE_ON_AVERAGE}, diffuseColor.rgb, ${kept});`
const OILED = `${soften('0.42')} ` + 'diffuseColor.rgb *= 0.78 + 0.34 * drift_(vShip.xz * vec2(1.3, 2.6) + vShip.y * 3.0) + 0.10 * drift_(vShip.xy * 9.0 + vShip.z * 7.0);'
const FACES = {
  forged: 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 0.86, 0.56), smoothstep(0.38, 0.72, drift_(vShip.xz * 38.0 + vShip.y * 30.0) * 0.6 + drift_(vShip.zx * 130.0) * 0.4));',
  plaited: WOVEN.plaited,
  oiled: `{ ${OILED} }`,
  rubbed: `{ ${OILED} float bare_ = smoothstep(0.60, 0.80, drift_(vec2(vShip.x * 6.0, (vShip.y + vShip.z) * 40.0)) * 0.6 + drift_(vShip.xz * 3.0) * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4))) * vec3(1.55, 1.35, 1.15), 0.55 * bare_); wetted_ = max(wetted_, smoothstep(0.12, -0.03, vShip.y - soaking_(vShip).y)); }`,
  afloat: /* glsl */`{
    ${OILED}
    float low_ = vShip.y - soaking_(vShip).y;
    wetted_ = max(wetted_, smoothstep(0.05, -0.02, low_ + 0.05 * (drift_(vShip.xy * vec2(3.0, 5.0)) - 0.5)));
    float bleached_ = smoothstep(0.50, 0.85, drift_(vShip.xy * vec2(0.9, 5.0) + vShip.z)) * smoothstep(0.05, 0.35, vShip.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.42))) * vec3(1.35, 1.18, 1.0), 0.28 * bleached_);
    float growth_ = smoothstep(0.05, -0.05, vShip.y + 0.09 * (drift_(vShip.xy * vec2(2.0, 11.0)) - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.042, 0.022) * (0.7 + 0.7 * drift_(vShip.xy * 13.0)), 0.55 * growth_);
  }`,
  trodden: /* glsl */`{
    ${soften('0.5')}
    float worn_ = drift_(vShip.xz * vec2(1.8, 4.5)) * 0.6 + drift_(vShip.xz * vec2(9.0, 30.0)) * 0.4;
    diffuseColor.rgb *= 0.74 + 0.30 * drift_(vShip.xz * vec2(0.9, 2.2) + 3.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.42))) * vec3(1.30, 1.16, 1.0), 0.55 * smoothstep(0.42, 0.72, worn_));
  }`,
  handled: soften('0.45') + 'diffuseColor.rgb *= 0.80 + 0.30 * drift_(vHere.xy * vec2(2.0, 60.0) + vHere.z * 50.0);',
  flaking: 'if (drift_(vShip.xy * vec2(34.0, 60.0)) * 0.6 + drift_(vShip.xy * 150.0) * 0.4 > 0.90) discard; diffuseColor.rgb *= 0.84 + 0.2 * drift_(vShip.xy * 20.0);',
  scuffed: 'diffuseColor.rgb *= 0.82 + 0.26 * drift_(vHere.xy * 14.0 + vHere.z * 9.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.20, 0.17), 0.5 * smoothstep(0.70, 0.86, drift_(vHere.xy * vec2(60.0, 160.0) + vHere.z * 90.0)));',
  baked: 'diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, vec3(0.42, 0.20, 0.07), smoothstep(0.35, 0.8, drift_(vHere.xz * 60.0 + vHere.y * 45.0)));',
  checked: /* glsl */`{ vec2 at_ = vHere.xz / 0.024, line_ = smoothstep(vec2(0.0), max(fwidth(at_), vec2(0.02)), abs(fract(at_) - 0.5) - 0.25); float both_ = 0.5 * (line_.x + line_.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.018, 0.016), both_); }`,
}

export const createSkins = dresser('stocherkahn', LOOKS, FACES, worn)
