import * as THREE from 'three'
import { lookBeneath } from './beneath.js'
import { createTorn } from './torn.js'
import { LENGTH, MIDDLE, beamAt, railAt } from './clinker.js'
import { createField, updateField } from './field.js'
import { RAIL_STATIONS, seenHeight } from './sea.js'

const { clamp } = THREE.MathUtils
const REACH = 0.12, MOST_CORNERS = 40000

export function createAboard(dinghy, washed) {
  const { hold } = dinghy, geometry = new THREE.BufferGeometry()
  const attributes = [['position', 'spot'], ['normal', 'facing'], ['body', 'body']].map(([name, key]) => {
    const attribute = new THREE.BufferAttribute(new Float32Array(MOST_CORNERS * 3), 3).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return { attribute, key }
  })
  const index = new THREE.BufferAttribute(new Uint32Array(MOST_CORNERS * 6), 1).setUsage(THREE.DynamicDrawUsage)
  geometry.setIndex(index)
  geometry.setDrawRange(0, 0)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ transparent: true }))
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.onBeforeRender = lookBeneath

  const drowned = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uDrowned.value = drowned
  const flow = { volume: 0, stir: 0 }, local = new THREE.Vector3(), scratch = new THREE.Vector4()
  const torn = createTorn(), frame = new THREE.Matrix4(), shift = new THREE.Matrix4().makeTranslation(-MIDDLE, 0, 0), heads = washed.uOverRail.value
  let shown = null

  const headAt = (x, z) => {
    local.set(x, railAt(x), z).applyMatrix4(frame)
    return seenHeight(local.x, local.z) - local.y
  }
  function lookOverRail() {
    frame.multiplyMatrices(dinghy.group.matrixWorld, shift)
    heads.forEach((head, i) => {
      const x = clamp(LENGTH * i / (RAIL_STATIONS - 1), 0.01, LENGTH - 0.01), half = beamAt(x)
      head.set(headAt(x, -half), headAt(x, half), headAt(0.01, 0))
    })
  }

  const refill = (attribute, values) => {
    attribute.array.set(values)
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0, values.length)
    attribute.needsUpdate = true
  }

  return {
    flow, surface: mesh, meshes: [mesh, torn.mesh],
    update(dt) {
      lookOverRail()
      torn.update(dt, hold.surface?.torn)
      flow.volume = hold.volume
      flow.stir = hold.stir
      mesh.visible = Boolean(hold.surface)
      drowned.values[3] = mesh.visible || hold.volume < 0.5 * hold.capacity ? 0 : 1
      updateField(drowned)
      if (!mesh.visible || shown === hold.surface) return
      shown = hold.surface
      for (const { attribute, key } of attributes) refill(attribute, shown[key])
      refill(index, shown.triangles)
      geometry.setDrawRange(0, shown.triangles.length)
    },
    planeAt(eye, model, out) {
      const { x, z } = eye, sea = seenHeight(x, z)
      out.set((seenHeight(x + REACH, z) - sea) / REACH, -1, (seenHeight(x, z + REACH) - sea) / REACH, sea - eye.y)
      model.worldToLocal(local.copy(eye))
      if (dinghy.upright < 0 || !shown || local.x < 0 || local.x > LENGTH || Math.abs(local.z) > beamAt(local.x) || local.y > railAt(local.x) + 0.25) return out
      const height = hold.heightOver(local.x, local.z), inside = height === null ? -1 : (height - local.y) * dinghy.upright
      if (local.y > railAt(local.x) && out.w > inside) return out
      return out.set(0, -1, 0, inside)
    },
    depthOver(eye, model) { return clamp(this.planeAt(eye, model, scratch).w, -1, 9) },
  }
}
