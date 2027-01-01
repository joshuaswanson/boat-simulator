import * as THREE from 'three'
import { blowFrom, energyOf, firstWithin, heard, tonnesOf } from './round-shot.js'
import { level } from './level.js'
import { QUAY, awayFrom, fromLand, plan } from './venice-land.js'
import { standingAt } from './venice-sight.js'

const { max, min, random } = Math, UP = new THREE.Vector3(0, 1, 0), SHAKES = 0.3, GUNWALE = 0.9, PILES = 1.8, GLANCES_BELOW = 0.16

/** What shot does to Venice: it goes through the walls of houses, chips quays and brings bridges down once they have borne enough, holes moored boats and snaps the piles. */
export function createGunnery({ ruins, adrift, crush, sound, shaken }) {
  const at = new THREE.Vector3(), ahead = new THREE.Vector3(), side = new THREE.Vector2(), combed = new Set()
  const sticks = ({ x, y, z }, aim, many) => { for (let k = 0; k < many; k++) ruins.throwOut(ruins.STICK, x, y + 0.5 * (random() - 0.5), z, 9 * aim.x * random() + 5 * (random() - 0.5), 4 * random(), 9 * aim.z * random() + 5 * (random() - 0.5)) }
  const up = (x, y, z) => { const found = standingAt(x, y, z); return found && !(found.kind === 'house' && !crush.roofed(x, z)) && !(found.kind === 'tree' && combed.has(found.id)) ? found : null }

  function strike({ kind, id, which, onRoof, nx, nz }, met, aim, speed, here, big) {
    const normal = new THREE.Vector3(nx, 0, nz), blow = blowFrom(speed, met, normal, here, big ? 16 : 9), loud = big ? 1 : 0.55
    if (kind === 'tree') {
      combed.add(id)
      sticks(met, aim, 16)
      heard(sound, met, here, 0.2)
      return { at: met, kept: 0.85 }
    }
    heard(sound, met, here, loud)
    if (kind === 'house' && !onRoof) {
      const r = big ? 2.1 : 0.34 + 0.16 * random(), y = max(met.y, QUAY + 0.9 * r)
      ruins.breach({ x: met.x, y, z: met.z, nx, nz, r, house: true, pierced: true })
      ruins.burst({ x: met.x, y, z: met.z, nx, nz, r }, { ...blow, volume: big ? 9 : 0.45 }, true)
      return { at: met, kept: 0 }
    }
    if (kind === 'bridge' && shaken(plan.bridges[which], blow, SHAKES * energyOf(speed, big))) {
      sound.splash(1)
      return { at: met, kept: 0.3 }
    }
    const r = big ? 1.4 : 0.30 + 0.14 * random()
    if (!onRoof) ruins.chip({ x: met.x, y: met.y, z: met.z, nx, nz, r, long: 1, high: 1 })
    ruins.burst({ x: met.x, y: met.y, z: met.z, nx: onRoof ? 0 : nx, nz: onRoof ? 0 : nz, r: 0.7 * r }, { ...blow, volume: big ? 4 : 0.2 }, onRoof)
    return onRoof ? { at: met, kept: 0 } : { at: met, kept: 0.12, glances: normal }
  }
  function ontoQuay(met, speed, here, big) {
    const fromAbove = fromLand(met.x - 0.5 * speed.x / speed.length(), met.z - 0.5 * speed.z / speed.length()) < -0.1, blow = blowFrom(speed, met, UP, here, 8)
    heard(sound, met, here, 0.5)
    if (fromAbove) {
      const glances = -speed.y / speed.length() < GLANCES_BELOW
      ruins.burst({ x: met.x, y: QUAY + 0.1, z: met.z, nx: 0, nz: 0, r: 0.3 }, { ...blow, volume: 0.12 }, false)
      return { at: met, kept: glances ? 0.5 : 0, glances: glances ? UP : undefined }
    }
    awayFrom(fromLand, met.x, met.z, side).normalize()
    const r = big ? 1.5 : 0.28 + 0.12 * random(), y = min(met.y, QUAY - 0.1)
    ruins.chip({ x: met.x, y, z: met.z, nx: side.x, nz: side.y, r, long: 1, high: 1 })
    ruins.burst({ x: met.x, y, z: met.z, nx: side.x, nz: side.y, r }, { ...blowFrom(speed, met, { x: side.x, z: side.y }, here, 8), volume: big ? 3 : 0.14 }, false)
    return { at: met, kept: 0.1, glances: new THREE.Vector3(side.x, 0, side.y) }
  }

  return {
    meets(from, to, speed, { here, big }) {
      const aim = ahead.subVectors(to, from).normalize().clone(), far = from.distanceTo(to)
      const t = firstWithin(from, to, (x, y, z) => Boolean(up(x, y, z)) || y < QUAY && fromLand(x, z) < 0, at), stops = t === null ? 1 : t
      if (from.y < level.value + PILES) for (let k = 0; k < stops * far; k += 0.5) {
        const x = from.x + aim.x * k, y = from.y + aim.y * k, z = from.z + aim.z * k
        if (y > level.value + PILES || fromLand(x, z) < 0) continue
        const blow = blowFrom(speed, { x, z }, { x: -aim.x, z: -aim.z }, here, 14), met = adrift.struck(blow, tonnesOf(big), energyOf(speed, big), y - level.value > GUNWALE)
        if (!met) continue
        sticks({ x, y, z }, aim, 18)
        heard(sound, { x, z }, here, 0.45)
        return { at: new THREE.Vector3(x, y, z), kept: 0.65 }
      }
      if (t === null) return null
      const met = at.clone(), found = up(met.x + 0.06 * aim.x, met.y + 0.06 * aim.y, met.z + 0.06 * aim.z) ?? up(to.x, to.y, to.z)
      return found ? strike(found, met, aim, speed, here, big) : ontoQuay(met, speed, here, big)
    },
    update() {},
  }
}
