import * as THREE from 'three'
import { dresser } from './longship-skin.js'

export const worn = { uDay: { value: null }, uToShip: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() }, uFires: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } }

const LARCH = { wood: 'pine', tint: [0.86, 0.40, 0.22], across: 0.52, along: 2.0, relief: 0.8, gloss: 0.78 }, SPRUCE = { wood: 'pine', tint: [1.18, 0.60, 0.33], across: 0.40, along: 1.5, relief: 0.6, gloss: 0.72 }
const LOOKS = {
  oak: LARCH, side: { ...LARCH, face: 'afloat' }, bottom: { ...LARCH, face: 'afloat' }, strake: { ...LARCH, tint: [0.56, 0.27, 0.15], face: 'rubbed' }, block: { ...LARCH, tint: [0.60, 0.29, 0.16], face: 'rubbed' }, rib: { ...LARCH, tint: [0.80, 0.42, 0.24], face: 'oiled' }, rail: { ...LARCH, tint: [0.80, 0.42, 0.24], face: 'oiled' },
  slat: { ...LARCH, tint: [0.66, 0.37, 0.23], face: 'trodden' }, deck: { ...LARCH, tint: [0.70, 0.37, 0.22], face: 'trodden' }, riser: { ...LARCH, face: 'oiled' }, seat: { ...SPRUCE, face: 'oiled' }, back: { ...SPRUCE, face: 'oiled' }, scoop: { ...LARCH, tint: [0.95, 0.60, 0.36] },
  pole: { ...SPRUCE, tint: [1.75, 1.38, 0.98], across: 0.3, gloss: 0.85, face: 'handled' }, poleshoe: { color: 0x6f6c68, roughness: 0.42, metalness: 0.8, face: 'forged' }, iron: { color: 0x57524d, roughness: 0.5, metalness: 0.7, face: 'forged' }, caulk: { color: 0x14100c, roughness: 0.9 },
  painter: { color: 0xd2ccbc, roughness: 0.95, face: 'hawser' }, paint: { color: 0xd8d4c6, roughness: 0.55, face: 'flaking' }, plate: { color: 0xdcdcd8, roughness: 0.32 }, digit: { color: 0x101010, roughness: 0.4 },
  crate: { color: 0xa8150f, roughness: 0.42, face: 'scuffed' }, bottle: { color: 0xffffff, roughness: 0.06, face: 'brown' }, crown: { color: 0xc9a24a, roughness: 0.30, metalness: 0.55, face: 'stamped' }, paper: { color: 0xffffff, roughness: 0.62, face: 'printed' }, label: { color: 0xe8e0c8, roughness: 0.6 },
  wicker: { color: 0xb48c5a, roughness: 0.66, face: 'willow' }, pretzel: { color: 0xffffff, roughness: 0.36, face: 'baked' }, crumb: { color: 0xffffff, roughness: 0.92, face: 'torn' }, salt: { color: 0xe9e4da, roughness: 0.38 }, napkin: { color: 0xe4e0d6, roughness: 0.96, side: THREE.DoubleSide, face: 'checked' },
}

const PINE_ON_AVERAGE = 'vec3(0.242, 0.161, 0.091)', soften = kept => `diffuseColor.rgb = mix(diffuse * ${PINE_ON_AVERAGE}, diffuseColor.rgb, ${kept});`
const OILED = `${soften('0.42')} ` + 'diffuseColor.rgb *= 0.78 + 0.34 * drift_(vShip.xz * vec2(1.3, 2.6) + vShip.y * 3.0) + 0.10 * drift_(vShip.xy * 9.0 + vShip.z * 7.0);'
const FACES = {
  forged: 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 0.86, 0.56), smoothstep(0.38, 0.72, drift_(vShip.xz * 38.0 + vShip.y * 30.0) * 0.6 + drift_(vShip.zx * 130.0) * 0.4));',
  willow: 'diffuseColor.rgb *= 0.62 + 0.50 * drift_(vHere.xz * 70.0 + vHere.y * 160.0) + 0.16 * drift_(vHere.zx * 700.0 + vHere.y * 900.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.055, 0.018), 0.55 * smoothstep(0.62, 0.86, drift_(vHere.zx * 45.0 + vHere.y * 120.0 + 7.0)));',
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
  hawser: /* glsl */`{ float lay_ = vTwist.y / 0.0095, strand_ = abs(sin(3.1416 * (3.0 * vTwist.x + lay_))), fine_ = 1.0 - smoothstep(0.25, 0.9, fwidth(lay_)); diffuseColor.rgb *= mix(0.84, 0.50 + 0.52 * sqrt(strand_), fine_) * (0.88 + 0.2 * drift_(vec2(vTwist.y * 9.0, 1.0))); }`,
  baked: /* glsl */`{
    float fromSplit_ = metres_.y - 16.0, blotch_ = drift_(vHere.xz * 95.0 + vHere.y * 70.0), speck_ = drift_(vHere.zx * 620.0 + vHere.y * 540.0);
    vec3 crust_ = mix(vec3(0.235, 0.068, 0.016), vec3(0.430, 0.158, 0.036), smoothstep(0.25, 0.85, blotch_));
    crust_ = mix(crust_, vec3(0.200, 0.054, 0.013), 0.6 * smoothstep(0.075, 0.150, abs(metres_.x)));
    crust_ = mix(crust_, vec3(0.600, 0.300, 0.090), 0.8 * smoothstep(0.0030, 0.0, fromSplit_ + 0.0016 * (speck_ - 0.5)));
    diffuseColor.rgb = crust_ * (0.86 + 0.28 * speck_);
  }`,
  brown: /* glsl */`{
    float up_ = metres_.y - 16.0, facing_ = abs(dot(normalize(vNormal), normalize(vViewPosition))), empty_ = smoothstep(0.2015, 0.2030, up_);
    vec3 lit_ = mix(vec3(0.050, 0.0135, 0.0018), vec3(0.230, 0.072, 0.0085), empty_);
    diffuseColor.rgb = mix(vec3(0.012, 0.0036, 0.0010), lit_, smoothstep(0.15, 0.95, facing_));
    float rubbed_ = max(smoothstep(0.005, 0.0, abs(up_ - 0.146)), smoothstep(0.006, 0.0, abs(up_ - 0.016))) * smoothstep(0.35, 0.75, drift_(vec2(metres_.x * 260.0, up_ * 1500.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.23), 0.42 * rubbed_);
  }`,
  stamped: /* glsl */`{
    float up_ = metres_.y - 16.0, soft_ = max(fwidth(up_), 0.00004);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.014, 0.010), smoothstep(0.25305 - soft_, 0.25305 + soft_, up_));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.70, 0.48), smoothstep(0.25362 - soft_, 0.25362 + soft_, up_));
  }`,
  printed: /* glsl */`{
    vec2 at_ = vec2(metres_.x, metres_.y - 16.0), soft_ = fwidth(at_) + 0.0002;
    float neck_ = step(0.18, at_.y), middle_ = mix(0.0865, 0.215, neck_), tall_ = mix(0.0415, 0.017, neck_), wide_ = mix(0.0471, 0.0715, neck_), y_ = at_.y - middle_;
    float edge_ = min(tall_ - abs(y_), wide_ - abs(at_.x)), oval_ = length(at_.xy * vec2(0.80, 1.0) - vec2(0.0, 0.0905));
    vec3 paper_ = vec3(0.78, 0.70, 0.52) * (0.92 + 0.12 * drift_(at_ * 400.0)), red_ = vec3(0.36, 0.014, 0.010), gold_ = vec3(0.56, 0.36, 0.09);
    vec3 body_ = mix(paper_, gold_, smoothstep(0.0245 + soft_.y, 0.0245, oval_)); body_ = mix(body_, red_, smoothstep(0.0225 + soft_.y, 0.0225, oval_)); body_ = mix(body_, paper_, smoothstep(0.0065 + soft_.y, 0.0065, abs(at_.y - 0.0905)) * step(oval_, 0.0225)); body_ = mix(body_, red_, smoothstep(0.0055 + soft_.y, 0.0055, abs(at_.y - 0.0555)));
    vec3 band_ = mix(paper_, red_, smoothstep(0.0062 + soft_.y, 0.0062, abs(y_))); band_ = mix(band_, gold_, smoothstep(0.0009 + soft_.y, 0.0009, abs(abs(y_) - 0.0088)));
    diffuseColor.rgb = mix(mix(body_, band_, neck_), gold_, smoothstep(0.0022 + soft_.y, 0.0022, edge_));
  }`,
  torn: /* glsl */`{
    float across_ = abs(metres_.y - 16.0) * 100.0, tear_ = drift_(vec2(metres_.x * 170.0, (metres_.y - 16.0) * 1500.0)), pore_ = drift_(vHere.xz * 900.0 + vHere.y * 700.0);
    vec3 crumb_ = mix(vec3(0.74, 0.55, 0.30), vec3(0.58, 0.32, 0.105), smoothstep(0.45, 1.0, across_ + 0.35 * (tear_ - 0.5)));
    diffuseColor.rgb = mix(crumb_, vec3(0.50, 0.25, 0.075), 0.45 * smoothstep(0.55, 0.85, tear_)) * (0.80 + 0.32 * pore_);
  }`,
  checked: /* glsl */`{ vec2 at_ = metres_ / 0.026, line_ = smoothstep(vec2(0.0), max(fwidth(at_), vec2(0.02)), abs(fract(at_) - 0.5) - 0.25); float both_ = 0.5 * (line_.x + line_.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.018, 0.016), both_); }`,
}

export const createSkins = dresser('stocherkahn', LOOKS, FACES, worn)
