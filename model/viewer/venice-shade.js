import * as THREE from 'three'
import { level } from './level.js'
import { SUNWARD, TILE } from './venice-land.js'

const HIGHEST = 62, LOWEST = -7, DEEP = HIGHEST - LOWEST, leansX = SUNWARD.x / SUNWARD.y, leansZ = SUNWARD.z / SUNWARD.y

function swap(chunk, from, to) {
  if (!THREE.ShaderChunk[chunk].includes(from)) throw new Error(`${chunk} has no ${from}`)
  THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replaceAll(from, to)
}

/** how much sun reaches a place on the town's own map, which repeats with the land */
const townLit = fine => /* glsl */`
  float townLit_(sampler2D town, vec3 at, float slack) {
    vec2 spot = at.xy * ${fine}.0 - 0.5, corner = floor(spot), f = spot - corner;
    float lit = 0.0, whole = 0.0;
    for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
      vec2 off = vec2(i, j) - f;
      float share = max(1.0 - dot(off, off) / 4.0, 0.0);
      lit += share * step(at.z - slack, texture2D(town, (corner + vec2(i, j) + 0.5) / ${fine}.0).r);
      whole += share;
    }
    return lit / whole;
  }`

/** The first light throws the shadow of the boat alone, drawn anew each time. The second gives no light: it only brings the town's shadow, drawn once, to every material. */
export function shadeByTown(fine) {
  swap('shadowmap_pars_fragment', 'unpackRGBAToDepth( texture2D( depths, uv ) )', 'texture2D( depths, uv ).r')
  THREE.ShaderChunk.shadowmap_pars_fragment += /* glsl */`
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    ${townLit(fine)}
    float sunlight_() {
      DirectionalLightShadow own = directionalLightShadows[0];
      vec3 at = vDirectionalShadowCoord[1].xyz;
      float lit = townLit_(directionalShadowMap[1], at, 0.0016 + min(0.75 * max(abs(dFdx(at.z)), abs(dFdy(at.z))), 0.004));
      if (lit > 0.0) lit *= getShadow(directionalShadowMap[0], own.shadowMapSize, own.shadowIntensity, own.shadowBias, own.shadowRadius, vDirectionalShadowCoord[0]);
      return lit;
    }
    #endif`
  const whole = THREE.ShaderChunk.lights_fragment_begin, start = whole.indexOf('directionalLight = directionalLights[ i ];'), end = whole.indexOf('#pragma unroll_loop_end', start), one = whole.slice(start, end), lit = one.replace(/getShadow\([^;]*\) : 1\.0/, 'sunlight_() : 1.0')
  if (lit === one) throw new Error('the lights are not where they were')
  THREE.ShaderChunk.lights_fragment_begin = `${whole.slice(0, start)}\n#if UNROLLED_LOOP_INDEX != 1\n${lit.slice(0, lit.lastIndexOf('}'))}\n#endif\n}\n${whole.slice(end)}`
}

/** a picture of nothing but depth */
function depthOnly(renderer, width, height) {
  const target = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), gl = renderer.getContext(), [colour] = target.textures, depth = target.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedShortType)
  depth.wrapS = depth.wrapT = THREE.RepeatWrapping
  renderer.initRenderTarget(target)
  renderer.setRenderTarget(target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
  gl.deleteTexture(renderer.properties.get(colour).__webglTexture)
  renderer.setRenderTarget(null)
  Object.defineProperty(target, 'texture', { value: depth })
  return target
}

/** from the scene, with the boat at a place on the land and the water at a height, to the town's map */
const ontoTown = (matrix, x, z, high) => matrix.set(1 / TILE, -leansX / TILE, 0, (x - leansX * high) / TILE, 0, -leansZ / TILE, 1 / TILE, (z - leansZ * high) / TILE, 0, -1 / DEEP, 0, (HIGHEST - high) / DEEP, 0, 0, 0, 1)

export function createShade({ renderer, sun, fine, gone }) {
  const town = new THREE.DirectionalLight(0xffffff, 0), { shadow } = sun, wrapped = v => (v % TILE + TILE) % TILE
  sun.castShadow = town.castShadow = true
  shadow.mapSize.set(2048, 2048)
  Object.assign(shadow, { bias: -0.0006, normalBias: 0.02, radius: 1.6 })
  Object.assign(town.shadow, { autoUpdate: false, needsUpdate: false, normalBias: 0.16, map: depthOnly(renderer, fine, fine) })
  const ROOM = 22
  let whole = { reach: 1, high: 1 }, around = null
  return {
    town,
    /** draws the shadow of everything in `standing`, one tile of land with what its neighbours throw onto it */
    draw(standing) {
      const scene = new THREE.Scene(), eye = new THREE.Camera(), matrix = new THREE.Matrix4(), seen = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false })
      seen.onBeforeCompile = gone
      scene.overrideMaterial = seen
      const copies = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => { const copy = standing.clone(); copy.position.set(i * TILE, 0, j * TILE); return copy }))
      scene.add(...copies)
      eye.projectionMatrix.makeTranslation(-1, -1, -1).scale(new THREE.Vector3(2, 2, 2)).multiply(ontoTown(matrix, 0, 0, 0))
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      renderer.setRenderTarget(town.shadow.map)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      seen.dispose()
    },
    fit(length, high) {
      whole = { reach: 0.62 * length + 1.5, high }
      around = null
      this.watch(null)
    },
    /** From within a great ship only what is about `eye` needs its shadows, and there they need to be fine. */
    watch(eye) {
      const near = eye && whole.reach > ROOM ? eye : null
      if (near) { sun.target.position.copy(near); sun.target.updateMatrixWorld() }
      else if (around) { sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld() }
      const { high } = whole, reach = near ? ROOM : whole.reach, off = whole.reach + high + 8
      sun.position.copy(SUNWARD).multiplyScalar(off).add(sun.target.position)
      if (around === Boolean(near)) return
      around = Boolean(near)
      Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 2 * off }).updateProjectionMatrix()
      shadow.normalBias = Math.max(0.02, near ? 0.03 : reach / 110)
    },
    aim(here) { ontoTown(town.shadow.matrix, wrapped(here.x), wrapped(here.y), level.value) },
  }
}
