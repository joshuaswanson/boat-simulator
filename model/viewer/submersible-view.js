import * as THREE from 'three'

const { clamp } = THREE.MathUtils
const TRIED = Array.from({ length: 37 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 18), SWINGS = 0.55, EASES = 0.9

/** carries the eye round to where nothing standing on the floor hides the boat */
export function createClearView(hides) {
  const UP = THREE.Object3D.DEFAULT_UP, away = new THREE.Vector3(), tried = new THREE.Vector3(), turn = new THREE.Quaternion()
  let round = 0, going = 0
  return function see(dt, camera, boat) {
    away.subVectors(camera.position, boat)
    const hidden = by => hides(boat, tried.copy(away).applyAxisAngle(UP, by).add(boat)), effort = by => Math.abs(by) + 0.8 * Math.abs(by - round)
    const wanted = TRIED.reduce((best, by) => (best === undefined || effort(by) < effort(best)) && !hidden(by) ? by : best, undefined) ?? 0
    going += (clamp((wanted - round) * EASES, -SWINGS, SWINGS) - going) * (1 - Math.exp(-2.5 * dt))
    round += going * dt
    if (Math.abs(round) < 1e-4) return
    camera.position.copy(boat).add(away.applyAxisAngle(UP, round))
    camera.quaternion.premultiply(turn.setFromAxisAngle(UP, round))
    camera.updateMatrixWorld()
  }
}
