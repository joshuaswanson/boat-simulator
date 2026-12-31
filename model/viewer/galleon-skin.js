import * as THREE from 'three'
import { LIGHTING, NOISE } from './dreadnought-skin.js'
import { RUNNING_GLSL, ran } from './galleon-guns.js'
import { WHEEL } from './galleon-plan.js'
import { FACES_GLSL } from './motoryacht-faces.js'
import { LAID_GLSL } from './rope-lay.js'
import { SOAKING_GLSL } from './soaking.js'

export const worn = {
  uDay: { value: null }, uLamps: { value: null }, uToShip: { value: new THREE.Matrix4() }, uLit: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uTurned: { value: 0 }, uSoaking: { value: null }, uSoakedAlong: { value: new THREE.Vector2() },
}

const LOOKS = {
  strake: { color: 0x4d3220, roughness: 0.72, face: 'strakes' }, under: { color: 0x4d3220, roughness: 0.72, face: 'strakes' }, wale: { color: 0x15110e, roughness: 0.62, face: 'strakes' }, blood: { color: 0x7c1a10, roughness: 0.62, face: 'painted' },
  oak: { color: 0x6b4527, roughness: 0.62, face: 'timber' }, dark: { color: 0x34231a, roughness: 0.66, face: 'timber' }, mast: { color: 0x7a5432, roughness: 0.5, face: 'timber' }, plank: { color: 0xffffff, roughness: 0.82, face: 'deck' },
  gilt: { color: 0xc98f2c, roughness: 0.34, metalness: 0.9, face: 'gilded' }, bronze: { color: 0xa9702f, roughness: 0.32, metalness: 0.95, face: 'gilded' }, iron: { color: 0x25231f, roughness: 0.52, metalness: 0.55, face: 'forged' }, bore: { color: 0x040404, roughness: 0.95 },
  bone: { color: 0xc4b48e, roughness: 0.66, face: 'bony' }, rope: { color: 0xb3946a, roughness: 0.95, face: 'laid', thread: true }, tarred: { color: 0x3a2c20, roughness: 0.85, face: 'laid', thread: true }, canvas: { color: 0xa89a7c, roughness: 0.95 },
  glass: { color: 0x3b2a14, roughness: 0.12, emissive: 0xffa03c, glow: 1.5, face: 'pane' }, lamp: { color: 0xe9c58a, roughness: 0.4, emissive: 0xffb050, glow: 3.0 },
  wheel: { color: 0x74401f, roughness: 0.24, face: 'turned' }, wheelbrass: { color: 0xf3d6a0, roughness: 0.2, metalness: 1 }, wheelrope: { color: 0xb9a684, roughness: 0.95 },
}

const GRAIN = /* glsl */`
  float grainAlong(vec3 p, vec3 n, float seed) {
    vec3 a = abs(n);
    vec2 q = a.y > max(a.x, a.z) ? p.xz : a.z > a.x ? p.xy : p.zy;
    return drift_(q * vec2(2.4, 46.0) + seed) * 0.55 + drift_(q * vec2(9.0, 150.0) + seed * 3.0) * 0.45;
  }`
const AGED = /* glsl */`
  float upright_ = 1.0 - smoothstep(0.5, 0.95, abs(facing_.y)), broad = lump(vShip * 0.45 + 3.0), mottled = lump(vShip * 2.3), run_ = lump(vShip * vec3(3.1, 0.24, 3.1)) * 0.6 + lump(vShip * vec3(8.0, 0.5, 8.0) + 9.0) * 0.4;
  diffuseColor.rgb *= (0.68 + 0.42 * broad + 0.22 * mottled) * (1.0 - 0.42 * smoothstep(0.50, 0.80, run_) * upright_);
  float bleached = smoothstep(0.55, 0.85, lump(vShip * vec3(1.3, 2.0, 1.3) + 50.0)) * (0.35 + 0.65 * smoothstep(-0.2, 0.7, facing_.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.45, 1.30, 1.12), 0.45 * bleached);`

const FACES = {
  strakes: /* glsl */`
    {
      float level_ = vShip.y - (vShip.x > 0.0 ? 0.0042 : 0.0032) * vShip.x * vShip.x * clamp((vShip.y + 0.6) / 3.0, 0.0, 1.0), across = level_ / 0.27, strake = floor(across), butt = vShip.x / 5.4 + chance(vec2(strake, vShip.z > 0.0 ? 3.0 : 8.0)) * 7.0, own = chance(vec2(strake, floor(butt)) + 7.0);
      float near_ = seen_(0.10), grain = drift_(vec2(vShip.x * 2.6 + own * 40.0, level_ * 60.0)) * 0.6 + drift_(vec2(vShip.x * 9.0 + own * 90.0, level_ * 170.0)) * 0.4;
      diffuseColor.rgb *= 0.74 + 0.52 * own;
      diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * grain, seen_(0.05));
      ${AGED}
      float edge_ = min(fract(across), 1.0 - fract(across)) * 0.27, stand = min(fract(butt), 1.0 - fract(butt)) * 5.4, groove = max(1.0 - smoothstep(0.008, 0.020, edge_), 1.0 - smoothstep(0.006, 0.016, stand)) * near_;
      diffuseColor.rgb *= 1.0 - 0.72 * groove;
      bump_.y += 0.35 * (smoothstep(0.035, 0.0, fract(across) * 0.27) - smoothstep(0.035, 0.0, (1.0 - fract(across)) * 0.27)) * near_;
      vec2 nail = vec2(abs(fract(vShip.x / 0.62 + 0.5) - 0.5) * 0.62, abs(abs(fract(across) - 0.5) - 0.27) * 0.27);
      diffuseColor.rgb *= 1.0 - 0.55 * (1.0 - smoothstep(0.010, 0.017, length(nail - vec2(0.03, 0.0)))) * seen_(0.03);
      bump_ += (vec3(lump(vShip * 4.0 + 40.0), lump(vShip * 4.0 + 60.0), lump(vShip * 4.0 + 80.0)) - 0.5) * 0.12 * seen_(0.4);
      float jagged = 0.5 * lump(vShip * vec3(1.6, 0.8, 1.6)) + 0.25 * lump(vShip * vec3(7.0, 2.0, 7.0));
      vec2 sea_ = soaking_(vShip);
      float ragged = vShip.y - sea_.x + 0.35 * jagged, sunk_ = smoothstep(0.30, 0.0, ragged), drenched_ = smoothstep(0.55, -0.10, vShip.y - sea_.y + 0.9 * jagged);
      diffuseColor.rgb *= 1.0 - 0.38 * drenched_ * (1.0 - sunk_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.040, 0.020) * (0.6 + 0.9 * mottled), 0.75 * sunk_);
      float shells = smoothstep(0.62, 0.74, lump(vShip * 13.0) * 0.6 + lump(vShip * 31.0) * 0.4) * sunk_ * seen_(0.08);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.29, 0.25), 0.8 * shells);
      gloss_ = mix(0.82 + 0.4 * grain, 0.36 + 0.2 * grain, drenched_);
    }`,
  painted: /* glsl */`
    {
      float grain = grainAlong(vShip, facing_, 4.0);
      ${AGED}
      float worn_ = smoothstep(0.60, 0.72, lump(vShip * vec3(2.0, 7.0, 2.0)) * 0.55 + grain * 0.45) * seen_(0.12);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.066, 0.040) * (0.6 + 0.8 * grain), 0.8 * worn_);
      gloss_ = 0.85 + 0.5 * worn_;
    }`,
  timber: /* glsl */`
    {
      float grain = grainAlong(vShip, facing_, floor(vShip.x * 0.7));
      if (abs(facing_.y) < 0.4) grain = mix(grain, lump(vShip * vec3(34.0, 1.6, 34.0)), 0.6);
      diffuseColor.rgb *= mix(1.0, 0.58 + 0.84 * grain, seen_(0.06));
      ${AGED}
      gloss_ = 0.80 + 0.45 * grain;
      bump_ += (vec3(lump(vShip * 9.0), lump(vShip * 9.0 + 20.0), lump(vShip * 9.0 + 40.0)) - 0.5) * 0.10 * seen_(0.15);
    }`,
  deck: /* glsl */`
    {
      float across = vShip.z / 0.21, plank = floor(across), butt = vShip.x / 4.2 + chance(vec2(plank, 3.0)) * 5.0, fine = 1.0 - smoothstep(0.25, 1.1, fwidth(across)), tone = chance(vec2(plank, floor(butt)) + 7.0);
      float grain = drift_(vec2(vShip.x * 3.0 + tone * 40.0, vShip.z * 80.0)) * 0.6 + drift_(vec2(vShip.x * 12.0 + tone * 90.0, vShip.z * 230.0)) * 0.4;
      vec3 wood = mix(vec3(0.200, 0.138, 0.084), vec3(0.330, 0.246, 0.162), mix(0.5, tone, 0.8 * fine)) * mix(1.0, 0.68 + 0.58 * grain, fine);
      float trodden = drift_(vShip.xz * 0.6) * 0.6 + drift_(vShip.xz * 1.9 + 7.0) * 0.4;
      wood = mix(wood, vec3(dot(wood, vec3(0.36))) * vec3(1.18, 1.06, 0.94), 0.55 * smoothstep(0.3, 0.7, trodden));
      wood *= 1.0 - 0.34 * smoothstep(0.58, 0.82, drift_(vShip.xz * 1.2 + 31.0));
      diffuseColor.rgb = facing_.y > 0.6 ? mix(wood, vec3(0.016, 0.013, 0.011), max(seam(across, 0.035), seam(butt, 0.0016) * fine)) : wood * 0.75;
      vec2 peg = vec2(abs(fract(vShip.x / 0.9 + tone) - 0.5) * 0.9, abs(fract(across) - 0.5) * 0.21 - 0.05);
      diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.009, 0.014, length(peg))) * fine;
      diffuseColor.rgb *= 1.0 - 0.45 * soaked_;
      gloss_ = 0.9 + 0.2 * grain;
    }`,
  gilded: /* glsl */`
    {
      float tarnish = smoothstep(0.30, 0.95, lump(vShip * 7.0) * 0.4 + lump(vShip * 21.0) * 0.3 + lump(vShip * 47.0) * 0.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.110, 0.040), 0.45 * tarnish) * (0.86 + 0.24 * lump(vShip * 60.0));
      gloss_ = 0.85 + 0.9 * tarnish;
      bump_ += (vec3(lump(vShip * 17.0), lump(vShip * 17.0 + 20.0), lump(vShip * 17.0 + 40.0)) - 0.5) * 0.22 * seen_(0.08);
    }`,
  forged: /* glsl */`
    {
      float rust = smoothstep(0.50, 0.78, lump(vShip * 4.3) * 0.6 + lump(vShip * 15.0) * 0.4);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * lump(vShip * 9.0)), vec3(0.105, 0.046, 0.022), 0.55 * rust);
      gloss_ = 0.8 + 0.8 * rust;
    }`,
  bony: /* glsl */`
    {
      float old = lump(vShip * 5.0) * 0.55 + lump(vShip * 17.0) * 0.45, crack = 1.0 - smoothstep(0.0, 0.035, abs(lump(vShip * vec3(4.0, 2.2, 4.0) + 70.0) - 0.5));
      diffuseColor.rgb *= 0.62 + 0.55 * old;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.075, 0.042), max(0.55 * smoothstep(0.52, 0.80, lump(vShip * vec3(6.0, 1.4, 6.0) + 12.0)), 0.65 * crack * seen_(0.05)));
    }`,
  laid: LAID_GLSL,
  pane: 'diffuseColor.rgb *= 0.6 + 0.8 * chance(floor(vec2(vShip.z + vShip.x, vShip.y) / 0.19)); bump_ += (vec3(chance(floor(vec2(vShip.z, vShip.y) / 0.19)), chance(floor(vec2(vShip.z, vShip.y) / 0.19) + 5.0), 0.5) - 0.5) * 0.10;',
  turned: /* glsl */`
    {
      vec2 off = vShip.yz - vec2(${WHEEL.y.toFixed(4)}, ${WHEEL.z.toFixed(4)});
      off = mat2(cos(uTurned), -sin(uTurned), sin(uTurned), cos(uTurned)) * off;
      float far_ = length(off), around = atan(off.y, off.x), spoke = around * 1.2732395, across = (fract(spoke + 0.5) - 0.5) * 0.7854 * far_, rim = step(0.436, far_) * step(far_, 0.512);
      vec2 along_ = rim > 0.5 ? vec2(around * 1.6, (far_ + vShip.x * 0.6) * 90.0) : vec2(far_ * 5.0 + floor(spoke + 0.5) * 7.0, (across + vShip.x * 0.7) * 130.0);
      diffuseColor.rgb *= 0.62 + 0.78 * (drift_(along_) * 0.6 + drift_(along_ * vec2(3.1, 3.7)) * 0.4);
    }`,
}
const THREAD = 'transformed += normal * max(0.0006 * -(modelViewMatrix * vec4(position, 1.0)).z / projectionMatrix[1][1] - 0.012, 0.0) / length(modelMatrix[0].xyz);\n'

export function skin(name, { aloft = false, moves = false } = {}) {
  const { face, glow = 0, thread, emissive = 0, ...look } = LOOKS[name] ?? LOOKS.oak, material = new THREE.MeshStandardMaterial({ ...look, emissive, emissiveIntensity: glow })
  const laid = face === 'laid'
  const runsBack = name === 'iron' && !aloft && !moves
  material.name = name
  material.customProgramCacheKey = () => `galleon ${face ?? ''}${glow ? 'glow' : ''}${thread ? 'thread' : ''}${aloft ? 'aloft' : ''}${moves ? 'moves' : ''}${runsBack ? 'runs' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, runsBack && ran)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 uv1;\nuniform mat4 uToShip;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;${moves ? '\nattribute vec3 rest;\nvarying vec3 vRest;' : ''}${runsBack ? `\n${RUNNING_GLSL.declared}` : ''}${laid ? '\nattribute vec4 strand;\nvarying vec4 vStrand;' : ''}`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        ${thread ? THREAD : ''}${moves ? 'vRest = rest;' : ''}
        vLight = uv1;${laid ? '\nvStrand = strand;' : ''}
        mat4 toShip = uToShip * modelMatrix;
        #ifdef USE_INSTANCING
          toShip = toShip * instanceMatrix;
        #endif
        vShip = (toShip * vec4(position, 1.0)).xyz;
        vFace = mat3(toShip) * normal;
        vUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);${runsBack ? RUNNING_GLSL.applied : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay, uLamps;\nuniform mat4 uToShip;\nuniform float uLit, uWet, uTime, uTurned;\nvarying vec2 vLight;\nvarying vec3 vShip, vFace, vUpright;\n${moves ? 'varying vec3 vRest;\n' : ''}${laid ? 'varying vec4 vStrand;\n' : ''}${FACES_GLSL.shared}${NOISE}${GRAIN}${face === 'strakes' ? SOAKING_GLSL : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace);\nfloat soaked_ = uWet * ${aloft ? '1.0' : 'smoothstep(0.25, 0.75, pow(texture2D(uDay, vLight).r, 3.0))'} * smoothstep(-0.2, 0.5, facing_.y), gloss_ = 1.0;\nvec3 bump_ = vec3(0.0);\n${moves && !laid ? FACES[face].replaceAll('vShip', 'vRest') : FACES[face] ?? ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, min(roughness, 0.30), 0.85 * soaked_), 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', aloft ? '' : LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit * uLit' : '0.0'};`)
  }
  return material
}
