import * as THREE from 'three'

const OPEN_SKY = 0.91, SHEET = 32
export const worn = { uDay: { value: null }, uToShip: { value: new THREE.Matrix4() }, uWet: { value: 0 }, uFires: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } }

const OAK = { wood: 'oak', tint: [0.80, 0.72, 0.66], across: 0.62, along: 1.9, relief: 1.0 }, PINE = { wood: 'pine', across: 0.40, along: 1.5, relief: 0.8 }
const LOOKS = {
  strake: { ...OAK, face: 'riveted' }, oarstrake: { ...OAK, face: 'riveted' }, banner: { ...OAK, face: 'banner' }, oak: OAK, scaled: { ...OAK, tint: [1, 1, 1], across: 0.3, along: 0.9, relief: 0.35, gloss: 0.72, face: 'scaled' }, rudder: { ...OAK, along: 1.4 }, tiller: { ...OAK, tint: [1.5, 1.35, 1.15], relief: 0.35, gloss: 0.7 },
  pine: PINE, deck: { ...PINE, face: 'trodden' }, spar: { ...PINE, tint: [0.92, 0.80, 0.64], gloss: 0.85, relief: 0.6 }, oar: { ...PINE, tint: [1.0, 0.92, 0.80], across: 0.3, relief: 0.5 },
  chest: { ...OAK, tint: [1.45, 1.28, 1.08], across: 0.34, along: 1.1 }, lime: { ...PINE, across: 0.22, along: 0.8 }, ...Object.fromEntries(['shieldRed', 'shieldBlue', 'shieldBlack', 'shieldGold'].map(face => [face, { ...PINE, across: 0.22, along: 0.8, face }])),
  horn: { color: 0xcbb488, roughness: 0.42, face: 'grown' }, tooth: { color: 0xe6d9b4, roughness: 0.32 }, tongue: { color: 0x7d0f0c, roughness: 0.34 }, gullet: { color: 0x1c0605, roughness: 0.6 },
  gold: { color: 0xd79a35, roughness: 0.32, metalness: 0.85 }, coin: { color: 0xeeb03c, roughness: 0.26, metalness: 0.85, face: 'struck' }, gem: { color: 0x8e0412, roughness: 0.08 }, ember: { color: 0x2a0802, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 1, face: 'glowing' },
  steel: { color: 0x9a9894, roughness: 0.36, metalness: 0.8, face: 'forged' }, fur: { color: 0x3a281c, roughness: 1, face: 'shaggy' },
  iron: { color: 0x4a443f, roughness: 0.52, metalness: 0.6, face: 'forged' }, rope: { color: 0x8a6f4c, roughness: 0.95, face: 'laid' }, hide: { color: 0x7d6247, roughness: 0.85 }, cloth: { color: 0x8d8069, roughness: 0.98, face: 'wool' },
}

const NOISE = /* glsl */`
  float chance_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float drift_(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(chance_(i), chance_(i + vec2(1.0, 0.0)), f.x), mix(chance_(i + vec2(0.0, 1.0)), chance_(i + 1.0), f.x), f.y); }`

const PAINT = coat => /* glsl */`{
    vec2 at_ = vHere.xz;
    float far_ = length(at_), turn_ = atan(at_.y, at_.x), soft_ = fwidth(far_) / max(far_, 0.03) * 1.5;
    vec3 red_ = vec3(0.36, 0.020, 0.014), blue_ = vec3(0.022, 0.085, 0.20), cream_ = vec3(0.62, 0.52, 0.35), black_ = vec3(0.020, 0.017, 0.016), gold_ = vec3(0.58, 0.30, 0.040), coat_;
    ${coat}
    float out_ = length(vHere.xz), handled = max(smoothstep(0.36, 0.475, out_), 0.55 * smoothstep(0.17, 0.09, out_)), grain = drift_(metres_ * vec2(9.0, 60.0)) * 0.55 + drift_(metres_ * vec2(34.0, 190.0)) * 0.30 + drift_(metres_ * vec2(3.0, 5.0)) * 0.15;
    float bare = smoothstep(0.0, 0.10, grain - mix(0.83, 0.50, handled * (0.55 + 0.6 * drift_(vHere.xz * 7.0))));
    diffuseColor.rgb = mix(coat_ * (0.55 + 0.95 * dot(diffuseColor.rgb, vec3(0.8))) * (0.82 + 0.30 * drift_(vHere.xz * 9.0)), diffuseColor.rgb * 0.8, bare);
  }`
const EITHER = wave => `smoothstep(-soft_ * ${wave[0]}, soft_ * ${wave[0]}, ${wave[1]})`
const FACES = {
  shieldRed: PAINT(`coat_ = mix(cream_, red_, ${EITHER(['5.0', 'sin(turn_ * 4.0 + far_ * 15.0)'])});`),
  shieldBlue: PAINT(`coat_ = mix(blue_, gold_, ${EITHER(['4.0', 'sin(turn_ * 4.0)'])}); coat_ = mix(coat_, black_, smoothstep(0.011, 0.007, abs(far_ - 0.285)));`),
  shieldBlack: PAINT(`vec2 arm_ = abs(at_); float narrow_ = min(arm_.x, arm_.y), wide_ = 0.028 + 0.62 * far_ * far_; coat_ = mix(black_, gold_, max(smoothstep(0.004, -0.004, narrow_ - wide_) * step(far_, 0.375), smoothstep(0.012, 0.008, abs(far_ - 0.402)))); coat_ = mix(coat_, red_, smoothstep(0.034, 0.029, length(arm_ - 0.21)));`),
  shieldGold: PAINT(`float ray_ = abs(fract(turn_ * 1.90986 + 0.5) - 0.5) * 2.0, sun_ = 1.0 - (far_ - 0.17) / 0.215; coat_ = mix(red_, gold_, max(smoothstep(-0.05, 0.05, sun_ - ray_) * step(0.10, far_), step(far_, 0.18))); coat_ = mix(coat_, black_, smoothstep(0.010, 0.006, abs(far_ - 0.175)));`),
  banner: /* glsl */`if (metres_.y < 8.0) {
    float up = metres_.y - floor(metres_.y / 0.5 + 1e-3) * 0.5, tall = mix(0.135, 0.265, smoothstep(0.0, 11.0, abs(vShip.x))), v = clamp((up - 0.02) / (tall - 0.02), 0.0, 1.0), soft = fwidth(v) + 0.02, beat = metres_.x * 13.0;
    float one = abs(v - 0.5 - 0.25 * sin(beat)), two = abs(v - 0.5 + 0.25 * sin(beat)), over = step(0.0, cos(beat)), thin = 0.085;
    float upper = mix(two, one, over), lower = mix(one, two, over);
    float gold = max(smoothstep(thin + soft, thin, upper), smoothstep(thin + soft, thin, lower) * smoothstep(thin + 0.05, thin + 0.05 + soft, upper)), line = smoothstep(0.035 + soft, 0.035, abs(abs(v - 0.5) - 0.43));
    float grain = drift_(metres_ * vec2(9.0, 60.0)) * 0.55 + drift_(metres_ * vec2(34.0, 190.0)) * 0.30 + drift_(metres_ * vec2(3.0, 5.0)) * 0.15, bare = smoothstep(0.0, 0.10, grain - 0.66);
    vec3 coat = mix(vec3(0.30, 0.018, 0.012), vec3(0.62, 0.34, 0.06), max(gold, line)) * (0.55 + 1.6 * dot(diffuseColor.rgb, vec3(0.8)));
    diffuseColor.rgb = mix(coat, diffuseColor.rgb * 0.9, bare);
  }`,
  scaled: /* glsl */`{
    vec2 p = metres_ / vec2(0.066, 0.052), best = vec2(0.0);
    float lift = -1.0, tone = 0.0;
    for (int i = 0; i < 3; i++) {
      float row = floor(p.x) + float(i) - 1.0;
      vec2 c = vec2(row + 0.15, floor(p.y - 0.5 * mod(row, 2.0)) + 0.5 + 0.5 * mod(row, 2.0)), d = vec2((p.x - c.x) / 1.25, (p.y - c.y) / 0.62);
      float r = length(d), on = step(r, 1.0) * step(0.0, d.x + 0.35);
      if (on > 0.5 && lift < 0.0) { lift = r; best = d; tone = chance_(c + 7.0); }
    }
    float near = 1.0 - smoothstep(0.25, 0.9, fwidth(p.x)), edge = lift < 0.0 ? 0.0 : smoothstep(0.55, 0.98, lift);
    vec3 hide = mix(vec3(0.020, 0.052, 0.036), vec3(0.040, 0.085, 0.050), tone) * (0.6 + 1.6 * dot(diffuseColor.rgb, vec3(0.8)));
    float rubbed = smoothstep(0.35, 0.75, drift_(vShip.xy * 7.0 + vShip.z * 5.0) + 0.25 * tone);
    vec3 dressed = mix(hide * 1.25, mix(hide * 0.4, vec3(0.42, 0.23, 0.045), rubbed), edge) * (lift < 0.0 ? 0.35 : 1.0);
    diffuseColor.rgb = mix(mix(hide, vec3(0.42, 0.23, 0.045), 0.14 * rubbed), dressed, near);
    leans_ += lift < 0.0 ? vec2(0.0) : best * 0.55 * near;
  }`,
  glowing: /* glsl */`{
    vec2 eye = (vShip.xy - vec2(12.65, 6.177)) / 0.062;
    float r = length(eye), slit = smoothstep(0.02, 0.10, abs(eye.x) - 0.17 * (1.0 - eye.y * eye.y)), streaks = drift_(vec2(atan(eye.y, eye.x) * 6.0, r * 1.5));
    vec3 iris = mix(vec3(1.3, 0.62, 0.05), vec3(0.75, 0.10, 0.006), smoothstep(0.15, 0.95, r + 0.35 * (streaks - 0.5))) * slit;
    float heat = smoothstep(0.35, 0.80, drift_(vShip.xy * 45.0 + vShip.z * 38.0) * 0.6 + drift_(vShip.zy * 110.0) * 0.4);
    totalEmissiveRadiance = vShip.y > 5.0 ? iris : mix(vec3(0.02, 0.002, 0.0), vec3(1.3, 0.30, 0.015), heat) * step(0.02, uFires[0].w + uFires[2].w);
  }`,
  grown: 'diffuseColor.rgb *= 0.70 + 0.42 * drift_(vHere.xz * 46.0 + vHere.y * 60.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.10, 0.055), 0.55 * smoothstep(0.45, 0.8, drift_(vHere.xy * 9.0 + vHere.z * 13.0)));',
  struck: 'diffuseColor.rgb *= 0.62 + 0.55 * drift_(vHere.xz * 420.0);',
  shaggy: 'diffuseColor.rgb *= 0.35 + 1.25 * drift_(vec2(vHere.x * 34.0 + 3.0 * drift_(vHere.zy * 19.0), (vHere.y + vHere.z) * 170.0)) * (0.6 + 0.8 * drift_(vHere.xz * 11.0));',
  riveted: /* glsl */`{
    float strake = floor(metres_.y / 0.5), up = metres_.y - strake * 0.5, inner = step(8.0, metres_.y), edge = up - 0.024;
    float soft = fwidth(metres_.x), near = 1.0 - smoothstep(0.006, 0.03, soft), at = (fract(metres_.x / 0.18 + 0.37 * strake) - 0.5) * 0.18;
    vec2 d = vec2(at, edge);
    float size = mix(0.0125, 0.0105, inner), reach = mix(length(d), max(abs(d.x), abs(d.y)), inner), head = 1.0 - smoothstep(size - 0.0015, size + 0.0015 + soft, reach);
    float rust = exp(-dot(d * vec2(1.0, 0.45) + vec2(0.0, 0.010), d * vec2(1.0, 0.45) + vec2(0.0, 0.010)) * 1600.0) * near;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.62, 0.42), 0.6 * rust);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.038, 0.030) * (0.7 + 0.8 * chance_(vec2(floor(metres_.x / 0.18), strake))), head * near);
    leans_ += d / max(size, 1e-3) * head * near * 0.8;
    diffuseColor.rgb *= 0.86 + 0.28 * chance_(vec2(strake + 3.0 * inner, 5.0));
    float low = smoothstep(0.55, 0.05, vShip.y + 0.25 * (drift_(vShip.xy * 3.0) - 0.5)) * (1.0 - inner);
    wetted_ = max(wetted_, low);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.052, 0.030), 0.55 * smoothstep(0.10, -0.15, vShip.y + 0.12 * (drift_(vShip.xy * vec2(2.0, 9.0)) - 0.5)) * (1.0 - inner));
  }`,
  trodden: /* glsl */`{ float plank = chance_(floor(metres_ * vec2(0.0, 4.0)) + floor(vShip.x)); diffuseColor.rgb *= 0.90 + 0.18 * plank; diffuseColor.rgb *= 0.82 + 0.26 * drift_(vShip.xz * 1.3); }`,
  forged: 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 0.92, 0.66), smoothstep(0.35, 0.75, drift_(vHere.xz * 38.0 + vHere.y * 30.0) * 0.6 + drift_(vHere.zx * 130.0) * 0.4)) * (0.88 + 0.24 * drift_(vHere.xz * 260.0));',
  laid: /* glsl */`{ float fine = 1.0 - smoothstep(0.2, 0.9, fwidth(vTwist.x * 34.0)); diffuseColor.rgb *= mix(0.80, 0.52 + 0.60 * abs(sin((vTwist.x * 34.0 + vTwist.y * 3.0) * 3.1416)), fine); }`,
  wool: 'diffuseColor.rgb *= 0.74 + 0.20 * step(0.5, fract(vHere.x * 7.0)) + 0.22 * drift_(vHere.xy * 160.0 + vHere.z * 90.0);',
}

export const createSkins = maps => {
  const made = {}
  return (name, { loose = false, aloft = false } = {}) => made[`${name}${loose}${aloft}`] ??= skin(name, maps, loose, aloft)
}

function skin(name, maps, loose, aloft) {
  const { wood, across = 1, along = 1, relief = 1, tint, gloss = 1, face, ...look } = LOOKS[name] ?? LOOKS.oak
  const material = new THREE.MeshStandardMaterial({ roughness: 1, ...look, map: wood ? maps[`${wood}-colour`] : null, normalMap: wood ? maps[`${wood}-relief`] : null })
  if (tint) material.color.setRGB(...tint)
  if (relief !== 1) material.normalScale.setScalar(relief)
  material.name = name
  material.customProgramCacheKey = () => `longship ${name} ${loose} ${aloft}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, worn)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${loose ? 'attribute vec4 lit;\nattribute vec4 shade;' : 'attribute vec2 uv1;'}\nuniform mat4 uToShip;\nvarying vec2 vLight, vMetres, vTwist;\nvarying vec3 vShip, vHere, vUpright;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMetres = vec2(uv.x - 0.5, 1.0 - uv.y) * ${SHEET.toFixed(1)};\nvTwist = uv;${wood ? `\nvMapUv = vNormalMapUv = vec2(vMetres.x / ${along.toFixed(3)}, vMetres.y / ${across.toFixed(3)});` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLight = ${loose ? 'vec2(lit.x * shade.r, lit.w)' : 'uv1'};\nvHere = position;\nvec4 placed_ = vec4(position, 1.0);\n#ifdef USE_INSTANCING\nplaced_ = instanceMatrix * placed_;\n#endif\nvShip = (uToShip * modelMatrix * placed_).xyz;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uDay;\nuniform float uWet;\nuniform vec4 uFires[4];\nvarying vec2 vLight, vMetres, vTwist;\nvarying vec3 vShip, vHere, vUpright;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec2 metres_ = vMetres, leans_ = vec2(0.0);\nfloat open_ = ${loose ? 'vLight.x' : aloft ? OPEN_SKY : 'pow(texture2D(uDay, vLight).r, 3.0)'}, wetted_ = max(uWet * smoothstep(0.2, 0.7, open_), ${loose ? 'vLight.y' : '0.0'});\n${FACES[face] ?? ''}\ndiffuseColor.rgb *= 1.0 - 0.42 * wetted_;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness * ${gloss.toFixed(2)}${wood ? ' * texture2D(normalMap, vNormalMapUv).b' : ''};\nroughnessFactor = mix(roughnessFactor, 0.24, 0.8 * wetted_);`)
      .replace('#include <normal_fragment_maps>', wood ? /* glsl */`
        vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0);
        mapN.xy = mapN.xy * normalScale + leans_;
        mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));
        normal = normalize(tbn * mapN);` : '')
      .replace('#include <aomap_fragment>', /* glsl */`
        for (int i = 0; i < 4; i++) {
          vec3 towards_ = (viewMatrix * vec4(uFires[i].xyz, 1.0)).xyz + vViewPosition;
          float away_ = dot(towards_, towards_);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.42, 0.11) * uFires[i].w * 1.5 * (0.25 + 0.75 * max(dot(normal, towards_ / sqrt(away_)), 0.0)) / (0.35 + away_);
        }
        float upward_ = dot(normalize(vUpright), normal), shade_ = clamp(open_ / (${OPEN_SKY.toFixed(2)} * (0.65 + 0.35 * upward_)), 0.0, 1.0);
        float shine_ = clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0) + shade_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + shade_, 0.0, 1.0);
        reflectedLight.indirectDiffuse *= shade_;
        reflectedLight.indirectSpecular *= mix(0.12, 1.0, shine_);`)
  }
  return material
}
