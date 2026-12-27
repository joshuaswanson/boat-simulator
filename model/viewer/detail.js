import * as THREE from 'three'

const SMALL_THINGS_SHOW_WITHIN = 0.16, FITTINGS_CAST_WITHIN = 55, FURTHEST = 120, centre = new THREE.Vector3()

export function showDetail(fittings, camera, high) {
  const metresPerPixel = 2 * Math.tan(camera.fov * Math.PI / 360) / high
  for (const fitting of fittings) {
    const { boundingSphere, userData, index } = fitting.geometry, away = Math.max(centre.copy(boundingSphere.center).applyMatrix4(fitting.matrixWorld).distanceTo(camera.position) - boundingSphere.radius, 0)
    fitting.geometry.setDrawRange(0, away * metresPerPixel < SMALL_THINGS_SHOW_WITHIN && away < FURTHEST ? index.count : userData.bulk)
    fitting.castShadow = away < FITTINGS_CAST_WITHIN
  }
}
