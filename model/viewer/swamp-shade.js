import * as THREE from 'three'
import { TILE, level, trees } from './swamp-land.js'
import { SUNWARD } from './swamp-sky.js'

/** half the width of the ground that has sharp shadows, how far those reach from its middle, and where they start to give way to the canopy's */
export const SHADED = 46
const SHARP = [32, 39], HIGHEST = 34, LOWEST = -6, CANOPY = 2048, OWN_LEAVES = 0.35, WIDEST = 6
const LONG = SHADED / 2, LOW = Math.hypot(SUNWARD.x, SUNWARD.z), leansX = SUNWARD.x / SUNWARD.y, leansZ = SUNWARD.z / SUNWARD.y, lean = LOW / SUNWARD.y, uphillX = SUNWARD.x / LOW, uphillZ = SUNWARD.z / LOW
const onGround = 2 * LONG / SUNWARD.y, clearOf = (OWN_LEAVES / (HIGHEST - LOWEST)).toFixed(5)

/** how far from the middle of the sharp shadows the shadow falls, given its place in their map: 0 where only they count, 1 where only the canopy's do */
export const BEYOND = /* glsl */`
  float beyond_(vec2 at) { return smoothstep(${SHARP[0].toFixed(1)}, ${SHARP[1].toFixed(1)}, length((at - 0.5) * vec2(${(2 * SHADED).toFixed(1)}, ${onGround.toFixed(3)}))); }`

function swap(chunk, ...pairs) {
  for (const [from, to] of pairs) {
    if (!THREE.ShaderChunk[chunk].includes(from)) throw new Error(`${chunk} has no ${from}`)
    THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replaceAll(from, to)
  }
}

/** leaves high overhead cast blurred shadows, since the sun is not a point: a round average about three texels wide each way */
export function softenShadows() {
  const whole = THREE.ShaderChunk.shadowmap_pars_fragment, start = whole.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), end = whole.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', start)
  THREE.ShaderChunk.shadowmap_pars_fragment = `${whole.slice(0, start)}#if defined( SHADOWMAP_TYPE_PCF )
    vec2 texel_ = 1.0 / shadowMapSize, spot_ = shadowCoord.xy * shadowMapSize - 0.5, corner_ = floor(spot_);
    float whole_ = 0.0;
    shadow = 0.0;
    for (int j = -2; j <= 3; j++) for (int i = -2; i <= 3; i++) {
      vec2 at_ = corner_ + vec2(i, j), off_ = at_ - spot_;
      float share_ = max(1.0 - dot(off_, off_) / 9.0, 0.0);
      shadow += share_ * texture2DCompare(shadowMap, (at_ + 0.5) * texel_, shadowCoord.z);
      whole_ += share_;
    }
    shadow /= whole_;
  ${whole.slice(end)}`
}

/** The first light's shadows are sharp and drawn anew each time. The second light gives none: it only brings the canopy's shadows to every material. */
export function shadeByCanopy() {
  swap('shadowmap_pars_fragment', ['unpackRGBAToDepth( texture2D( depths, uv ) )', 'texture2D( depths, uv ).r'])
  THREE.ShaderChunk.shadowmap_pars_fragment += /* glsl */`
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    ${BEYOND}
    float canopy_(sampler2D canopy, vec3 at) {
      vec2 spot = at.xy * ${CANOPY}.0 - 0.5, corner = floor(spot);
      float lit = 0.0, whole = 0.0;
      for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
        vec2 texel = corner + vec2(i, j), off = texel - spot;
        float share = max(1.0 - dot(off, off) / 4.0, 0.0);
        lit += share * step(at.z - ${clearOf}, texture2D(canopy, (texel + 0.5) / ${CANOPY}.0).r);
        whole += share;
      }
      return lit / whole;
    }
    float sunlight_() {
      float beyond = beyond_(vDirectionalShadowCoord[0].xy), lit = 1.0;
      DirectionalLightShadow sharp = directionalLightShadows[0];
      if (beyond < 1.0) lit = getShadow(directionalShadowMap[0], sharp.shadowMapSize, sharp.shadowIntensity, sharp.shadowBias, sharp.shadowRadius, vDirectionalShadowCoord[0]);
      if (beyond > 0.0) lit = mix(lit, canopy_(directionalShadowMap[1], vDirectionalShadowCoord[1].xyz), beyond);
      return lit;
    }
    #endif`
  const whole = THREE.ShaderChunk.lights_fragment_begin, start = whole.indexOf('directionalLight = directionalLights[ i ];'), end = whole.indexOf('#pragma unroll_loop_end', start), one = whole.slice(start, end)
  const lit = one.replace(/getShadow\([^;]*\) : 1\.0/, 'sunlight_() : 1.0')
  if (lit === one) throw new Error('the lights are not where they were')
  THREE.ShaderChunk.lights_fragment_begin = `${whole.slice(0, start)}\n#if UNROLLED_LOOP_INDEX != 1\n${lit.slice(0, lit.lastIndexOf('}'))}\n#endif\n}\n${whole.slice(end)}`
}

/** a picture of nothing but depth */
function depthOnly(renderer, width, height) {
  const target = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), gl = renderer.getContext(), [colour] = target.textures
  const depth = target.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedShortType)
  renderer.initRenderTarget(target)
  renderer.setRenderTarget(target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
  gl.deleteTexture(renderer.properties.get(colour).__webglTexture)
  renderer.setRenderTarget(null)
  Object.defineProperty(target, 'texture', { value: depth })
  return target
}

/** the shadow of the whole forest, laid down along the sunlight onto the level of the water: it repeats with the land, and is drawn again only when a tree has come down */
function drawCanopy(renderer, kinds, casts, target) {
  const scene = new THREE.Scene(), eye = new THREE.Camera(), place = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  const crosses = (from, slides, wide) => Math.max(from, from - slides) + wide > 0 && Math.min(from, from - slides) - wide < TILE
  const stands = kinds.map(() => [])
  for (const { x, y, z, kind, size, turn: a, felled } of trees) if (!felled) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const tall = kinds[kind].tall * size + y, wide = WIDEST * size
    if (crosses(x + i * TILE, leansX * tall, wide) && crosses(z + j * TILE, leansZ * tall, wide)) stands[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x + i * TILE, y, z + j * TILE), turn.setFromAxisAngle(up, a), new THREE.Vector3().setScalar(size)))
  }
  const own = []
  stands.forEach((list, kind) => {
    for (const { geometry, material } of casts[kind]) {
      geometry.setDrawRange(0, Infinity)
      const mesh = new THREE.InstancedMesh(geometry, material, list.length)
      list.forEach((matrix, k) => mesh.setMatrixAt(k, matrix))
      mesh.frustumCulled = false
      scene.add(mesh)
      own.push(mesh)
    }
  })
  eye.projectionMatrix.copy(place.makeTranslation(-1, -1, -1).scale(new THREE.Vector3(2, 2, 2))).multiply(ontoCanopy(new THREE.Matrix4(), 0, 0, 0))
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.render(scene, eye)
  renderer.setRenderTarget(null)
  for (const mesh of own) mesh.dispose()
}

/** from the scene, with the boat at a place on the land and the water at a height, to the canopy's map */
function ontoCanopy(matrix, x, z, high) {
  const deep = 1 / (HIGHEST - LOWEST)
  return matrix.set(1 / TILE, -leansX / TILE, 0, (x - leansX * high) / TILE, 0, -leansZ / TILE, 1 / TILE, (z - leansZ * high) / TILE, 0, -deep, 0, (HIGHEST - high) * deep, 0, 0, 0, 1)
}

/** `casts` are the parts of every kind of tree that keep the sun off, each with its geometry and material */
export function createShade({ renderer, sun, kinds, casts, fine }) {
  const canopyMap = depthOnly(renderer, CANOPY, CANOPY), redraw = () => drawCanopy(renderer, kinds, casts, canopyMap)
  canopyMap.depthTexture.wrapS = canopyMap.depthTexture.wrapT = THREE.RepeatWrapping
  canopyMap.depthTexture.needsUpdate = true
  redraw()
  const { shadow } = sun, canopy = new THREE.DirectionalLight(0xffffff, 0), middle = new THREE.Vector2(), texel = 2 * SHADED / fine
  sun.castShadow = canopy.castShadow = true
  shadow.mapSize.set(fine, fine / 2)
  Object.assign(shadow.camera, { left: -SHADED, right: SHADED, top: LONG, bottom: -LONG, near: 1, far: 190 }).updateProjectionMatrix()
  Object.assign(shadow, { bias: -0.00018, normalBias: 0.03, radius: 2.5, map: depthOnly(renderer, fine, fine / 2) })
  Object.assign(canopy.shadow, { autoUpdate: false, needsUpdate: false, map: canopyMap })
  const side = new THREE.Vector3(0, 1, 0).cross(SUNWARD).normalize(), over = new THREE.Vector3().crossVectors(SUNWARD, side), at = new THREE.Vector3(), wrapped = v => (v % TILE + TILE) % TILE
  return {
    canopy, middle, redraw, reach: SHARP[1] + 1.2 * 25 * lean + WIDEST,
    /** the sun's shadows are laid out on the land rather than about the boat, so that they do not shimmer as she moves */
    aim(here, ahead) {
      const high = 5
      at.set(here.x + ahead.x, high, here.y + ahead.y)
      const a = at.dot(side), b = at.dot(over)
      at.addScaledVector(side, Math.round(a / texel) * texel - a).addScaledVector(over, Math.round(b / texel) * texel - b)
      sun.target.position.set(at.x - here.x, at.y, at.z - here.y)
      sun.position.copy(SUNWARD).multiplyScalar(95).add(sun.target.position)
      ontoCanopy(canopy.shadow.matrix, wrapped(here.x), wrapped(here.y), level.value)
    },
    /** where on the land the middle of the sharp shadows lies */
    centre(here, ahead) { middle.set(here.x + ahead.x - 5 * leansX, here.y + ahead.y - 5 * leansZ) },
    /** whether something so tall and wide, this far from that middle, throws its shadow among the sharp ones */
    reaches(dx, dz, tall, wide) {
      const along = dx * uphillX + dz * uphillZ, across = dx * uphillZ - dz * uphillX
      return Math.hypot(THREE.MathUtils.clamp(0, along - tall * lean, along + 2), across) < SHARP[1] + wide
    },
  }
}
