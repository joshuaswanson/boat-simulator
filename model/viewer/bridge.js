import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createScreens } from './bridge-screens.js'
import { flash, squall, weather } from './sea.js'
import { createWipers } from './wipers.js'

const REPEATS = 128, BRIGHTEST = 0.5
const HUB = new THREE.Vector3(-1.725, 1.05, -2.1), COLUMN = new THREE.Vector3(-0.62, 0.78, 0).normalize()
const FINISH = {
  wall: ['paint', 0x9da59f, 0.95], cream: ['paint', 0xc9c6b6, 0.95], grey: ['paint', 0x737b7e, 0.85], dark: ['paint', 0x3b3f42, 1], white: ['paint', 0xd6d5cf, 0.6], red: ['paint', 0x8a1a12, 0.8], yellow: ['paint', 0xb98a1c, 0.9], orange: ['paint', 0xb1520f, 0.9], green: ['plastic', 0x23563c, 1.2],
  ceiling: ['perforated', 0x55585a, 1.1], acoustic: ['perforated', 0xb9bbb2, 1.1], floor: ['floor', 0xffffff, 0.9], rubber: ['rubber', 0x34363a, 1], plastic: ['plastic', 0x3a3b3e, 0.95], wheel: ['plastic', 0x2c2d2f, 0.8], bone: ['plastic', 0xbfb59b, 0.9],
  leather: ['leather', 0x33435a, 1], steel: ['metal', 0xb4b5b2, 1, 1], brass: ['metal', 0xb08d4b, 1, 1], glass: [null, 0x0b0d0e, 0.08], decal: ['decals', 0xffffff, 0.55],
  lamp: [null, 0xe9ebe6, 0.5, 0, 0xfff4e2], litGreen: [null, 0x1f7a3a, 0.35, 0, 0x0c5a22], litRed: [null, 0x9c1d12, 0.35, 0, 0x5a0a04], litAmber: [null, 0xb8741a, 0.35, 0, 0x5c3204],
}
const FINE = new Set(['steel', 'plastic', 'bone', 'decal', 'brass', 'glass', 'rubber', 'litGreen', 'litRed', 'litAmber', 'red', 'white', 'yellow', 'orange', 'wheel', 'leather'])

const HEAD = /* glsl */`
  uniform sampler2D uDay, uLamps;
  uniform vec3 uDaylight, uLamplight;
  uniform mat4 uToRoom;
  uniform float uGlow;
  varying vec2 vLight;
  varying vec3 vRoom;
  float between(float v, float a, float b, float soft) { return smoothstep(a - soft, a + soft, v) * (1.0 - smoothstep(b - soft, b + soft, v)); }
  float panes(float u, float pitch, float wide, float count, float soft) {
    float k = clamp(floor(u / pitch), 0.0, count - 1.0), off = abs(u - (k + 0.5) * pitch);
    return 1.0 - smoothstep(wide * 0.5 - soft, wide * 0.5 + soft, off);
  }
  float throughGlass(vec3 from, vec3 way, float blur, out vec3 hit, out float lamp) {
    vec3 low = vec3(-6.94, 0.0, -5.17), high = vec3(-0.13, 2.6, 5.17), far = max((low - from) / way, (high - from) / way);
    float reach = min(far.x, min(far.y, far.z));
    hit = from + way * reach;
    float soft = 0.012 + blur * reach, tall = between(hit.y, 1.14, 2.30, soft);
    lamp = 0.0;
    if (reach == far.y) {
      if (way.y > 0.0) for (int i = 0; i < 3; i++) for (int j = 0; j < 2; j++) {
        vec2 off = abs(hit.xz - vec2(j == 0 ? -4.5 : -1.5, 5.3 - (float(i) * 3.0 + 2.5) * 0.963636));
        lamp += (1.0 - smoothstep(0.33 - soft, 0.33 + soft, off.x)) * (1.0 - smoothstep(0.115 - soft, 0.115 + soft, off.y));
      }
      return 0.0;
    }
    if (reach == far.x) return way.x > 0.0 ? tall * panes(hit.z + 4.8, 1.371429, 1.18, 7.0, soft) : 0.0;
    return tall * (way.z < 0.0 ? panes(-0.4 - hit.x, 1.466667, 1.28, 4.0, soft) : panes(-0.4 - hit.x, 1.5, 1.31, 4.0, soft));
  }`

const LIGHTING = /* glsl */`
  float day = texture2D(uDay, vLight).r, lamps = texture2D(uLamps, vLight).r;
  vec3 falling = uDaylight * day * day * day + uLamplight * lamps * lamps * lamps;
  reflectedLight.indirectDiffuse += falling * material.diffuseColor;
  vec3 facing = normalize(mat3(uToRoom) * inverseTransformDirection(normal, viewMatrix)), looking = normalize(mat3(uToRoom) * inverseTransformDirection(-geometryViewDir, viewMatrix));
  vec3 hit, bounced = reflect(looking, facing) + 1e-5;
  float lamp, blur = 0.75 * material.roughness * material.roughness, seen = throughGlass(vRoom + facing * 0.01, bounced, blur, hit, lamp);
  float hidden = smoothstep(0.0, 0.10, day), level = dot(falling, vec3(0.333));
  vec3 outside = getIBLRadiance(geometryViewDir, normal, material.roughness) * uGlass;
  vec3 room = (uDaylight * 0.012 + uLamplight * 0.012) * mix(0.35, 1.0, smoothstep(0.2, 1.6, hit.y)) * mix(vec3(0.55, 0.62, 0.72), vec3(1.0), step(0.3, hit.y));
  vec3 mirrored = mix(room, outside, seen) + vec3(1.7, 1.6, 1.45) * lamp;
  mirrored *= mix(clamp(level * 6.0, 0.0, 1.0), 1.0, 0.25 + 0.35 * metalnessFactor) * mix(hidden, 1.0, 0.5 * metalnessFactor);
  vec2 fab = DFGApprox(normal, geometryViewDir, material.roughness);
  reflectedLight.indirectSpecular += mirrored * (material.specularColor * fab.x + material.specularF90 * fab.y);`

function finish(name, textures, shared, screens) {
  const screen = screens[name], [skin, colour, rough, metal = 0, glow = 0] = screen ? [null, 0x050606, 0.14] : FINISH[name], tiled = skin && skin !== 'decals'
  const material = new THREE.MeshStandardMaterial({ color: colour, roughness: rough, metalness: metal, map: skin ? textures[tiled ? `${skin}-colour` : skin] : null, normalMap: tiled ? textures[`${skin}-relief`] : null, emissive: screen ? 0xffffff : glow, emissiveMap: screen ?? null })
  const own = { uGlow: { value: screen ? 1 : 0 } }
  material.fog = false
  material.name = name
  material.customProgramCacheKey = () => `bridge${tiled ? 1 : 0}${skin === 'paint' ? 'p' : ''}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, own)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nuniform mat4 uToRoom;\nvarying vec2 vLight;\nvarying vec3 vRoom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = uv1;\nvRoom = (uToRoom * modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGlass;\n${HEAD}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${tiled ? '\nfloat broad = texture2D(map, vMapUv * 0.137).g, broader = texture2D(map, vMapUv.yx * 0.031 + 0.37).g;\ndiffuseColor.rgb *= 0.80 + 0.13 * broad + 0.10 * broader;' : ''}`)
      .replace('#include <normal_fragment_maps>', tiled ? `vec3 mapN = vec3((texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * ${skin === 'paint' ? '0.55' : '1.0'}, 0.0);\nmapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));\nnormal = normalize(tbn * mapN);` : '')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness${tiled ? ' * (0.35 + 1.1 * texture2D(normalMap, vNormalMapUv).b)' : ''};`)
      .replace('#include <lights_fragment_begin>', 'vec3 geometryPosition = -vViewPosition, geometryNormal = normal, geometryViewDir = normalize(vViewPosition);')
      .replace('#include <lights_fragment_maps>', LIGHTING)
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n  totalEmissiveRadiance *= texture2D(emissiveMap, vEmissiveMapUv).rgb * 0.55;\n#else\n  totalEmissiveRadiance *= 1.6;\n#endif')
  }
  return material
}

export async function loadBridge(renderer) {
  const loader = new THREE.TextureLoader().setPath('bridge/'), textures = {}
  const fetchTexture = async (name, { colour = false, tiled = false, single = false } = {}) => {
    const map = await loader.loadAsync(`${name}.webp`)
    Object.assign(map, { flipY: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace })
    if (tiled) {
      map.wrapS = map.wrapT = THREE.RepeatWrapping
      map.repeat.setScalar(REPEATS)
    }
    if (single) map.format = THREE.RedFormat
    textures[name] = map
  }
  const skins = new Set(Object.values(FINISH).map(([skin]) => skin).filter(skin => skin && skin !== 'decals'))
  const [{ scene: model }] = await Promise.all([
    new GLTFLoader().setPath('bridge/').setMeshoptDecoder(MeshoptDecoder).loadAsync('bridge.glb'),
    ...[...skins].flatMap(skin => [fetchTexture(`${skin}-colour`, { colour: true, tiled: true }), fetchTexture(`${skin}-relief`, { tiled: true })]),
    fetchTexture('decals', { colour: true }), fetchTexture('day', { single: true }), fetchTexture('lamps', { single: true }),
  ])
  const screens = createScreens(), shared = { uDay: { value: textures.day }, uLamps: { value: textures.lamps }, uDaylight: { value: new THREE.Vector3() }, uLamplight: { value: new THREE.Vector3() }, uToRoom: { value: new THREE.Matrix4() }, uGlass: { value: 1 } }
  const wipers = createWipers()
  const fine = [], wheel = model.getObjectByName('wheel'), turned = new THREE.Matrix4()
  wheel.updateMatrix()
  wheel.matrixAutoUpdate = false
  const offHub = wheel.matrix.clone().premultiply(new THREE.Matrix4().makeTranslation(HUB.clone().negate()))
  model.traverse(part => {
    if (!part.isMesh) return
    const name = part.material.name
    part.material = finish(name, textures, shared, screens.maps)
    part.frustumCulled = false
    if (FINE.has(name)) fine.push(part)
  })
  for (const map of [...Object.values(textures), ...Object.values(screens.maps)]) renderer.initTexture(map)
  const room = new THREE.Group()
  room.add(model, ...wipers.arms)
  return {
    room,
    show(aboard) {
      for (const part of fine) part.visible = aboard
    },
    work(t, ship, gloom) {
      const { fair } = weather, lightning = flash.value.z
      shared.uToRoom.value.copy(room.matrixWorld).invert()
      shared.uDaylight.value.set(0.92 + 0.1 * fair, 1.0 + 0.06 * fair, 1.06 + 0.06 * fair).multiplyScalar(BRIGHTEST * (38 + 24 * fair) * (1 - 0.3 * squall.value) + 40 * lightning)
      shared.uLamplight.value.set(1.0, 0.95, 0.86).multiplyScalar(BRIGHTEST * (13 + 12 * gloom))
      shared.uGlass.value = 0.55
      wheel.matrix.copy(offHub).premultiply(turned.makeRotationAxis(COLUMN, ship.rudder * 1.9)).premultiply(turned.makeTranslation(HUB))
      screens.draw(t, ship)
      wipers.sweep(t)
    },
  }
}
