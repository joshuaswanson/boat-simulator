import * as THREE from 'three'
import { FALLS, TILE } from './canyon-land.js'
import { PIECES } from './canyon-scale.js'
import { CENTRE_GLSL, boatWater } from './canyon-wash.js'

const ALONG = 4096, OVER = 256, HIGHEST = 5.2, LOWEST = -9

/** draws from above how high the stone stands everywhere along the river, with its boulders, as it is really drawn */
export function surveyShore(renderer, walls, rocks, land) {
  const map = new THREE.WebGLRenderTarget(ALONG, OVER, { format: THREE.RedFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping })
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(), meshes = [...walls.whole, ...rocks.meshes], shown = meshes.map(({ visible, frustumCulled }) => ({ visible, frustumCulled })), cleared = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), clears = renderer.autoClear
  eye.layers.enableAll()
  scene.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: `varying float vHigh; ${CENTRE_GLSL}
      void main() {
        vec4 w = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vHigh = w.y + ${(FALLS / TILE).toFixed(8)} * w.x;
        gl_Position = vec4(w.x / ${(TILE / 2).toFixed(1)} - 1.0, (w.z - centre_(w.x)) / 24.0, 2.0 * (${HIGHEST.toFixed(1)} - vHigh) / ${(HIGHEST - LOWEST).toFixed(1)} - 1.0, 1.0);
      }`,
    fragmentShader: `varying float vHigh;
      void main() { bool withinStone = gl_FrontFacing; gl_FragColor = vec4(withinStone ? ${HIGHEST.toFixed(1)} : vHigh, 0.0, 0.0, 1.0); }` })
  scene.add(...meshes)
  renderer.setRenderTarget(map)
  renderer.setClearColor(new THREE.Color().setRGB(HIGHEST, 0, 0), 1)
  renderer.clear()
  renderer.autoClear = false
  map.scissorTest = true
  for (let p = 0; p < PIECES; p++) {
    const from = Math.round(p * ALONG / PIECES)
    walls.whole.forEach((mesh, k) => Object.assign(mesh, { visible: k === p, frustumCulled: false }))
    rocks.settle((p + 0.5) * TILE / PIECES, 96, 0)
    map.scissor.set(from, 0, Math.round((p + 1) * ALONG / PIECES) - from, OVER)
    map.texture.generateMipmaps = p === PIECES - 1
    renderer.setRenderTarget(map)
    renderer.render(scene, eye)
  }
  renderer.setRenderTarget(null)
  renderer.setClearColor(cleared, alpha)
  renderer.autoClear = clears
  meshes.forEach((mesh, k) => { Object.assign(mesh, shown[k]); land.add(mesh) })
  scene.overrideMaterial.dispose()
  boatWater.uGround.value = map.texture
  return map
}
