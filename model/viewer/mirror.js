import * as THREE from 'three'
import { nearby, weather } from './sea.js'

const MIRRORED = 3, SHARPNESS = 0.6
const { smoothstep } = THREE.MathUtils

export function createMirror(renderer, scene, root, hidden, { sunlit = false } = {}) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }), frame = new THREE.Vector2(), clear = new THREE.Color(), dry = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)]
  scene.traverse(o => { if (o.isLight) o.layers.enable(MIRRORED) })
  return (camera, level) => {
    const strength = 1 - smoothstep(weather.force, 3.5, 6.5), above = camera.position.y > level + 0.05
    nearby.uMirrored.value = above ? strength : 0
    if (!above || !strength) return
    renderer.getDrawingBufferSize(frame).multiplyScalar(SHARPNESS).floor()
    if (target.width !== frame.x || target.height !== frame.y) target.setSize(frame.x, frame.y)
    root.traverse(o => { if (o.isMesh && !hidden.includes(o)) o.layers.enable(MIRRORED) })
    const shaded = []
    if (sunlit) root.traverse(o => { if (o.isMesh && o.receiveShadow) shaded.push(o) })
    for (const o of shaded) o.receiveShadow = false
    const layers = camera.layers.mask, shadows = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(), { fog } = scene
    renderer.getClearColor(clear)
    root.scale.y = -1
    root.position.y = 2 * level
    dry[0].constant = level + 0.004
    camera.layers.set(MIRRORED)
    scene.fog = null
    renderer.shadowMap.autoUpdate = false
    renderer.clippingPlanes = dry
    renderer.setClearColor(0, 0)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.setClearColor(clear, alpha)
    renderer.clippingPlanes = []
    renderer.shadowMap.autoUpdate = shadows
    scene.fog = fog
    camera.layers.mask = layers
    for (const o of shaded) o.receiveShadow = true
    root.scale.y = 1
    root.position.y = 0
    root.updateMatrixWorld(true)
    nearby.uMirror.value = target.texture
  }
}
