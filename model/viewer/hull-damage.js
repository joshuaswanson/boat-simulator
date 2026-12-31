import * as THREE from 'three'
import { builtOf, createLeaks } from './impact.js'
import { createWounds } from './wounds.js'

const { clamp } = THREE.MathUtils

/** What a crash does to the boat herself, wherever it happens: she is pushed in or torn where she was struck, and lets in water there. */
export function createHullDamage() {
  const wounds = createWounds(), leaks = createLeaks(), from = new THREE.Vector3(), toward = new THREE.Vector3()
  return {
    wounds, leaks,
    wound({ dx, dz, armX, armZ, name, vessel, hull, shape, slide, hit, faces, met: { x } }, severity, high) {
      const raked = Math.min(Math.abs(slide) / hit, 3), size = clamp(0.30 * shape.hullWide * (0.45 + severity), 0.16, 2.4)
      toward.set(armX - dx, 0, armZ - dz)
      if (toward.lengthSq() < 1e-4) return
      toward.normalize()
      from.set(dx, high, dz).addScaledVector(toward, -(1 + 0.3 * hull.length))
      const look = { severity, size, raked, of: builtOf(name).of, most: 0.075 * shape.length }, met = wounds.open(vessel.model, from, toward, look) ?? wounds.open(vessel.model, from.setY(0.25), toward, look)
      if (met && faces > 0.8 && x > shape.stern + 0.6 * shape.length) shape.shortened = Math.min((shape.shortened ?? 0) + met.depth, 0.15 * shape.length)
    },
    leak(severity, { met: { x, z }, shape }) { leaks.open(severity, x - shape.stern - shape.length / 2, z) },
    worsen(dt, name, vessel) { if (leaks.many) leaks.update(dt, name, vessel) },
    mended(shape) {
      wounds.clear()
      leaks.clear()
      if (shape) shape.shortened = 0
    },
  }
}
