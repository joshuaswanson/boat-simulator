import * as THREE from 'three'
import { FACES, skin as painted } from './airboat-skin.js'

export const worn = { uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 } }

const BLACK = [0.016, 0.016, 0.017], RED = [0.62, 0.030, 0.012], STEEL = [0.55, 0.55, 0.54]
const RUBBER = { tone: BLACK, roughness: 0.62, face: 'grained' }, CARBON = { tone: [0.017, 0.017, 0.019], roughness: 0.26, face: 'woven' }, PLASTIC = { tone: BLACK, roughness: 0.44 }, STEELY = { tone: STEEL, roughness: 0.28, metalness: 1, face: 'milled' }
const LOOKS = {
  deck: { tone: [0.80, 0.265, 0.008], roughness: 0.13, face: 'gelled' }, hull: { tone: [0.70, 0.69, 0.65], roughness: 0.14, face: 'beached' }, seam: { ...PLASTIC, roughness: 0.38 }, keelstrip: { ...RUBBER, face: 'beached' }, coaming: { tone: BLACK, roughness: 0.22 }, inner: { tone: [0.36, 0.36, 0.34], roughness: 0.42, face: 'matted' }, bulkhead: { tone: [0.36, 0.36, 0.34], roughness: 0.42, face: 'matted' },
  hatch: RUBBER, line: { tone: [0.55, 0.55, 0.52], roughness: 0.85, face: 'braided' }, fitting: PLASTIC, steel: STEELY, seat: { tone: [0.020, 0.020, 0.021], roughness: 0.30 }, foam: { tone: [0.028, 0.028, 0.030], roughness: 0.95, face: 'grained' }, web: { tone: BLACK, roughness: 0.9, face: 'braided' }, rail: { tone: [0.5, 0.5, 0.5], roughness: 0.35, metalness: 1, face: 'milled' },
  letters: { tone: BLACK, roughness: 0.3 }, base: PLASTIC, dome: { tone: [0.10, 0.11, 0.11], roughness: 0.03, opacity: 0.14, clear: true }, cord: { tone: BLACK, roughness: 0.8, face: 'braided' },
  marks: { tone: [0.72, 0.72, 0.66], roughness: 0.4 }, north: { tone: RED, roughness: 0.4 }, black: PLASTIC, carbon: CARBON, blade: { tone: RED, roughness: 0.20, face: 'nicked' },
  tube: { tone: [0.70, 0.47, 0.015], roughness: 0.32 }, float: { tone: [0.55, 0.022, 0.012], roughness: 0.75, face: 'grained' }, sheet: { tone: [0.6, 0.66, 0.66], roughness: 0.12, face: 'charted' }, clear: { tone: [0.05, 0.20, 0.38], roughness: 0.07 }, sponge: { tone: [0.72, 0.50, 0.08], roughness: 0.95, face: 'pored' },
}
const MOVING = {
  card: { face: 'black', marks: 'marks', north: 'north' }, rudder: { blade: 'black', steel: 'steel' }, paddle: { shaft: 'carbon', blade: 'blade', ring: 'black' }, pegport: { '': 'black' }, pegstar: { '': 'black' }, ladenfore: { '': 'cord' }, ladenaft: { '': 'cord' }, barefore: { '': 'cord' }, bareaft: { '': 'cord' },
}
const LOOSE = {
  pump: { tube: 'tube', foam: 'float', grip: 'black' }, bottle: { clear: 'clear', cap: 'black' }, chart: { sheet: 'sheet', edge: 'black' }, sponge: { foam: 'sponge' }, sparea: { shaft: 'carbon', blade: 'blade' }, spareb: { shaft: 'carbon', blade: 'blade' },
}
export const PARTS = Object.keys(MOVING), THINGS = Object.keys(LOOSE)

/** which moving part or loose thing a material belongs to, and how it is painted */
export function known(name) {
  const [, thing, piece] = name.match(/^loose_(\w+)_(\w+)$/) ?? []
  if (thing) return { thing, look: LOOSE[thing][piece] }
  const part = PARTS.find(part => name.startsWith(part))
  return part ? { part, look: MOVING[part][name.slice(part.length)] } : { look: name }
}

const OWN_FACES = {
  gelled: /* glsl */`{
    diffuseColor.rgb *= 0.95 + 0.09 * drift_(vShip.xz * 2.3);
    float scuffs_ = smoothstep(0.74, 0.86, drift_(vec2(vShip.x * 21.0, vShip.z * 150.0)) * 0.6 + drift_(vShip.xz * 5.0) * 0.4) * smoothstep(0.75, 0.10, abs(vShip.x + 0.15));
    gloss_ = 1.0 + 0.9 * drift_(vShip.xz * vec2(6.0, 11.0)) + 2.2 * scuffs_;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 + 0.05, 0.6 * scuffs_);
  }`,
  beached: /* glsl */`{
    float low_ = smoothstep(0.02, -0.10, vShip.y), long_ = drift_(vec2(vShip.x * 2.2, vShip.z * 160.0 + vShip.y * 90.0)) * 0.6 + drift_(vec2(vShip.x * 9.0, vShip.z * 420.0)) * 0.4;
    float scored_ = low_ * smoothstep(0.60, 0.76, long_);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.71, 0.68), 0.7 * scored_);
    float tide_ = smoothstep(0.045, 0.0, abs(vShip.y - 0.012 - 0.03 * drift_(vShip.xy * vec2(3.0, 9.0))));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.20), 0.13 * tide_ * drift_(vShip.xy * vec2(7.0, 40.0)));
    soaked_ = max(soaked_, smoothstep(0.085, 0.02, vShip.y + 0.05 * (drift_(vShip.xy * vec2(5.0, 14.0)) - 0.5)));
    gloss_ = 1.0 + 0.7 * drift_(vShip.xy * 6.0) + 2.0 * scored_;
  }`,
  matted: /* glsl */`{
    float strands_ = drift_(vec2(vShip.x * 160.0 + vShip.z * 90.0, (vShip.z - vShip.x) * 14.0)) * 0.5 + drift_(vec2((vShip.x - vShip.z) * 14.0, vShip.x * 90.0 + vShip.z * 170.0)) * 0.5;
    diffuseColor.rgb *= 0.80 + 0.30 * strands_;
    soaked_ = max(soaked_, 0.8 * smoothstep(-0.02, -0.08, vShip.y));
  }`,
  braided: /* glsl */`{ vec3 at_ = vShip * 620.0; float fine_ = 1.0 - smoothstep(0.3, 1.2, length(fwidth(at_))); diffuseColor.rgb *= 1.0 + 0.5 * fine_ * sin(at_.x + at_.z) * sin(at_.x - at_.z + at_.y); }`,
  woven: /* glsl */`{
    vec2 at_ = vLight * 2600.0;
    float fine_ = 1.0 - smoothstep(0.25, 0.9, length(fwidth(at_))), over_ = mod(floor(at_.x) + floor(at_.y), 2.0);
    diffuseColor.rgb *= 1.0 + fine_ * (1.6 * over_ - 0.5);
    gloss_ = 1.0 + 0.5 * fine_ * over_;
  }`,
  nicked: /* glsl */`{ diffuseColor.rgb *= 0.93 + 0.12 * drift_(vLight * 900.0); gloss_ = 1.0 + 1.3 * smoothstep(0.55, 0.85, drift_(vLight * vec2(2100.0, 500.0))); }`,
  pored: /* glsl */`{ diffuseColor.rgb *= 0.55 + 0.6 * smoothstep(0.25, 0.5, drift_((vShip.xz + vShip.y) * 240.0)); }`,
  charted: /* glsl */`{
    vec2 at_ = (vShip.xz - vec2(0.70, 0.085)) * vec2(1.0, 1.0) * 26.0;
    float land_ = drift_(at_ * 0.55 + 3.0) * 0.62 + drift_(at_ * 1.6) * 0.26 + drift_(at_ * 5.0) * 0.12, soft_ = fwidth(land_) + 0.004;
    vec3 sea_ = mix(vec3(0.34, 0.52, 0.62), vec3(0.66, 0.74, 0.75), smoothstep(0.50, 0.38, land_));
    vec3 paper_ = mix(sea_, vec3(0.62, 0.52, 0.28), smoothstep(0.56 - soft_, 0.56 + soft_, land_));
    paper_ = mix(paper_, vec3(0.36, 0.44, 0.24), smoothstep(0.545 - soft_, 0.545, land_) * smoothstep(0.56, 0.56 - soft_, land_));
    paper_ = mix(paper_, vec3(0.07, 0.10, 0.13), 0.75 * (smoothstep(soft_ * 1.2, 0.0, abs(land_ - 0.56)) + 0.4 * smoothstep(soft_, 0.0, abs(land_ - 0.47)) + 0.3 * smoothstep(soft_, 0.0, abs(land_ - 0.40))));
    vec2 grid_ = abs(fract(at_ / 2.6) - 0.5) * 2.6, edge_ = fwidth(at_);
    paper_ = mix(paper_, vec3(0.20, 0.26, 0.32), 0.45 * max(smoothstep(edge_.x, 0.0, grid_.x), smoothstep(edge_.y, 0.0, grid_.y)));
    vec2 rose_ = at_ - vec2(-1.6, 1.0);
    float ring_ = smoothstep(max(edge_.x, 0.03) * 1.2, 0.0, abs(length(rose_) - 0.75)), needle_ = smoothstep(0.10, 0.02, abs(rose_.y) + 0.10 * abs(rose_.x)) * step(length(rose_), 0.75);
    paper_ = mix(paper_, vec3(0.42, 0.05, 0.24), 0.7 * max(ring_, needle_));
    diffuseColor.rgb = facing_.y > 0.5 ? paper_ : vec3(0.6);
  }`,
}

export const skin = look => painted(look, LOOKS, worn, { ...FACES, ...OWN_FACES })
