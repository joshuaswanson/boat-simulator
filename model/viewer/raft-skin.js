import * as THREE from 'three'
import { FACES_GLSL } from './motoryacht-faces.js'

const OPEN_SKY = 0.91
export const worn = { uDay: { value: null }, uToShip: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uLit: { value: 0 }, uLantern: { value: new THREE.Vector3() } }

const wood = (tone, face = 'driftwood', roughness = 0.82) => ({ tone, roughness, face })
const LOOKS = {
  log: wood([0.155, 0.122, 0.092], 'waterlogged'), pole: wood([0.205, 0.163, 0.122]), spar: wood([0.190, 0.146, 0.106]), stump: wood([0.165, 0.127, 0.092]), oarport: wood([0.235, 0.170, 0.108]), oarstar: wood([0.235, 0.170, 0.108]),
  bladeport: wood([0.50, 0.37, 0.19]), bladestar: wood([0.50, 0.37, 0.19]), cut: wood([0.40, 0.30, 0.195], 'endgrain'),
  lash: { tone: [0.080, 0.052, 0.033], roughness: 0.95, face: 'fibrous' }, sparlash: { tone: [0.080, 0.052, 0.033], roughness: 0.95, face: 'fibrous' }, cord: { tone: [0.21, 0.145, 0.088], roughness: 0.95, face: 'fibrous' },
  husk: { tone: [0.20, 0.115, 0.055], roughness: 0.95, face: 'fibrous' }, leaf: { tone: [0.27, 0.185, 0.095], roughness: 0.8, face: 'fibrous' },
  shell: { tone: [0.10, 0.056, 0.030], roughness: 0.45, face: 'fibrous' }, meat: { tone: [0.78, 0.74, 0.64], roughness: 0.5 },
  canvas: { tone: [1, 1, 1], roughness: 0.92, face: 'woven', printed: 'sail' }, board: wood([0.215, 0.145, 0.082]),
  iron: { tone: [0.085, 0.052, 0.034], roughness: 0.85, face: 'rusted' }, wire: { tone: [0.13, 0.105, 0.085], roughness: 0.55, metalness: 0.5, face: 'rusted' }, tin: { tone: [0.030, 0.105, 0.135], roughness: 0.38, face: 'rusted' },
  glass: { tone: [0.55, 0.60, 0.58], roughness: 0.05, clear: 0.22, glows: [1, 0.50, 0.16], glow: 0.35 }, flame: { tone: [0.9, 0.5, 0.1], roughness: 0.5, glows: [1, 0.55, 0.16], glow: 5 },
}

const GRAIN = /* glsl */`
  float ringed(vec2 at, float around) { return mix(drift_(vec2(at.x * around, at.y)), drift_(vec2((at.x - 1.0) * around, at.y)), at.x); }
  vec3 wood_(vec3 tone, vec2 at, vec3 rest, out float crack, out float lit) {
    float along = at.y * 16.0, own = floor(at.y * 3.0), close_ = 1.0 - smoothstep(0.0006, 0.004, fwidth(along)), near_ = 1.0 - smoothstep(0.002, 0.012, fwidth(along));
    float broad = drift_(rest.xz * 1.7 + rest.y * 2.0 + own), silver = ringed(vec2(at.x, along * 0.9), 5.0), fibre = ringed(vec2(at.x, along * 2.6), 46.0), hair_ = ringed(vec2(at.x, along * 7.0), 150.0);
    float split = ringed(vec2(at.x, along * 0.75 + 40.0), 19.0);
    crack = smoothstep(0.80, 0.90, split) * smoothstep(0.35, 0.6, ringed(vec2(at.x, along * 3.1 + 9.0), 9.0));
    vec3 coat = tone * (0.62 + 0.55 * silver + 0.35 * broad);
    coat *= mix(1.0, 0.62 + 0.76 * fibre, 0.8 * near_) * mix(1.0, 0.80 + 0.40 * hair_, 0.7 * close_);
    coat = mix(coat, vec3(dot(coat, vec3(0.34))) * vec3(1.12, 1.08, 1.02), 0.55 * smoothstep(0.35, 0.75, silver));
    float bark = smoothstep(0.66, 0.74, ringed(vec2(at.x, along * 1.6 + 70.0), 4.0) * 0.7 + 0.3 * drift_(rest.xz * 13.0 + rest.y * 9.0));
    coat = mix(coat, vec3(0.075, 0.050, 0.034) * (0.6 + 0.9 * fibre), 0.85 * bark);
    lit = (fibre - 0.5) * 0.55 * near_ + (hair_ - 0.5) * 0.30 * close_ + 0.5 * bark * (fibre - 0.4);
    return coat * (1.0 - 0.82 * crack);
  }`

const TIMBER = /* glsl */`
    float crack, lit;
    diffuseColor.rgb = wood_(diffuseColor.rgb, vGrain, vRest, crack, lit);
    float e_ = 0.004, c2, l2;
    wood_(vec3(1.0), vGrain + vec2(e_, 0.0), vRest, c2, l2);
    vec3 round_ = normalize(cross(facing_, abs(facing_.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    bump_ += round_ * (lit - l2 + 1.4 * (c2 - crack)) * 1.1;
    gloss_ = 1.0 + 0.2 * crack;`

const FACES = {
  driftwood: `{${TIMBER}}`,
  waterlogged: /* glsl */`
    {${TIMBER}
      float line_ = vRest.y + 0.05 * (drift_(vRest.xz * 5.0) - 0.5), under_ = 1.0 - smoothstep(-0.02, 0.10, line_), weed = under_ * smoothstep(0.35, 0.75, drift_(vRest.xz * 9.0 + vRest.y * 14.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.40, 0.34), under_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.062, 0.022), 0.6 * weed);
      gloss_ *= mix(1.0, 0.45, under_);
    }`,
  endgrain: /* glsl */`
    {
      vec2 at = vGrain - 0.5;
      float r = length(at) + 0.03 * drift_(at * 7.0 + vRest.xy * 3.0), rings = 0.5 + 0.5 * sin(r * 95.0 + 5.0 * drift_(at * 5.0)), star = drift_(vec2(atan(at.y, at.x) * 3.2, r * 2.0 + vRest.z * 7.0));
      diffuseColor.rgb *= (0.55 + 0.35 * rings + 0.3 * drift_(vRest.yz * 16.0)) * (1.0 - 0.75 * smoothstep(0.80, 0.90, star));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.35, smoothstep(0.34, 0.5, r));
    }`,
  fibrous: /* glsl */`
    {
      float fine = drift_(vRest.xz * 420.0 + vRest.y * 190.0) * 0.5 + drift_(vRest.yx * 260.0 + vRest.z * 330.0) * 0.5, close_ = 1.0 - smoothstep(0.001, 0.006, length(fwidth(vRest))), broad = drift_(vRest.xz * 6.0 + vRest.y * 5.0);
      diffuseColor.rgb *= (0.62 + 0.62 * broad) * mix(1.0, 0.45 + 1.1 * fine, close_);
      bump_ += (vec3(drift_(vRest.xy * 520.0 + vRest.z * 90.0), drift_(vRest.yz * 520.0), drift_(vRest.zx * 520.0)) - 0.5) * 0.9 * close_;
    }`,
  woven: /* glsl */`
    {
      vec4 ink_ = texture2D(uPrint, vGrain);
      vec2 thread = vGrain * 900.0;
      float close_ = 1.0 - smoothstep(0.25, 0.9, max(fwidth(thread.x), fwidth(thread.y))), weave_ = sin(thread.x * 3.1416) * sin(thread.y * 3.1416), cloud = drift_(vRest.zy * 3.1) * 0.6 + drift_(vRest.zy * 11.0) * 0.4;
      diffuseColor.rgb = ink_.rgb * (0.80 + 0.32 * cloud) * (1.0 + 0.16 * weave_ * close_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.090, 0.055), 0.45 * smoothstep(1.35, 1.0, vRest.y + 0.18 * drift_(vRest.zy * 6.0)));
      bump_ += vec3(0.0, cos(thread.y * 3.1416), cos(thread.x * 3.1416)) * 0.16 * close_;
      through_ = 0.35;
    }`,
  rusted: /* glsl */`
    {
      float bloom = drift_(vRest.xy * 38.0 + vRest.z * 31.0) * 0.6 + drift_(vRest.zy * 120.0 + vRest.x * 90.0) * 0.4, eaten = smoothstep(0.52, 0.66, bloom);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * bloom), vec3(0.085, 0.036, 0.017) * (0.5 + bloom), eaten);
      gloss_ = 1.0 + 1.3 * eaten;
    }`,
}

const LIGHTING = /* glsl */`
  float open_ = pow(texture2D(uDay, vLight).r, 3.0), upward = dot(normalize(vUpright), normal);
  float shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward)), 0.0, 1.0);
  float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= shade_ * (1.0 + through_);
  reflectedLight.indirectSpecular *= mix(0.12, 1.0, shine_);
  vec3 toLantern_ = uLantern - vRest;
  float near2_ = dot(toLantern_, toLantern_) + 0.006;
  reflectedLight.directDiffuse += vec3(1.0, 0.56, 0.22) * uLit * 0.16 * (0.18 + 0.82 * max(dot(facing_, normalize(toLantern_)), 0.0)) / near2_ * diffuseColor.rgb;`

export function rememberRest(part) {
  const { geometry } = part, { position } = geometry.attributes, rest = new Float32Array(position.count * 3), at = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) at.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld).toArray(rest, 3 * i)
  geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 3))
}

export function skin(name, prints) {
  const { tone, face, printed, both, clear, glow = 0, glows = [0, 0, 0], ...look } = LOOKS[name] ?? LOOKS.pole
  const material = new THREE.MeshStandardMaterial({ ...look, color: new THREE.Color(...tone), emissive: new THREE.Color(...glows), emissiveIntensity: glow, transparent: Boolean(clear), opacity: clear ?? 1, depthWrite: !clear, side: both ? THREE.DoubleSide : THREE.FrontSide })
  material.name = name
  material.customProgramCacheKey = () => `raft ${face ?? ''} ${printed ?? ''} ${glow ? 'glow' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn, printed && { uPrint: { value: prints[printed] } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nattribute vec3 rest;\nuniform mat4 uToShip;\nvarying vec2 vLight, vGrain;\nvarying vec3 vRest, vFace, vUpright;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nvGrain = uv;\nvRest = rest;\nvFace = mat3(uToShip * modelMatrix) * normal;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${printed ? '#define PRINTED\nuniform sampler2D uPrint;' : ''}\nuniform sampler2D uDay;\nuniform mat4 uToShip;\nuniform float uWet, uLit;\nuniform vec3 uLantern;\nvarying vec2 vLight, vGrain;\nvarying vec3 vRest, vFace, vUpright;\n${FACES_GLSL.shared}${GRAIN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 facing_ = normalize(vFace) * (gl_FrontFacing ? 1.0 : -1.0), bump_ = vec3(0.0);\nfloat soaked_ = max(uWet * smoothstep(-0.7, 0.5, facing_.y), 1.0 - smoothstep(0.02, 0.26, vRest.y + 0.10 * drift_(vRest.xz * 4.0))), gloss_ = 1.0, through_ = 0.0;\n${FACES[face] ?? ''}\ndiffuseColor.rgb *= 1.0 - 0.42 * soaked_;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness * gloss_, 0.05, 1.0), 0.30, 0.7 * soaked_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * inverse(mat3(uToShip)) * bump_);')
      .replace('#include <aomap_fragment>', LIGHTING)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= ${glow ? 'uLit' : '0.0'};`)
  }
  return material
}
