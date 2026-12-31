import * as THREE from 'three'
import { nearby, weather } from './sea.js'

const MIRRORED = 3, SHARPNESS = 0.6, OVERHEAD = 1024, SEEN_FROM = 30
const { smoothstep } = THREE.MathUtils

export function createMirror(renderer, scene, root, hidden, { sunlit = false } = {}) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }), frame = new THREE.Vector2(), clear = new THREE.Color(), kept = [new THREE.Plane()]
  let overhead, overheadEye
  scene.traverse(o => { if (o.isLight) o.layers.enable(MIRRORED) })

  function draw(camera, into) {
    const layers = camera.layers.mask
    camera.layers.set(MIRRORED)
    renderer.setRenderTarget(into)
    renderer.clear()
    renderer.render(scene, camera)
    camera.layers.mask = layers
  }

  function drawOverhead(camera, level) {
    overhead ??= new THREE.WebGLRenderTarget(OVERHEAD, OVERHEAD, { type: THREE.HalfFloatType, samples: 2 })
    overheadEye ??= new THREE.PerspectiveCamera(100, 1, 0.1, 200)
    overheadEye.position.copy(camera.position)
    overheadEye.lookAt(0, level + 1, 0)
    overheadEye.updateMatrixWorld()
    kept[0].normal.set(0, 1, 0)
    kept[0].constant = -level
    draw(overheadEye, overhead)
    nearby.uOverhead.value = overhead.texture
    nearby.uOverheadView.value.multiplyMatrices(overheadEye.projectionMatrix, overheadEye.matrixWorldInverse)
  }

  return (camera, level) => {
    if (weather.sheltered) return
    const height = camera.position.y - level, above = height > 0.05, below = height < -0.05 && height > -SEEN_FROM, strength = 1 - smoothstep(weather.force, 3.5, 6.5)
    nearby.uMirrored.value = above || below ? strength : 0
    if (!nearby.uMirrored.value) return
    renderer.getDrawingBufferSize(frame).multiplyScalar(SHARPNESS).floor()
    if (target.width !== frame.x || target.height !== frame.y) target.setSize(frame.x, frame.y)
    root.traverse(o => { if (o.isMesh && !hidden.includes(o)) o.layers.enable(MIRRORED) })
    const shaded = []
    if (sunlit) root.traverse(o => { if (o.isMesh && o.receiveShadow) shaded.push(o) })
    for (const o of shaded) o.receiveShadow = false
    const shadows = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(), { fog } = scene
    renderer.getClearColor(clear)
    scene.fog = null
    renderer.shadowMap.autoUpdate = false
    renderer.clippingPlanes = kept
    renderer.setClearColor(0, 0)
    if (below) drawOverhead(camera, level)
    root.scale.y = -1
    root.position.y = 2 * level
    kept[0].normal.set(0, above ? -1 : 1, 0)
    kept[0].constant = above ? level + 0.004 : 0.004 - level
    draw(camera, target)
    renderer.setRenderTarget(null)
    renderer.setClearColor(clear, alpha)
    renderer.clippingPlanes = []
    renderer.shadowMap.autoUpdate = shadows
    scene.fog = fog
    for (const o of shaded) o.receiveShadow = true
    root.scale.y = 1
    root.position.y = 0
    root.updateMatrixWorld(true)
    nearby.uMirror.value = target.texture
  }
}
