import * as THREE from 'three'
import { level } from './swamp-land.js'
import { NOISE_GLSL } from './swamp-sky.js'

export const wind = { uTime: { value: 0 }, uGust: { value: 1 }, uLevel: level }
/** the distances over which pictures of trees give way to the trees themselves, and to where their twigs are drawn */
export const [NEAR_TREES, TWIGS] = matchMedia('(pointer: coarse)').matches ? [[50, 68], 38] : [[66, 94], 44]

const PLACES_ALONG = 64, widths = new THREE.DataTexture(new Float32Array(2 * PLACES_ALONG), PLACES_ALONG, 1, THREE.RGFormat, THREE.FloatType)
export const passing = { uWidths: { value: widths }, uLies: { value: new THREE.Vector4(0, 1, 0, 0) }, uHeaded: { value: new THREE.Vector3(1, 0, 0) } }
export function makeWayFor({ floating, outline, stern, length, apart, draught }) {
  floating.forEach((wide, k) => widths.image.data.set([wide, outline[k]], 2 * k))
  widths.needsUpdate = true
  passing.uLies.value.set(stern, length, apart, draught)
}

const SWAY = /* glsl */`
  float breeze_ = uTime * 0.8 + instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05, high_ = max(position.y, 0.0) / 20.0;`
const TREE_SWAY = `${SWAY}
  transformed.xz += uGust * 0.16 * high_ * high_ * vec2(sin(breeze_) + 0.5 * sin(breeze_ * 2.3 + 1.0), cos(breeze_ * 0.83));`
const FLUTTER = /* glsl */`
  transformed += uGust * sway.x * 0.035 * vec3(sin(uTime * 2.1 + sway.y + position.y), 0.6 * sin(uTime * 2.7 + 2.0 * sway.y), cos(uTime * 1.8 + 1.7 * sway.y));`
const HANGS = /* glsl */`
  transformed.xz += uGust * sway.x * sway.x * 0.075 * vec2(sin(uTime * 0.95 + sway.y), cos(uTime * 0.75 + 1.3 * sway.y));`
const BLADES = `${SWAY}
  transformed.xz += uGust * sway.x * 0.075 * vec2(sin(uTime * 1.5 + sway.y + breeze_), cos(uTime * 1.2 + sway.y));`

/** a plant the boat reaches is pressed aside; one she runs over goes down beside her and under her keel, and comes up again astern */
const BOAT = /* glsl */`
  attribute vec3 rooted;
  uniform sampler2D uWidths;
  uniform vec4 uLies;
  uniform vec3 uHeaded;
  vec2 widthsAt_(float along) {
    float place = clamp((along - uLies.x) / uLies.y, 0.0, 1.0) * ${PLACES_ALONG - 1}.0;
    int from = int(place);
    vec2 wide = mix(texelFetch(uWidths, ivec2(from, 0), 0).rg, texelFetch(uWidths, ivec2(min(from + 1, ${PLACES_ALONG - 1}), 0), 0).rg, fract(place));
    float beyond = max(uLies.x - along, 0.0) / (0.7 + 0.35 * uHeaded.z) + max(along - uLies.x - uLies.y, 0.0) / 0.5;
    return wide * (1.0 - smoothstep(0.0, 1.0, beyond));
  }
  float edge_(float wide, float room) { return wide + room * smoothstep(0.0, 0.15, wide); }
  float pressed_(float share) { return max(share, 1.0 + 0.3 * clamp((share - 0.8) / 0.5, 0.0, 1.0)); }
  vec2 toBoat_(vec2 land) { return vec2(land.x * uHeaded.x - land.y * uHeaded.y, land.x * uHeaded.y + land.y * uHeaded.x); }
  vec2 toLand_(vec2 boat) { return vec2(boat.x * uHeaded.x + boat.y * uHeaded.y, boat.y * uHeaded.x - boat.x * uHeaded.y); }
  vec3 rootOnLand_() { return (modelMatrix * instanceMatrix * vec4(rooted.x, 0.0, rooted.y, 1.0)).xyz; }
  vec3 onPlant_(vec3 moved) { return transpose(mat3(instanceMatrix)) * moved / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); }`
const NEAR_HER = 'root_.x > uLies.x - 8.0 && root_.x < uLies.x + uLies.y + 3.0'
const PADS_PART = /* glsl */`
  {
    vec3 rises_ = rootOnLand_();
    vec2 root_ = toBoat_(rises_.xz);
    if (${NEAR_HER}) {
      float side_ = root_.y < 0.0 ? -1.0 : 1.0, off_ = abs(root_.y) - uLies.z, hand_ = off_ < 0.0 && uLies.z > 0.0 ? -1.0 : 1.0, wide_ = widthsAt_(root_.x).r, edge = edge_(wide_, rooted.z * length(instanceMatrix[0].xyz) + 0.05);
      if (edge > 0.001 && abs(off_) < 1.3 * edge) {
        float share_ = abs(off_) / edge, down_ = 1.0 - smoothstep(0.55, 0.80, share_), under_ = 1.0 - smoothstep(0.30, 0.55, share_);
        vec2 to_ = vec2(root_.x, side_ * (uLies.z + hand_ * edge * mix(pressed_(share_), share_, under_)));
        vec2 moved_ = toLand_(to_ - root_);
        transformed += onPlant_(vec3(moved_.x, -(uLies.w + 0.12) * down_, moved_.y));
      }
    }
  }`
const STEMS_PART = /* glsl */`
  {
    vec3 rises_ = rootOnLand_(), now_ = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    vec2 root_ = toBoat_(rises_.xz);
    if (${NEAR_HER}) {
      vec2 at_ = toBoat_(now_.xz);
      float side_ = root_.y < 0.0 ? -1.0 : 1.0, edge = edge_(widthsAt_(root_.x).g + uLies.z, 0.05), share_ = abs(root_.y) / max(edge, 1e-3), down_ = 1.0 - smoothstep(0.55, 0.85, share_), under_ = 1.0 - smoothstep(0.30, 0.55, share_);
      float bent_ = 1.45 * (1.0 - smoothstep(0.5, 1.15, share_)), tall_ = max(now_.y - rises_.y, 0.0), stands_ = min(now_.y - rises_.y, 0.0);
      vec2 to_ = vec2(at_.x, side_ * edge * mix(pressed_(share_), share_, under_));
      if (share_ >= 1.3) to_.y = root_.y;
      to_.y += (at_.y - root_.y) * cos(bent_) + side_ * tall_ * sin(bent_);
      float hull_ = edge_(widthsAt_(at_.x).g + uLies.z, 0.04);
      to_.y = side_ * mix(max(side_ * to_.y, hull_), side_ * to_.y, down_);
      vec2 moved_ = toLand_(to_ - at_);
      transformed += onPlant_(vec3(moved_.x, stands_ + tall_ * cos(bent_) - (now_.y - rises_.y) - (uLies.w + 0.35) * down_, moved_.y));
    }
  }`

/** a near tree appears over its picture a bough at a time, and the picture goes the same way only once the tree is whole, so that nothing shows through in between */
const HALFWAY = ((NEAR_TREES[0] + NEAR_TREES[1]) / 2).toFixed(1)
const byBough = (place, share) => `{ float bough_ = clumps_(${place}); diffuseColor.a *= clamp((${share} * 1.8 - 0.4 - bough_) / max(fwidth(bough_), 1e-4) + 0.5, 0.0, 1.0); }\nif (diffuseColor.a < 0.02) discard;`
const ARRIVES = byBough('vOwn * 3.0', `min(1.0 - smoothstep(${HALFWAY}, ${NEAR_TREES[1].toFixed(1)}, vAway), vShown)`), LEAVES = byBough('vec3(vAcross * 3.0, 0.5)', `smoothstep(${NEAR_TREES[0].toFixed(1)}, ${HALFWAY}, vAway)`)
const MELTS = byBough('vOwn * 3.0', 'vShown')
const CLUMPS = /* glsl */`
  float lot_(vec3 c) { c = fract(c * vec3(0.1031, 0.1030, 0.0973)); c += dot(c, c.yxz + 33.33); return fract((c.x + c.y) * c.z); }
  float clumps_(vec3 p) {
    vec3 c = floor(p), f = p - c;
    f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(1.0, 0.0);
    return mix(mix(mix(lot_(c), lot_(c + o.xyy), f.x), mix(lot_(c + o.yxy), lot_(c + o.xxy), f.x), f.y), mix(mix(lot_(c + o.yyx), lot_(c + o.xyx), f.x), mix(lot_(c + o.yxx), lot_(c + 1.0), f.x), f.y), f.z);
  }`

/** thin leaves glow when the sun is behind them */
const THROUGH = 'reflectedLight.directDiffuse += max(-dot(geometryNormal, directLight.direction) * 0.75 + 0.18, 0.0) * directLight.color * BRDF_Lambert(material.diffuseColor * vec3(1.25, 1.20, 0.45));'

export function dressed(material, { key, sway = '', declare = '', reached = '', vertex = '', colour = '', leafy = false, fades = false, melts = false, glows = false, rough = '', shine = '' }) {
  material.customProgramCacheKey = () => `swamp ${key}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, wind, passing)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 sway;\nuniform float uTime, uGust;\nvarying vec3 vPlace, vOwn;\nvarying float vAway;\n${fades || melts ? 'attribute float shown;\nvarying float vShown;' : ''}\n${declare}\n${reached && BOAT}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway}\n${reached}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvOwn = position;\n${fades || melts ? 'vShown = shown;' : ''}\nvPlace = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\nvAway = distance((modelMatrix * instanceMatrix[3]).xz, cameraPosition.xz);\n${vertex}`)
    let { fragmentShader } = shader
    fragmentShader = fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uLevel;\nvarying vec3 vPlace, vOwn;\nvarying float vAway;\n${fades || melts ? 'varying float vShown;' : ''}\n${glows ? 'vec3 glow_ = vec3(0.0);' : ''}\n${declare.replace(/attribute[^;]*;/g, '')}\n${NOISE_GLSL}\n${CLUMPS}\n`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${fades ? ARRIVES : melts ? MELTS : ''}`)
    if (leafy) fragmentShader = fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n${THROUGH}`))
    if (glows) fragmentShader = fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow_;')
    if (rough) fragmentShader = fragmentShader.replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${rough};`)
    if (shine) fragmentShader = fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ float shine_ = ${shine}; reflectedLight.directSpecular *= shine_; reflectedLight.indirectSpecular *= shine_; }`)
    shader.fragmentShader = fragmentShader
  }
  return material
}

const KEEPS_ITS_COVER = /* glsl */`
  { vec2 texels_ = vMapUv * vec2(textureSize(map, 0)); diffuseColor.a *= 1.0 + 0.20 * max(0.5 * log2(max(dot(dFdx(texels_), dFdx(texels_)), dot(dFdy(texels_), dFdy(texels_)))), 0.0); }`
/** the edges between the plates that drying mud shrinks into */
const CRACKS = /* glsl */`
  float cracks_at_(vec2 p) {
    vec2 cell = floor(p), f = p - cell;
    float first = 9.0, second = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 q = cell + vec2(i, j), lies = fract(sin(vec2(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3)))) * 43758.5453);
      float far = distance(vec2(i, j) + 0.15 + 0.7 * lies, f);
      if (far < first) { second = first; first = far; } else second = min(second, far);
    }
    return 1.0 - smoothstep(0.015, 0.075, second - first);
  }`
const INSIDE = 'diffuseColor.rgb *= 0.42 + 0.58 * smoothstep(0.3, 3.4, length(vOwn.xz) + 0.12 * max(vOwn.y - 9.0, 0.0));'

const STAINED = /* glsl */`
  float wet_ = 0.0;
  {
    float fibres_ = texture2D(map, vMapUv * vec2(3.0, 2.3) + 0.37).g, rough_ = texture2D(map, vMapUv * vec2(1.0, 0.31) + 0.11).g;
    diffuseColor.rgb *= clamp(0.35 + 3.4 * fibres_, 0.45, 1.5) * clamp(0.55 + 2.6 * rough_, 0.6, 1.35);
    float y_ = vPlace.y, marked_ = y_ + uLevel, line_ = 0.62 + 0.10 * sin(vPlace.x * 3.0) + 0.05 * sin(vPlace.z * 11.0), patchy_ = smooth_(vec2(vMapUv.x * 9.0, vMapUv.y * 5.0));
    vec3 pale_ = vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.22, 1.15, 1.02);
    diffuseColor.rgb = mix(diffuseColor.rgb, pale_, 0.55 * (1.0 - smoothstep(line_, line_ + 0.25, marked_)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.018) * (0.5 + patchy_), 0.62 * smoothstep(0.52, 0.86, patchy_ * 0.75 + 0.30 * smooth_(vPlace.xz * 4.0 + marked_) + 0.16 * exp(-abs(marked_ - 0.30) * 2.2) - 0.03 * marked_));
    diffuseColor.rgb *= mix(0.30, 1.0, smoothstep(0.02, 0.16 + 0.08 * patchy_, y_));
    float runs_ = smooth_(vec2(vMapUv.x * 31.0, vMapUv.y * 1.3)), slime_ = 1.0 - smoothstep(0.75, 1.0, y_ / (0.10 + 0.62 * runs_ * runs_ + 0.12 * patchy_));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.034, 0.008), vec3(0.095, 0.110, 0.018), patchy_ * runs_ + 0.25 * fibres_), 0.88 * slime_);
    wet_ = max(wet_, slime_);
  }`

export function skins({ sprays, leaves, moss, fern, bark, slopes, ground }) {
  const wooden = { map: bark, normalMap: slopes, normalScale: new THREE.Vector2(2.2, 2.2), roughness: 0.93, side: THREE.DoubleSide }, leafy = map => ({ map, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62 })
  return {
    wood: dressed(new THREE.MeshStandardMaterial({ ...wooden, alphaToCoverage: true }), { key: 'wood', sway: TREE_SWAY, colour: STAINED, fades: true, rough: 'mix(0.93, 0.20, wet_)' }),
    timber: dressed(new THREE.MeshStandardMaterial(wooden), { key: 'timber', colour: STAINED, rough: 'mix(mix(0.35, 0.93, smoothstep(0.02, 0.14, vPlace.y)), 0.20, wet_)' }),
    cypress: dressed(new THREE.MeshStandardMaterial({ ...leafy(sprays), color: 0xf4ffe0 }), { key: 'leaves', sway: TREE_SWAY + FLUTTER, colour: KEEPS_ITS_COVER + INSIDE, leafy: true, fades: true }),
    broad: dressed(new THREE.MeshStandardMaterial(leafy(leaves)), { key: 'leaves', sway: TREE_SWAY + FLUTTER, colour: KEEPS_ITS_COVER + INSIDE, leafy: true, fades: true }),
    moss: dressed(new THREE.MeshStandardMaterial({ ...leafy(moss), alphaTest: 0.34, roughness: 1 }), { key: 'moss', sway: TREE_SWAY + HANGS, colour: KEEPS_ITS_COVER, leafy: true, fades: true }),
    fern: dressed(new THREE.MeshStandardMaterial(leafy(fern)), { key: 'fern', sway: BLADES, colour: `${KEEPS_ITS_COVER}diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.0, 0.45, vOwn.y);`, leafy: true }),
    reeds: dressed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 }), {
      key: 'reeds', sway: BLADES, reached: STEMS_PART, leafy: true, declare: 'varying vec2 vBlade;', vertex: 'vBlade = uv;',
      colour: /* glsl */`
        {
          float tone_ = fract(vBlade.x * 7.31 + smooth_(vPlace.xz * 0.35)), up_ = vBlade.y;
          vec3 green_ = mix(vec3(0.085, 0.150, 0.028), vec3(0.200, 0.255, 0.060), tone_), straw_ = vec3(0.36, 0.27, 0.12);
          diffuseColor.rgb = mix(green_, straw_, smoothstep(0.62, 1.0, up_ + 0.35 * tone_ - 0.12) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, straw_ * 0.8, step(0.80, tone_) * 0.8);
          diffuseColor.rgb = mix(vec3(0.085, 0.060, 0.028), diffuseColor.rgb, smoothstep(0.05, 0.42, up_));
          diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.0, 0.7, vOwn.y);
          if (vBlade.x > 2.5) diffuseColor.rgb = vec3(0.115, 0.048, 0.018) * (0.75 + 0.5 * hash_(floor(vOwn.xy * 900.0)));
        }`,
    }),
    lilies: dressed(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.34 }), {
      key: 'lilies', reached: PADS_PART, declare: 'varying vec2 vPad;\nvarying float vSpoke;', vertex: 'vPad = uv; vSpoke = sway.y;', leafy: true,
      colour: /* glsl */`
        {
          float tone_ = fract(vPad.x * 5.7), veins_ = pow(abs(cos(vSpoke * 31.4159)), 14.0) * smoothstep(0.05, 0.3, vPad.y), spots_ = smooth_(vPlace.xz * 60.0) * 0.6 + smooth_(vPlace.xz * 19.0) * 0.4;
          vec3 pad_ = mix(vec3(0.072, 0.118, 0.030), vec3(0.150, 0.185, 0.050), tone_) * (0.85 + 0.3 * spots_);
          pad_ = mix(pad_, pad_ * 1.7 + vec3(0.02, 0.02, 0.0), 0.45 * veins_);
          pad_ = mix(pad_, vec3(0.20, 0.090, 0.030), 0.8 * smoothstep(0.80, 0.98, spots_ * 0.7 + 0.42 * smoothstep(0.55, 1.0, vPad.y) * smooth_(vPlace.xz * 7.0) + 0.30 * step(0.86, tone_)));
          diffuseColor.rgb = vPad.x > 4.5 ? mix(vec3(0.86, 0.62, 0.10), vec3(0.88, 0.86, 0.82), smoothstep(0.18, 0.36, vPad.y)) : pad_;
        }`,
    }),
    ground: dressed(new THREE.MeshStandardMaterial({ map: ground, bumpMap: ground, bumpScale: 2.2, roughness: 0.95 }), {
      key: 'ground', rough: 'mix(mix(mix(0.22, 0.95, smoothstep(0.03, 0.20, vPlace.y)), 0.24 + 0.30 * sludgy_, mud_), mix(0.58, 1.0, dried_), bared_)', shine: 'mix(1.0, mix(0.30, 0.05, dried_), bared_)',
      declare: CRACKS,
      colour: /* glsl */`
        float mud_ = 0.0, sludgy_ = 0.0, bared_ = 0.0, dried_ = 0.0;
        {
          vec3 wider_ = texture2D(map, vMapUv * 0.37 + 0.31).rgb;
          diffuseColor.rgb = diffuseColor.rgb * 0.62 + wider_ * 0.45;
          vec2 land_ = vOwn.xz;
          float mossy_ = smoothstep(0.50, 0.66, cloudy_(land_ * 0.55) + 0.10 * smooth_(land_ * 9.0)), grass_ = smooth_(land_ * vec2(38.0, 41.0)) * 0.6 + smooth_(land_ * 90.0) * 0.4;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.050, 0.010), vec3(0.120, 0.165, 0.030), grass_), 0.85 * mossy_ * smoothstep(0.06, 0.20, vPlace.y + uLevel));
          diffuseColor.rgb *= mix(0.32, 1.0, smoothstep(0.02, 0.24, vPlace.y));
          sludgy_ = smooth_(land_ * 1.7) * 0.5 + smooth_(land_ * 6.1) * 0.3 + smooth_(land_ * 23.0) * 0.2;
          mud_ = 1.0 - smoothstep(-0.42, -0.10, vPlace.y + uLevel + 0.25 * (sludgy_ - 0.5));
          vec3 ooze_ = mix(vec3(0.026, 0.020, 0.012), vec3(0.088, 0.066, 0.040), sludgy_);
          ooze_ = mix(ooze_, vec3(0.060, 0.068, 0.014), 0.75 * smoothstep(0.52, 0.70, cloudy_(land_ * 0.45 + 30.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(ooze_, diffuseColor.rgb, 0.55 * smoothstep(0.62, 0.80, smooth_(land_ * 2.6 + 9.0))), mud_);
          bared_ = smoothstep(0.02, -0.12, vPlace.y + uLevel - 0.10 * sludgy_) * smoothstep(-0.06, 0.0, vPlace.y) * smoothstep(0.0, -0.2, uLevel);
          if (bared_ > 0.0) {
            dried_ = smoothstep(0.10, 0.50, vPlace.y + 0.22 * (sludgy_ - 0.5));
            float near_ = 1.0 - smoothstep(0.02, 0.10, fwidth(land_.x) + fwidth(land_.y)), cracks_ = max(cracks_at_(land_ * 2.3 + 0.25 * sludgy_), 0.6 * cracks_at_(land_ * 6.1 + 7.0)) * near_ * dried_;
            vec3 silt_ = mix(vec3(0.074, 0.056, 0.035), vec3(0.128, 0.101, 0.066), sludgy_) * (0.75 + 0.5 * smooth_(land_ * 47.0));
            silt_ = mix(silt_, vec3(0.078, 0.082, 0.032), 0.55 * smoothstep(0.50, 0.68, cloudy_(land_ * 0.45 + 30.0)));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.034, 0.026, 0.016) * (0.7 + 0.6 * sludgy_), silt_, dried_) * (1.0 - 0.72 * cracks_), bared_);
          }
        }`,
    }),
  }
}

const CELLS = 8, CELL = [256, 512], SUNK = 0.6
const BAKE_VERTEX = /* glsl */`
  varying vec2 vAt;
  varying vec3 vFacing, vOwn;
  void main() { vAt = uv; vOwn = position; vFacing = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const bakeWith = (map, cut, shaded, facing) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { map: { value: map } }, vertexShader: BAKE_VERTEX,
  fragmentShader: `uniform sampler2D map;\nvarying vec2 vAt;\nvarying vec3 vFacing, vOwn;\nvoid main() { vec4 diffuseColor = texture2D(map, vAt); if (diffuseColor.a < ${cut.toFixed(2)}) discard;\n${shaded ? INSIDE : ''}\ngl_FragColor = ${facing ? 'vec4(normalize(vFacing) * 0.5 + 0.5, 1.0)' : 'vec4(sqrt(diffuseColor.rgb), 1.0)'}; }`,
})

/** pictures of every tree from eight sides, to stand in for it far away */
export function pictureTrees(renderer, kinds, maps) {
  const target = () => new THREE.WebGLRenderTarget(CELLS * CELL[0], kinds.length * CELL[1], { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 })
  const one = new THREE.WebGLRenderTarget(...CELL, { samples: 4, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), print = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { map: { value: one.texture } }, vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D map; varying vec2 vAt; void main() { gl_FragColor = texture2D(map, vAt); }' })), press = new THREE.Scene().add(print)
  print.frustumCulled = false
  const sheets = [target(), target()], scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear
  renderer.autoClear = false
  sheets.forEach((sheet, facing) => {
    renderer.setClearColor(facing ? 0x80ff80 : 0x5a6a38, 0)
    const looks = { wood: bakeWith(maps.bark, 0, false, facing), cypress: bakeWith(maps.sprays, 0.20, true, facing), broad: bakeWith(maps.leaves, 0.20, true, facing), moss: bakeWith(maps.moss, 0.3, false, facing) }
    kinds.forEach((tree, row) => {
      const parts = [['wood', tree.wood], [tree.broad ? 'broad' : 'cypress', tree.leaves], ['moss', tree.moss]].filter(([, shape]) => shape).map(([name, shape]) => new THREE.Mesh(shape, looks[name]))
      scene.add(...parts)
      for (let k = 0; k < CELLS; k++) {
        const a = 2 * Math.PI * k / CELLS
        Object.assign(eye, { left: -tree.wide, right: tree.wide, bottom: -SUNK, top: tree.tall + 1.5, near: 0, far: 100 })
        eye.position.set(50 * Math.cos(a), 0, 50 * Math.sin(a))
        eye.lookAt(0, 0, 0)
        eye.updateProjectionMatrix()
        renderer.setRenderTarget(one)
        renderer.clear()
        renderer.render(scene, eye)
        sheet.viewport.set(k * CELL[0], row * CELL[1], ...CELL)
        sheet.texture.generateMipmaps = row === kinds.length - 1 && k === CELLS - 1
        renderer.setRenderTarget(sheet)
        renderer.render(press, eye)
      }
      scene.remove(...parts)
    })
    sheet.viewport.set(0, 0, sheet.width, sheet.height)
  })
  one.dispose()
  renderer.setRenderTarget(null)
  renderer.setClearColor(clear, alpha)
  renderer.autoClear = auto

  const material = new THREE.MeshStandardMaterial({ map: sheets[0].texture, roughness: 0.9, alphaToCoverage: true, alphaTest: 0.4, side: THREE.DoubleSide })
  material.customProgramCacheKey = () => 'swamp far tree'
  material.onBeforeCompile = shader => {
    shader.uniforms.uFacing = { value: sheets[1].texture }
    shader.uniforms.uSizes = { value: kinds.map(tree => new THREE.Vector2(tree.wide, tree.tall + 1.5 + SUNK)) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 tree;\nuniform vec2 uSizes[${kinds.length}];\nvarying vec2 vCell;\nvarying float vAway, vHigh, vTone;\nvarying vec3 vRight, vToward;\nvarying vec2 vAcross;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        vec3 root_ = (modelMatrix * instanceMatrix[3]).xyz;
        vec2 size_ = uSizes[int(tree.y + 0.5)] * tree.z, to_ = cameraPosition.xz - root_.xz;
        vToward = normalize(vec3(to_.x, 0.0, to_.y));
        vRight = vec3(vToward.z, 0.0, -vToward.x);
        float side_ = mod(floor((atan(to_.y, to_.x) + tree.x) / 6.2831853 * ${CELLS}.0 + 0.5), ${CELLS}.0);
        vCell = vec2((side_ + mix(0.004, 0.996, uv.x)) / ${CELLS}.0, (tree.y + mix(0.002, 0.998, uv.y)) / ${kinds.length}.0);
        vAway = length(to_);
        vAcross = position.xy * size_;
        vHigh = uv.y;
        vTone = tree.w;
        vec3 objectNormal = vToward;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vRight * position.x * size_.x + vec3(0.0, position.y * size_.y - ${SUNK} * tree.z, 0.0);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uFacing;\nvarying vec2 vCell;\nvarying float vAway, vHigh, vTone;\nvarying vec3 vRight, vToward;\nvarying vec2 vAcross;\n${CLUMPS}\n`)
      .replace('#include <map_fragment>', /* glsl */`
        vec4 seen_ = texture2D(map, vCell);
        vec2 texels_ = vCell * vec2(textureSize(map, 0));
        seen_.a *= 1.0 + 0.24 * max(0.5 * log2(max(dot(dFdx(texels_), dFdx(texels_)), dot(dFdy(texels_), dFdy(texels_)))), 0.0);
        diffuseColor = vec4(seen_.rgb * seen_.rgb * mix(0.22, 1.0, smoothstep(0.02, 0.75, vHigh)) * mix(vec3(0.82, 0.86, 0.80), vec3(1.16, 1.08, 0.94), vTone), seen_.a);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 1.32, 0.95), smoothstep(1.02, 1.30, seen_.g / max(max(seen_.r, seen_.b), 0.01)));`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${LEAVES}`)
      .replace('#include <normal_fragment_begin>', /* glsl */`
        float faceDirection = 1.0;
        vec3 baked_ = texture2D(uFacing, vCell).xyz * 2.0 - 1.0, normal = normalize(mat3(viewMatrix) * (vRight * baked_.x + vec3(0.0, baked_.y, 0.0) + vToward * baked_.z)), nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `reflectedLight.directDiffuse += (irradiance * BRDF_Lambert( material.diffuseColor ));\n${THROUGH.replace('0.75 + 0.18', '0.45 + 0.10')}`))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= mix(0.12, 0.85, smoothstep(0.20, 0.80, vHigh));')
  }
  return material
}
