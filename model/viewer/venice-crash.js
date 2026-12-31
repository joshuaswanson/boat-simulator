import * as THREE from 'three'
import { level } from './level.js'
import { blowOf, builtOf, createLeaks, dismast } from './impact.js'
import { createWounds } from './wounds.js'
import { CROWN, QUAY, fromHouses } from './venice-land.js'

const { clamp } = THREE.MathUtils, { PI, cbrt, max, min, sqrt } = Math
/** kilojoules: what it takes to loosen stone from a quay or a house, to bring down a bridge, and to break out a cubic metre of quay or a square metre of wall */
const CHIPS_QUAY = 28, CHIPS_HOUSE = 6, CHIPS_BRIDGE = 30, FELLS_BRIDGE = 320, QUAY_HOLDS = 1200, WALL_HOLDS = 90, SMALLEST = 0.24
const PLOUGHS_ON = 0.8

/** What happens when a boat runs into Venice: the force of the blow is shared out between her and the masonry, and each gives way as far as its share will break it. */
export function createCrashes({ ruins, adrift, sound }) {
  const wounds = createWounds(), leaks = createLeaks(), weakened = new Map(), from = new THREE.Vector3(), toward = new THREE.Vector3()

  function wound(blow, severity, high) {
    const { dx, dz, armX, armZ, name, vessel, hull, shape, slide, hit, faces } = blow
    const raked = min(Math.abs(slide) / hit, 3), size = clamp(0.30 * shape.hullWide * (0.45 + severity), 0.16, 2.4)
    toward.set(armX - dx, 0, armZ - dz)
    if (toward.lengthSq() < 1e-4) return
    toward.normalize()
    from.set(dx, high, dz).addScaledVector(toward, -(1 + 0.3 * hull.length))
    const look = { severity, size, raked, of: builtOf(name).of, most: 0.075 * shape.length }, met = wounds.open(vessel.model, from, toward, look) ?? wounds.open(vessel.model, from.setY(0.25), toward, look)
    if (met && faces > 0.8 && blow.met.x > shape.stern + 0.6 * shape.length) shape.shortened = min((shape.shortened ?? 0) + met.depth, 0.15 * shape.length)
  }

  /** The mark she leaves has her own shape: a stem cuts a tall slot, a flat side beats in a long one, and the faster she slides along the face the further it is raked out. */
  function pressed({ slide, hit, faces, shape, hull }, r) {
    const { outline } = shape, back = clamp(1 - r / shape.length, 0, 1), stem = outline[Math.round(back * (outline.length - 1))], broad = faces * stem + (1 - faces) * 0.2 * shape.length, tall = 0.6 * hull.top + 0.15
    const flat = clamp(sqrt((broad + 0.1) / tall), 0.6, 1.7), raked = 1 + 0.5 * min(Math.abs(slide) / hit, 3)
    return { long: flat * raked, high: 1 / (flat * sqrt(raked)) }
  }

  function heard(energy, severity, large) {
    sound.crack(clamp(0.10 + 0.17 * Math.log10(1 + energy), 0.08, 1))
    if (severity > 0.12 && large) sound.groan(clamp(0.25 + 0.4 * severity, 0, 0.9))
  }

  /** What is afloat, or only stands in mud, gives way: she takes no more of the blow than it could put up. */
  function intoMoored(blow, met, moored) {
    const share = moored.met / (met.whole + 1e-3), severity = 0.7 * share * met.severity
    wound(blow, severity, max(0.45 * blow.hull.top, 0.15))
    leaks.open(severity, blow.met.x - blow.shape.stern - blow.shape.length / 2, blow.met.z)
    heard(moored.met, 0, false)
    return moored.kept === null ? null : { kept: moored.kept, deep: 40, brief: 0.25 }
  }

  function intoBridge(blow, met, bridge) {
    const { name, vessel, shape, met: { x }, nx, nz } = blow, { rig } = builtOf(name), high = min(CROWN + 0.25, level.value + shape.high)
    if (rig && met.whole > rig && dismast(vessel, x, 0.5 * shape.length)) {
      const reach = 0.16 * shape.length
      shape.skyline = shape.skyline.map(place => Math.abs(place.x - x) < reach ? { ...place, high: min(place.high, 1) } : place)
      ruins.burst({ x: blow.x, y: high, z: blow.z, nx, nz, r: 0.3 }, { ...blow, volume: 0.03 })
      heard(met.whole, 0.5, true)
      return { kept: sqrt(max(1 - rig / met.whole, 0)), deep: 0.5 * shape.length }
    }
    if (rig || met.masonry < CHIPS_BRIDGE) return null
    const borne = (weakened.get(bridge) ?? 0) + met.masonry
    weakened.set(bridge, borne)
    if (borne > FELLS_BRIDGE && ruins.collapse(bridge, blow)) {
      sound.crack(1)
      sound.splash(1)
      return { kept: sqrt(max(1 - FELLS_BRIDGE / met.whole, 0.04)), deep: shape.length }
    }
    const r = max(cbrt(1.5 * met.masonry / (PI * QUAY_HOLDS)), SMALLEST), place = { x: blow.x, y: high, z: blow.z, nx, nz, r, ...pressed(blow, r) }
    ruins.chip(place)
    ruins.burst(place, { ...blow, volume: met.masonry / QUAY_HOLDS })
    heard(met.masonry, met.severity, true)
    return null
  }

  return {
    /** A boat has met something solid at speed. Returns how much of that speed she keeps, and how deep she drives in, where it gave way before her. */
    struck(blow) {
      const { name, x, z, nx, nz, hit, arm, shape, hull, against } = blow, met = blowOf(name, hit, arm, shape.length), { bridge } = against
      const moored = !bridge && adrift.struck(blow, builtOf(name).tonnes, met.whole)
      if (moored) return intoMoored(blow, met, moored)
      const rail = max((0.45 + 0.40 * blow.faces) * hull.top, 0.15)
      if (!bridge || !builtOf(name).rig) wound(blow, met.severity, bridge ? min(CROWN, 0.8 * shape.high) : rail)
      leaks.open(bridge ? 0.3 * met.severity : met.severity, blow.met.x - shape.stern - shape.length / 2, blow.met.z)
      if (bridge) return intoBridge(blow, met, bridge)
      const house = fromHouses(x, z) < 0.3
      heard(met.whole, met.severity, shape.length > 9)
      if (met.masonry < (house ? CHIPS_HOUSE : CHIPS_QUAY)) return null
      const r = max(house ? sqrt(met.masonry / (WALL_HOLDS * PI)) : cbrt(1.5 * met.masonry / (PI * QUAY_HOLDS)), SMALLEST), y = level.value + rail
      const { long, high } = pressed(blow, r), hole = ruins.breach({ x, y: house ? max(y, 0.6 * r) : min(y, QUAY - 0.1), z, nx, nz, r, long, high, house })
      if (!hole) return null
      const volume = house ? 0.4 * PI * r * r : met.masonry / QUAY_HOLDS
      ruins.burst({ ...hole, x, z, r }, { ...blow, volume }, house)
      if (volume > 1) sound.splash(clamp(0.2 * volume, 0.2, 0.8))
      return r > 0.45 ? { kept: PLOUGHS_ON, deep: 0.8 * r } : null
    },
    worsen(dt, name, vessel) { if (leaks.many) leaks.update(dt, name, vessel) },
    mended(shape) {
      wounds.clear()
      leaks.clear()
      if (shape) shape.shortened = 0
    },
    wounds, leaks,
  }
}
